// Turns a photo of any object (or person) into an original battle card using a vision model.
import { createClient } from 'npm:@supabase/supabase-js@2'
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

// Spending caps (override with secrets). Over the cap the app falls back to the free local generator.
const LIMIT_USER_DAY = Number(Deno.env.get('AI_LIMIT_USER_DAY') ?? 15)
const LIMIT_GLOBAL_DAY = Number(Deno.env.get('AI_LIMIT_GLOBAL_DAY') ?? 300)
const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    // Only signed-in players can spend AI calls
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return json({ error: 'login-required' })
    const since = new Date(Date.now() - 86_400_000).toISOString()
    const [{ count: mine }, { count: all }] = await Promise.all([
      admin.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since),
      admin.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', since),
    ])
    if ((mine ?? 0) >= LIMIT_USER_DAY) return json({ error: 'user-limit' })
    if ((all ?? 0) >= LIMIT_GLOBAL_DAY) return json({ error: 'global-limit' })
    await admin.from('ai_usage').insert({ user_id: user.id })

    const { image, hint } = await req.json()
    // Any OpenAI-compatible provider; first one with a key wins. AI_MODEL overrides the default model.
    const providers = [
      { key: 'GEMINI_API_KEY', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-flash-latest' },
      { key: 'GROQ_API_KEY', url: 'https://api.groq.com/openai/v1/chat/completions', model: 'meta-llama/llama-4-scout-17b-16e-instruct' },
      { key: 'OPENROUTER_API_KEY', url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free' },
      { key: 'OPENAI_API_KEY', url: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini' },
      { key: 'GITHUB_TOKEN', url: 'https://models.github.ai/inference/chat/completions', model: 'openai/gpt-4o-mini' },
    ]
    const p = providers.find(x => Deno.env.get(x.key))
    if (!p) return new Response(JSON.stringify({ error: 'no-ai' }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } })
    const endpoint = p.url
    const r = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${Deno.env.get(p.key)}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('AI_MODEL') ?? p.model,
        ...(p.key === 'OPENROUTER_API_KEY' ? {} : { response_format: { type: 'json_object' } }),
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
    const txt: string = j.choices?.[0]?.message?.content ?? '{}'
    const card = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1))
    return new Response(JSON.stringify(card), { headers: { ...cors, 'Content-Type': 'application/json' } })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e) }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } })
  }
})
