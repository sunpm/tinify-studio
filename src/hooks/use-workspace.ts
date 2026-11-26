import { useState } from 'react'
import { IMAGE_TYPES, MAX_IMAGE_BYTES } from '@/lib/image-limits'
import { dimensions, errorText, type ImageFile, type Notify, type SizeRow } from '@/lib/model'

export function useWorkspace(notify: Notify) {
  const [files, setFiles] = useState<ImageFile[]>([])
  const [rows, setRows] = useState<SizeRow[]>([])
  const [importing, setImporting] = useState(false)
  const [compressingId, setCompressingId] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  async function importImages(list: File[]) {
    if (importing) return
    setImporting(true)
    const added: ImageFile[] = []
    const errors: string[] = []
    let total = files.reduce((sum, file) => sum + file.source.size, 0)
    try {
      for (const file of list) {
        if (files.length + added.length >= 20 || file.size === 0 || file.size > MAX_IMAGE_BYTES ||
          total + file.size > 100 * 1024 * 1024 || !IMAGE_TYPES.includes(file.type)) {
          errors.push(`${file.name}：格式或大小超出限制。`)
          continue
        }
        const preview = URL.createObjectURL(file)
        const size = await dimensions(preview)
        added.push({ id: crypto.randomUUID(), source: file, preview, ...size })
        total += file.size
      }
      setFiles(current => [...current, ...added])
      if (errors.length) notify(errors.join('\n'), true)
    } finally { setImporting(false) }
  }

  function removeImages(ids: string[]) {
    for (const file of files.filter(file => ids.includes(file.id))) {
      URL.revokeObjectURL(file.preview)
      if (file.output) URL.revokeObjectURL(file.output.url)
    }
    setFiles(current => current.filter(file => !ids.includes(file.id)))
  }

  async function compressImage(file: ImageFile) {
    setCompressingId(file.id)
    try {
      const response = await fetch('/api/compress', { method: 'POST', body: file.source })
      if (!response.ok) throw new Error((await response.text()) || `压缩失败（${response.status}）。`)
      const blob = await response.blob()
      const output = { url: URL.createObjectURL(blob), size: blob.size }
      setFiles(current => current.map(item => item.id === file.id ? { ...item, output } : item))
    } catch (error) {
      notify(`${file.source.name}：${errorText(error)}`, true)
    } finally { setCompressingId(null) }
  }

  return { files, rows, changeRows: setRows, importing, compressingId, compressImage, dragging, setDragging, importImages, removeImages }
}
