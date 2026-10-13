import { invoke as tauriInvoke, isTauri } from '@tauri-apps/api/core'
import type { ImageInfo, ProcessResult, ResizeSpec } from './model'

export const native = isTauri()

function invoke<T>(command: string, args?: Record<string, unknown>) {
  if (!native) return Promise.reject<T>(new Error('请在桌面应用中使用此功能。'))
  return tauriInvoke<T>(command, args)
}

// Command names and argument shapes match the existing Rust backend.
export const backend = {
  keyStatus: () => invoke<boolean>('key_status'),
  saveKey: (key: string, remember: boolean) => invoke<void>('save_key', { key, remember }),
  forgetKey: () => invoke<void>('forget_key'),
  importImages: (paths?: string[]) => invoke<{ files: ImageInfo[]; errors: string[] }>('import_images', { paths: paths ?? null }),
  removeImage: (id: string) => invoke<void>('remove_image', { id }),
  processImage: (id: string, spec: ResizeSpec) => invoke<ProcessResult>('process_image', { id, spec }),
  exportResults: (ids: string[], zip: boolean) => invoke<string | null>('export_results', { ids, zip }),
  clearResults: () => invoke<void>('clear_results'),
}
