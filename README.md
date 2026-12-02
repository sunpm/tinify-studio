# Tinify Studio

用 TinyPNG 压缩 PNG、JPEG、WebP 和 AVIF 图片，保留原尺寸或批量生成多个尺寸，支持单张下载和 ZIP 打包。打开已部署的网站就能使用。自己运行或部署时需要 Tinify API Key，图片由 Tinify 在线处理。

## 本地安装

准备 Git、Node.js 22.12 或更高版本和 npm，申请自己的 [Tinify API Key](https://tinypng.com/developers)。

1. 克隆仓库并安装依赖。

   ```sh
   git clone https://github.com/sunpm/tinify-studio.git
   cd tinify-studio
   npm ci
   ```

2. 在项目根目录复制一份 `.env.example`，命名为 `.env.local`。用文本编辑器打开副本，在等号后填入自己的密钥并保存。

   ```dotenv
   TINIFY_API_KEY=你的密钥
   ```

3. 在项目根目录启动网页和图片接口。

   ```sh
   npm run dev
   ```

   打开 [本地工作区](http://127.0.0.1:1420)。保持终端运行，用完后按 `Ctrl+C` 停止。以后在同一目录再次运行 `npm run dev` 即可。

## 处理图片

在「原始图片」中点击选择文件，或将图片拖入虚线框。每批最多 20 张，合计不超过 100 MB。本地单张上限为 **20 MB**，Netlify 和 Vercel 部署单张上限为 **4.5 MB**。超过云端上限的图片可在本地工作区处理。

- **保留原尺寸**。点图片旁的「压缩原图」。完成后可以看到压缩前后的文件大小，点「下载」保存图片。
- **生成多个尺寸**。选择「快速添加」中的常用尺寸，或点「添加自定义尺寸」，最多添加 10 个。选「完整放入」可保留整张图，选「智能裁剪」可填满目标宽高，选「主体缩略图」可优先保留主体。「按宽缩放」或「按高缩放」只需填写一边，另一边按比例计算。尺寸范围为 1–10000 px。
- **下载版本**。点「生成版本」后可逐个下载，也可点「下载 ZIP」打包当前尺寸下已生成的版本。中途中断时可再次点「生成版本」，继续处理剩余版本。
- **复用尺寸**。点「保存为预设」并命名。下次在同一浏览器、同一站点选择预设并点「加载」。重置工作区会清空当前图片和尺寸，已保存的预设仍可使用。

同一张已导入的原图会在首次处理时上传，后续压缩或调整尺寸会复用它。Tinify 保留图片源 8 小时。过期后要生成新版本，请移除图片并重新导入。[Tinify 图片处理文档](https://tinypng.com/developers/reference#compressing-images)

## 部署到 Netlify 或 Vercel

将仓库导入其中一个平台。使用仓库根目录作为项目目录，构建命令为 `npm run build`，输出目录为 `dist`。平台会同时发布网页和图片处理函数。

| 平台 | 部署步骤 |
| --- | --- |
| Netlify | 从 Git 导入仓库，使用仓库中的构建设置。在项目环境变量中添加 `TINIFY_API_KEY`，使其对 Functions 生效，选择部署。 |
| Vercel | 新建项目并导入仓库，框架选择 Vite。在项目环境变量中添加 `TINIFY_API_KEY`，为 Production 启用后部署项目。如需预览部署也能处理图片，同时选择 Preview。 |

打开平台生成的网址，选一张小于 4.5 MB 的图片，点「压缩原图」并下载。站点访客处理图片时会使用部署者的 Tinify 额度。更换密钥后，请重新部署以使新值生效。[Netlify 部署文档](https://docs.netlify.com/build/frameworks/framework-setup-guides/vite/) · [Vercel 部署文档](https://vercel.com/docs/frameworks/frontend/vite)
