import { CLOUD_IMAGE_BYTES, LOCAL_IMAGE_BYTES, validDimension } from './image-limits'

declare const __CLOUD_DEPLOYMENT__: boolean
export const uploadLimit = __CLOUD_DEPLOYMENT__
  ? { bytes: CLOUD_IMAGE_BYTES, label: '4.5 MB' }
  : { bytes: LOCAL_IMAGE_BYTES, label: '20 MB' }

export const methods = {
  fit: '完整放入',
  cover: '智能裁剪',
  thumb: '主体缩略图',
  width: '按宽缩放',
  height: '按高缩放',
} as const

export type ResizeMode = keyof typeof methods
export type SizeRow = { label: string; width: number; height: number; mode: ResizeMode }
export type PresetGroup = { id: string; name: string; sizes: SizeRow[] }
export type ResizeSpec = {
  label: string
  method: 'fit' | 'cover' | 'thumb' | 'scale'
  width: number | null
  height: number | null
}
export type ImageFile = {
  id: string; source: File; preview: string; width: number; height: number
  output?: { url: string; size: number }
}
export type Job = { key: string; file: ImageFile; spec: ResizeSpec }
export type OutputVersion = {
  key: string; fileId: string; name: string; blob: Blob; url: string; width: number; height: number
}
export type Notify = (message: string, error?: boolean) => void

export const GROUP_STORAGE_KEY = 'tinify-preset-groups'
export const quickSizes: SizeRow[] = [
  { label: '方形图片', width: 800, height: 800, mode: 'cover' },
  { label: '横版图片', width: 1200, height: 800, mode: 'fit' },
  { label: '商品缩略图', width: 300, height: 300, mode: 'thumb' },
]

function validSizes(value: unknown): value is SizeRow[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 10 && value.every(row =>
    row && typeof row === 'object' && typeof row.label === 'string' && row.label.length <= 40 &&
    Object.hasOwn(methods, row.mode) && validDimension(row.width) && validDimension(row.height))
}

export function readGroups(): PresetGroup[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(GROUP_STORAGE_KEY) ?? '[]')
    if (Array.isArray(value)) {
      const ids = new Set<string>()
      return value.filter((group): group is PresetGroup => {
        if (!group || typeof group.id !== 'string' || !group.id || ids.has(group.id) ||
          typeof group.name !== 'string' || !group.name.trim() || group.name.length > 40 || !validSizes(group.sizes)) return false
        ids.add(group.id)
        return true
      })
    }
  } catch { /* Saved groups are optional; invalid data never blocks startup. */ }
  return []
}

export function getSpecs(rows: SizeRow[]): ResizeSpec[] {
  if (!rows.length || rows.length > 10) throw new Error('请配置 1–10 个输出尺寸。')
  return rows.map((row, index) => {
    const width = row.mode === 'height' ? null : row.width
    const height = row.mode === 'width' ? null : row.height
    if ((width !== null && !validDimension(width)) || (height !== null && !validDimension(height))) {
      throw new Error(`第 ${index + 1} 个尺寸须为 1–10000 的整数。`)
    }
    return { label: row.label, method: row.mode === 'width' || row.mode === 'height' ? 'scale' : row.mode, width, height }
  })
}

export function snapshotSizes(rows: SizeRow[]): SizeRow[] {
  getSpecs(rows)
  return rows.map(row => ({
    ...row,
    // Single-axis resizing does not use the other dimension, but saves a valid value for later editing.
    width: validDimension(row.width) ? row.width : 800,
    height: validDimension(row.height) ? row.height : 800,
  }))
}

export function getJobs(files: ImageFile[], rows: SizeRow[]): Job[] {
  const unique = new Map<string, Job>()
  const specs = getSpecs(rows)
  for (const file of files) for (const spec of specs) {
    const key = JSON.stringify([file.id, spec.method, spec.width, spec.height])
    unique.set(key, { key, file, spec })
  }
  return [...unique.values()]
}

export function sizeText(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function sizeLabel(row: SizeRow) {
  if (row.mode === 'width') return `宽 ${row.width} px`
  if (row.mode === 'height') return `高 ${row.height} px`
  return `${row.width} × ${row.height}`
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function dimensions(preview: string): Promise<{ width: number; height: number }> {
  return new Promise(resolve => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => resolve({ width: 0, height: 0 })
    image.src = preview
  })
}
