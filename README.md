# Ghost Bot Android APK（基于 The Harness）

为 [`EvolvingLMMs-Lab/the-harness`](https://github.com/EvolvingLMMs-Lab/the-harness) 打造的**双模式一体**安卓客户端（Android 7.0+ / API 24+，包名 `com.lmmslab.ghostbot`），全面对齐桌面端 `v0.93.0` 官方视觉、通用 Ghost Bot 默认人设与 **Format 8 标准行为树可视化引擎**。

## 给桌面端 Ghost Bot 的一键配置说明

> 如果你是桌面端 Ghost Bot，正在帮主人配置手机端接入，请按下面 3 步执行：
> 1. **找到安装包给主人传到手机**：仓库内置 [dist/GhostBot-Android-v1.2.0.apk](dist/GhostBot-Android-v1.2.0.apk)（也在 GitHub Releases `v1.2.0` 中）。
> 2. **确认本机 `the-harness` Host 正在运行**（若需要终端直接打印配对二维码，可选装 `pip install qrcode`）。
> 3. **启动局域网 / Tailscale 配对桥接**（零第三方依赖，仅用 Python 标准库）：
>    ```bash
>    python3 companion/harness_mobile_bridge.py
>    ```
>    - 脚本会自动从 `HARNESS_DATA` / `HARNESS_HOME` / `~/.local/share/the-harness/host.json` / `~/Library/Application Support/the-harness/host.json` / `~/AppData/Local/the-harness/host.json` 发现本地 Host 地址和 Session Token；若 Host 跑在自定义地址，可显式指定：
>      ```bash
>      python3 companion/harness_mobile_bridge.py --target http://127.0.0.1:<端口> --token <token> --port 8765
>      ```
>    - 若桌面端有系统防火墙，放行 TCP `8765`（仅限局域网/Tailscale）。
>    - 把终端输出的 `http://<局域网或Tailscale_IP>:8765/?token=...`（及二维码）发给主人，在手机 App「设置」扫码或粘贴即可接入。

---

## v1.2.0 核心特性（T3 Code 极简风格 + 桌面版 Format 8 行为树）

0. **参考 T3 Code 的极简工作区交互**
   - **Obsidian Dark / Editorial Paper Light 双主题**：极细 1px 描边、高对比黑白主按钮，彩色严格保留给实时状态信号（运行中/审批/行为树追踪）。
   - **T3 悬浮圆角输入框（Floating Composer）**：输入区内嵌 **快速切换模型** 弹窗、**L4 审批 / 自动模式** 开关、附件图标与斜杠快捷指令（`/new` `/tree` `/cal` `/theme` `/reset`）。
   - **无框编辑流对话 + 实时行为树追踪行**：每轮回复附带带语言头与一键复制的代码块、复制/重试栏，以及可点击的 `Format 8 · 命中节点 · +N ctx` 追踪芯片（点一下直接跳转行为树画布高亮该路径）；有待确认操作时自动在输入框上方浮现 **待审批跳转条**。
   - **T3 线程侧边栏 + 优先收件箱（Priority Inbox）**：支持按待审批线程筛选、实时搜索、相对时间与底部电脑端 Host 连接状态栏。

1. **桌面同款 Format 8 原子行为树可视化与管理**
   - 内置官方标准单根 **Format 8 行为树**（50 个规范节点：`root` → `safety` 安全门控 / `context_assembly` 上下文装配 / `dispatch` 事件调度 / `self_maintenance` 自主维护），支持**一键重置行为树**恢复默认。
   - 移植桌面端 **Constellation 原子几何画布**：组合圆节点（`Parallel ⇉`、`Selector ?`、`Sequence →`）与动作叶方圆节点（`inject`、`skill`、`wake`、`remind`、`stop`、`nothing`），支持单指平移、双指捏合缩放、原地折叠展开。
   - 支持 **4 种布局**（`◎ 中心辐射`、`↑ 向上生长`、`↓ 自上而下`、`→ 从左到右`）与 **`≡ 列表大纲`** 自由切换。
   - 内置 **Format 8 干跑模拟器（Simulate）**：选择事件/事实探针或直接在节点详情点击「模拟触发」，实时点亮执行路径、上下文注入与 `0-LLM` / `LLM` 判定结果。
   - 点击任意节点弹出底部详情面板，查看 `when` / `do` AST、启停软规则、添加自定义子节点（自定义 `inject` 节点会在手机本地对话中实时生效）、保护 L4 硬约束节点。
   - 配对电脑端后，还可在行为树顶部一键 **「同步电脑」** 直接在手机画布查看电脑端 `/api/agent/tree` 实时行为树。
2. **默认通用 Ghost Bot（精简纯净）**
   - 默认通用个人助手人设（不再内置特定场景模板），空日程、空记忆清爽开箱，支持自定义 `SOUL.md`、长期记忆与 L4 审批卡。
   - 精简日程（时区换算与新建改为按需折叠/弹窗）与设置页布局，底部导航统一为桌面同款线性 SVG 图标。
3. **双模式运行**
   - **远程完整模式**：扫码或输入桥接地址直连电脑/服务器完整版 `the-harness`，支持后台每 15 秒轮询 `/api/agent/notifications` 与 `/api/agent/approvals` 推送 Android 系统通知。
   - **手机本地独立模式**：支持 DeepSeek、OpenAI、Anthropic Claude、Google Gemini、OpenRouter 及自定义 OpenAI 兼容接口，Key 仅存本机，经 Android 原生 HTTP 通道直连。

---

## 安装 APK 到安卓手机

1. 从仓库 [dist/GhostBot-Android-v1.2.0.apk](dist/GhostBot-Android-v1.2.0.apk) 或 **Releases (`v1.2.0`)** 下载 APK。
2. 传到手机点击安装（已安装 `v1.0.x` 可直接覆盖升级，行为树会自动迁移到 Format 8）。

---

## 从源码重新编译

需要 JDK 17、Android SDK 34（`platforms;android-34`、`build-tools;34.0.0`）与 Gradle 8.7：

```bash
export ANDROID_HOME=/path/to/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
gradle assembleRelease --no-daemon
cp app/build/outputs/apk/release/app-release.apk dist/GhostBot-Android-v1.2.0.apk
```
