import { IMAGE_TYPES, MAX_IMAGE_BYTES } from '../src/lib/image-limits'

function tinifyError(status: number) {
  if (status === 401) return new Response('Tinify API Key 无效，请检查 Worker 的密钥。', { status: 502 })
  if (status === 429) return new Response('Tinify 请求受限，请检查压缩额度或稍后重试。', { status })
  if (status === 400 || status === 415) return new Response('Tinify 无法处理这张图片，请检查图片格式。', { status })
  return new Response(`Tinify 服务返回错误（${status}）。`, { status: 502 })
}

async function compress(request: Request, apiKey: string) {
  const headers = { Authorization: `Basic ${btoa('api:' + apiKey)}` }
  const upload = await fetch('https://api.tinify.com/shrink', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/octet-stream' },
    body: request.body,
    redirect: 'manual',
  })
  if (!upload.ok) return tinifyError(upload.status)

  const location = upload.headers.get('Location')
  if (!location?.startsWith('https://api.tinify.com/output/')) {
    return new Response('Tinify 未返回图片下载地址。', { status: 502 })
  }
  const output = await fetch(location, { headers, redirect: 'manual' })
  if (!output.ok) return tinifyError(output.status)
  return new Response(output.body, {
    headers: {
      'Content-Type': output.headers.get('Content-Type') ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    },
  })
}

export default {
  async fetch(request: Request, env: { TINIFY_API_KEY?: string }) {
    if (new URL(request.url).pathname !== '/api/compress') return new Response(null, { status: 404 })
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
    if (!IMAGE_TYPES.includes(request.headers.get('Content-Type') ?? '')) {
      return new Response('支持 PNG、JPEG、WebP 和 AVIF 图片。', { status: 415 })
    }
    const length = request.headers.get('Content-Length')
    if (length === null) return new Response('上传时需要包含图片大小。', { status: 411 })
    if (Number(length) > MAX_IMAGE_BYTES) return new Response('单张图片不能超过 20 MB。', { status: 413 })
    if (!request.body || Number(length) === 0) return new Response('请选择非空图片。', { status: 400 })
    if (!env.TINIFY_API_KEY) return new Response('请先为 Worker 配置 TINIFY_API_KEY。', { status: 503 })

    return compress(request, env.TINIFY_API_KEY).catch(() => new Response('无法连接 Tinify，请稍后重试。', { status: 502 }))
  },
}
