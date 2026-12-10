import { useRef, useState } from 'react'
import { generateCard } from '../lib/api'
import type { Card } from '../lib/game'
import { CardView } from './CardView'
import { sfx, vibrate } from '../lib/sfx'
import { Camera } from './Camera'

// Take photos / pick images -> AI turns them into cards
export function Snap({ userId, onCreated, max = 5, compact }: {
  userId: string; onCreated: (c: Card) => void; max?: number; compact?: boolean
}) {
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(0)
  const [made, setMade] = useState<Card[]>([])
  const [err, setErr] = useState('')
  const [cam, setCam] = useState(false)

  async function handle(files: FileList | Blob[] | null) {
    if (!files?.length) return
    setErr('')
    const list = Array.from(files as ArrayLike<Blob>).slice(0, max)
    setBusy(b => b + list.length); sfx.click()
    await Promise.all(list.map(async f => {
      try {
        const name = f instanceof File ? f.name : ''
        const c = await generateCard(f, !name || name.startsWith('image') || /^\d|IMG|PXL|DSC/i.test(name) ? '' : name, userId)
        setMade(m => [c, ...m]); onCreated(c); sfx.forge(); vibrate([30, 40, 80])
      } catch (e: any) { console.error(e); setErr('No se pudo crear la carta: ' + (e?.message || e)) }
      finally { setBusy(b => b - 1) }
    }))
  }

  return (
    <div className="snap">
      <div className="snap-actions">
        <button className="btn btn-fire" onClick={() => ('mediaDevices' in navigator) ? setCam(true) : camRef.current?.click()}>📸 Tomar foto</button>
        <button className="btn" onClick={() => galRef.current?.click()}>🖼️ Elegir fotos (hasta {max})</button>
      </div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={e => { handle(e.target.files); e.target.value = '' }} />
      <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={e => { handle(e.target.files); e.target.value = '' }} />
      {cam && <Camera onShot={b => handle([b])} onClose={() => setCam(false)} onFallback={() => camRef.current?.click()} />}
      {busy > 0 && <div className="forging"><div className="spinner" /> La IA está forjando {busy} carta{busy > 1 ? 's' : ''}…</div>}
      {err && <div className="error">{err}</div>}
      {!compact && made.length > 0 && (
        <div className="grid">{made.map(c => <div key={c.id} className="reveal"><CardView card={c} size="lg" /></div>)}</div>
      )}
    </div>
  )
}
