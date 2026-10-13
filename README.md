# Tinify Studio

使用 TinyPNG API 批量调整图片尺寸的本机桌面工具。前端使用 React 19 + TypeScript + Tailwind CSS 4 + shadcn/ui + Vite，桌面层保留 Tauri 2 + Rust。源码支持 macOS、Windows、Linux 桌面构建；当前实际构建目标为 macOS Apple Silicon。

## 使用

1. 打开 `Tinify Studio.app`，点击右上角“设置 API Key”。可将密钥记住到系统钥匙串，也可仅在本次运行中使用。
2. 选择或拖入 PNG、JPEG、WebP、AVIF 图片。最多 20 张，单张 20 MB，总大小 100 MB。
3. 添加或加载 1–10 组尺寸，点击“开始处理”。新增自定义尺寸沿用上一组自定义的宽高与缩放方式；没有自定义时沿用当前最后一组，列表为空时填入 800 × 800、完整放入。宽高范围 1–10000 px。
4. 查看结果的实际宽高，单张保存，或全部导出 ZIP。输出保留原格式，原始文件不修改。

## 尺寸预设组

配置好 1–10 个尺寸后，点击“保存为预设”，输入名称即可保存整组宽高和缩放方式。名称为 1–40 个字符，不允许重名。

选择预设后点击“加载”，会替换当前尺寸列表，已导入的图片和处理结果保留。修改尺寸后可点击“更新预设”保存到选中的组，也可“保存为预设”另存一组。预设支持重命名和删除；删除预设不会删除当前尺寸或图片。

当前尺寸仅在本次页面会话中使用，刷新或重新打开后列表为空，不再读取旧版 `tinify-sizes` 缓存。主动保存的预设组使用 `tinify-preset-groups` 保存在本机 `localStorage`，刷新后仍可手动加载。浏览器预览、开发版和正式桌面应用的存储按各自来源隔离，不会自动同步。

结果临时保存在系统临时目录，正常退出应用时清除；关闭应用前请先导出。需要重复使用的尺寸请保存为预设组。密钥不会写入项目、日志或普通配置文件。

## 缩放方式与用量

- **完整放入（fit）**：保持比例，结果不超过指定宽高，可能只有一边达到目标值。
- **智能裁剪（cover）**：保持比例，自动裁剪到目标宽高。
- **主体缩略图（thumb）**：识别主体，自动裁剪或补充纯色背景。
- **按宽／按高缩放（scale）**：只指定一边，另一边按比例计算。

TinyPNG 不放大小图。实际尺寸以 API 返回值为准。上传一张图使用一次压缩额度，每个缩放版本额外使用一次。同一会话中每张图的上传结果会复用；重试跳过已成功的版本。停止队列会等当前版本完成。超时请求可能已经计入用量，不会自动重试。

界面显示最近成功响应返回的本月压缩次数。未提供格式转换、独立本地压缩或人工裁剪功能。

文档：[TinyPNG HTTP API](https://tinify.com/developers/reference/http#resizing-images)。

## 开发与构建

需要 Node.js 20.19+ 或 22.12+、npm、Rust，以及 [Tauri 系统依赖](https://v2.tauri.app/start/prerequisites/)。macOS 需要 Xcode Command Line Tools；Windows 需要 C++ Build Tools 与 WebView2；Linux 需要 WebKitGTK 4.1 和 D-Bus/Secret Service 开发依赖。Tailwind CSS 4 需要现代 WebView（Safari 16.4+ 或相应版本的 Chromium/WebKit）。

```sh
npm ci
npm run dev
```

仅启动浏览器界面预览：

```sh
npm run dev:web
```

打开 `http://127.0.0.1:1420`。可预览图片、配置尺寸和管理预设；API Key 对话框仅演示状态，不保存密钥，实际图片处理和导出需要桌面应用。

macOS 应用包：

```sh
npm run build -- --bundles app
```

产物位于 `src-tauri/target/release/bundle/macos/Tinify Studio.app`。当前包为本机使用的 ad-hoc 签名版本，未进行 Apple 开发者签名或公证。

Windows、Linux 在对应操作系统安装依赖后运行 `npm run build`。目前未在这两个平台编译或验收；不是一次 macOS 构建就能生成所有平台的安装包。

```sh
npm run check
npm run build:web
```

前端源码在 `src/`，构建产物在 `dist/`。`src/components/ui/` 为通过 shadcn CLI 添加的组件，`components.json` 保留后续添加组件的配置。队列、重试和本机调用在 `src/hooks/use-workspace.ts`，尺寸与预设数据结构在 `src/lib/model.ts`。Rust 请求、钥匙串、文件选择和导出仍在 `src-tauri/src/main.rs`，命令和业务逻辑未修改。

Tauri 开发时使用 Vite 服务，打包前自动构建前端。生产 CSP 保持脚本及网络访问限制，允许 Radix 弹层定位和进度条所需的内联样式；开发 CSP 额外允许本机 Vite 热更新。

## 验证记录

- React / TypeScript 类型检查及 Vite 生产构建通过。
- macOS arm64 release 应用包构建通过。
- Chrome 已检查图片导入预览、输出版本数，以及多尺寸预设的保存、加载、更新、重命名和刷新持久化。
- 本次刷新重置和界面文案精简通过类型检查与构建；Chrome 连接不可用，未完成浏览器验收。
- 未提供真实 API Key，未验证在线缩放、钥匙串存取和原生导出的完整流程。
- 暂无自动化测试。
