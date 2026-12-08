/**
 * Cosmo 2FA - 添加账号页面逻辑
 */

const totp = require('../../utils/totp.js');
const api = require('../../utils/api.js');

const app = getApp();

Page({
  data: {
    theme: 'dark',
    secretInput: '',
    secretCleaned: '',
    name: '',
    issuer: '',
    digits: 6,
    period: 30,
    showAdvanced: false,
    isFocusedSecret: false,
    isFocusedName: false,
    isFocusedIssuer: false,
    previewCode: '',
    previewRemaining: 30,
    timerId: null
  },

  onLoad() {
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline']
    });
  },

  onShareAppMessage() {
    return {
      title: 'Cosmo 2FA - 极简安全动态验证码令牌',
      path: '/pages/index/index'
    };
  },

  onShareTimeline() {
    return {
      title: 'Cosmo 2FA - 极简安全动态验证码令牌'
    };
  },

  onShow() {
    const theme = app.getTheme();
    app.applyTheme(theme);
    this.setData({ theme });
    this.startPreviewTicker();
  },

  onHide() {
    this.stopPreviewTicker();
  },

  onUnload() {
    this.stopPreviewTicker();
  },

  // 1. 监听 Secret 输入并自动解析与校验
  onSecretInput(e) {
    const val = e.detail.value;
    this.processSecretInput(val);
  },

  processSecretInput(val) {
    if (!val) {
      this.setData({
        secretInput: '',
        secretCleaned: '',
        previewCode: ''
      });
      return;
    }

    const trimmed = val.trim();
    // 判断是否为 otpauth:// 协议
    if (trimmed.toLowerCase().startsWith('otpauth://')) {
      const parsed = totp.parseOtpAuthUri(trimmed);
      if (parsed) {
        this.setData({
          secretInput: trimmed,
          secretCleaned: parsed.secret,
          name: this.data.name || parsed.name,
          issuer: this.data.issuer || parsed.issuer,
          digits: parsed.digits || 6,
          period: parsed.period || 30
        });
        this.updatePreview();
        return;
      }
    }

    // 普通 Base32 密钥处理
    const cleaned = trimmed.replace(/[\s-]/g, '').toUpperCase();
    this.setData({
      secretInput: val,
      secretCleaned: cleaned
    });
    this.updatePreview();
  },

  // 2. 剪贴板一键粘贴
  onPasteSecret() {
    wx.getClipboardData({
      success: (res) => {
        if (res.data) {
          this.processSecretInput(res.data);
          wx.showToast({ title: '已粘贴', icon: 'none' });
        }
      }
    });
  },

  // 3. 在添加页面扫码
  onScanInAdd() {
    wx.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode'],
      success: (res) => {
        this.processSecretInput(res.result);
      }
    });
  },

  onNameInput(e) {
    this.setData({ name: e.detail.value });
  },

  onIssuerInput(e) {
    this.setData({ issuer: e.detail.value });
  },

  onFocusSecret() { this.setData({ isFocusedSecret: true }); },
  onBlurSecret() { this.setData({ isFocusedSecret: false }); },
  onFocusName() { this.setData({ isFocusedName: true }); },
  onBlurName() { this.setData({ isFocusedName: false }); },
  onFocusIssuer() { this.setData({ isFocusedIssuer: true }); },
  onBlurIssuer() { this.setData({ isFocusedIssuer: false }); },

  toggleAdvanced() {
    this.setData({ showAdvanced: !this.data.showAdvanced });
  },

  setDigits(e) {
    const digits = parseInt(e.currentTarget.dataset.val, 10);
    this.setData({ digits }, () => this.updatePreview());
  },

  setPeriod(e) {
    const period = parseInt(e.currentTarget.dataset.val, 10);
    this.setData({ period }, () => this.updatePreview());
  },

  // 4. 实时预览计算
  startPreviewTicker() {
    this.stopPreviewTicker();
    this.updatePreview();
    this.timerId = setInterval(() => {
      this.updatePreview();
    }, 1000);
  },

  stopPreviewTicker() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  },

  updatePreview() {
    const { secretCleaned, digits, period } = this.data;
    if (!secretCleaned) {
      if (this.data.previewCode) this.setData({ previewCode: '' });
      return;
    }

    try {
      const now = Date.now();
      const code = totp.calculateTOTP(secretCleaned, { period, digits, timestamp: now });
      const { remaining } = totp.getRemainingSeconds(period, now);
      
      let formatted = code;
      if (digits === 6) formatted = `${code.slice(0, 3)} ${code.slice(3)}`;
      else if (digits === 8) formatted = `${code.slice(0, 4)} ${code.slice(4)}`;

      this.setData({
        previewCode: formatted,
        previewRemaining: remaining
      });
    } catch (err) {
      this.setData({ previewCode: '' });
    }
  },

  // 5. 提交保存
  async onSubmit() {
    const { secretCleaned, name, issuer, digits, period } = this.data;

    if (!secretCleaned) {
      return wx.showToast({ title: '请输入有效密钥', icon: 'none' });
    }

    // 验证密钥合法性
    try {
      totp.calculateTOTP(secretCleaned, { period, digits });
    } catch (err) {
      return wx.showModal({
        title: '密钥格式错误',
        content: err.message || 'Base32 格式不正确，仅支持字符 A-Z 与数字 2-7',
        showCancel: false,
        confirmColor: '#3b82f6'
      });
    }

    wx.showLoading({ title: '保存中...', mask: true });

    let finalName = name.trim();
    let finalIssuer = issuer.trim();
    if (!finalName && !finalIssuer) {
      finalName = '未命名账号';
      finalIssuer = '2FA';
    } else if (!finalName) {
      finalName = finalIssuer;
    }

    let newAccount = {
      id: `acc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: finalName,
      issuer: finalIssuer,
      secret: secretCleaned,
      digits: digits,
      period: period,
      algorithm: 'SHA1',
      createdAt: new Date().toISOString()
    };

    // 云同步推送
    if (api.getToken()) {
      try {
        const res = await api.addAccount(newAccount);
        if (res.success && res.data && res.data.account) {
          newAccount = res.data.account;
        }
      } catch (e) {
        console.warn('Sync to server failed:', e);
      }
    }

    // 本地缓存存储
    const currentAccounts = wx.getStorageSync('accounts') || [];
    currentAccounts.unshift(newAccount);
    wx.setStorageSync('accounts', currentAccounts);

    wx.hideLoading();

    if (app && app.hapticFeedback) {
      app.hapticFeedback('medium');
    }

    wx.showToast({
      title: '添加成功',
      icon: 'success',
      duration: 1500
    });

    setTimeout(() => {
      wx.navigateBack();
    }, 500);
  }
});
