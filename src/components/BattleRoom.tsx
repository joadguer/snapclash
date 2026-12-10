import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/api'
import { type Card, type BattleResult, simulateBattle, enemyDeck } from '../lib/game'
import { CardView } from './CardView'
import { Snap } from './Snap'
import { Arena } from './Arena'
import { sfx } from '../lib/sfx'

interface Battle {
  id: string; code: string; host: string; guest: string | null; host_name: string; guest_name: string | null
  status: 'waiting' | 'prep' | 'done'; prep_ends_at: string | null
  host_cards: Card[] | null; guest_cards: Card[] | null; result: BattleResult | null
}

const strip = (c: Card): Card => ({ ...c, owner: undefined })

export function DeckPicker({ cards, selected, setSelected, max = 5 }: {
  cards: Card[]; selected: string[]; setSelected: (s: string[]) => void; max?: number
}) {
  const toggle = (id: string) => (sfx.select(),
    setSelected(selected.includes(id) ? selected.filter(x => x !== id) : selected.length < max ? [...selected, id] : selected))
  return (
    <>
      <div className="picker-bar">
        <span>{selected.length}/{max} cartas</span>
        <button className="btn btn-sm" onClick={() => { sfx.ability(); setSelected([...cards].sort(() => Math.random() - 0.5).slice(0, max).map(c => c.id)) }}>🎲 Aleatorio</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setSelected([])}>Limpiar</button>
      </div>
      {cards.length === 0 && <p className="muted">Aún no tienes cartas. ¡Toma fotos para crearlas!</p>}
      <div className="grid grid-sm">
        {cards.map(c => <CardView key={c.id} card={c} size="sm" selected={selected.includes(c.id)} onClick={() => toggle(c.id)} />)}
      </div>
    </>
  )
}

export function BattleRoom({ battleId, userId, cards, onCard, onExit }: {
  battleId: string; userId: string; cards: Card[]; onCard: (c: Card) => void; onExit: () => void
}) {
  const [b, setB] = useState<Battle | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [now, setNow] = useState(Date.now())
  const [showSnap, setShowSnap] = useState(false)
  const submitted = useRef(false)

  useEffect(() => {
    supabase.from('battles').select('*').eq('id', battleId).single().then(({ data }) => data && setB(data as Battle))
    const ch = supabase.channel(`battle-${battleId}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'battles', filter: `id=eq.${battleId}` },
        p => { const nb = p.new as Battle; setB(old => { if (old?.status === 'waiting' && nb.status === 'prep') sfx.join(); return nb }) })
      .subscribe()
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => { supabase.removeChannel(ch); clearInterval(t) }
  }, [battleId])

  const isHost = b?.host === userId
  const myCol = isHost ? 'host_cards' : 'guest_cards'
  const mine = b ? (isHost ? b.host_cards : b.guest_cards) : null
  const left = b?.prep_ends_at ? Math.max(0, Math.ceil((new Date(b.prep_ends_at).getTime() - now) / 1000)) : 60

  async function lockIn() {
    if (!b || submitted.current) return
    submitted.current = true
    sfx.round()
    let deck = cards.filter(c => selected.includes(c.id))
    if (deck.length === 0) deck = cards.length ? [...cards].sort(() => Math.random() - 0.5).slice(0, 5) : enemyDeck(userId + b.id, 3)
    await supabase.from('battles').update({ [myCol]: deck.map(strip) }).eq('id', b.id)
  }

  // countdown ticks in the last 10s
  useEffect(() => { if (b?.status === 'prep' && !mine && left > 0 && left <= 10) sfx.tick() }, [left])

  // auto lock-in when time runs out
  useEffect(() => { if (b?.status === 'prep' && left === 0 && !mine) lockIn() }, [left, b?.status])

  // resolve once both decks are in (deterministic: same result from either client)
  useEffect(() => {
    if (b && b.host_cards && b.guest_cards && !b.result) {
      const result = simulateBattle(b.host_cards, b.guest_cards, b.id)
      supabase.from('battles').update({ result, status: 'done' }).eq('id', b.id).is('result', null).then()
    }
  }, [b?.host_cards, b?.guest_cards, b?.result])

  if (!b) return <div className="center"><div className="spinner" /></div>

  if (b.result) return (
    <Arena result={b.result} nameA={b.host_name} nameB={b.guest_name || 'Rival'} meIsA={isHost} onExit={onExit} roomId={b.id} />
  )

  const link = `${location.origin}/?join=${b.code}`
  if (b.status === 'waiting') return (
    <div className="panel center-col">
      <h2>Sala de batalla</h2>
      <p className="muted">Comparte este código con tu rival:</p>
      <div className="code">{b.code}</div>
      <button className="btn" onClick={() => { navigator.clipboard?.writeText(link) }}>🔗 Copiar link de invitación</button>
      <div className="forging"><div className="spinner" /> Esperando a que alguien se una…</div>
      <button className="btn btn-ghost" onClick={onExit}>Cancelar</button>
    </div>
  )

  return (
    <div className="panel">
      <div className="prep-head">
        <div>
          <h2>⚔️ {b.host_name} vs {b.guest_name}</h2>
          <p className="muted">Elige hasta 5 cartas o toma fotos nuevas antes de que acabe el tiempo.</p>
        </div>
        <div className={`timer ${left <= 10 ? 'danger' : ''}`}>{left}s</div>
      </div>
      <div className="ready-row">
        <span className={b.host_cards ? 'ok' : ''}>{b.host_name}: {b.host_cards ? '✅ listo' : '⏳ eligiendo'}</span>
        <span className={b.guest_cards ? 'ok' : ''}>{b.guest_name}: {b.guest_cards ? '✅ listo' : '⏳ eligiendo'}</span>
      </div>
      {mine ? (
        <div className="center-col">
          <h3>Tu mazo está listo. Esperando al rival…</h3>
          <div className="grid grid-sm">{mine.map(c => <CardView key={c.id} card={c} size="sm" />)}</div>
        </div>
      ) : (
        <>
          <button className="btn btn-sm" onClick={() => setShowSnap(!showSnap)}>{showSnap ? 'Ocultar cámara' : '📸 Crear cartas con fotos ahora'}</button>
          {showSnap && <Snap userId={userId} compact onCreated={c => { onCard(c); setSelected(s => s.length < 5 ? [...s, c.id] : s) }} />}
          <DeckPicker cards={cards} selected={selected} setSelected={setSelected} />
          <button className="btn btn-fire btn-big sticky" onClick={lockIn}>¡Listo para pelear! ({selected.length || 'auto'})</button>
        </>
      )}
    </div>
  )
}
