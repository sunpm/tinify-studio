import { CLOUD_IMAGE_BYTES, IMAGE_TYPES, validDimension } from '../src/lib/image-limits.js'

const outputRoot = 'https://api.tinify.com/output/'

function tinifyError(status: number) {
  if (status === 401) return new Response('Tinify API Key 无效，请检查 TINIFY_API_KEY。', { status: 502 })
  if (status === 404) return new Response('Tinify 图片源已失效，请移除原图并重新导入。', { status })
  if (status === 429) return new Response('Tinify 请求受限，请检查压缩额度或稍后重试。', { status })
  if (status === 400 || status === 415) return new Response('Tinify 无法处理这张图片，请检查图片格式或输出尺寸。', { status })
  return new Response(`Tinify 服务返回错误（${status}）。`, { status: 502 })
}

function parseResize(input: unknown) {
  if (!input || typeof input !== 'object') return
  const { method, width, height } = input as Record<string, unknown>
  if (method === 'scale') {
    if (validDimension(width) && height == null) return { method, width }
    if (validDimension(height) && width == null) return { method, height }
  } else if ((method === 'fit' || method === 'cover' || method === 'thumb') && validDimension(width) && validDimension(height)) {
    return { method, width, height }
  }
}

async function readOutput(id: string, authorization: string, resize?: NonNullable<ReturnType<typeof parseResize>>) {
  const output = await fetch(outputRoot + id, {
    method: resize ? 'POST' : 'GET',
    headers: resize ? { Authorization: authorization, 'Content-Type': 'application/json' } : { Authorization: authorization },
    body: resize ? JSON.stringify({ resize }) : undefined,
    redirect: 'manual',
  })
  if (!output.ok) return tinifyError(output.status)
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  for (const name of ['Content-Type', 'Image-Width', 'Image-Height']) {
    const value = output.headers.get(name)
    if (value) headers.set(name, value)
  }
  return new Response(output.body, { headers })
}

async function upload(request: Request, authorization: string, maxBytes: number, returnOriginal: boolean) {
  if (!IMAGE_TYPES.includes(request.headers.get('Content-Type') ?? '')) {
    return new Response('支持 PNG、JPEG、WebP 和 AVIF 图片。', { status: 415 })
  }
  const length = request.headers.get('Content-Length')
  if (length === null) return new Response('上传时需要包含图片大小。', { status: 411 })
  if (Number(length) > maxBytes) return new Response('图片大小超出单张上传上限。', { status: 413 })
  if (!request.body || Number(length) === 0) return new Response('请选择非空图片。', { status: 400 })
  const init = {
    method: 'POST',
    headers: { Authorization: authorization, 'Content-Type': 'application/octet-stream', 'Content-Length': length },
    body: request.body,
    duplex: 'half',
    redirect: 'manual' as const,
  }
  const response = await fetch('https://api.tinify.com/shrink', init)
  if (!response.ok) return tinifyError(response.status)
  const location = response.headers.get('Location')
  const id = location?.startsWith(outputRoot) && location.slice(outputRoot.length)
  if (!id || !/^[\w-]+$/.test(id)) return new Response('Tinify 未返回有效的图片源。', { status: 502 })
  return returnOriginal ? readOutput(id, authorization) : new Response(id, { status: 201, headers: { 'Cache-Control': 'no-store' } })
}

async function handle(request: Request, apiKey: string | undefined, maxBytes: number) {
  const { pathname } = new URL(request.url)
  const isUpload = pathname === '/api/sources' || pathname === '/api/compress'
  const source = /^\/api\/sources\/([\w-]+)$/.exec(pathname)
  if (!source && !isUpload) return new Response(null, { status: 404 })
  if (request.method !== 'POST' && !(source && request.method === 'GET')) {
    return new Response(null, { status: 405, headers: { Allow: isUpload ? 'POST' : 'GET, POST' } })
  }
  if (!apiKey) return new Response('请先配置 TINIFY_API_KEY。', { status: 503 })
  const authorization = `Basic ${btoa('api:' + apiKey)}`
  if (!source) return upload(request, authorization, maxBytes, pathname === '/api/compress')
  if (request.method === 'GET') return readOutput(source[1], authorization)
  const resize = parseResize(await request.json().catch(() => null))
  if (!resize) return new Response('缩放方式或尺寸无效，宽高须为 1–10000 的整数。', { status: 400 })
  return readOutput(source[1], authorization, resize)
}

export function handleImageRequest(request: Request, apiKey: string | undefined, maxBytes: number) {
  return handle(request, apiKey, maxBytes).catch(() => new Response('无法连接 Tinify，请稍后重试。', { status: 502 }))
}

export function cloudImageRequest(request: Request) {
  return handleImageRequest(request, process.env.TINIFY_API_KEY, CLOUD_IMAGE_BYTES)
}
