# <img src="./icon.svg" width="36" height="36" alt=""> Tinify Studio

用 TinyPNG 批量压缩 PNG、JPEG、WebP 和 AVIF 图片。你可以保留原图尺寸，也可以为每张图同时生成封面和缩略图，打包下载 ZIP。常用尺寸组合可以保存为预设。

![Tinify Studio 工作区，左侧导入原图，右侧配置输出尺寸](./docs/images/workspace.png)

## 从原图到可下载的版本

1. **导入图片。** 在「原始图片」中点击选择文件，或把图片拖入虚线框。导入后可以检查缩略图、原始宽高和文件大小。每批最多 20 张，合计不超过 100 MB。本地运行时单张上限为 20 MB，Netlify 和 Vercel 部署为 4.5 MB。
2. **压缩或调整尺寸。** 要保留原尺寸，点图片旁的「压缩原图」，查看处理前后的文件大小并下载。要生成多种尺寸，在「输出尺寸」中添加规格，再点「生成版本」。图中两张原图分别输出 800 × 800 的方形图和 300 × 300 的缩略图，共得到 4 个文件。
3. **下载结果。** 每个版本都列出实际像素尺寸和文件大小。可以逐个下载，也可以点「下载 ZIP」，一次带走当前尺寸配置下已生成的版本。若生成中断，在当前页面再次点「生成版本」会继续处理剩余版本。刷新或重置工作区前，请先下载需要的结果。

![已生成的图片版本，每行显示文件名、实际尺寸、大小和下载按钮](./docs/images/versions.png)

截图示例照片来自 NASA 的 [Earthrise](https://images.nasa.gov/details/as08-14-2383) 和 [The Blue Marble](https://images.nasa.gov/details/as17-148-22727)。

## 选择输出尺寸

「快速添加」提供 800 × 800 方形图、1200 × 800 横版图和 300 × 300 商品缩略图。添加后可以修改，也可以从「添加自定义尺寸」开始。每批最多配置 10 个尺寸，宽、高接受 1–10000 之间的整数，单位为像素。

| 缩放方式 | 适用场景 | 输出效果 |
| --- | --- | --- |
| 完整放入 | 希望显示整张照片 | 按比例缩小，让宽、高都落在目标范围内。例如，1600 × 900 的照片放入 800 × 800 的范围后是 800 × 450。 |
| 智能裁剪 | 封面、方形主图 | 按目标比例裁去边缘，尽量保留重要区域。原图足够大时，输出与目标宽高一致。 |
| 主体缩略图 | 纯色背景的商品图 | 优先保留独立主体，按需裁去多余区域或补充背景。 |
| 按宽缩放 / 按高缩放 | 统一文章配图的宽度或高度 | 只填一边，另一边按原图比例计算。 |

点「保存为预设」可以给整组尺寸命名。下次在同一浏览器打开同一站点，选择预设并点「加载」即可应用整组规格。调整尺寸后可以点「更新预设」保存修改。预设保存在浏览器中，重置工作区后仍可使用。

## 本地运行

准备 Git、Node.js 22.12 或更高版本、npm，以及自己的 [Tinify API Key](https://tinypng.com/developers)。

```sh
git clone https://github.com/sunpm/tinify-studio.git
cd tinify-studio
npm ci
cp .env.example .env.local
```

编辑项目根目录的 `.env.local`，将等号右侧替换为你的密钥。

```dotenv
TINIFY_API_KEY=你的密钥
```

运行 `npm run dev`，打开 [本地工作区](http://127.0.0.1:1420)。该命令同时启动网页和图片处理接口，按 `Ctrl+C` 可停止服务。

浏览器在导入时预览本地文件。首次压缩或生成版本时，服务端才将原图发送给 Tinify，并复用返回的图片源处理同一张图的其他尺寸。本地运行也需要联网。图片源自上传起可用 8 小时，过期后可移除原图并重新导入。[Tinify 图片处理文档](https://tinypng.com/developers/reference#compressing-images)

## 部署到 Netlify 或 Vercel

将仓库导入平台，以仓库根目录为项目目录。两种部署都会发布网页和配套的图片处理函数。部署前添加服务端环境变量 `TINIFY_API_KEY`，访客处理图片时会使用部署者的 Tinify 额度。

| 平台 | 仓库配置 | 环境变量设置 |
| --- | --- | --- |
| Netlify | [netlify.toml](./netlify.toml) | 在站点环境变量中添加密钥，作用范围需包含 Functions。[Netlify 函数环境变量](https://docs.netlify.com/build/functions/environment-variables/) |
| Vercel | [vercel.json](./vercel.json) | 在项目环境变量中为 Production 添加密钥。要让预览部署也能处理图片，同时选择 Preview。[Vercel 环境变量](https://vercel.com/docs/environment-variables) |

更换密钥后重新部署。打开部署网址，选一张小于 4.5 MB 的图片，点「压缩原图」并下载，即可验证网页和图片接口都能使用。
