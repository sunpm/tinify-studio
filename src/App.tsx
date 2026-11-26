import { useCallback, useEffect, useState } from 'react'
import { Check, CircleAlert, Image, RotateCcw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ImagePanel } from '@/components/image-panel'
import { SizesPanel } from '@/components/sizes-panel'
import { VersionsPanel } from '@/components/versions-panel'
import { useWorkspace } from '@/hooks/use-workspace'
import { errorText, getJobs, type Job } from '@/lib/model'
import { cn } from '@/lib/utils'

export default function App() {
  const [notice, setNotice] = useState<{ message: string; error: boolean } | null>(null)
  const notify = useCallback((message: string, error = false) => setNotice({ message, error }), [])
  const workspace = useWorkspace(notify)
  const { files, rows, importing } = workspace
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), notice.error ? 9000 : 4500)
    return () => clearTimeout(timer)
  }, [notice])

  let sizeError = ''
  let jobs: Job[] = []
  try {
    if (rows.length) jobs = getJobs(files, rows)
  } catch (error) { sizeError = errorText(error) }

  return (
    <>
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-[10px] bg-primary text-white"><Image className="size-5" strokeWidth={1.75} /></span>
            <h1 className="text-lg font-semibold tracking-tight">Tinify Studio</h1>
          </div>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" disabled={workspace.busy}><RotateCcw />重置工作区</Button>
            </DialogTrigger>
            <DialogContent className="bg-card">
              <DialogHeader>
                <DialogTitle>重置工作区</DialogTitle>
                <DialogDescription>清空当前图片和尺寸，保留已保存的预设。</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild><Button variant="outline" autoFocus>取消</Button></DialogClose>
                <Button variant="destructive" onClick={() => window.location.reload()}>确认重置</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-5 px-5 py-6 sm:px-8">
        <div className="grid items-stretch gap-5 min-[900px]:grid-cols-[0.9fr_1.1fr]">
          <ImagePanel files={files} importing={importing} busy={workspace.busy} compressingId={workspace.compressingId} compressImage={workspace.compressImage} dragging={workspace.dragging} setDragging={workspace.setDragging} importImages={workspace.importImages} removeImages={workspace.removeImages} />
          <SizesPanel rows={rows} onChange={workspace.changeRows} busy={workspace.busy} error={sizeError} notify={notify} />
        </div>

        <VersionsPanel fileCount={files.length} jobs={jobs} versions={workspace.versions} busy={workspace.busy} generation={workspace.generation} generate={workspace.generate} notify={notify} />
      </main>

      {notice && <div role={notice.error ? 'alert' : 'status'} className={cn('fixed right-5 bottom-5 z-[100] flex max-h-[50vh] w-[min(430px,calc(100vw-40px))] items-start gap-3 overflow-y-auto rounded-lg border bg-card p-4 shadow-lg', notice.error && 'border-destructive/30')}>
        {notice.error ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> : <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
        <p className="min-w-0 flex-1 text-sm leading-6 break-words whitespace-pre-line">{notice.message}</p>
        <Button size="icon-xs" variant="ghost" aria-label="关闭提示" onClick={() => setNotice(null)}><X /></Button>
      </div>}
    </>
  )
}
