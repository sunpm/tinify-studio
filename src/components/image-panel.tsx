import { useRef } from 'react'
import { Images, LoaderCircle, Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { native } from '@/lib/backend'
import { sizeText, type ImageFile } from '@/lib/model'
import { cn } from '@/lib/utils'

type Props = {
  files: ImageFile[]
  busy: boolean
  importing: boolean
  dragging: boolean
  setDragging: (value: boolean) => void
  importNative: () => Promise<void>
  importBrowser: (files: File[]) => Promise<void>
  removeImages: (ids: string[]) => Promise<void>
}

export function ImagePanel({ files, busy, importing, dragging, setDragging, importNative, importBrowser, removeImages }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <section className="panel flex flex-col" aria-labelledby="images-title">
      <div className="panel-heading">
        <h2 id="images-title" className="flex items-center gap-2.5 font-semibold">原始图片<Badge variant="secondary">{files.length}</Badge></h2>
        <Button variant="ghost" size="sm" disabled={busy || !files.length} onClick={() => void removeImages(files.map(file => file.id))}>清空列表</Button>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <button
          type="button"
          disabled={busy}
          className={cn('group flex min-h-44 w-full flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-primary/30 bg-accent/30 px-4 py-7 text-center transition-colors hover:border-primary hover:bg-accent/70 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary disabled:cursor-default disabled:opacity-60', dragging && 'border-primary bg-accent ring-2 ring-primary/20')}
          onClick={() => { if (native) void importNative(); else inputRef.current?.click() }}
          onDragOver={event => { if (!native) { event.preventDefault(); if (!busy) setDragging(true) } }}
          onDragLeave={() => { if (!native) setDragging(false) }}
          onDrop={event => {
            event.preventDefault()
            setDragging(false)
            if (!native && !busy) void importBrowser(Array.from(event.dataTransfer.files))
          }}
        >
          <span className="relative text-primary">
            {importing ? <LoaderCircle className="size-10 animate-spin" /> : <Images className="size-10" strokeWidth={1.25} />}
            {!importing && <span className="absolute -right-2 -bottom-1 grid size-5 place-items-center rounded-full bg-primary text-white ring-4 ring-card"><Plus className="size-3" /></span>}
          </span>
          <span className="text-sm font-semibold">{importing ? '正在导入图片…' : dragging ? '松开以添加图片' : '点击选择或拖入图片'}</span>
        </button>
        <p className="mt-3 text-center text-xs leading-5 text-muted-foreground">PNG / JPEG / WebP / AVIF · 单张 ≤ 20 MB · 最多 20 张 · 共 ≤ 100 MB</p>
        {files.length > 0 && <>
        <div className="mt-6 mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>待处理队列</span><span className="tabular-nums">{sizeText(files.reduce((sum, file) => sum + file.size, 0))} / 100 MB</span>
        </div>
        <div className="max-h-[420px] divide-y overflow-y-auto" aria-label="图片队列">
          {files.map(file => <div key={file.id} className="flex items-center gap-3 py-3">
            <img src={file.preview} alt={file.name} className="size-11 shrink-0 rounded-md border bg-muted object-contain" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium" title={file.name}>{file.name}</p><p className="mt-1 text-xs text-muted-foreground tabular-nums">{file.width > 0 && `${file.width} × ${file.height} · `}{sizeText(file.size)}</p></div>
            <span className={cn('shrink-0 text-xs text-muted-foreground', file.status?.includes('失败') && 'text-destructive', file.status === '处理中' && 'text-primary')}>{file.status ?? '待处理'}</span>
            <Button variant="ghost" size="icon-xs" disabled={busy} aria-label={`移除 ${file.name}`} onClick={() => void removeImages([file.id])}><X /></Button>
          </div>)}
        </div>
        </>}
      </div>
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif" multiple hidden onChange={event => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        void importBrowser(files)
      }} />
    </section>
  )
}
