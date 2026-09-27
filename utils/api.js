/**
 * Cosmo 2FA - API 请求与多端云同步模块
 * 默认对接 ICP 备案独立域名: https://2fa.9999919.xyz
 */

const DEFAULT_BASE_URL = 'https://2fa.9999919.xyz';

function getBaseUrl() {
  return wx.getStorageSync('api_base_url') || DEFAULT_BASE_URL;
}

function setBaseUrl(url) {
  let cleanUrl = (url || '').trim().replace(/\/+$/, '');
  if (!cleanUrl) cleanUrl = DEFAULT_BASE_URL;
  wx.setStorageSync('api_base_url', cleanUrl);
  return cleanUrl;
}

function getToken() {
  return wx.getStorageSync('token') || '';
}

function setToken(token) {
  if (token) {
    wx.setStorageSync('token', token);
  } else {
    wx.removeStorageSync('token');
  }
}

function getUser() {
  return wx.getStorageSync('user') || null;
}

function setUser(user) {
  if (user) {
    wx.setStorageSync('user', user);
  } else {
    wx.removeStorageSync('user');
  }
}

/**
 * 封装通用微信 request
 */
function request(path, options = {}) {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${path}`;
  const method = options.method || 'GET';
  const data = options.data || {};
  const token = getToken();

  const header = {
    'Content-Type': 'application/json',
    ...(options.header || {})
  };

  if (token) {
    header['Authorization'] = `Bearer ${token}`;
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method,
      data,
      header,
      timeout: 10000,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({ success: true, data: res.data });
        } else if (res.statusCode === 401) {
          // Token 过期或未登录
          setToken(null);
          setUser(null);
          resolve({
            success: false,
            statusCode: 401,
            error: res.data && res.data.error ? res.data.error : '未授权或登录已过期'
          });
        } else {
          resolve({
            success: false,
            statusCode: res.statusCode,
            error: (res.data && res.data.error) || '请求失败，请稍后重试'
          });
        }
      },
      fail(err) {
        console.warn('API request fail:', err);
        resolve({
          success: false,
          error: '网络连接失败，请检查网络或服务器状态'
        });
      }
    });
  });
}

// 1. 用户注册
async function register(username, password) {
  const res = await request('/api/register', {
    method: 'POST',
    data: { username, password }
  });
  if (res.success && res.data && res.data.token) {
    setToken(res.data.token);
    setUser(res.data.user);
  }
  return res;
}

// 2. 用户登录
async function login(username, password) {
  const res = await request('/api/login', {
    method: 'POST',
    data: { username, password }
  });
  if (res.success && res.data && res.data.token) {
    setToken(res.data.token);
    setUser(res.data.user);
  }
  return res;
}

// 2.5 微信一键快捷登录
async function wechatLogin(code) {
  const res = await request('/api/wechat/login', {
    method: 'POST',
    data: { code }
  });
  if (res.success && res.data && res.data.token) {
    setToken(res.data.token);
    setUser(res.data.user);
  }
  return res;
}

// 3. 用户退出
async function logout() {
  await request('/api/logout', { method: 'POST' });
  setToken(null);
  setUser(null);
  return { success: true };
}

// 4. 获取当前用户
async function getMe() {
  const res = await request('/api/me');
  if (res.success && res.data && res.data.user) {
    setUser(res.data.user);
  }
  return res;
}

// 5. 获取账号列表
async function getAccounts() {
  return await request('/api/accounts');
}

// 6. 添加账号
async function addAccount(accountData) {
  return await request('/api/accounts', {
    method: 'POST',
    data: accountData
  });
}

// 7. 删除账号
async function deleteAccount(accountId) {
  return await request(`/api/accounts/${accountId}`, {
    method: 'DELETE'
  });
}

module.exports = {
  DEFAULT_BASE_URL,
  getBaseUrl,
  setBaseUrl,
  getToken,
  setToken,
  getUser,
  setUser,
  register,
  login,
  wechatLogin,
  logout,
  getMe,
  getAccounts,
  addAccount,
  deleteAccount
};
