// ===== SnapClash core: types, elements, battle engine, fallback card generator =====

export type Element = 'Fuego' | 'Agua' | 'Planta' | 'Rayo' | 'Tierra' | 'Sombra' | 'Luz'
export type AbilityType = 'burn' | 'shield' | 'heal' | 'double' | 'pierce' | 'drain' | 'stun'
export type Rarity = 'Común' | 'Rara' | 'Épica' | 'Legendaria'

export interface Card {
  id: string
  owner?: string | null
  name: string
  element: Element
  rarity: Rarity
  attack: number
  defense: number
  hp: number
  ability_name: string
  ability_type: AbilityType
  ability_desc: string
  flavor: string
  image_url: string | null
  is_enemy?: boolean
}

export const ELEMENTS: Element[] = ['Fuego', 'Agua', 'Planta', 'Rayo', 'Tierra', 'Sombra', 'Luz']
export const ABILITIES: AbilityType[] = ['burn', 'shield', 'heal', 'double', 'pierce', 'drain', 'stun']

export const ELEMENT_ICON: Record<Element, string> = {
  Fuego: '🔥', Agua: '💧', Planta: '🌿', Rayo: '⚡', Tierra: '🪨', Sombra: '🌑', Luz: '✨',
}
export const ELEMENT_COLOR: Record<Element, string> = {
  Fuego: '#ff5a36', Agua: '#2fa8ff', Planta: '#3ddc84', Rayo: '#ffd23f', Tierra: '#c08a4a', Sombra: '#9b5cff', Luz: '#fff3b0',
}
export const ABILITY_LABEL: Record<AbilityType, string> = {
  burn: 'Quemadura', shield: 'Escudo', heal: 'Curación', double: 'Doble golpe', pierce: 'Perforar', drain: 'Drenaje', stun: 'Aturdir',
}

// Element advantage: attacker element -> elements it beats
const BEATS: Record<Element, Element[]> = {
  Fuego: ['Planta', 'Tierra'],
  Agua: ['Fuego', 'Tierra'],
  Planta: ['Agua', 'Rayo'],
  Rayo: ['Agua', 'Luz'],
  Tierra: ['Rayo', 'Fuego'],
  Sombra: ['Luz', 'Planta'],
  Luz: ['Sombra', 'Agua'],
}
export function multiplier(a: Element, d: Element) {
  if (BEATS[a].includes(d)) return 1.5
  if (BEATS[d].includes(a)) return 0.75
  return 1
}

