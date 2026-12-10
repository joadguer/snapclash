import { useEffect, useMemo, useState } from 'react'
import type { BattleResult, Card, LogEvent } from '../lib/game'
import { CardView } from './CardView'

// Animated playback of a deterministic battle log
export function Arena({ result, nameA, nameB, meIsA, onExit }: {
  result: BattleResult; nameA: string; nameB: string; meIsA: boolean; onExit: () => void
}) {
  const [i, setI] = useState(0)
  const log = result.log
  useEffect(() => {
    if (i >= log.length) return
    const ev = log[i]
    const delay = ev.t === 'round' ? 1300 : ev.t === 'roundEnd' ? 1200 : 750
    const t = setTimeout(() => setI(i + 1), delay)
    return () => clearTimeout(t)
  }, [i, log])

  const state = useMemo(() => {
    let a: Card | null = null, b: Card | null = null, hpA = 0, hpB = 0, round = 0, scoreA = 0, scoreB = 0
    let last: LogEvent | null = null
    const lines: string[] = []
    for (let k = 0; k < Math.min(i, log.length); k++) {
      const e = log[k]; last = e
      if (e.t === 'round') { a = e.a; b = e.b; hpA = e.a.hp; hpB = e.b.hp; round = e.round; lines.unshift(`— Ronda ${e.round}: ${e.a.name} vs ${e.b.name} —`) }
      if (e.t === 'hit' || e.t === 'ability') { hpA = e.hpA; hpB = e.hpB; lines.unshift(e.text) }
      if (e.t === 'ko') lines.unshift(e.text)
      if (e.t === 'roundEnd' || e.t === 'end') { scoreA = e.scoreA; scoreB = e.scoreB }
    }
    return { a, b, hpA, hpB, round, scoreA, scoreB, last, lines: lines.slice(0, 6) }
  }, [i, log])

  const done = i >= log.length
  const hitSide = state.last?.t === 'hit' ? state.last.side : null
  const winnerName = result.winner === 'A' ? nameA : result.winner === 'B' ? nameB : null
  const iWon = (result.winner === 'A' && meIsA) || (result.winner === 'B' && !meIsA)

  return (
    <div className="arena">
      <div className="scoreboard">
        <div className={meIsA ? 'me' : ''}>{nameA}<b>{state.scoreA}</b></div>
        <div className="round">RONDA {state.round || 1}</div>
        <div className={!meIsA ? 'me' : ''}><b>{state.scoreB}</b>{nameB}</div>
      </div>
      <div className="field">
        <div className={`slot ${hitSide === 'B' ? 'shake' : ''} ${hitSide === 'A' ? 'lunge-r' : ''}`}>
          {state.a && <CardView card={state.a} hp={state.hpA} size="md" />}
        </div>
        <div className="vs">VS</div>
        <div className={`slot ${hitSide === 'A' ? 'shake' : ''} ${hitSide === 'B' ? 'lunge-l' : ''}`}>
          {state.b && <CardView card={state.b} hp={state.hpB} size="md" />}
        </div>
      </div>
      <div className="battle-log">
        {state.lines.map((l, k) => <div key={k + l} className={k === 0 ? 'fresh' : ''}>{l}</div>)}
      </div>
      {done ? (
        <div className="result-banner">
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
