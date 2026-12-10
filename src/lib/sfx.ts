// Procedural sound effects with Web Audio (no audio files -> no copyright issues)
let ctx: AudioContext | null = null
let muted = localStorage.getItem('sc-muted') === '1'

export const isMuted = () => muted
export function setMuted(m: boolean) { muted = m; localStorage.setItem('sc-muted', m ? '1' : '0') }

function ac() {
  if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.15, slideTo?: number, delay = 0) {
  if (muted) return
  const c = ac(), t = c.currentTime + delay
  const o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur)
}

function noise(dur: number, vol = 0.25, filterFreq = 1200, delay = 0) {
  if (muted) return
  const c = ac(), t = c.currentTime + delay
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const s = c.createBufferSource(); s.buffer = buf
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq
  const g = c.createGain(); g.gain.value = vol
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}

export const sfx = {
  click: () => tone(660, 0.06, 'square', 0.08),
  select: () => { tone(520, 0.07, 'triangle', 0.12); tone(780, 0.09, 'triangle', 0.12, undefined, 0.06) },
  hit: () => { noise(0.18, 0.35, 900); tone(160, 0.15, 'sawtooth', 0.15, 60) },
  crit: () => { noise(0.35, 0.5, 2500); tone(300, 0.3, 'sawtooth', 0.2, 50); tone(900, 0.12, 'square', 0.1, 1800, 0.05) },
  ability: () => { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, undefined, i * 0.06)) },
  heal: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'sine', 0.12, undefined, i * 0.07)) },
  ko: () => { tone(400, 0.7, 'sawtooth', 0.2, 40); noise(0.6, 0.3, 400, 0.1) },
  round: () => { tone(220, 0.15, 'square', 0.15); tone(330, 0.15, 'square', 0.15, undefined, 0.15); tone(440, 0.35, 'square', 0.15, undefined, 0.3) },
  win: () => { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.22, 'square', 0.12, undefined, i * 0.13)) },
  lose: () => { [392, 349, 311, 262].forEach((f, i) => tone(f, 0.35, 'triangle', 0.15, undefined, i * 0.22)) },
  tick: () => tone(1000, 0.05, 'square', 0.08),
  forge: () => { noise(0.4, 0.15, 3000); [262, 392, 523, 784].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, undefined, 0.1 + i * 0.08)) },
  emote: () => tone(880, 0.08, 'sine', 0.1, 1320),
  join: () => { tone(392, 0.12, 'square', 0.12); tone(587, 0.2, 'square', 0.12, undefined, 0.12) },
}

export function vibrate(ms: number | number[]) { try { navigator.vibrate?.(ms) } catch { /* noop */ } }
