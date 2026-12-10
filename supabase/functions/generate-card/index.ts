// Turns a photo of any object (or person) into an original battle card using a vision model.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const PROMPT = `Eres el diseñador de cartas de "SnapClash", un juego ORIGINAL de cartas de batalla.
Mira la foto y crea UNA carta inspirada en el objeto o persona principal. Nombre épico y divertido en español (máx 28 caracteres), 100% original: no uses nombres, personajes ni términos de franquicias existentes.
Si es una persona, conviértela en un héroe/heroína fantástico halagador (nunca ofensivo).
Responde SOLO JSON con: name, element (uno de: Fuego, Agua, Planta, Rayo, Tierra, Sombra, Luz), attack (20-80), defense (10-60), hp (70-160),
ability_type (uno de: burn, shield, heal, double, pierce, drain, stun), ability_name (máx 24 caracteres, español), flavor (frase corta y graciosa, máx 110 caracteres).
Haz que las estadísticas tengan sentido con el objeto (algo pesado = más defensa, algo filoso = más ataque).`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const { image, hint } = await req.json()
    // Prefer GitHub Models (free with a GitHub token), else OpenAI
    const gh = Deno.env.get('GITHUB_TOKEN')
    const oa = Deno.env.get('OPENAI_API_KEY')
    if (!gh && !oa) return new Response(JSON.stringify({ error: 'no-ai' }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } })
    const endpoint = gh ? 'https://models.github.ai/inference/chat/completions' : 'https://api.openai.com/v1/chat/completions'
    const model = Deno.env.get('AI_MODEL') ?? (gh ? 'openai/gpt-4o-mini' : 'gpt-4o-mini')
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${gh ?? oa}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: [
          { type: 'text', text: PROMPT + (hint ? `\nPista del jugador: ${String(hint).slice(0, 60)}` : '') },
          { type: 'image_url', image_url: { url: image, detail: 'low' } },
        ] }],
      }),
    })
    const raw = await r.text()
    let j: any
    try { j = JSON.parse(raw) } catch { throw new Error(`AI ${r.status} ${endpoint}: ${raw.slice(0, 200)}`) }
    if (!r.ok) throw new Error(`AI ${r.status}: ${raw.slice(0, 300)}`)
    const card = JSON.parse((j.choices?.[0]?.message?.content ?? '{}').replace(/```(json)?/g, ''))
    return new Response(JSON.stringify(card), { headers: { ...cors, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } })
  }
})
