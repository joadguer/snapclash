import { createClient } from '@supabase/supabase-js'
import { type Card, fallbackCard, ABILITIES, ELEMENTS, ABILITY_DESC, rarityFromPower } from './game'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

// Resize an image file to a max 512px JPEG data URL + average color
export async function prepImage(file: Blob): Promise<{ dataUrl: string; blob: Blob; avg: [number, number, number] }> {
  // <img> decoding is the most compatible path (large phone photos, HEIC on iOS, EXIF rotation)
  const src: CanvasImageSource & { width: number; height: number } = await new Promise((res, rej) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); res(img) }
    img.onerror = async () => {
      URL.revokeObjectURL(url)
      try { res(await createImageBitmap(file)) } catch { rej(new Error('No se pudo leer la imagen. Prueba con otra foto (JPG/PNG).')) }
    }
    img.src = url
  })
  const iw = (src as HTMLImageElement).naturalWidth || src.width, ih = (src as HTMLImageElement).naturalHeight || src.height
  const scale = Math.min(1, 512 / Math.max(iw, ih))
  const w = Math.round(iw * scale), h = Math.round(ih * scale)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const ctx = c.getContext('2d')!
  ctx.drawImage(src, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data
  let R = 0, G = 0, B = 0, n = 0
  for (let i = 0; i < d.length; i += 40) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n++ }
  const dataUrl = c.toDataURL('image/jpeg', 0.8)
  const blob: Blob = await new Promise(res => c.toBlob(b => res(b!), 'image/jpeg', 0.8))
  return { dataUrl, blob, avg: [R / n, G / n, B / n] }
}

const clamp = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d
}

// Generate a card from a photo: AI (edge function) with local fallback
export async function generateCard(file: Blob, label: string, userId: string): Promise<Card> {
  const { dataUrl, blob, avg } = await prepImage(file)
  const path = `${userId}/${crypto.randomUUID()}.jpg`
  const upload = supabase.storage.from('card-images').upload(path, blob, { contentType: 'image/jpeg' })
  let ai: Partial<Card> | null = null
  try {
    const { data, error } = await supabase.functions.invoke('generate-card', { body: { image: dataUrl, hint: label } })
    if (!error && data && data.name) ai = data
  } catch { /* fallback */ }
  const { error: upErr } = await upload
  const image_url = upErr ? null : supabase.storage.from('card-images').getPublicUrl(path).data.publicUrl
  const fb = fallbackCard(path, label, avg)
  const element = ELEMENTS.includes(ai?.element as any) ? ai!.element! : fb.element
  const ability_type = ABILITIES.includes(ai?.ability_type as any) ? ai!.ability_type! : fb.ability_type
  const attack = clamp(ai?.attack, 20, 80, fb.attack)
  const defense = clamp(ai?.defense, 10, 60, fb.defense)
  const hp = clamp(ai?.hp, 70, 160, fb.hp)
  const card = {
    owner: userId,
    name: (ai?.name || fb.name).slice(0, 40),
    element, ability_type, attack, defense, hp,
    rarity: rarityFromPower(attack + defense + hp * 0.6),
    ability_name: (ai?.ability_name || fb.ability_name).slice(0, 30),
    ability_desc: ABILITY_DESC[ability_type],
    flavor: (ai?.flavor || fb.flavor).slice(0, 140),
    image_url,
  }
  const { data, error } = await supabase.from('cards').insert(card).select().single()
  if (error) throw error
  return data as Card
}

export async function myCards(userId: string): Promise<Card[]> {
  const { data } = await supabase.from('cards').select('*').eq('owner', userId).order('created_at', { ascending: false })
  return (data as Card[]) || []
}
