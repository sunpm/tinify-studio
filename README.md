# Tinify Studio

在浏览器中使用 TinyPNG 压缩原图、批量生成不同尺寸的图片，单张下载或打包为 ZIP。网页和图片处理接口部署在同一个 Cloudflare Worker，部署者使用自己的 Tinify API Key。

## 使用

1. 选择或拖入 PNG、JPEG、WebP、AVIF 图片。最多 20 张，单张上限 20 MB，合计上限 100 MB。
2. 如需保留原尺寸，点图片右侧的「压缩原图」，完成后点「下载」。
3. 如需多个尺寸，在右侧添加 1–10 个尺寸或加载已保存的预设，再点「生成版本」。每个尺寸可选完整放入、智能裁剪、主体缩略图、按宽或按高缩放，宽高范围为 1–10000 px。
4. 结果列表显示实际宽高和大小。「下载」保存单个版本，「下载 ZIP」打包当前选择中已生成的版本。

同一张已导入的图片只上传一次。压缩原图、切换尺寸或加载预设都会复用该图片源；相同尺寸和缩放方式只生成一次。部分版本生成失败时，再点「生成版本」会从未完成的版本继续。Tinify 图片源有效期为 8 小时，过期后要生成新版本，请重新导入原图。[Tinify 图片处理文档](https://tinypng.com/developers/reference#resizing-images)

移除图片或重置工作区会清除对应的下载结果。尺寸预设保存在当前网站的浏览器存储中，刷新后仍可加载。

## 部署到自己的 Cloudflare Workers

准备一个 Cloudflare 免费账号、[Tinify API Key](https://tinypng.com/developers)，以及 Node.js 22.12+ 和 npm。

1. 克隆本仓库，在项目根目录安装依赖并登录自己的 Cloudflare 账号。

   ```sh
   npm ci
   npx wrangler login
   ```

2. 确认 `wrangler.jsonc` 中的 `name`。默认值是 `tinify-studio`，如果你的账号已用这个名字部署其他应用，先换一个名字。运行以下命令，将网页和 Worker 一起部署。首次使用 Workers 时，按 Wrangler 提示开通账号的 `workers.dev` 子域名。

   ```sh
   npm run deploy
   ```

3. 将自己的 Key 写入该 Worker 的 Secret。在命令提示时粘贴密钥。

   ```sh
   npx wrangler secret put TINIFY_API_KEY
   ```

4. 打开部署命令输出的 `https://<worker-name>.<subdomain>.workers.dev`，选一张图片，点「压缩原图」，再点「下载」。后续更新代码时重新运行 `npm run deploy` 即可复用已配置的 Secret。

能访问这个站点的人都可以使用部署者的 TinyPNG 额度。如果只供自己或团队使用，可以用 Cloudflare Access 限定访问账号。[配置 workers.dev 访问权限](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/)

每张图片独立上传。Worker 将原图转发到 Tinify，使用返回的图片源生成各个版本。ZIP 在浏览器中使用已下载的结果打包。Cloudflare 免费域名方案允许单次请求体最大 100 MB，处理 20 MB 图片无需对象存储。[Workers 限制](https://developers.cloudflare.com/workers/platform/limits/#request-limits) · [Tinify HTTP API](https://tinypng.com/developers/reference#compressing-images)

## 本地开发

安装依赖后，在项目根目录将 `.env.example` 复制为 `.env.local`，填入自己的 `TINIFY_API_KEY`。这个文件已被 Git 忽略。本地 Worker 会使用这个 Key 调用真实的 Tinify 服务。

```sh
npm run dev
```

打开 `http://127.0.0.1:1420`。使用 `npm run check` 检查前端和 Worker 的 TypeScript 类型。
