/**
 * Cosmo 2FA - 首页逻辑处理
 */

const totp = require('../../utils/totp.js');
const api = require('../../utils/api.js');

const app = getApp();

Page({
  data: {
    theme: 'dark',
    accounts: [],
    filteredAccounts: [],
    searchQuery: '',
    user: null,
    currentHost: api.getBaseUrl(),
    timerId: null
  },

  onLoad() {
    // 开启微信分享到好友与朋友圈
    wx.showShareMenu({
      withShareTicket: true,
      menus: ['shareAppMessage', 'shareTimeline']
    });
    this.loadCachedAccounts();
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
    this.setData({
      theme,
      user: api.getUser(),
      currentHost: api.getBaseUrl()
    });

    // 重新载入本地缓存与启动倒计时心跳
    this.loadCachedAccounts();
    this.startTicker();

    // 若已登录，尝试静默云同步拉取最新账号
    if (api.getToken()) {
      this.syncAccountsFromServer();
    }
  },

  // 切换白天/夜间主题模式
  onToggleTheme() {
    const nextTheme = this.data.theme === 'light' ? 'dark' : 'light';
    app.setTheme(nextTheme);
    this.setData({ theme: nextTheme });
    app.hapticFeedback('medium');
    wx.showToast({
      title: nextTheme === 'light' ? '已切换至白天浅色模式' : '已切换至夜间深色模式',
      icon: 'none',
      duration: 1500
    });
  },

  onHide() {
    this.stopTicker();
  },

  onUnload() {
    this.stopTicker();
  },

  // 下拉刷新同步
  async onPullDownRefresh() {
    if (api.getToken()) {
      await this.syncAccountsFromServer();
    } else {
      this.loadCachedAccounts();
    }
    wx.stopPullDownRefresh();
  },

  // 1. 读取本地离线账号缓存
  loadCachedAccounts() {
    try {
      const cached = wx.getStorageSync('accounts') || [];
      this.setData({ accounts: cached });
      this.refreshCalculatedCodes();
    } catch (e) {
      console.error('Failed to load accounts from storage:', e);
    }
  },

  // 2. 从服务端同步账号列表
  async syncAccountsFromServer() {
    try {
      const res = await api.getAccounts();
      if (res.success && res.data && Array.isArray(res.data.accounts)) {
        const serverAccounts = res.data.accounts;
        this.setData({ accounts: serverAccounts });
        wx.setStorageSync('accounts', serverAccounts);
        this.refreshCalculatedCodes();
      }
    } catch (err) {
      console.warn('Sync accounts error:', err);
    }
  },

  // 3. 实时倒计时与验证码心跳引擎
  startTicker() {
    this.stopTicker();
    this.refreshCalculatedCodes();
    this.timerId = setInterval(() => {
      this.refreshCalculatedCodes();
    }, 1000);
  },

  stopTicker() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  },

  // 4. 动态计算所有账号的当前码、下周期码与剩余秒数（按周期缓存 HMAC 结果，避免每秒重复加密运算）
  refreshCalculatedCodes() {
    const { accounts, searchQuery } = this.data;
    if (!accounts || accounts.length === 0) {
      if (this.data.filteredAccounts.length > 0) {
        this.setData({ filteredAccounts: [] });
      }
      return;
    }

    if (!this._totpCache) this._totpCache = Object.create(null);

    const now = Date.now();
    const epoch = Math.floor(now / 1000);
    const query = (searchQuery || '').trim().toLowerCase();

    const calculated = accounts.map((acc, index) => {
      const period = parseInt(acc.period || 30, 10);
      const digits = parseInt(acc.digits || 6, 10);
      const secret = acc.secret || '';
      const counter = Math.floor(epoch / period);
      const cacheKey = `${secret}|${period}|${digits}|${counter}`;

      let cached = this._totpCache[cacheKey];
      if (!cached) {
        let displayCode = '------';
        let formattedCode = '--- ---';
        let nextCode = '';
        let formattedNextCode = '';

        try {
          if (secret) {
            const rawCode = totp.calculateTOTP(secret, { period, digits, timestamp: now });
            displayCode = rawCode;
            if (digits === 6) {
              formattedCode = `${rawCode.slice(0, 3)} ${rawCode.slice(3)}`;
            } else if (digits === 8) {
              formattedCode = `${rawCode.slice(0, 4)} ${rawCode.slice(4)}`;
            } else {
              formattedCode = rawCode;
            }

            const rawNext = totp.calculateTOTP(secret, { period, digits, timestamp: now + period * 1000 });
            nextCode = rawNext;
            if (digits === 6) {
              formattedNextCode = `${rawNext.slice(0, 3)} ${rawNext.slice(3)}`;
            } else if (digits === 8) {
              formattedNextCode = `${rawNext.slice(0, 4)} ${rawNext.slice(4)}`;
            } else {
              formattedNextCode = rawNext;
            }
          }
        } catch (err) {
          console.warn('TOTP calc error for account:', acc.name, err);
          displayCode = 'ERROR';
          formattedCode = '密钥错误';
        }

        // 控制缓存体积，防止长驻内存膨胀
        const keys = Object.keys(this._totpCache);
        if (keys.length > 200) {
          this._totpCache = Object.create(null);
        }
        cached = { displayCode, formattedCode, nextCode, formattedNextCode };
        this._totpCache[cacheKey] = cached;
      }

      const { remaining, percentage } = totp.getRemainingSeconds(period, now);
      const initial = (acc.issuer || acc.name || '2')[0].toUpperCase();

      return {
        ...acc,
        id: acc.id || `acc_${index}_${acc.name}`,
        initial,
        displayCode: cached.displayCode,
        formattedCode: cached.formattedCode,
        nextCode: cached.nextCode,
        formattedNextCode: cached.formattedNextCode,
        remaining,
        percentage: Math.max(0, Math.min(100, percentage))
      };
    });

    const filtered = query
      ? calculated.filter(a => 
          (a.name && a.name.toLowerCase().includes(query)) ||
          (a.issuer && a.issuer.toLowerCase().includes(query))
        )
      : calculated;

    this.setData({ filteredAccounts: filtered });
  },

  // 5. 单击复制验证码 + 触感震动反馈
  onCopyCode(e) {
    const code = e.currentTarget.dataset.code;
    const name = e.currentTarget.dataset.name || '验证码';
    if (!code || code === '------' || code === 'ERROR') return;

    // 触感反馈
    if (app && app.hapticFeedback) {
      app.hapticFeedback('medium');
    }

    wx.setClipboardData({
      data: code,
      showToast: false,
      success() {
        wx.showToast({
          title: `已复制 ${name} 验证码`,
          icon: 'none',
          duration: 1800
        });
      }
    });
  },

  // 6. 相机原生扫码录入 (支持二维码识别与即时解析)
  onScanCode() {
    if (app && app.hapticFeedback) {
      app.hapticFeedback('light');
    }

    wx.scanCode({
      onlyFromCamera: false,
      scanType: ['qrCode'],
      success: async (res) => {
        const rawContent = res.result;
        const parsed = totp.parseOtpAuthUri(rawContent);

        if (!parsed || !parsed.secret) {
          wx.showModal({
            title: '解析失败',
            content: '未能识别有效的 2FA / TOTP 二维码格式',
            showCancel: false,
            confirmColor: '#3b82f6'
          });
          return;
        }

        // 保存账号
        await this.handleSaveNewAccount(parsed);
      },
      fail(err) {
        if (err.errMsg && !err.errMsg.includes('cancel')) {
          wx.showToast({
            title: '扫码未成功',
            icon: 'none'
          });
        }
      }
    });
  },

  // 7. 保存新账号 (本地 + 远程云同步)
  async handleSaveNewAccount(accountData) {
    wx.showLoading({ title: '正在添加...', mask: true });

    let newAccount = {
      id: `acc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      name: accountData.name || '2FA 账号',
      issuer: accountData.issuer || '',
      secret: accountData.secret,
      period: accountData.period || 30,
      digits: accountData.digits || 6,
      algorithm: accountData.algorithm || 'SHA1',
      createdAt: new Date().toISOString()
    };

    // 如果在线，先推送到云端服务
    if (api.getToken()) {
      const res = await api.addAccount(newAccount);
      if (res.success && res.data && res.data.account) {
        newAccount = res.data.account;
      }
    }

    // 本地持久化缓存
    const currentAccounts = wx.getStorageSync('accounts') || [];
    currentAccounts.unshift(newAccount);
    wx.setStorageSync('accounts', currentAccounts);

    this.setData({ accounts: currentAccounts });
    this.refreshCalculatedCodes();

    wx.hideLoading();

    if (app && app.hapticFeedback) {
      app.hapticFeedback('heavy');
    }

    wx.showToast({
      title: `已添加 ${newAccount.issuer || newAccount.name}`,
      icon: 'success',
      duration: 2000
    });
  },

  // 8. 更多操作 (长按或点击三点图标)
  onOpenActionSheet(e) {
    const { id, name, secret } = e.currentTarget.dataset;
    if (app && app.hapticFeedback) {
      app.hapticFeedback('light');
    }

    wx.showActionSheet({
      itemList: ['复制密钥 Secret', '删除该账号'],
      itemColor: '#000000',
      success: async (res) => {
        if (res.tapIndex === 0) {
          // 复制密钥
          wx.setClipboardData({
            data: secret,
            showToast: false,
            success() {
              wx.showToast({ title: '密钥已复制', icon: 'success' });
            }
          });
        } else if (res.tapIndex === 1) {
          // 删除账号确认
          wx.showModal({
            title: '确认删除',
            content: `确定要删除账号 "${name}" 吗？此操作不可逆。`,
            confirmColor: '#ef4444',
            success: async (mRes) => {
              if (mRes.confirm) {
                await this.deleteAccount(id);
              }
            }
          });
        }
      }
    });
  },

  // 9. 删除账号逻辑
  async deleteAccount(id) {
    wx.showLoading({ title: '正在删除...', mask: true });

    if (api.getToken()) {
      await api.deleteAccount(id);
    }

    const currentAccounts = wx.getStorageSync('accounts') || [];
    const updated = currentAccounts.filter(acc => (acc.id || acc._id) !== id);
    wx.setStorageSync('accounts', updated);

    this.setData({ accounts: updated });
    this.refreshCalculatedCodes();

    wx.hideLoading();
    wx.showToast({ title: '已删除', icon: 'success' });
  },

  // 10. 搜索过滤处理
  onSearchInput(e) {
    this.setData({ searchQuery: e.detail.value }, () => {
      this.refreshCalculatedCodes();
    });
  },

  onClearSearch() {
    this.setData({ searchQuery: '' }, () => {
      this.refreshCalculatedCodes();
    });
  },

  // 导航
  onNavigateAdd() {
    wx.navigateTo({ url: '/pages/add/add' });
  },

  onTapUserChip() {
    wx.navigateTo({ url: '/pages/login/login' });
  }
});
