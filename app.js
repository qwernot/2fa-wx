/**
 * Cosmo 2FA - 小程序生命周期与全局状态管理
 */

const api = require('./utils/api.js');

App({
  globalData: {
    user: null,
    token: '',
    baseUrl: api.getBaseUrl(),
    theme: 'dark' // 'dark' | 'light'
  },

  onLaunch() {
    console.log('Cosmo 2FA Mini Program Launched');
    
    // 初始化读取本地缓存的用户与认证信息
    const token = api.getToken();
    const user = api.getUser();
    this.globalData.token = token;
    this.globalData.user = user;

    // 初始化深色/浅色主题
    const theme = this.getTheme();
    this.globalData.theme = theme;
    this.applyTheme(theme);

    // 若本地存在 Token，后台异步刷新验证身份状态
    if (token) {
      api.getMe().then(res => {
        if (res.success && res.data && res.data.user) {
          this.globalData.user = res.data.user;
        } else if (res.statusCode === 401) {
          this.globalData.token = '';
          this.globalData.user = null;
        }
      });
    }
  },

  getTheme() {
    return wx.getStorageSync('theme') || 'dark';
  },

  setTheme(theme) {
    const validTheme = theme === 'light' ? 'light' : 'dark';
    wx.setStorageSync('theme', validTheme);
    this.globalData.theme = validTheme;
    this.applyTheme(validTheme);
    return validTheme;
  },

  applyTheme(theme) {
    const isLight = theme === 'light';
    wx.setNavigationBarColor({
      frontColor: isLight ? '#000000' : '#ffffff',
      backgroundColor: isLight ? '#eef2f8' : '#06080f',
      animation: { duration: 200, timingFunc: 'easeIn' }
    });
    if (wx.setBackgroundColor) {
      wx.setBackgroundColor({
        backgroundColor: isLight ? '#eef2f8' : '#06080f'
      });
    }
    if (wx.setBackgroundTextStyle) {
      wx.setBackgroundTextStyle({
        textStyle: isLight ? 'dark' : 'light'
      });
    }
  },

  // 快捷震动触感反馈 (仿 iOS Haptic Engine)
  hapticFeedback(type = 'light') {
    if (wx.vibrateShort) {
      wx.vibrateShort({ type: type });
    }
  }
});
