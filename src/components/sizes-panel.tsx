import { useRef, useState, type FormEvent } from 'react'
import { Bookmark, Check, FolderOpen, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  errorText, GROUP_STORAGE_KEY, methods, quickSizes, readGroups, sizeLabel, snapshotSizes,
  type Notify, type PresetGroup, type ResizeMode, type SizeRow,
} from '@/lib/model'

type Props = { rows: SizeRow[]; onChange: (rows: SizeRow[]) => void; busy: boolean; error: string; notify: Notify }

export function SizesPanel({ rows, onChange, busy, error, notify }: Props) {
  const [groups, setGroups] = useState(readGroups)
  const [selectedId, setSelectedId] = useState('')
  const [dialog, setDialog] = useState<'save' | 'rename' | 'delete' | 'update' | null>(null)
  const [name, setName] = useState('')
  const [dialogError, setDialogError] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const selected = groups.find(group => group.id === selectedId)
  const matches = selected && JSON.stringify(selected.sizes) === JSON.stringify(rows)

  function persist(next: PresetGroup[]) {
    // Persist first: never report success when the browser cannot save the group.
    localStorage.setItem(GROUP_STORAGE_KEY, JSON.stringify(next))
    setGroups(next)
  }

  function openDialog(action: NonNullable<typeof dialog>) {
    setDialogError('')
    setName(action === 'rename' ? selected?.name ?? '' : '')
    setDialog(action)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    try {
      if (dialog === 'delete' && selected) {
        persist(groups.filter(group => group.id !== selected.id))
        setSelectedId('')
        notify(`已删除预设「${selected.name}」，当前尺寸保留。`)
      } else if (dialog === 'update' && selected) {
        const sizes = snapshotSizes(rows)
        persist(groups.map(group => group.id === selected.id ? { ...group, sizes } : group))
        notify(`已更新预设「${selected.name}」。`)
      } else {
        const trimmed = name.trim()
        if (!trimmed || trimmed.length > 40) throw new Error('请输入 1–40 个字符的预设名称。')
        if (groups.some(group => group.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase() &&
          !(dialog === 'rename' && group.id === selectedId))) throw new Error('这个名称已经存在，请换一个名称。')
        if (dialog === 'rename' && selected) {
          persist(groups.map(group => group.id === selected.id ? { ...group, name: trimmed } : group))
          notify(`预设已重命名为「${trimmed}」。`)
        } else if (dialog === 'save') {
          const group = { id: crypto.randomUUID(), name: trimmed, sizes: snapshotSizes(rows) }
          persist([...groups, group])
          setSelectedId(group.id)
          notify(`已保存预设「${trimmed}」，包含 ${group.sizes.length} 个尺寸。`)
        }
      }
      setDialog(null)
    } catch (err) {
      setDialogError(err instanceof DOMException ? '本机存储不可用或已满，预设未保存。请释放空间后重试。' : errorText(err))
    }
  }

  function addSize(preset?: SizeRow) {
    if (busy || rows.length >= 10) return
    if (preset && rows.some(row => row.width === preset.width && row.height === preset.height && row.mode === preset.mode)) {
      notify('这个尺寸已经在列表中了。')
      return
    }
    const previous = rows.findLast(row => row.label === '自定义尺寸') ?? rows.at(-1) ?? { width: 800, height: 800, mode: 'fit' as const }
    onChange([...rows, preset ? { ...preset } : { ...previous, label: '自定义尺寸' }])
    requestAnimationFrame(() => listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest' }))
  }

  function updateRow(index: number, changes: Partial<SizeRow>) {
    onChange(rows.map((row, i) => i === index ? { ...row, ...changes } : row))
  }

  return (
    <section className="panel" aria-labelledby="sizes-title">
      <div className="panel-heading">
        <h2 id="sizes-title" className="font-semibold">输出尺寸</h2>
        <span className="text-xs text-muted-foreground">{rows.length} / 10 个尺寸 · 单位 px</span>
      </div>

      <div className="space-y-5 p-5">
        <div className="rounded-lg border border-primary/15 bg-accent/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><Bookmark className="size-4 text-primary" />尺寸预设组</h3>
            <Button variant="ghost" size="sm" disabled={busy || !rows.length || Boolean(error)} onClick={() => openDialog('save')} className="h-7 text-primary">
              <Plus />保存为预设
            </Button>
          </div>
          {groups.length > 0 && (
            <>
              <div className="mt-3 flex gap-2">
                <Select value={selectedId} onValueChange={setSelectedId} disabled={busy}>
                  <SelectTrigger className="min-w-0 flex-1 bg-card" aria-label="选择尺寸预设组"><SelectValue placeholder="选择已保存的预设组" /></SelectTrigger>
                  <SelectContent position="popper" align="start">
                    {groups.map(group => <SelectItem key={group.id} value={group.id}>{group.name}（{group.sizes.length} 个尺寸）</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button variant="outline" disabled={busy || !selected} onClick={() => {
                  if (!selected) return
                  onChange(selected.sizes.map(row => ({ ...row })))
                  notify(`已加载「${selected.name}」的 ${selected.sizes.length} 个尺寸。`)
                }}><FolderOpen />加载</Button>
              </div>
              {selected && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs leading-5 text-muted-foreground">{selected.sizes.map(sizeLabel).join(' / ')}</p>
                  <div className="flex flex-wrap items-center gap-1">
                    {matches ? <span className="mr-auto flex items-center gap-1 text-xs text-primary"><Check className="size-3.5" />尺寸一致</span> :
                      <span className="mr-auto text-xs text-muted-foreground">尺寸不同</span>}
                    <Button variant="ghost" size="xs" disabled={busy || !rows.length || Boolean(error) || matches} onClick={() => openDialog('update')}><Save />更新预设</Button>
                    <Button variant="ghost" size="xs" disabled={busy} onClick={() => openDialog('rename')}><Pencil />重命名</Button>
                    <Button variant="ghost" size="icon-xs" disabled={busy} onClick={() => openDialog('delete')} aria-label={`删除预设 ${selected.name}`} title="删除预设"><Trash2 /></Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">快速添加</span>
          {quickSizes.map((preset, index) => (
            <Button key={preset.label} variant="outline" size="xs" disabled={busy || rows.length >= 10} onClick={() => addSize(preset)} className="bg-card">
              {['方形', '横版', '缩略图'][index]} {preset.width}×{preset.height}
            </Button>
          ))}
        </div>

        {rows.length > 0 && <div ref={listRef} className="max-h-[400px] space-y-3 overflow-y-auto pr-1" aria-label="当前输出尺寸">
          {rows.map((row, index) => (
            <div key={index} className="rounded-lg border bg-card p-3.5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5"><Badge variant="secondary" className="tabular-nums">{index + 1}</Badge><span className="text-sm font-medium">{row.label}</span></div>
                <Button variant="ghost" size="icon-xs" aria-label={`删除尺寸 ${index + 1}`} disabled={busy} onClick={() => onChange(rows.filter((_, i) => i !== index))}><X /></Button>
              </div>
              <div className="grid grid-cols-[1fr_12px_1fr] items-end gap-2 sm:grid-cols-[1fr_12px_1fr_1.45fr]">
                <label className="min-w-0"><span className="field-label">宽度</span><Input type="number" min={1} max={10000} step={1} value={Number.isFinite(row.width) ? row.width : ''} disabled={busy || row.mode === 'height'} aria-label={`尺寸 ${index + 1} 宽度`} onChange={event => updateRow(index, { width: event.target.valueAsNumber })} className="bg-background/50 tabular-nums" /></label>
                <span className="pb-2 text-center text-muted-foreground">×</span>
                <label className="min-w-0"><span className="field-label">高度</span><Input type="number" min={1} max={10000} step={1} value={Number.isFinite(row.height) ? row.height : ''} disabled={busy || row.mode === 'width'} aria-label={`尺寸 ${index + 1} 高度`} onChange={event => updateRow(index, { height: event.target.valueAsNumber })} className="bg-background/50 tabular-nums" /></label>
                <div className="col-span-3 min-w-0 sm:col-span-1">
                  <label className="field-label" htmlFor={`resize-mode-${index}`}>缩放方式</label>
                  <Select value={row.mode} disabled={busy} onValueChange={value => updateRow(index, { mode: value as ResizeMode })}>
                    <SelectTrigger id={`resize-mode-${index}`} aria-label={`尺寸 ${index + 1} 缩放方式`} className="w-full bg-background/50"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(methods).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          ))}
        </div>}
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <Button variant="outline" className="w-full border-dashed bg-transparent" disabled={busy || rows.length >= 10} onClick={() => addSize()}><Plus />添加自定义尺寸</Button>
      </div>

      <Dialog open={dialog !== null} onOpenChange={open => { if (!open) setDialog(null) }}>
        <DialogContent className="bg-card">
          <form onSubmit={submit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>{{ save: '保存尺寸预设组', rename: '重命名预设组', delete: '删除预设组', update: '更新预设组' }[dialog ?? 'save']}</DialogTitle>
              <DialogDescription>
                {dialog === 'delete' ? `删除「${selected?.name}」？` :
                  dialog === 'update' ? `用当前尺寸覆盖「${selected?.name}」。` :
                    dialog === 'rename' ? '输入新名称。' : `保存当前 ${rows.length} 个尺寸。`}
              </DialogDescription>
            </DialogHeader>
            {(dialog === 'save' || dialog === 'rename') && (
              <label className="block"><span className="field-label">预设名称</span><Input aria-label="预设名称" autoFocus maxLength={40} required placeholder="例如：商品详情图" value={name} onChange={event => { setName(event.target.value); setDialogError('') }} /></label>
            )}
            {(dialog === 'save' || dialog === 'update') && <div className="max-h-44 space-y-2 overflow-y-auto rounded-md bg-muted p-3">
              {rows.map((row, index) => <div key={index} className="flex justify-between gap-4 text-xs"><span>{sizeLabel(row)}</span><span className="text-muted-foreground">{methods[row.mode]}</span></div>)}
            </div>}
            {dialogError && <p role="alert" className="text-sm text-destructive">{dialogError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialog(null)}>取消</Button>
              <Button type="submit" variant={dialog === 'delete' ? 'destructive' : 'default'} disabled={busy}>
                {dialog === 'delete' ? '确认删除' : dialog === 'update' ? '确认更新' : dialog === 'rename' ? '保存名称' : '保存预设'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  )
}
