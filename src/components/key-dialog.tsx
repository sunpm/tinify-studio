import { useState, type FormEvent } from 'react'
import { KeyRound, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { native } from '@/lib/backend'
import { errorText } from '@/lib/model'

type Props = {
  onClose: () => void
  hasKey: boolean
  saveKey: (key: string, remember: boolean) => Promise<void>
  forgetKey: () => Promise<void>
}

export function KeyDialog({ onClose, hasKey, saveKey, forgetKey }: Props) {
  const [key, setKey] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setError('')
    if (!/^[A-Za-z0-9_-]{8,128}$/.test(key.trim())) { setError('API Key 格式不正确，请复制完整密钥。'); return }
    setSaving(true)
    try { await saveKey(key.trim(), remember); setKey(''); onClose() }
    catch (err) { setError(errorText(err)) }
    finally { setSaving(false) }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open && !saving) onClose() }}>
      <DialogContent className="bg-card" showCloseButton={!saving}>
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><KeyRound className="size-5 text-primary" />TinyPNG API Key</DialogTitle>
            <DialogDescription>{native ? '用于连接 TinyPNG。' : '仅预览，不保存或发送密钥。'}</DialogDescription>
          </DialogHeader>
          <label className="block"><span className="field-label">API Key</span><Input aria-label="API Key" type="password" autoComplete="off" spellCheck={false} autoFocus required minLength={8} maxLength={128} value={key} onChange={event => setKey(event.target.value)} disabled={saving} placeholder="粘贴你的 TinyPNG API Key" /></label>
          <div className="flex items-center gap-2.5">
            <Checkbox id="remember-key" checked={remember} onCheckedChange={value => setRemember(value === true)} disabled={saving || !native} />
            <label htmlFor="remember-key" className="text-sm">记住到系统钥匙串</label>
          </div>
          {native && !remember && <p className="text-xs leading-5 text-muted-foreground">仅本次使用，并清除已记住的密钥。</p>}
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
          <DialogFooter className="sm:justify-between">
            {hasKey && <Button type="button" variant="ghost" className="text-destructive" disabled={saving} onClick={async () => {
              if (saving) return
              setSaving(true)
              setError('')
              try { await forgetKey(); setKey(''); onClose() }
              catch (err) { setError(errorText(err)) }
              finally { setSaving(false) }
            }}>移除密钥</Button>}
            <Button type="submit" className="sm:ml-auto" disabled={saving}>{saving && <LoaderCircle className="animate-spin" />}{native ? '保存并生效' : '预览设置状态'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
