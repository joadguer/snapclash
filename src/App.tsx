import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase, myCards } from './lib/api'
import { type Card, type BattleResult, simulateBattle, enemyDeck } from './lib/game'
import { CardView } from './components/CardView'
import { Snap } from './components/Snap'
import { BattleRoom, DeckPicker } from './components/BattleRoom'
import { Arena } from './components/Arena'

type View = 'home' | 'snap' | 'deck' | 'cpu' | 'room'

function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [user, setUser] = useState('')
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true)
    const { error } = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email, password: pw })
      : await supabase.auth.signUp({ email, password: pw, options: { data: { username: user || email.split('@')[0] } } })
    if (error) setErr(error.message)
    setBusy(false)
  }
  return (
    <div className="auth">
      <div className="hero">
        <div className="hero-cards">
          <div className="hc hc1">🔥</div><div className="hc hc2">⚡</div><div className="hc hc3">🌑</div>
        </div>
        <h1 className="logo">SNAP<span>CLASH</span></h1>
        <p className="tagline">Toma fotos de cualquier objeto. La IA lo convierte en una carta de batalla. Reta a tus amigos en tiempo real.</p>
      </div>
      <form className="panel auth-form" onSubmit={submit}>
        <div className="tabs">
          <button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Iniciar sesión</button>
          <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => setMode('up')}>Crear cuenta</button>
        </div>
        {mode === 'up' && <input placeholder="Nombre de duelista" value={user} onChange={e => setUser(e.target.value)} maxLength={20} />}
        <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
        <input type="password" placeholder="Contraseña (mín. 6)" value={pw} onChange={e => setPw(e.target.value)} required minLength={6} />
        {err && <div className="error">{err}</div>}
        <button className="btn btn-fire btn-big" disabled={busy}>{busy ? '…' : mode === 'in' ? 'Entrar a la arena' : 'Crear duelista'}</button>
      </form>
    </div>
  )
}

