# Ploom AURA Web Controller (Unofficial · Personal Study Project)

> **⚠️ IMPORTANT DISCLAIMER / 重要免责声明**
>
> **中文**：本项目为**非官方、非商业、个人学习与技术交流项目**，与 **Japan Tobacco Inc. (JT / JTI)** 或 **Ploom** 没有任何关联、合作、背书或授权关系。所有代码按“现状（AS IS）”提供，不附带任何明示或暗示的担保。使用本工具连接设备或修改加热曲线可能影响设备行为、缩短硬件寿命或导致原厂保修失效，一切风险由使用者自行承担。
>
> **English**: This is an **unofficial, non-commercial, personal educational project**. It is **NOT affiliated with, endorsed by, sponsored by, or connected with** Japan Tobacco Inc. (JT / JTI) or Ploom. All software is provided **"AS IS"** without warranty of any kind. Users assume all risk associated with connecting hardware or writing custom heating profiles, which may void manufacturer warranties.

---

一个遵循 **Apple Human Interface Guidelines (HIG)** 设计的轻量级纯静态 **Web Bluetooth** 网页演示应用，支持在 **iPhone (Bluefy)** 和 **macOS / Android (Chrome / Edge)** 上本地运行。

## 功能特性
- **Apple 风格视觉与交互**：原生系统分组画布、毛玻璃导航栏与底部 Tab Bar、浅色/深色自动适配、弹簧过渡动效。
- **首次打开动画教学**：3 步可视化蓝牙配对引导（慢闪蓝灯 → 选择设备 → 连接成功）。
- **高清多态与物理过渡动画**：合盖/开盖滑盖擦除过渡、烟弹按真实比例插入及波纹特效、机身右移配合左侧圆形加热进度环、合盖后再接入充电器动画。
- **核心功能一屏直控**：电量圆环集成于主卡片、震动找机、单行 5 选项加热模式（均衡 / 柔和 / 浓烈 / 省电 / 自定义曲线）、近 7 天使用统计。
- **中 / 英 / 日三语切换**：右上角与「设置」页均可实时切换 **中文 / English / 日本語**。
- **独立外观设置**：6 种机身外观配色收纳于「设置」页，保持首页干净聚焦。
- **零服务器、纯本地运行**：无后端、无账号、无追踪、无数据上传，使用统计仅保存在本地 `localStorage`。

## 使用方式
- **iPhone / iPad**：使用 **Bluefy** 浏览器打开 `https://fcmhsk.github.io/my-ploom-web/`
- **Mac / Windows / Android**：使用 **Chrome** 或 **Edge** 打开同一网址。

---

## 完整免责声明与合规说明 / Legal Notice & Disclaimer

1. **非官方与无关联声明 (Non-Affiliation)**
   本仓库及对应网页并非 JT / JTI 官方产品，作者与上述公司无任何雇佣、代理、授权或商业合作关系。
2. **商标与命名权 (Trademarks)**
   “Ploom”“Ploom AURA”及相关产品名称、标识、外观设计均归 **Japan Tobacco Inc. (JT) / JT International SA (JTI)** 所有。本文及界面中提及上述名称仅用于兼容性说明（指示性合理使用）。
3. **无担保与风险自负 (No Warranty & Limitation of Liability)**
   本软件依据 [MIT License](./LICENSE) **按“现状”提供**，不保证其准确性、稳定性、安全性或适用性。作者及贡献者不对任何因使用本工具导致的设备损坏、电池衰减、数据丢失、人身伤害、保修失效或间接损失承担责任。
4. **隐私与纯本地运行 (Privacy & Local-Only)**
   本网页为纯静态前端代码，无任何后端服务器、数据库或分析脚本。蓝牙通信直接发生在浏览器与用户自有设备之间；所有偏好设置与统计数据仅存储在用户本地浏览器的 `localStorage` 中。
5. **非烟草销售 / 推广声明与年龄提示 (Compliance & Age Notice)**
   本项目不包含、不销售、不宣传任何烟草制品，亦不鼓励或引导吸烟行为。相关硬件控制功能仅面向符合当地法律法规的**法定成年用户**且仅限操作**用户本人合法拥有的设备**。
6. **开源协议参考与致谢 (Attributions)**
   蓝牙帧结构、命令码及标定算法参考并致谢开源项目：
   - [ploom-rs](https://github.com/buttovvskiii/ploom-rs)（MIT OR Apache-2.0）
   - [myploom-lite](https://github.com/Va1kyrie666/myploom-lite)（公开协议文档）
   详见 [NOTICE.md](./NOTICE.md)。
7. **侵权与下架联系 (Takedown / Contact)**
   如任何权利人认为本仓库中的文字、命名或视觉素材侵犯了其合法权益，请通过本仓库的 **GitHub Issues** 联系，作者将在核实后第一时间修改或移除相关内容。

---

## License
Released under the [MIT License](./LICENSE).
