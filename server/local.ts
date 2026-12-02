import { Readable, Writable } from 'node:stream'
import { loadEnv, type PreviewServer, type ViteDevServer } from 'vite'
import { LOCAL_IMAGE_BYTES } from '../src/lib/image-limits.js'
import { handleImageRequest } from './tinify.js'

export function configureImageApi(server: ViteDevServer | PreviewServer) {
  const { TINIFY_API_KEY } = loadEnv(server.config.mode, server.config.envDir, 'TINIFY_API_KEY')

  server.middlewares.use('/api', (incoming, outgoing, next) => {
    const headers = new Headers()
    for (let i = 0; i < incoming.rawHeaders.length; i += 2) {
      headers.append(incoming.rawHeaders[i], incoming.rawHeaders[i + 1])
    }
    const init = {
      method: incoming.method,
      headers,
      body: incoming.method === 'POST' ? Readable.toWeb(incoming) as ReadableStream<Uint8Array> : undefined,
      duplex: 'half',
    }
    const request = new Request(`http://localhost/api${incoming.url}`, init)

    handleImageRequest(request, TINIFY_API_KEY, LOCAL_IMAGE_BYTES).then(async (response) => {
      outgoing.writeHead(response.status, Object.fromEntries(response.headers))
      if (response.body) await response.body.pipeTo(Writable.toWeb(outgoing))
      else outgoing.end()
    }).catch(next)
  })
}
