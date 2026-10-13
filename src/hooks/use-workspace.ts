import { useCallback, useEffect, useRef, useState } from 'react'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { backend, native } from '@/lib/backend'
import {
  dimensions, errorText, getJobs,
  type Failure, type ImageFile, type Notify, type Result, type SizeRow,
} from '@/lib/model'

type Activity = 'idle' | 'import' | 'remove' | 'process' | 'export' | 'clear' | 'key'

export function useWorkspace(notify: Notify) {
  const [files, setFiles] = useState<ImageFile[]>([])
  const [rows, setRows] = useState<SizeRow[]>([])
  const [results, setResults] = useState<Result[]>([])
  const [failures, setFailures] = useState<Failure[]>([])
  const [hasKey, setHasKey] = useState(false)
  const [loadingKey, setLoadingKey] = useState(native)
  const [activity, setActivity] = useState<Activity>('idle')
  const [dragging, setDragging] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number; text: string } | null>(null)
  const locked = useRef(false)
  const stopped = useRef(false)

  const begin = useCallback((next: Activity) => {
    if (locked.current) return false
    locked.current = true
    setActivity(next)
    return true
  }, [])
  const finish = useCallback(() => {
    locked.current = false
    setActivity('idle')
  }, [])

  const importNative = useCallback(async (paths?: string[]) => {
    if (!begin('import')) return
    try {
      const report = await backend.importImages(paths)
      const imported = await Promise.all(report.files.map(async file => ({ ...file, ...await dimensions(file.preview) })))
      setFiles(current => [...current, ...imported])
      if (report.errors.length) notify(report.errors.join('\n'), true)
    } catch (error) { notify(errorText(error), true) }
    finally { finish() }
  }, [begin, finish, notify])

  useEffect(() => {
    if (!native) return
    let disposed = false
    let unlisten: (() => void) | undefined
    backend.keyStatus().then(status => {
      if (!disposed) setHasKey(status)
    }).catch(error => { if (!disposed) notify(errorText(error), true) })
      .finally(() => { if (!disposed) setLoadingKey(false) })
    getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (disposed) return
      setDragging(!locked.current && (payload.type === 'enter' || payload.type === 'over'))
      if (payload.type === 'drop') void importNative(payload.paths)
    }).then(off => { if (disposed) off(); else unlisten = off })
      .catch(error => { if (!disposed) notify(`拖放不可用，请点击选择图片：${errorText(error)}`, true) })
    return () => { disposed = true; unlisten?.() }
  }, [importNative, notify])

  function changeRows(next: SizeRow[]) {
    if (locked.current) return
    setRows(next)
  }

  async function importBrowser(list: File[]) {
    if (!begin('import')) return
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
    } finally { finish() }
  }

  async function removeImages(ids: string[]) {
    if (!begin('remove')) return
    try {
      for (const id of ids) {
        if (native) await backend.removeImage(id)
        setFiles(current => current.filter(file => file.id !== id))
      }
    } catch (error) { notify(errorText(error), true) }
    finally { finish() }
  }

  async function saveKey(key: string, remember: boolean) {
    if (loadingKey || !begin('key')) throw new Error('请等待当前操作完成。')
    try {
      if (native) await backend.saveKey(key, remember)
      setHasKey(true)
      notify(native ? 'API Key 已设置。' : '预览状态已更新，密钥未保存。')
    } finally { finish() }
  }

  async function forgetKey() {
    if (loadingKey || !begin('key')) throw new Error('请等待当前操作完成。')
    try {
      if (native) await backend.forgetKey()
      setHasKey(false)
      notify(native ? '密钥已移除。' : '预览密钥状态已清除。')
    } finally { finish() }
  }

  async function start() {
    if (locked.current) return
    if (!files.length) { notify('请先添加图片。'); return }
    if (!native) { notify('这是界面预览，请打开桌面应用连接 TinyPNG。'); return }
    if (!hasKey) { notify('请先设置 API Key。', true); return }
    let jobs
    try { jobs = getJobs(files, rows).filter(job => !results.some(result => result.key === job.key)) }
    catch (error) { notify(errorText(error), true); return }
    if (!jobs.length || !begin('process')) return
    stopped.current = false
    setStopping(false)
    setFailures([])
    const failed: Failure[] = []
    let done = 0
    const setStatus = (id: string, status: ImageFile['status']) =>
      setFiles(current => current.map(file => file.id === id ? { ...file, status } : file))
    setFiles(current => current.map(file => jobs.some(job => job.file.id === file.id) ? { ...file, status: '待处理' } : file))
    try {
      // Keep requests sequential. Retry only unfinished variants, preserving successful outputs.
      for (const job of jobs) {
        if (stopped.current) break
        setStatus(job.file.id, '处理中')
        setProgress({ done, total: jobs.length, text: `${done + 1} / ${jobs.length} · ${job.file.name} · ${job.spec.label}` })
        try {
          const result = await backend.processImage(job.file.id, job.spec)
          setResults(current => [...current, { ...result, key: job.key, fileName: job.file.name, spec: job.spec }])
          setStatus(job.file.id, failed.some(item => item.file.id === job.file.id) ? '部分失败' : '已处理')
          if (result.count !== null) setCount(result.count)
        } catch (error) {
          const message = errorText(error)
          failed.push({ ...job, message })
          setFailures([...failed])
          setStatus(job.file.id, '失败')
          if (/HTTP (401|402|429)/.test(message)) { stopped.current = true; notify(message, true) }
        }
        done += 1
        setProgress(current => current ? { ...current, done } : current)
      }
    } finally {
      setProgress({ done, total: jobs.length, text: `${stopped.current ? '队列已停止' : '处理完成'} · ${done - failed.length} 项成功${failed.length ? ` · ${failed.length} 项失败` : ''}` })
      finish()
      if (!stopped.current) notify(failed.length ? '部分处理失败，可重试未完成的版本。' : '处理完成。', Boolean(failed.length))
    }
  }

  function stop() {
    stopped.current = true
    setStopping(true)
  }

  async function exportResults(ids: string[], zip: boolean) {
    if (!begin('export')) return
    try {
      const path = await backend.exportResults(ids, zip)
      if (path) notify(`已保存到\n${path}`)
    } catch (error) { notify(errorText(error), true) }
    finally { finish() }
  }

  async function clearResults() {
    if (!begin('clear')) return
    try {
      if (native) await backend.clearResults()
      setResults([])
      setFailures([])
      setProgress(null)
      setFiles(current => current.map(file => ({ ...file, status: '待处理' })))
    } catch (error) { notify(errorText(error), true) }
    finally { finish() }
  }

  return {
    files, rows, results, failures, hasKey, loadingKey, activity, busy: activity !== 'idle',
    dragging, setDragging, stopping, count, progress,
    changeRows, importNative, importBrowser, removeImages, saveKey, forgetKey, start, stop, exportResults, clearResults,
  }
}
