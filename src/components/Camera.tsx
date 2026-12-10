import { useEffect, useRef, useState } from 'react'
import { sfx, vibrate } from '../lib/sfx'

// In-app camera (getUserMedia): avoids leaving the page, which can reload the tab on Android
export function Camera({ onShot, onClose, onFallback }: {
  onShot: (b: Blob) => void; onClose: () => void; onFallback: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [err, setErr] = useState('')
  const [flash, setFlash] = useState(false)
  const [count, setCount] = useState(0)

  useEffect(() => {
    let s: MediaStream | null = null
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false })
      .then(st => { s = st; setStream(st); if (video.current) { video.current.srcObject = st; video.current.play().catch(() => {}) } })
      .catch(() => setErr('No se pudo abrir la cámara. Revisa los permisos o usa la cámara del sistema.'))
    return () => { s?.getTracks().forEach(t => t.stop()) }
  }, [facing])

  function shoot() {
    const v = video.current
    if (!v || !v.videoWidth) return
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight
    c.getContext('2d')!.drawImage(v, 0, 0)
    c.toBlob(b => { if (b) { onShot(b); setCount(n => n + 1) } }, 'image/jpeg', 0.85)
    sfx.forge(); vibrate(40); setFlash(true); setTimeout(() => setFlash(false), 180)
  }

  return (
    <div className="camera">
      {err ? (
        <div className="center-col panel">
          <p>{err}</p>
          <button className="btn btn-fire" onClick={() => { onClose(); onFallback() }}>📷 Usar cámara del sistema</button>
          <button className="btn btn-ghost" onClick={onClose}>Cerrar</button>
        </div>
      ) : (
        <>
          <video ref={video} playsInline muted className={facing === 'user' ? 'mirror' : ''} />
          {flash && <div className="cam-flash" />}
          <div className="cam-frame" />
          <div className="cam-top">{count > 0 ? `${count} foto${count > 1 ? 's' : ''} enviada${count > 1 ? 's' : ''} a la IA ✨` : 'Apunta a un objeto (¡o a un amigo!)'}</div>
          <div className="cam-controls">
            <button className="btn btn-ghost" onClick={onClose}>✕ Listo</button>
            <button className="shutter" onClick={shoot} disabled={!stream} aria-label="Tomar foto" />
            <button className="btn btn-ghost" onClick={() => setFacing(f => f === 'user' ? 'environment' : 'user')}>🔄</button>
          </div>
        </>
      )}
    </div>
  )
}
