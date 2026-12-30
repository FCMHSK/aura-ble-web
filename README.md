# Ploom AURA Web Controller (Apple HIG Edition)

一个严格遵循 **Apple Human Interface Guidelines (HIG)** 设计的轻量级纯静态 **Web Bluetooth** 网页应用，支持在 **iPhone (Bluefy)** 和 **macOS / Android (Chrome / Edge)** 上直接通过蓝牙控制 Ploom AURA 设备。

## 特性
- **Apple 风格视觉与交互**：原生系统分组画布、毛玻璃导航栏与底部 Tab Bar、浅色/深色自动适配、弹簧过渡动效。
- **首次打开动画教学**：3 步可视化蓝牙配对动画引导（慢闪蓝灯 → 选择设备 → 连接成功）。
- **实时物理状态与特效**：支持合盖、开盖滑盖动画、插入烟弹粒子/波纹特效、预热与恒温加热热浪动画及充电状态。
- **一屏直控核心功能**：电量圆环、盒盖/烟弹状态、震动找机、4 种加热模式（均衡 / 柔和 / 浓烈 / 省电）+ 自定义曲线、近 7 天使用统计。
- **独立外观设置**：机身颜色切换收纳于「设置」页，保持首页干净聚焦。
- **零服务器、纯本地运行**：无后端、无账号、无数据上传，使用统计保存在本地 `localStorage`。

## 使用方式
- **iPhone / iPad**：使用 App Store 中的 **Bluefy** 浏览器打开部署后的 HTTPS 页面。
- **Mac / Windows / Android**：使用 **Chrome** 或 **Edge** 打开。

## 协议参考
蓝牙帧结构与加热曲线编码参考开源项目 [ploom-rs](https://github.com/buttovvskiii/ploom-rs)（MIT / Apache-2.0）及 [myploom-lite](https://github.com/Va1kyrie666/myploom-lite) 公开协议文档。本项目为非官方个人学习项目。
