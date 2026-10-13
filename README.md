# Tinify Studio

使用 TinyPNG API 批量调整图片尺寸的本机桌面工具。Tauri 2 + Rust + 原生 HTML/CSS/JavaScript，无前端框架。源码支持 macOS、Windows、Linux 桌面构建；本次实际构建目标为 macOS Apple Silicon。

## 使用

1. 打开 `Tinify Studio.app`，点击右上角“设置 API Key”。可将密钥记住到系统钥匙串，也可仅在本次运行中使用。
2. 选择或拖入 PNG、JPEG、WebP、AVIF 图片。最多 20 张，单张 20 MB，总大小 100 MB。
3. 配置 1–10 组尺寸，点击“开始处理”。新增自定义尺寸沿用上一组自定义的宽高与缩放方式；没有自定义时沿用当前最后一组。宽高范围 1–10000 px。
4. 查看结果的实际宽高，单张保存，或全部导出 ZIP。输出保留原格式，原始文件不修改。

结果临时保存在系统临时目录，正常退出应用时清除；关闭应用前请先导出。尺寸配置保存在应用本机存储中。密钥不会写入项目、日志或普通配置文件。

## 缩放方式与用量

- **完整放入（fit）**：保持比例，结果不超过指定宽高，可能只有一边达到目标值。
- **智能裁剪（cover）**：保持比例，自动裁剪到目标宽高。
- **主体缩略图（thumb）**：识别主体，自动裁剪或补充纯色背景。
- **按宽／按高缩放（scale）**：只指定一边，另一边按比例计算。

TinyPNG 不放大小图。实际尺寸以 API 返回值为准。上传一张图使用一次压缩额度，每个缩放版本额外使用一次。同一会话中每张图的上传结果会复用；重试跳过已成功的版本。停止队列会等当前版本完成。超时请求可能已经计入用量，不会自动重试。

界面显示最近成功响应返回的本月压缩次数。未提供格式转换、独立本地压缩或人工裁剪功能。

文档：[TinyPNG HTTP API](https://tinify.com/developers/reference/http#resizing-images)。

## 开发与构建

需要 Node.js、npm、Rust，以及 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。macOS 需要 Xcode Command Line Tools；Windows 需要 C++ Build Tools 与 WebView2；Linux 需要 WebKitGTK 4.1 和 D-Bus/Secret Service 开发依赖。

```sh
npm ci
npm run dev
```

macOS 应用包：

```sh
npm run build -- --bundles app
```

产物位于 `src-tauri/target/release/bundle/macos/Tinify Studio.app`。当前包为本机使用的 ad-hoc 签名版本，未进行 Apple 开发者签名或公证。

Windows、Linux 在对应操作系统安装依赖后运行 `npm run build`。目前未在这两个平台编译或验收；不是一次 macOS 构建就能生成所有平台的安装包。

```sh
npm run check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
```

前端资源在 `web/`，Rust 请求、钥匙串、文件选择和导出在 `src-tauri/src/main.rs`。直接用浏览器打开前端只可预览界面与尺寸配置；处理和导出需要桌面应用。

## 验证记录

- macOS arm64 release 构建通过。
- JavaScript 语法检查、Rust 格式检查通过。
- Chrome 验收因电脑控制工具的访问策略被拦截，未完成界面实测。
- 未提供真实 API Key，未验证在线缩放、钥匙串存取和原生导出的完整流程。
- 暂无自动化测试。
