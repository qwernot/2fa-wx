/**
 * Cosmo 2FA - 纯前端 RFC 6238 / RFC 4226 TOTP 双因子算法引擎
 * 针对微信小程序 JSCore / V8 沙箱深度优化，零外部依赖，100% 离线可用
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// 1. Base32 解码
function base32ToBytes(base32) {
  if (!base32) throw new Error('密钥不能为空');
  const cleaned = base32.replace(/=+$/, '').toUpperCase().replace(/[\s-]/g, '');
  let bits = '';
  for (let i = 0; i < cleaned.length; i++) {
    const val = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (val === -1) {
      throw new Error(`密钥包含无效字符: "${cleaned[i]}" (Base32 仅支持 A-Z, 2-7)`);
    }
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(bits.substring(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

// 2. 纯 JS 标准 SHA-1
function sha1(bytes) {
  const len = bytes.length;
  const bitLen = len * 8;
  const newLen = (((len + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(newLen);
  padded.set(bytes);
  padded[len] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(newLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(newLen - 4, bitLen >>> 0, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;

  const w = new Uint32Array(80);

  for (let i = 0; i < newLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = view.getUint32(i + t * 4, false);
    }
    for (let t = 16; t < 80; t++) {
      const val = w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16];
      w[t] = (val << 1) | (val >>> 31);
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4;
    for (let t = 0; t < 80; t++) {
      let f, k;
      if (t < 20) {
        f = (b & c) | ((~b) & d);
        k = 0x5a827999;
      } else if (t < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (t < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[t]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

// 3. 纯 JS HMAC-SHA1
function hmacSha1(key, message) {
  const blockSize = 64;
  let k = new Uint8Array(key);
  if (k.length > blockSize) {
    k = sha1(k);
  }
  const paddedKey = new Uint8Array(blockSize);
  paddedKey.set(k);

  const oPad = new Uint8Array(blockSize);
  const iPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oPad[i] = paddedKey[i] ^ 0x5c;
    iPad[i] = paddedKey[i] ^ 0x36;
  }

  const innerMsg = new Uint8Array(blockSize + message.length);
  innerMsg.set(iPad);
  innerMsg.set(message, blockSize);
  const innerHash = sha1(innerMsg);

  const outerMsg = new Uint8Array(blockSize + innerHash.length);
  outerMsg.set(oPad);
  outerMsg.set(innerHash, blockSize);
  return sha1(outerMsg);
}

// 4. TOTP 核心动态截断生成
function calculateTOTP(secret, options = {}) {
  const period = options.period || 30;
  const digits = options.digits || 6;
  const timestamp = options.timestamp || Date.now();

  const keyBytes = base32ToBytes(secret);
  const epoch = Math.floor(timestamp / 1000);
  const counter = Math.floor(epoch / period);

  const buffer = new Uint8Array(8);
  const view = new DataView(buffer.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const hmac = hmacSha1(keyBytes, buffer);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return (binary % (10 ** digits)).toString().padStart(digits, '0');
}

// 5. 剩余时间与进度计算
function getRemainingSeconds(period = 30, timestamp = Date.now()) {
  const epoch = Math.floor(timestamp / 1000);
  const remaining = period - (epoch % period);
  const percentage = (remaining / period) * 100;
  return { remaining, percentage };
}

// 6. otpauth:// URI 解析
function parseOtpAuthUri(uri) {
  if (!uri || typeof uri !== 'string') return null;
  const trimmed = uri.trim();
  if (!trimmed.toLowerCase().startsWith('otpauth://')) {
    // 纯文本 Base32 密钥
    const cleaned = trimmed.replace(/[\s-]/g, '').toUpperCase();
    return {
      name: '临时密钥',
      issuer: 'Cosmo 2FA',
      secret: cleaned,
      period: 30,
      digits: 6,
      algorithm: 'SHA1'
    };
  }

  try {
    // 解析 otpauth://totp/[issuer:]account?params
    const match = trimmed.match(/^otpauth:\/\/([a-z]+)\/([^?]+)\?(.*)$/i);
    if (!match) return null;

    const type = match[1].toLowerCase();
    const rawLabel = decodeURIComponent(match[2]);
    const queryString = match[3];

    const params = {};
    queryString.split('&').forEach(part => {
      const idx = part.indexOf('=');
      if (idx !== -1) {
        const key = decodeURIComponent(part.substring(0, idx));
        const val = decodeURIComponent(part.substring(idx + 1));
        params[key] = val;
      }
    });

    let issuer = params.issuer || '';
    let name = rawLabel;
    if (rawLabel.includes(':')) {
      const parts = rawLabel.split(':');
      if (!issuer) issuer = parts[0].trim();
      name = parts.slice(1).join(':').trim();
    }

    const secret = (params.secret || '').replace(/[\s-]/g, '').toUpperCase();
    const period = parseInt(params.period || '30', 10);
    const digits = parseInt(params.digits || '6', 10);
    const algorithm = (params.algorithm || 'SHA1').toUpperCase();

    return {
      type,
      name: name || '未命名账号',
      issuer: issuer || '未知服务',
      secret,
      period: isNaN(period) ? 30 : period,
      digits: isNaN(digits) ? 6 : digits,
      algorithm: algorithm || 'SHA1'
    };
  } catch (err) {
    console.error('Failed to parse otpauth URI:', err);
    return null;
  }
}

module.exports = {
  base32ToBytes,
  calculateTOTP,
  getRemainingSeconds,
  parseOtpAuthUri
};
