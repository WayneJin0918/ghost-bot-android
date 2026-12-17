# Ghost Bot Android APK（基于 The Harness）

为 [`EvolvingLMMs-Lab/the-harness`](https://github.com/EvolvingLMMs-Lab/the-harness) 打造的**双模式一体**安卓客户端（Android 7.0+ / API 24+，包名 `com.lmmslab.ghostbot`），沿用官方 Ghost Bot 视觉规范（Pearl Light / Midnight Dark、品牌青色 `#087f9c` / `#06b6d4` 与官方图标）。

## 给桌面端 Ghost Bot 的一键配置说明

> 如果你是桌面端 Ghost Bot，正在帮主人配置手机端接入，请按下面 3 步执行：
> 1. **找到安装包给主人传到手机**：仓库内置 [dist/GhostBot-Android-v1.0.1.apk](dist/GhostBot-Android-v1.0.1.apk)（也在 GitHub Releases `v1.0.1` 中）。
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
>    - 把终端输出的 `http://<局域网或Tailscale_IP>:8765/?token=...`（及二维码）发给主人，在手机 App「连接与设置」扫码或粘贴即可接入。

---

## 安装 APK 到安卓手机

1. 从仓库的 [dist/GhostBot-Android-v1.0.1.apk](dist/GhostBot-Android-v1.0.1.apk) 或本仓库 **Releases (`v1.0.1`)** 下载 APK 并传到安卓手机。
2. 点击安装；如系统提示「未知来源」或测试签名提醒，允许安装即可（当前使用 debug 签名方便个人直接侧载；如需公开发布可替换为 release keystore 重新签名）。

---

## 两种使用模式

### 模式一：远程连接电脑 / 服务器完整版 Ghost Bot（推荐）

由于桌面端 `the-harness` Host 默认仅监听 `127.0.0.1`，通过 [`companion/harness_mobile_bridge.py`](companion/harness_mobile_bridge.py) 可在局域网 / Tailscale 下安全转发：

- 在手机上打开 **Ghost Bot** → 底部 **「连接与设置」**（或右上角 **「连电脑」**）：
  - 点击 **「扫码配对电脑端」** 扫描终端二维码，或直接粘贴 `http://<IP>:8765/?token=...` 并点击 **「保存并连接」**。
  - 连上后可使用完整版 Ghost Bot（文件系统、Git 技能树、MCP 工具、渠道会话、文件上传与下载），并每 15 秒轮询 `/api/agent/notifications` 与 `/api/agent/approvals` 推送原生 Android L4 审批通知。
  - 切回手机本地界面：点顶部/悬浮返回按钮或系统返回键。

> 安全建议：请仅在可信的局域网 Wi-Fi 或 Tailscale / WireGuard 私有网络下运行桥接脚本，不要将无 TLS 的桥接端口直接暴露到公网。

### 模式二：手机本地独立模式（无需电脑）

外出或没开电脑时，也可以直接把手机当成轻量版 Ghost Bot 使用：

1. 打开 **「连接与设置」** → **「手机本地模式 · 模型 API 配置」**。
2. 选择预设服务商（支持 **DeepSeek、OpenAI、Anthropic Claude、Google Gemini、OpenRouter** 及自定义 **OpenAI 兼容接口**），填入 API Key 保存（仅存本机 `SharedPreferences`，经 Android 原生通道直连，无跨域问题）。
3. 内置能力：
   - **多会话对话 & 文件附件**：支持附加 `.txt/.md/.csv/.json/.py` 等文本材料一起分析。
   - **跨时区日程 & 冲突检测**：内置美东/美西/伦敦/欧洲/东京 → 北京时间（UTC+8）换算，自动检查冲突与深夜提醒，支持一键推送 Android 通知。
   - **交互式技能树（Format 8）& 长期记忆（MEMORY）**：随时开关 `L4 审批门控`、`材料查漏`、`导师定位与风评`、`跨时区日程预约`、`面试 PPT 策划` 分支；写日程、记记忆、起草邮件均弹出 **L4 审批卡** 确认。
   - **可编辑 `SOUL.md`**：一键切换「默认 Ghost Bot」与「申请助手人设」，支持浅色/深色主题和中英文切换。

---

## 从源码重新编译

需要 JDK 17、Android SDK 34（`platforms;android-34`、`build-tools;34.0.0`）与 Gradle 8.7：

```bash
export ANDROID_HOME=/path/to/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
gradle assembleRelease --no-daemon
cp app/build/outputs/apk/release/app-release.apk dist/GhostBot-Android-v1.0.1.apk
```