// ---- deterministic RNG ----
export function hashStr(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
export function rng(seed: number) {
  let a = seed || 1
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---- Battle engine ----
export type LogEvent =
  | { t: 'round'; round: number; a: Card; b: Card }
  | { t: 'hit'; side: 'A' | 'B'; dmg: number; crit: boolean; mult: number; hpA: number; hpB: number; text: string }
  | { t: 'ability'; side: 'A' | 'B'; text: string; hpA: number; hpB: number }
  | { t: 'ko'; side: 'A' | 'B'; text: string }
  | { t: 'roundEnd'; winner: 'A' | 'B' | 'draw'; scoreA: number; scoreB: number }
  | { t: 'end'; winner: 'A' | 'B' | 'draw'; scoreA: number; scoreB: number }

export interface BattleResult { log: LogEvent[]; winner: 'A' | 'B' | 'draw'; scoreA: number; scoreB: number }

export function simulateBattle(deckA: Card[], deckB: Card[], seedStr: string): BattleResult {
  const r = rng(hashStr(seedStr))
  const log: LogEvent[] = []
  let scoreA = 0, scoreB = 0, leftoverA = 0, leftoverB = 0
  const rounds = Math.max(deckA.length, deckB.length)
  for (let i = 0; i < rounds; i++) {
    const a = deckA[i % deckA.length], b = deckB[i % deckB.length]
    log.push({ t: 'round', round: i + 1, a, b })
    let hpA = a.hp, hpB = b.hp
    let shieldA = false, shieldB = false, stunA = false, stunB = false, burnA = 0, burnB = 0
    let turn = r() < 0.5 ? 'A' : 'B'
    for (let step = 0; step < 14 && hpA > 0 && hpB > 0; step++) {
      const atk = turn === 'A' ? a : b, def = turn === 'A' ? b : a
      const side = turn as 'A' | 'B'
      // burn ticks
      if (side === 'A' && burnA > 0) { hpA -= 6; burnA--; log.push({ t: 'ability', side: 'B', text: `${a.name} sufre quemadura (-6)`, hpA: Math.max(0, hpA), hpB }) }
      if (side === 'B' && burnB > 0) { hpB -= 6; burnB--; log.push({ t: 'ability', side: 'A', text: `${b.name} sufre quemadura (-6)`, hpA, hpB: Math.max(0, hpB) }) }
      if (hpA <= 0 || hpB <= 0) break
      const stunned = side === 'A' ? stunA : stunB
      if (stunned) {
        if (side === 'A') stunA = false; else stunB = false
        log.push({ t: 'ability', side: side === 'A' ? 'B' : 'A', text: `${atk.name} está aturdido y pierde el turno`, hpA, hpB })
        turn = turn === 'A' ? 'B' : 'A'; continue
      }
      const trig = r() < 0.38
      const mult = multiplier(atk.element, def.element)
      const crit = r() < 0.12
      let base = atk.attack * mult * (crit ? 1.6 : 1)
      let defVal = def.defense
      let hits = 1
      if (trig) {
        switch (atk.ability_type) {
          case 'pierce': defVal = 0; break
          case 'double': hits = 2; break
          case 'burn': if (side === 'A') burnB = 3; else burnA = 3; break
          case 'shield': if (side === 'A') shieldA = true; else shieldB = true; break
          case 'heal': {
            const h = Math.round(atk.hp * 0.2)
            if (side === 'A') hpA = Math.min(a.hp, hpA + h); else hpB = Math.min(b.hp, hpB + h)
            break
          }
          case 'stun': if (side === 'A') stunB = true; else stunA = true; break
          case 'drain': break
        }
        log.push({ t: 'ability', side, text: `${atk.name} activa «${atk.ability_name}» (${ABILITY_LABEL[atk.ability_type]})`, hpA: Math.max(0, hpA), hpB: Math.max(0, hpB) })
      }
      for (let h = 0; h < hits; h++) {
        let dmg = Math.max(4, Math.round(base - defVal * 0.5 + (r() * 6 - 3)))
        const targetShield = side === 'A' ? shieldB : shieldA
        if (targetShield) { dmg = Math.round(dmg * 0.4); if (side === 'A') shieldB = false; else shieldA = false }
        if (side === 'A') hpB -= dmg; else hpA -= dmg
        if (trig && atk.ability_type === 'drain') {
          const d = Math.round(dmg * 0.5)
          if (side === 'A') hpA = Math.min(a.hp, hpA + d); else hpB = Math.min(b.hp, hpB + d)
        }
        const txt = `${atk.name} golpea a ${def.name}: -${dmg}${crit ? ' ¡CRÍTICO!' : ''}${mult > 1 ? ' (¡súper eficaz!)' : mult < 1 ? ' (poco eficaz)' : ''}${targetShield ? ' [escudo]' : ''}`
        log.push({ t: 'hit', side, dmg, crit, mult, hpA: Math.max(0, hpA), hpB: Math.max(0, hpB), text: txt })
      }
      turn = turn === 'A' ? 'B' : 'A'
    }
    let w: 'A' | 'B' | 'draw'
    if (hpA <= 0 && hpB <= 0) w = 'draw'
    else if (hpB <= 0) w = 'A'
    else if (hpA <= 0) w = 'B'
    else w = hpA / a.hp > hpB / b.hp ? 'A' : hpB / b.hp > hpA / a.hp ? 'B' : 'draw'
    if (hpA <= 0) log.push({ t: 'ko', side: 'A', text: `¡${a.name} ha caído!` })
    if (hpB <= 0) log.push({ t: 'ko', side: 'B', text: `¡${b.name} ha caído!` })
    if (w === 'A') scoreA++; if (w === 'B') scoreB++
    leftoverA += Math.max(0, hpA); leftoverB += Math.max(0, hpB)
    log.push({ t: 'roundEnd', winner: w, scoreA, scoreB })
  }
  let winner: 'A' | 'B' | 'draw' = scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : leftoverA > leftoverB ? 'A' : leftoverB > leftoverA ? 'B' : 'draw'
  log.push({ t: 'end', winner, scoreA, scoreB })
  return { log, winner, scoreA, scoreB }
}

// ---- Fallback generator (when AI is unavailable) ----
const PREFIX = ['Gran', 'Antiguo', 'Furioso', 'Místico', 'Errante', 'Sombrío', 'Radiante', 'Feroz', 'Eterno', 'Salvaje']
const SUFFIX: Record<Element, string[]> = {
  Fuego: ['de Brasa', 'Ígneo', 'del Volcán'], Agua: ['de Marea', 'Abisal', 'del Océano'], Planta: ['Silvestre', 'de Raíz', 'del Bosque'],
  Rayo: ['Voltaico', 'de Tormenta', 'Relámpago'], Tierra: ['de Roca', 'Titánico', 'del Cañón'], Sombra: ['Nocturno', 'del Vacío', 'Espectral'],
  Luz: ['Celestial', 'del Alba', 'Solar'],
}
const ABIL_NAMES: Record<AbilityType, string[]> = {
  burn: ['Llama Persistente', 'Aliento Ardiente'], shield: ['Muralla Firme', 'Barrera Prismática'], heal: ['Pulso Vital', 'Rocío Sanador'],
  double: ['Ráfaga Gemela', 'Combo Veloz'], pierce: ['Lanza Perforante', 'Golpe Certero'], drain: ['Absorción', 'Sed de Energía'],
  stun: ['Destello Paralizante', 'Rugido Sísmico'],
}
export const ABILITY_DESC: Record<AbilityType, string> = {
  burn: 'Quema al rival: 6 de daño por 3 turnos.',
  shield: 'Reduce en 60% el próximo golpe recibido.',
  heal: 'Recupera 20% de su vida máxima.',
  double: 'Ataca dos veces en el mismo turno.',
  pierce: 'Ignora la defensa del rival.',
  drain: 'Recupera la mitad del daño causado.',
  stun: 'El rival pierde su próximo turno.',
}

export function rarityFromPower(p: number): Rarity {
  return p > 205 ? 'Legendaria' : p > 185 ? 'Épica' : p > 165 ? 'Rara' : 'Común'
}

export function fallbackCard(seed: string, label: string, avgColor?: [number, number, number]): Omit<Card, 'id'> {
  const r = rng(hashStr(seed))
  let element: Element = ELEMENTS[Math.floor(r() * ELEMENTS.length)]
  if (avgColor) {
    const [R, G, B] = avgColor
    const max = Math.max(R, G, B), min = Math.min(R, G, B)
    if (max < 60) element = 'Sombra'
    else if (min > 190) element = 'Luz'
    else if (R > G + 25 && R > B + 25) element = R > 180 && G > 120 ? 'Rayo' : 'Fuego'
    else if (G > R + 15 && G > B) element = 'Planta'
    else if (B > R + 15) element = 'Agua'
    else if (R > B && G > B) element = R - B > 40 ? 'Tierra' : 'Rayo'
  }
  const ability_type = ABILITIES[Math.floor(r() * ABILITIES.length)]
  const attack = 30 + Math.floor(r() * 40)
  const defense = 15 + Math.floor(r() * 35)
  const hp = 80 + Math.floor(r() * 70)
  const base = label.trim() ? label.trim().replace(/\.[a-z]+$/i, '').slice(0, 14) : ['Golem', 'Quimera', 'Guardián', 'Espíritu', 'Bestia'][Math.floor(r() * 5)]
  const cap = base.charAt(0).toUpperCase() + base.slice(1)
  const name = `${PREFIX[Math.floor(r() * PREFIX.length)]} ${cap} ${SUFFIX[element][Math.floor(r() * 3)]}`
  return {
    name, element, attack, defense, hp,
    rarity: rarityFromPower(attack + defense + hp * 0.6),
    ability_type, ability_name: ABIL_NAMES[ability_type][Math.floor(r() * 2)], ability_desc: ABILITY_DESC[ability_type],
    flavor: 'Nacido de un objeto cotidiano, despertado por la cámara.', image_url: null,
  }
}

// ---- Original enemy creatures (CPU) ----
const ENEMY_DEFS: [string, Element, AbilityType, string][] = [
  ['Tostadora Infernal', 'Fuego', 'burn', '🍞'],
  ['Calcetín Abisal', 'Sombra', 'drain', '🧦'],
  ['Maceta Guardiana', 'Planta', 'heal', '🪴'],
  ['Cargador Tormenta', 'Rayo', 'stun', '🔌'],
  ['Taza Tsunami', 'Agua', 'double', '☕'],
  ['Ladrillo Titán', 'Tierra', 'shield', '🧱'],
  ['Lámpara del Alba', 'Luz', 'pierce', '💡'],
  ['Silla Espectral', 'Sombra', 'stun', '🪑'],
  ['Botella Marina', 'Agua', 'heal', '🍾'],
  ['Mochila Colosal', 'Tierra', 'double', '🎒'],
]
export function enemyDeck(seed: string, n = 5): Card[] {
  const r = rng(hashStr(seed))
  const pool = [...ENEMY_DEFS].sort(() => r() - 0.5).slice(0, n)
  return pool.map(([name, element, ability_type, emoji], i) => {
    const attack = 32 + Math.floor(r() * 30), defense = 18 + Math.floor(r() * 25), hp = 85 + Math.floor(r() * 50)
    return {
      id: `enemy-${i}-${seed}`, name, element, ability_type, attack, defense, hp,
      rarity: rarityFromPower(attack + defense + hp * 0.6),
      ability_name: ABIL_NAMES[ability_type][0], ability_desc: ABILITY_DESC[ability_type],
      flavor: 'Un objeto rebelde que cobró vida para desafiarte.',
      image_url: `emoji:${emoji}`, is_enemy: true,
    }
  })
}
