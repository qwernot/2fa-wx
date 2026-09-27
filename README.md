# Cosmo 2FA - 微信小程序端 (WeChat Mini Program)

<p align="center">
  <img src="images/logo-circle.png" width="96" height="96" alt="Cosmo 2FA Logo" />
</p>

<p align="center">
  <strong>苹果液态毛玻璃（Apple Liquid Glass）视觉风格的极简双因子验证 (2FA / TOTP) 微信小程序</strong><br>
  支持白天浅色与夜间暗黑双主题切换 · 纯端侧毫秒级离线计算 · 微信一键免密登录 · 多端云同步
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-v1.0.8-blue.svg" alt="Version" />
  <img src="https://img.shields.io/badge/WeChat-MiniProgram-07c160.svg?logo=wechat&logoColor=white" alt="WeChat" />
  <img src="https://img.shields.io/badge/Style-Liquid%20Glass-8b5cf6.svg" alt="Style" />
  <img src="https://img.shields.io/badge/License-MIT-green.svg" alt="License" />
</p>

---

## 🌟 核心特性

1. **🎨 Apple Liquid Glass 极致视觉交互**：
   - 深度借鉴 visionOS / iOS 18 层次毛玻璃与流光弥散设计；
   - **双主题自由切换**：支持 ☀️ **白天浅色模式**（清爽晨曦透白）与 🌙 **夜间暗黑模式**（深邃太空黑），原生导航栏与胶囊按钮实时自适应；
   - **Taptic 物理级触感**：轻触复制、扫码录入均带有微震动反馈。

2. **⚡ 纯 JS 离线 RFC 6238 TOTP 引擎**：
   - 自主研发的轻量 Base32 解码与 HMAC-SHA1 算法模块，算法输出与 Node.js 原生底层 `crypto` 100% 一致；
   - **无任何第三方臃肿依赖**，即便在飞行模式或地下车库等完全无网环境下，仍可精准离线计算 6 位/8 位动态令牌。

3. **📷 原生硬件级扫码识别**：
   - 调用系统原生摄像头，毫秒级快速识别并智能解析 `otpauth://totp/...` 协议；
   - 完美兼容 GitHub、Google、微软、GitLab、币安、AWS、Cloudflare 等主流平台的 2FA 绑定二维码。

4. **🔄 微信一键免密快捷登录与多端云同步**：
   - 支持微信原生 `wx.login` 免输密码直接登录，自动关联账户；
   - 密钥安全绑定云端，支持与 Web 端（[qwernot/2fa](https://github.com/qwernot/2fa)）及自建 Docker 实例实现双向无感同步。

5. **🛠️ 完善的 Linux CLI 自动化发布工具链**：
   - 内置基于 `miniprogram-ci` 的自动化构建与发布脚本，无需打开任何图形界面，在服务器或 CI/CD 环境中一键生成真机预览码并直接上传微信公众平台！

---

## 📱 界面与真机预览

可使用微信扫描下方最新版体验二维码（或通过项目自带 CLI 动态生成）：

<p align="center">
  <img src="assets/preview-qrcode.png" width="220" alt="Cosmo 2FA 体验版二维码" />
</p>

---

## 🚀 快速上手与开发者指南

### 方式一：使用微信开发者工具导入运行

1. 下载并安装官方 **[微信开发者工具 (WeChat DevTools)](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)**；
2. 打开微信开发者工具，选择 **小程序** -> **导入项目**；
3. **目录**：选择克隆下来的本项目根目录；
4. **AppID**：填入您在微信公众平台申请的小程序 AppID（或选择测试号）；
5. 导入成功后，即可在模拟器中即时查看白天/夜间双模式与离线计算功能。

#### 💡 服务器合法域名配置（真机预览与上线）
1. 登录 [微信公众平台 (mp.weixin.qq.com)](https://mp.weixin.qq.com)；
2. 进入 **开发管理** -> **开发设置** -> **服务器域名**；
3. 在 `request 合法域名` 中添加后端地址（默认服务为）：
   ```text
   https://2fa.9999919.xyz
   ```
4. **本地免配置调试技巧**：在开发者工具右上角 **详情** -> **本地设置** 中，勾选 **“不校验合法域名、web-view (业务域名)、TLS 版本以及 HTTPS 证书”** 即可直接调试。

---

### 方式二：Linux / macOS 命令行自动化 CI 上传与预览

本项目内置完善的 `miniprogram-ci` 脚本，可实现全自动真机预览与审核版本上传：

1. **安装依赖**：
   ```bash
   npm install --save-dev miniprogram-ci
   ```
2. **放置代码上传密钥**：
   - 登录微信公众平台 -> 开发设置 -> 下载「小程序代码上传密钥」；
   - 将下载得到的 `private.<appid>.key` 直接存放在项目根目录中（已在 `.gitignore` 中严格忽略，不会上传到 Git）。
3. **生成真机预览二维码**：
   ```bash
   npm run preview
   # 二维码图片将自动保存在 assets/preview-qrcode.png，可在终端或网页中扫码预览
   ```
4. **编译并上传提审版本**：
   ```bash
   npm run upload -- 1.0.8 "发布说明"
   # 上传成功后可在微信公众平台后台直接一键提交审核
   ```

---

## 📁 目录结构

```text
2fa-wx/
├── app.js                  # 小程序全局逻辑、主题状态管理与触感反馈
├── app.json                # 页面路由、窗口外观配置
├── app.wxss                # 全局 Apple Liquid Glass 毛玻璃设计变量系统
├── project.config.json     # 微信开发者工具工程配置文件
├── sitemap.json            # 微信搜索索引规则
├── package.json            # CI 依赖与 npm 脚本
├── images/                 # 高清矢量图标与品牌资产
│   ├── logo-circle.png
│   ├── logo.png
│   └── wechat.png          # 微信登录官方高清图标
├── pages/
│   ├── index/              # 首页：动态令牌列表、倒计时进度环、搜索与顶部主题切换
│   ├── add/                # 添加页：手动录入、智能格式净化、即时动态码计算预览
│   └── login/              # 登录与设置页：微信免密登录、双模式切换卡片、本地 JSON 备份
├── utils/
│   ├── api.js              # RESTful API 请求封装与多端云同步
│   └── totp.js             # 纯 JS 离线 HMAC-SHA1 / Base32 TOTP 计算引擎
├── scripts/
│   └── mp-ci.js            # miniprogram-ci 命令行构建、预览与上传工具
└── assets/                 # 预览资源与文档配图
```

---

## 🛡️ 小程序提审与合规建议

1. **服务类目**：建议选择 `工具 > 效率` 或 `工具 > 办公`（个人主体免特种资质，审核最快）；
2. **用户隐私保护指引**：
   - **摄像头**：声明用于“扫描 2FA 绑定二维码添加动态令牌”；
   - **剪切板**：声明用于“快速复制 6 位动态验证码”；
3. **审核员测试账号**：
   - 支持免登录直接体验端侧计算（提供密钥如 `JBSWY3DPEHPK3PXP` 即可生成）；
   - 也支持使用用户名 `test`、密码 `test` 或微信一键登录体验云端同步。

---

## 🔗 相关链接

- **Web 网页版与服务端主仓库**：[qwernot/2fa](https://github.com/qwernot/2fa)
- **在线 Demo 站点**：[https://2fa.9999919.xyz](https://2fa.9999919.xyz)

---

## 📄 License

[MIT License](LICENSE) © 2026 qwernot
