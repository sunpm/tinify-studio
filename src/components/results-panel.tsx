import { Download, FileArchive, ImageDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { sizeText, type Failure, type Result } from '@/lib/model'

type Props = {
  results: Result[]
  failures: Failure[]
  busy: boolean
  exportResults: (ids: string[], zip: boolean) => Promise<void>
  clearResults: () => Promise<void>
}

export function ResultsPanel({ results, failures, busy, exportResults, clearResults }: Props) {
  return (
    <section className="panel" aria-labelledby="results-title">
      <div className="panel-heading">
        <div>
          <h2 id="results-title" className="flex items-center gap-2.5 font-semibold">导出结果<Badge variant="secondary">{results.length}</Badge></h2>
          {(results.length > 0 || failures.length > 0) && <p className="mt-1 text-xs text-muted-foreground">共 {sizeText(results.reduce((sum, result) => sum + result.size, 0))}{failures.length > 0 && ` · ${failures.length} 项失败`}</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" disabled={busy || (!results.length && !failures.length)} onClick={() => void clearResults()}>清空结果</Button>
          <Button variant="outline" size="sm" disabled={busy || !results.length} onClick={() => void exportResults(results.map(result => result.id), true)}><FileArchive />全部导出 ZIP</Button>
        </div>
      </div>
      {results.length || failures.length ? <div className="max-h-[440px] divide-y overflow-y-auto px-5">
        {results.map(result => <div key={result.id} className="flex flex-wrap items-center gap-4 py-3.5">
          <div className="min-w-0 flex-1 basis-48"><p className="truncate text-sm font-medium" title={result.name}>{result.name}</p><p className="mt-1 truncate text-xs text-muted-foreground">{result.fileName} · {result.spec.label}</p></div>
          <span className="text-sm tabular-nums">{result.width} × {result.height}</span>
          <span className="w-20 text-right text-xs text-muted-foreground tabular-nums">{sizeText(result.size)}</span>
          <Button variant="outline" size="sm" disabled={busy} aria-label={`保存 ${result.name}`} onClick={() => void exportResults([result.id], false)}><Download />保存</Button>
        </div>)}
        {failures.map(failure => <div key={failure.key} className="flex items-start justify-between gap-4 py-3.5">
          <div className="min-w-0"><p className="truncate text-sm font-medium">{failure.file.name}</p><p className="mt-1 text-xs leading-5 break-words text-muted-foreground">{failure.spec.label} · {failure.message}</p></div>
          <Badge variant="destructive" className="shrink-0">处理失败</Badge>
        </div>)}
      </div> : <div className="empty-state flex-row gap-3 py-7"><ImageDown className="size-5 shrink-0 text-muted-foreground/60" /><p>暂无结果</p></div>}
    </section>
  )
}
