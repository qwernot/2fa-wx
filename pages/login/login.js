/**
 * Cosmo 2FA - 登录与设置页面逻辑
 */

const api = require('../../utils/api.js');

const app = getApp();

Page({
  data: {
    theme: 'dark',
    user: null,
    userInitial: 'U',
    activeTab: 'login',
    username: '',
    password: '',
    showPassword: false,
    isFocusedUser: false,
    isFocusedPass: false,
    isFocusedHost: false,
    customHost: api.getBaseUrl(),
    localAccountsCount: 0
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
    this.refreshState();
  },

  refreshState() {
    const user = api.getUser();
    const accounts = wx.getStorageSync('accounts') || [];
    const theme = app.getTheme();
    app.applyTheme(theme);
    this.setData({
      user,
      userInitial: user && user.username ? user.username[0].toUpperCase() : 'U',
      customHost: api.getBaseUrl(),
      localAccountsCount: accounts.length,
      theme
    });
  },

  onSelectTheme(e) {
    const theme = e.currentTarget.dataset.theme;
    if (!theme || theme === this.data.theme) return;
    app.setTheme(theme);
    this.setData({ theme });
    if (app && app.hapticFeedback) {
      app.hapticFeedback('medium');
    }
    wx.showToast({
      title: theme === 'light' ? '已切换至白天浅色模式' : '已切换至夜间深色模式',
      icon: 'none',
      duration: 1500
    });
  },

  switchTab(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
  },

  onUsernameInput(e) {
    this.setData({ username: e.detail.value });
  },

  onPasswordInput(e) {
    this.setData({ password: e.detail.value });
  },

  togglePasswordVisibility() {
    this.setData({ showPassword: !this.data.showPassword });
  },

  onClearUsername() {
    this.setData({ username: '' });
  },

  onClearPassword() {
    this.setData({ password: '' });
  },

  onClearHost() {
    this.setData({ customHost: '' });
  },

  onFocusUser() {
    this.setData({ isFocusedUser: true });
  },
  onBlurUser() {
    this.setData({ isFocusedUser: false });
  },

  onFocusPass() {
    this.setData({ isFocusedPass: true });
  },
  onBlurPass() {
    this.setData({ isFocusedPass: false });
  },

  onFocusHost() {
    this.setData({ isFocusedHost: true });
  },
  onBlurHost() {
    this.setData({ isFocusedHost: false });
  },

  // 0. 微信一键免密快捷登录
  onWechatQuickLogin() {
    if (app && app.hapticFeedback) {
      app.hapticFeedback('medium');
    }

    wx.showLoading({ title: '正在微信授权...', mask: true });

    wx.login({
      success: async (loginRes) => {
        if (!loginRes.code) {
          wx.hideLoading();
          return wx.showToast({ title: '微信登录未成功', icon: 'none' });
        }

        try {
          const res = await api.wechatLogin(loginRes.code);
          wx.hideLoading();

          if (res.success) {
            if (app && app.hapticFeedback) {
              app.hapticFeedback('heavy');
            }
            wx.showToast({ title: '微信一键登录成功', icon: 'success' });
            
            // 登录成功后立即双向同步云端账号
            await this.onSyncCloudAccounts();
            this.refreshState();
          } else {
            let errTip = res.error || '微信登录失败，请稍后重试';
            if (errTip.includes('请先登录') || res.statusCode === 401) {
              errTip = '云端服务暂未同步更新微信免密接口。请更新部署 Cloudflare Worker（worker.js），或使用下方账号密码登录。';
            }
            wx.showModal({
              title: '登录提示',
              content: errTip,
              showCancel: false,
              confirmColor: '#07c160'
            });
          }
        } catch (err) {
          wx.hideLoading();
          wx.showToast({ title: '网络连接异常，请重试', icon: 'none' });
        }
      },
      fail: (err) => {
        wx.hideLoading();
        wx.showToast({ title: '未能获取微信登录凭证', icon: 'none' });
      }
    });
  },

  // 1. 登录 / 注册提交
  async onAuthSubmit() {
    const { activeTab, username, password } = this.data;
    const cleanUser = (username || '').trim();
    const cleanPass = (password || '').trim();

    if (!cleanUser || cleanUser.length < 3) {
      return wx.showToast({ title: '用户名至少需 3 个字符', icon: 'none' });
    }
    if (!cleanPass || cleanPass.length < 4) {
      return wx.showToast({ title: '密码长度至少需 4 位', icon: 'none' });
    }

    wx.showLoading({
      title: activeTab === 'login' ? '正在登录...' : '正在注册...',
      mask: true
    });

    let res;
    if (activeTab === 'login') {
      res = await api.login(cleanUser, cleanPass);
    } else {
      res = await api.register(cleanUser, cleanPass);
    }

    wx.hideLoading();

    if (res.success) {
      if (app && app.hapticFeedback) {
        app.hapticFeedback('medium');
      }

      wx.showToast({
        title: activeTab === 'login' ? '登录成功' : '注册成功并已登录',
        icon: 'success'
      });

      // 登录成功后立即双向同步云端账号
      await this.onSyncCloudAccounts();

      this.setData({
        username: '',
        password: ''
      });
      this.refreshState();
    } else {
      wx.showModal({
        title: '认证失败',
        content: res.error || '请求失败，请检查密码或服务连接',
        showCancel: false,
        confirmColor: '#3b82f6'
      });
    }
  },

  // 2. 双向云同步账号
  async onSyncCloudAccounts() {
    wx.showLoading({ title: '同步账号中...', mask: true });

    try {
      const res = await api.getAccounts();
      if (res.success && res.data && Array.isArray(res.data.accounts)) {
        const cloudAccounts = res.data.accounts;
        const localAccounts = wx.getStorageSync('accounts') || [];

        // 合并策略：以云端为基准，若本地有尚未上传的离线账号，自动批量补充到云端
        const cloudSecretSet = new Set(cloudAccounts.map(a => a.secret));
        const unsynced = localAccounts.filter(a => a.secret && !cloudSecretSet.has(a.secret));

        if (unsynced.length > 0) {
          // 上传本地未同步账号
          for (const item of unsynced) {
            await api.addAccount({
              name: item.name,
              issuer: item.issuer,
              secret: item.secret,
              digits: item.digits || 6,
              period: item.period || 30,
              algorithm: item.algorithm || 'SHA1'
            });
          }
          // 重新拉取合并后的列表
          const refreshed = await api.getAccounts();
          if (refreshed.success && refreshed.data) {
            wx.setStorageSync('accounts', refreshed.data.accounts);
          }
        } else {
          wx.setStorageSync('accounts', cloudAccounts);
        }

        wx.hideLoading();
        if (app && app.hapticFeedback) {
          app.hapticFeedback('light');
        }
        wx.showToast({ title: '云端同步完毕', icon: 'success' });
        this.refreshState();
      } else {
        wx.hideLoading();
        wx.showToast({ title: res.error || '同步失败', icon: 'none' });
      }
    } catch (err) {
      wx.hideLoading();
      wx.showToast({ title: '同步出错', icon: 'none' });
    }
  },

  // 3. 退出登录
  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出登录后本地已缓存的账号仍可继续离线使用。',
      confirmColor: '#ef4444',
      success: async (res) => {
        if (res.confirm) {
          await api.logout();
          this.refreshState();
          wx.showToast({ title: '已退出登录', icon: 'none' });
        }
      }
    });
  },

  // 4. 自定义服务器地址
  onCustomHostInput(e) {
    this.setData({ customHost: e.detail.value });
  },

  onSaveCustomHost() {
    const updated = api.setBaseUrl(this.data.customHost);
    this.setData({ customHost: updated });
    wx.showToast({ title: '服务节点已更新', icon: 'success' });
  },

  onResetCustomHost() {
    const updated = api.setBaseUrl(api.DEFAULT_BASE_URL);
    this.setData({ customHost: updated });
    wx.showToast({ title: '已恢复默认节点', icon: 'success' });
  },

  // 5. 导出本地 JSON 备份
  onExportJsonBackup() {
    const accounts = wx.getStorageSync('accounts') || [];
    if (accounts.length === 0) {
      return wx.showToast({ title: '本地暂无账号', icon: 'none' });
    }

    const jsonStr = JSON.stringify(accounts, null, 2);
    wx.setClipboardData({
      data: jsonStr,
      showToast: false,
      success() {
        wx.showModal({
          title: '备份导出成功',
          content: `已将全部 ${accounts.length} 个账号的 JSON 数据复制到剪贴板，请妥善保管。`,
          showCancel: false,
          confirmColor: '#3b82f6'
        });
      }
    });
  },

  // 6. 清空本地缓存
  onClearLocalData() {
    wx.showModal({
      title: '清空本地缓存',
      content: '确定要清空本地所有缓存的 2FA 账号吗？如未同步至云端，数据将无法恢复。',
      confirmColor: '#ef4444',
      success: (res) => {
        if (res.confirm) {
          wx.removeStorageSync('accounts');
          this.refreshState();
          wx.showToast({ title: '本地缓存已清空', icon: 'success' });
        }
      }
    });
  }
});
