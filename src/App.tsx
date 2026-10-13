import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Check, CircleAlert, Image, KeyRound, LoaderCircle, Square, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ImagePanel } from '@/components/image-panel'
import { SizesPanel } from '@/components/sizes-panel'
import { ResultsPanel } from '@/components/results-panel'
import { KeyDialog } from '@/components/key-dialog'
import { useWorkspace } from '@/hooks/use-workspace'
import { native } from '@/lib/backend'
import { errorText, getJobs } from '@/lib/model'
import { cn } from '@/lib/utils'

export default function App() {
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const [keyOpen, setKeyOpen] = useState(false)
  const notify = useCallback((message: string, error = false) => setNotice({ message, error }), [])
  const workspace = useWorkspace(notify)
  const { files, rows, results, failures, busy, activity, hasKey, loadingKey, progress, count } = workspace
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), notice.error ? 9000 : 4500)
    return () => clearTimeout(timer)
  }, [notice])

  let sizeError = ''
  let total = 0
  let remaining = 0
  try {
    const jobs = rows.length ? getJobs(files, rows) : []
    total = jobs.length
    remaining = jobs.filter(job => !results.some(result => result.key === job.key)).length
  } catch (error) { sizeError = errorText(error) }
  const processing = activity === 'process'

  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-[10px] bg-primary text-white"><Image className="size-5" strokeWidth={1.75} /></span>
            <div><h1 className="text-lg font-semibold tracking-tight">Tinify Studio</h1>{!native && <p className="text-[11px] text-muted-foreground">预览模式 · 处理与导出需桌面端</p>}</div>
          </div>
          <Button variant="outline" disabled={busy || loadingKey} onClick={() => setKeyOpen(true)} className="bg-card">
            <KeyRound />{loadingKey ? '读取密钥…' : hasKey ? 'API Key 已设置' : '设置 API Key'}
            {hasKey && <span className="size-1.5 rounded-full bg-primary" />}
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-5 py-6 sm:px-8">
        <div className="grid items-stretch gap-5 min-[900px]:grid-cols-[0.9fr_1.1fr]">
          <ImagePanel files={files} busy={busy} importing={activity === 'import'} dragging={workspace.dragging} setDragging={workspace.setDragging} importNative={workspace.importNative} importBrowser={workspace.importBrowser} removeImages={workspace.removeImages} />
          <SizesPanel rows={rows} onChange={workspace.changeRows} busy={busy} error={sizeError} notify={notify} />
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div>
              <p className="flex items-center gap-2.5 text-sm font-semibold"><span className={cn('size-2 rounded-full', processing ? 'bg-primary' : 'bg-primary/40')} />{files.length} 张图片 · {total} 个输出版本</p>
              {count !== null && <p className="mt-1.5 pl-[18px] text-xs text-muted-foreground">本月已用 {count} 次压缩</p>}
            </div>
            <div className="flex items-center gap-2">
              {processing && <Button variant="outline" disabled={workspace.stopping} onClick={workspace.stop}><Square />{workspace.stopping ? '等待当前项完成…' : '完成当前项后停止'}</Button>}
              <Button size="lg" className="min-w-36" disabled={busy || loadingKey || !rows.length || Boolean(sizeError) || (files.length > 0 && remaining === 0)} onClick={() => {
                if (native && files.length && !hasKey) setKeyOpen(true)
                else void workspace.start()
              }}>
                {processing ? <><LoaderCircle className="animate-spin" />正在处理…</> : <>{total > 0 && remaining === 0 ? '全部完成' : results.length && remaining ? '继续处理' : '开始处理'}<ArrowRight /></>}
              </Button>
            </div>
          </div>
          {progress && <div className="space-y-2.5 border-t bg-accent/30 px-5 py-3"><Progress value={progress.total ? progress.done / progress.total * 100 : 0} aria-label="图片处理进度" /><p className="text-xs text-muted-foreground" role="status">{progress.text}</p></div>}
        </div>

        <ResultsPanel results={results} failures={failures} busy={busy} exportResults={workspace.exportResults} clearResults={workspace.clearResults} />
      </main>

      {keyOpen && <KeyDialog onClose={() => setKeyOpen(false)} hasKey={hasKey} saveKey={workspace.saveKey} forgetKey={workspace.forgetKey} />}
      {notice && <div role={notice.error ? 'alert' : 'status'} className={cn('fixed right-5 bottom-5 z-[100] flex max-h-[50vh] w-[min(430px,calc(100vw-40px))] items-start gap-3 overflow-y-auto rounded-lg border bg-card p-4 shadow-lg', notice.error && 'border-destructive/30')}>
        {notice.error ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> : <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
        <p className="min-w-0 flex-1 text-sm leading-6 break-words whitespace-pre-line">{notice.message}</p>
        <Button size="icon-xs" variant="ghost" aria-label="关闭提示" onClick={() => setNotice(null)}><X /></Button>
      </div>}
    </>
  )
}
