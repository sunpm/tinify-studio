# Tinify Studio

在浏览器中导入图片，使用 TinyPNG 压缩原图并下载。网页和压缩接口部署在同一个 Cloudflare Worker，部署者使用自己的 Tinify API Key。

## 使用

1. 选择或拖入 PNG、JPEG、WebP、AVIF 图片。最多 20 张，单张上限 20 MB，合计上限 100 MB。
2. 在图片右侧点「压缩原图」。工作台会将这张图片上传到 TinyPNG，完成后显示原大小和压缩后的大小。
3. 点「下载」保存原尺寸的压缩图片。移除图片或重置工作区会清除页面里的下载结果。

右侧可配置 1–10 个输出尺寸并保存为预设，宽高范围为 1–10000 px。这些设置用于规划尺寸版本；「压缩原图」保留原尺寸。预设保存在当前网站的浏览器存储中，刷新后仍可加载。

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

每张图片独立上传。Worker 将原始字节流转发到 Tinify 的 `/shrink` 接口，再将压缩后的文件流返回浏览器。Cloudflare 免费域名方案允许单次请求体最大 100 MB，处理 20 MB 图片无需对象存储。[Workers 限制](https://developers.cloudflare.com/workers/platform/limits/#request-limits) · [Tinify HTTP API](https://tinypng.com/developers/reference#compressing-images)

## 本地开发

安装依赖后，在项目根目录将 `.env.example` 复制为 `.env.local`，填入自己的 `TINIFY_API_KEY`。这个文件已被 Git 忽略。本地 Worker 会使用这个 Key 调用真实的 Tinify 服务。

```sh
npm run dev
```

打开 `http://127.0.0.1:1420`。使用 `npm run check` 检查前端和 Worker 的 TypeScript 类型。
