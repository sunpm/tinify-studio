import { useState } from 'react'
import { downloadZip } from 'client-zip'
import { Button } from '@/components/ui/button'
import { errorText, sizeText, type Job, type Notify, type OutputVersion } from '@/lib/model'

type Props = {
  fileCount: number
  jobs: Job[]
  versions: OutputVersion[]
  busy: boolean
  generation: string
  generate: (pending: Job[]) => Promise<void>
  notify: Notify
}

export function VersionsPanel({ fileCount, jobs, versions, busy, generation, generate, notify }: Props) {
  const [packing, setPacking] = useState(false)
  const byKey = new Map(versions.map(version => [version.key, version]))
  const ready = jobs.flatMap(job => byKey.get(job.key) ?? [])
  const pending = jobs.filter(job => !byKey.has(job.key))

  async function saveZip() {
    setPacking(true)
    try {
      const archive = await downloadZip(ready.map(({ name, blob }) => ({ name, input: blob }))).blob()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(archive)
      link.download = 'tinify-studio.zip'
      link.click()
      // Let the browser take ownership of the download before releasing its URL.
      window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
    } catch (error) { notify(`打包失败：${errorText(error)}`, true) }
    finally { setPacking(false) }
  }

  return <section className="panel" aria-labelledby="versions-title">
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <h2 id="versions-title" className="text-sm font-semibold">{fileCount} 张图片 · {jobs.length} 个输出版本</h2>
      <div className="flex flex-wrap gap-2">
        {ready.length > 0 && <Button variant="outline" size="sm" disabled={busy || packing} onClick={() => void saveZip()}>
          {packing ? '打包中…' : '下载 ZIP'}
        </Button>}
        <Button size="sm" disabled={busy || !pending.length} onClick={() => void generate(pending)}>
          {generation || '生成版本'}
        </Button>
      </div>
    </div>
    {ready.length > 0 && <ul className="max-h-[440px] divide-y overflow-y-auto border-t px-5">
      {ready.map(version => <li key={version.key} className="flex items-center gap-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={version.name}>{version.name}</p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">{version.width} × {version.height} · {sizeText(version.blob.size)}</p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <a href={version.url} download={version.name} aria-label={`下载 ${version.name}`}>下载</a>
        </Button>
      </li>)}
    </ul>}
  </section>
}
