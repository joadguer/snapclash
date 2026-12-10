import { useEffect, useMemo, useRef, useState } from 'react'
import { type BattleResult, type Card, type LogEvent, ELEMENT_COLOR } from '../lib/game'
import { supabase } from '../lib/api'
import { sfx, vibrate, isMuted, setMuted } from '../lib/sfx'
import { CardView } from './CardView'

const EMOTES = ['🔥', '😂', '😱', '👏', '💀', '😤', '🤯', '🫡']
const CPU_LINES = ['¡Mis objetos son invencibles!', '¿Eso es todo?', '¡Uy, eso dolió!', 'Tostadora, ¡ataca!', '😤', '¡Revancha!']

type Fx = { id: number; kind: 'dmg' | 'emote' | 'spark'; x: number; y: number; text: string; color?: string; big?: boolean }

export function Arena({ result, nameA, nameB, meIsA, onExit, roomId, cpu }: {
  result: BattleResult; nameA: string; nameB: string; meIsA: boolean; onExit: () => void; roomId?: string; cpu?: boolean
}) {
  const [i, setI] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [fx, setFx] = useState<Fx[]>([])
  const [shake, setShake] = useState(false)
  const [mute, setMute] = useState(isMuted())
  const [taunt, setTaunt] = useState<string | null>(null)
  const fxId = useRef(0)
  const chan = useRef<ReturnType<typeof supabase.channel> | null>(null)
  const log = result.log

  const spawn = (f: Omit<Fx, 'id'>, ttl = 1200) => {
    const id = ++fxId.current
    setFx(xs => [...xs, { ...f, id }])
    setTimeout(() => setFx(xs => xs.filter(x => x.id !== id)), ttl)
  }
  const burst = (side: 'A' | 'B', color: string, n = 10) => {
    for (let k = 0; k < n; k++) spawn({ kind: 'spark', x: (side === 'A' ? 22 : 78) + (Math.random() * 20 - 10), y: 40 + Math.random() * 20, text: '', color }, 700)
  }

  // Realtime emotes between both players
  useEffect(() => {
    if (!roomId) return
    const ch = supabase.channel(`emotes-${roomId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'emote' }, ({ payload }) => {
        sfx.emote()
        spawn({ kind: 'emote', x: payload.side === 'A' ? 22 : 78, y: 70, text: payload.e, big: true }, 1800)
      }).subscribe()
    chan.current = ch
    return () => { supabase.removeChannel(ch) }
  }, [roomId])

  function sendEmote(e: string) {
    const side = meIsA ? 'A' : 'B'
    sfx.emote(); vibrate(15)
    spawn({ kind: 'emote', x: side === 'A' ? 22 : 78, y: 70, text: e, big: true }, 1800)
    chan.current?.send({ type: 'broadcast', event: 'emote', payload: { e, side } })
    if (cpu && Math.random() < 0.6) setTimeout(() => {
      const line = CPU_LINES[Math.floor(Math.random() * CPU_LINES.length)]
      setTaunt(line); sfx.emote(); setTimeout(() => setTaunt(null), 1800)
    }, 600)
  }

  // Play the log step by step with sounds + effects
  useEffect(() => {
    if (i >= log.length) return
    const ev = log[i]
    const delay = (ev.t === 'round' ? 1300 : ev.t === 'roundEnd' ? 1200 : ev.t === 'ko' ? 1000 : 800) / speed
    const t = setTimeout(() => { react(ev); setI(i + 1) }, delay)
    return () => clearTimeout(t)
  }, [i, log, speed])

  function react(ev: LogEvent) {
    if (ev.t === 'round') sfx.round()
    if (ev.t === 'hit') {
      const target = ev.side === 'A' ? 'B' : 'A'
      const atkCard = currentCard(ev.side)
      if (ev.crit) { sfx.crit(); setShake(true); setTimeout(() => setShake(false), 450); vibrate([40, 30, 60]) } else { sfx.hit(); vibrate(25) }
      spawn({ kind: 'dmg', x: target === 'A' ? 22 : 78, y: 30, text: `-${ev.dmg}${ev.crit ? '!' : ''}`, big: ev.crit || ev.mult > 1, color: ev.mult > 1 ? '#ffd23f' : ev.mult < 1 ? '#9aa' : '#ff4d4d' })
      burst(target, atkCard ? ELEMENT_COLOR[atkCard.element] : '#fff', ev.crit ? 18 : 9)
    }
    if (ev.t === 'ability') {
      if (/Curación|Drenaje/.test(ev.text)) sfx.heal(); else sfx.ability()
      const c = currentCard(ev.side)
      burst(ev.side, c ? ELEMENT_COLOR[c.element] : '#fff', 14)
    }
    if (ev.t === 'ko') { sfx.ko(); vibrate(200) }
    if (ev.t === 'end') {
      const won = (ev.winner === 'A' && meIsA) || (ev.winner === 'B' && !meIsA)
      setTimeout(() => (won ? sfx.win() : ev.winner === 'draw' ? sfx.round() : sfx.lose()), 200)
    }
  }

  const state = useMemo(() => {
    let a: Card | null = null, b: Card | null = null, hpA = 0, hpB = 0, round = 0, scoreA = 0, scoreB = 0
    let last: LogEvent | null = null, koA = false, koB = false
    const lines: string[] = []
    for (let k = 0; k < Math.min(i, log.length); k++) {
      const e = log[k]; last = e
      if (e.t === 'round') { a = e.a; b = e.b; hpA = e.a.hp; hpB = e.b.hp; round = e.round; koA = koB = false; lines.unshift(`— Ronda ${e.round}: ${e.a.name} vs ${e.b.name} —`) }
      if (e.t === 'hit' || e.t === 'ability') { hpA = e.hpA; hpB = e.hpB; lines.unshift(e.text) }
      if (e.t === 'ko') { lines.unshift(e.text); if (e.side === 'A') koA = true; else koB = true }
      if (e.t === 'roundEnd' || e.t === 'end') { scoreA = e.scoreA; scoreB = e.scoreB }
    }
    return { a, b, hpA, hpB, round, scoreA, scoreB, last, koA, koB, lines: lines.slice(0, 5) }
  }, [i, log])
  const stateRef = useRef(state); stateRef.current = state
  const currentCard = (side: 'A' | 'B') => {
    const s = stateRef.current
    if (s.a || s.b) return side === 'A' ? s.a : s.b
    const r = [...log.slice(0, i + 1)].reverse().find(e => e.t === 'round') as Extract<LogEvent, { t: 'round' }> | undefined
    return r ? (side === 'A' ? r.a : r.b) : null
  }

  const done = i >= log.length
  const hitSide = state.last?.t === 'hit' ? state.last.side : null
  const abilSide = state.last?.t === 'ability' ? state.last.side : null
  const winnerName = result.winner === 'A' ? nameA : result.winner === 'B' ? nameB : null
  const iWon = (result.winner === 'A' && meIsA) || (result.winner === 'B' && !meIsA)
  const mySide = meIsA ? 'A' : 'B'

  function cheer() {
    sfx.select(); vibrate(10)
    const c = currentCard(mySide)
    burst(mySide, c ? ELEMENT_COLOR[c.element] : '#ffd23f', 8)
    spawn({ kind: 'emote', x: mySide === 'A' ? 22 : 78, y: 65, text: '💪' }, 900)
  }

  return (
    <div className={`arena ${shake ? 'screen-shake' : ''}`}>
      <div className="arena-tools">
        <button className="btn btn-sm btn-ghost" onClick={() => { setMuted(!mute); setMute(!mute) }}>{mute ? '🔇' : '🔊'}</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 3 : 1)}>⏩ x{speed}</button>
      </div>
      <div className="scoreboard">
        <div className={meIsA ? 'me' : ''}>{nameA}<b key={state.scoreA} className="pop">{state.scoreA}</b></div>
        <div className="round">RONDA {state.round || 1}</div>
        <div className={!meIsA ? 'me' : ''}><b key={state.scoreB} className="pop">{state.scoreB}</b>{nameB}</div>
      </div>
      <div className="field">
        <div className={`slot ${hitSide === 'B' ? 'shake' : ''} ${hitSide === 'A' ? 'lunge-r' : ''} ${abilSide === 'A' ? 'glowing' : ''} ${state.koA ? 'ko' : ''}`}
          onClick={mySide === 'A' ? cheer : undefined}>
          {state.a && <CardView key={state.a.id + state.round} card={state.a} hp={state.hpA} size="md" />}
        </div>
        <div className="vs">VS</div>
        <div className={`slot ${hitSide === 'A' ? 'shake' : ''} ${hitSide === 'B' ? 'lunge-l' : ''} ${abilSide === 'B' ? 'glowing' : ''} ${state.koB ? 'ko' : ''}`}
          onClick={mySide === 'B' ? cheer : undefined}>
          {state.b && <CardView key={state.b.id + state.round} card={state.b} hp={state.hpB} size="md" />}
        </div>
        <div className="fx-layer">
          {fx.map(f => (
            <span key={f.id} className={`fx fx-${f.kind} ${f.big ? 'big' : ''}`}
              style={{ left: `${f.x}%`, top: `${f.y}%`, color: f.color, background: f.kind === 'spark' ? f.color : undefined,
                ['--dx' as any]: `${Math.random() * 160 - 80}px`, ['--dy' as any]: `${Math.random() * -140 - 20}px` }}>
              {f.text}
            </span>
          ))}
        </div>
        {taunt && <div className="taunt">👾 {taunt}</div>}
      </div>
      {!done && <p className="hint">Toca tu carta para animarla 💪</p>}
      <div className="emote-bar">
        {EMOTES.map(e => <button key={e} onClick={() => sendEmote(e)}>{e}</button>)}
      </div>
      <div className="battle-log">
        {state.lines.map((l, k) => <div key={k + l} className={k === 0 ? 'fresh' : ''}>{l}</div>)}
      </div>
      {done ? (
        <div className="result-banner">
          {iWon && <div className="confetti">{Array.from({ length: 40 }).map((_, k) => <i key={k} style={{ left: `${Math.random() * 100}%`, animationDelay: `${Math.random() * 1.2}s`, background: ['#ffd23f', '#ff4d2e', '#8b5cff', '#2fd3ff', '#3ddc84'][k % 5] }} />)}</div>}
          <h2 className={iWon ? 'win' : result.winner === 'draw' ? '' : 'lose'}>
            {result.winner === 'draw' ? '¡EMPATE!' : iWon ? '¡VICTORIA!' : 'DERROTA'}
          </h2>
          <p>{winnerName ? `${winnerName} gana ${Math.max(result.scoreA, result.scoreB)}-${Math.min(result.scoreA, result.scoreB)}` : 'Igualados en todo'}</p>
          <button className="btn btn-fire" onClick={onExit}>Volver al lobby</button>
        </div>
      ) : <button className="btn btn-ghost skip" onClick={() => setI(log.length)}>Saltar ⏭</button>}
    </div>
  )
}
