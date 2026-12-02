import { useRef, useState } from 'react'
import { IMAGE_TYPES } from '@/lib/image-limits'
import { dimensions, errorText, uploadLimit, type ImageFile, type Job, type Notify, type OutputVersion, type ResizeSpec, type SizeRow } from '@/lib/model'

async function requestImage(path: string, init?: RequestInit) {
  const response = await fetch(path, init)
  if (!response.ok) throw new Error((await response.text()) || `处理失败（${response.status}）。`)
  return response
}

function versionName(job: Job, type: string, usedNames: Set<string>) {
  const { method, width, height } = job.spec
  const stem = job.file.source.name.replace(/\.[^.]+$/, '').replace(/[\\/<>:"|?*\p{Cc}]/gu, '_') || 'image'
  const size = width && height ? `${width}x${height}` : width ? `w${width}` : `h${height}`
  const base = `${stem}-${size}-${method}`
  const ext = type === 'image/jpeg' ? 'jpg' : type.split('/')[1]
  let name = `${base}.${ext}`
  for (let n = 2; usedNames.has(name.toLowerCase()); n++) name = `${base} (${n}).${ext}`
  usedNames.add(name.toLowerCase())
  return name
}

export function useWorkspace(notify: Notify) {
  const [files, setFiles] = useState<ImageFile[]>([])
  const [rows, setRows] = useState<SizeRow[]>([])
  const [importing, setImporting] = useState(false)
  const [compressingId, setCompressingId] = useState<string | null>(null)
  const sources = useRef(new Map<string, string>())
  const [versions, setVersions] = useState<OutputVersion[]>([])
  const [generation, setGeneration] = useState('')
  const [dragging, setDragging] = useState(false)

  async function importImages(list: File[]) {
    if (importing) return
    setImporting(true)
    const added: ImageFile[] = []
    const errors: string[] = []
    let total = files.reduce((sum, file) => sum + file.source.size, 0)
    try {
      for (const file of list) {
        if (file.size > uploadLimit.bytes) {
          errors.push(`${file.name}：单张图片不能超过 ${uploadLimit.label}。`)
          continue
        }
        if (files.length + added.length >= 20 || file.size === 0 ||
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
      sources.current.delete(file.id)
    }
    for (const version of versions) {
      if (ids.includes(version.fileId)) URL.revokeObjectURL(version.url)
    }
    setVersions(current => current.filter(version => !ids.includes(version.fileId)))
    setFiles(current => current.filter(file => !ids.includes(file.id)))
  }

  async function fetchOutput(file: ImageFile, spec?: ResizeSpec) {
    let source = sources.current.get(file.id)
    if (!source) {
      const upload = await requestImage('/api/sources', { method: 'POST', body: file.source })
      source = await upload.text()
      sources.current.set(file.id, source)
    }
    const url = `/api/sources/${encodeURIComponent(source)}`
    return requestImage(url, spec && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: spec.method, width: spec.width, height: spec.height }),
    })
  }

  async function compressImage(file: ImageFile) {
    setCompressingId(file.id)
    try {
      const response = await fetchOutput(file)
      const blob = await response.blob()
      const output = { url: URL.createObjectURL(blob), size: blob.size }
      setFiles(current => current.map(item => item.id === file.id ? { ...item, output } : item))
    } catch (error) {
      notify(`${file.source.name}：${errorText(error)}`, true)
    } finally { setCompressingId(null) }
  }

  async function generate(pending: Job[]) {
    const names = new Set(versions.map(version => version.name.toLowerCase()))
    for (const [index, job] of pending.entries()) {
      setGeneration(`生成中 ${index + 1}/${pending.length}`)
      try {
        const response = await fetchOutput(job.file, job.spec)
        const blob = await response.blob()
        const url = URL.createObjectURL(blob)
        const width = Number(response.headers.get('Image-Width'))
        const height = Number(response.headers.get('Image-Height'))
        const size = width && height ? { width, height } : await dimensions(url)
        const version = { key: job.key, fileId: job.file.id, name: versionName(job, blob.type, names), blob, url, ...size }
        setVersions(current => [...current, version])
      } catch (error) {
        notify(`${job.file.source.name} · ${job.spec.label}：${errorText(error)}`, true)
        break
      }
    }
    setGeneration('')
  }

  return {
    files, rows, changeRows: setRows, importing, compressingId, compressImage, versions, generation, generate,
    busy: importing || compressingId !== null || Boolean(generation), dragging, setDragging, importImages, removeImages,
  }
}