function genCode() { return Math.random().toString(36).slice(2, 7).toUpperCase() }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [view, setView] = useState<View>('home')
  const [cards, setCards] = useState<Card[]>([])
  const [battleId, setBattleId] = useState<string | null>(null)
  const [joinCode, setJoinCode] = useState(new URLSearchParams(location.search).get('join') || '')
  const [msg, setMsg] = useState('')
  const [cpuSel, setCpuSel] = useState<string[]>([])
  const [cpuResult, setCpuResult] = useState<BattleResult | null>(null)
  const [detail, setDetail] = useState<Card | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const uid = session?.user.id
  const name = (session?.user.user_metadata?.username as string) || session?.user.email?.split('@')[0] || 'Duelista'

  useEffect(() => { if (uid) myCards(uid).then(setCards) }, [uid])
  useEffect(() => { if (uid && joinCode && new URLSearchParams(location.search).get('join')) join() }, [uid])

  async function createRoom() {
    setMsg('')
    const { data, error } = await supabase.from('battles').insert({ code: genCode(), host: uid, host_name: name }).select().single()
    if (error) return setMsg(error.message)
    setBattleId(data.id); setView('room')
  }
  async function join() {
    setMsg('')
    const code = joinCode.trim().toUpperCase()
    const { data: b } = await supabase.from('battles').select('*').eq('code', code).maybeSingle()
    if (!b) return setMsg('No existe una sala con ese código')
    history.replaceState(null, '', '/')
    if (b.host === uid || b.guest === uid) { setBattleId(b.id); setView('room'); return }
    if (b.guest) return setMsg('Esa sala ya está llena')
    const { error } = await supabase.from('battles').update({
      guest: uid, guest_name: name, status: 'prep', prep_ends_at: new Date(Date.now() + 60_000).toISOString(),
    }).eq('id', b.id).is('guest', null)
    if (error) return setMsg(error.message)
    setBattleId(b.id); setView('room')
  }
  function fightCpu() {
    let deck = cards.filter(c => cpuSel.includes(c.id))
    if (!deck.length) deck = [...cards].sort(() => Math.random() - 0.5).slice(0, 5)
    if (!deck.length) deck = enemyDeck('starter-' + uid, 5).map(c => ({ ...c, is_enemy: false }))
    const seed = crypto.randomUUID()
    setCpuResult(simulateBattle(deck, enemyDeck(seed, deck.length), seed))
  }
  async function del(c: Card) {
    await supabase.from('cards').delete().eq('id', c.id)
    setCards(cs => cs.filter(x => x.id !== c.id)); setDetail(null)
  }

  if (!ready) return <div className="center"><div className="spinner" /></div>
  if (!session) return <Auth />

  const home = () => { setView('home'); setCpuResult(null); setBattleId(null); myCards(uid!).then(setCards) }

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="logo small" onClick={home}>SNAP<span>CLASH</span></h1>
        <div className="user">
          <span>🃏 {cards.length}</span>
          <span className="uname">{name}</span>
          <button className="btn btn-sm btn-ghost" onClick={() => supabase.auth.signOut()}>Salir</button>
        </div>
      </header>

      <main>
        {view === 'home' && (
          <div className="home">
            <section className="intro">
              <h2>Convierte el mundo real en cartas de batalla</h2>
              <p className="muted">1. Toma fotos de objetos (¡o de tus amigos!) · 2. La IA crea cartas con poderes · 3. Reta a alguien en tiempo real</p>
            </section>
            <div className="menu">
              <button className="tile tile-fire" onClick={() => setView('snap')}><span>📸</span><b>Crear cartas</b><small>Fotos → cartas con IA</small></button>
              <button className="tile" onClick={() => setView('deck')}><span>🃏</span><b>Mi colección</b><small>{cards.length} cartas</small></button>
              <button className="tile tile-shadow" onClick={() => { setView('cpu'); setCpuSel([]) }}><span>👾</span><b>Vs Objetos Rebeldes</b><small>Batalla contra la CPU</small></button>
              <button className="tile tile-bolt" onClick={createRoom}><span>⚔️</span><b>Crear sala</b><small>Multijugador en vivo</small></button>
            </div>
            <div className="panel join">
              <h3>Unirse a una batalla</h3>
              <div className="row">
                <input placeholder="CÓDIGO" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} maxLength={5} />
                <button className="btn btn-fire" onClick={join} disabled={!joinCode}>Unirse</button>
              </div>
            </div>
            {msg && <div className="error">{msg}</div>}
            <section className="rules panel">
              <h3>Cómo se juega</h3>
              <ul>
                <li>Cada carta tiene <b>elemento</b>, ⚔️ ataque, 🛡️ defensa, ❤️ vida y una <b>habilidad</b> que puede activarse en combate.</li>
                <li>🔥 vence a 🌿🪨 · 💧 vence a 🔥🪨 · 🌿 vence a 💧⚡ · ⚡ vence a 💧✨ · 🪨 vence a ⚡🔥 · 🌑 vence a ✨🌿 · ✨ vence a 🌑💧</li>
                <li>En una sala tienes <b>60 segundos</b> para elegir hasta 5 cartas o crear nuevas con la cámara.</li>
                <li>Las cartas se enfrentan una a una. Gana quien gane más rondas.</li>
              </ul>
            </section>
          </div>
        )}

        {view === 'snap' && (
          <div className="panel">
            <h2>📸 Forja tus cartas</h2>
            <p className="muted">Toma o elige hasta 5 fotos de objetos distintos (o personas). La IA analiza cada imagen y crea una carta única.</p>
            <Snap userId={uid!} onCreated={c => setCards(cs => [c, ...cs])} />
          </div>
        )}

        {view === 'deck' && (
          <div className="panel">
            <h2>🃏 Mi colección ({cards.length})</h2>
            {cards.length === 0 && <p className="muted">Vacía. <a onClick={() => setView('snap')}>Crea tus primeras cartas →</a></p>}
            <div className="grid">{cards.map(c => <CardView key={c.id} card={c} size="md" onClick={() => setDetail(c)} />)}</div>
          </div>
        )}

        {view === 'cpu' && (cpuResult
          ? <Arena result={cpuResult} nameA={name} nameB="Objetos Rebeldes" meIsA cpu onExit={home} />
          : (
            <div className="panel">
              <h2>👾 Vs Objetos Rebeldes</h2>
              <p className="muted">Elige tu mazo (o deja que el azar decida) y enfréntate a objetos cotidianos que cobraron vida.</p>
              <DeckPicker cards={cards} selected={cpuSel} setSelected={setCpuSel} />
              <button className="btn btn-fire btn-big sticky" onClick={fightCpu}>¡A pelear!</button>
              {msg && <div className="error">{msg}</div>}
            </div>
          ))}

        {view === 'room' && battleId && (
          <BattleRoom battleId={battleId} userId={uid!} cards={cards} onCard={c => setCards(cs => [c, ...cs])} onExit={home} />
        )}
      </main>

      {detail && (
        <div className="modal" onClick={() => setDetail(null)}>
          <div onClick={e => e.stopPropagation()} className="center-col">
            <CardView card={detail} size="lg" />
            <div className="row">
              <button className="btn" onClick={() => setDetail(null)}>Cerrar</button>
              <button className="btn btn-ghost" onClick={() => del(detail)}>🗑 Eliminar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
