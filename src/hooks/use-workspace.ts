import { useState } from 'react'
import { dimensions, errorText, type ImageFile, type Notify, type SizeRow } from '@/lib/model'

export function useWorkspace(notify: Notify) {
  const [files, setFiles] = useState<ImageFile[]>([])
  const [rows, setRows] = useState<SizeRow[]>([])
  const [importing, setImporting] = useState(false)
  const [dragging, setDragging] = useState(false)

  async function importImages(list: File[]) {
    if (importing) return
    setImporting(true)
    const added: ImageFile[] = []
    const errors: string[] = []
    let total = files.reduce((sum, file) => sum + file.size, 0)
    try {
      for (const file of list) {
        if (files.length + added.length >= 20 || file.size === 0 || file.size > 20 * 1024 * 1024 ||
          total + file.size > 100 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp', 'image/avif'].includes(file.type)) {
          errors.push(`${file.name}：格式或大小超出限制。`)
          continue
        }
        try {
          const preview = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result))
            reader.onerror = () => reject(new Error('无法读取图片。'))
            reader.readAsDataURL(file)
          })
          added.push({ id: crypto.randomUUID(), name: file.name, size: file.size, preview, ...await dimensions(preview) })
          total += file.size
        } catch (error) { errors.push(`${file.name}：${errorText(error)}`) }
      }
      setFiles(current => [...current, ...added])
      if (errors.length) notify(errors.join('\n'), true)
    } finally { setImporting(false) }
  }

  function removeImages(ids: string[]) {
    setFiles(current => current.filter(file => !ids.includes(file.id)))
  }

  return { files, rows, changeRows: setRows, importing, dragging, setDragging, importImages, removeImages }
}
