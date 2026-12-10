# ⚡ SnapClash

**Toma fotos de cualquier objeto (o de tus amigos), la IA las convierte en cartas de batalla con habilidades, y reta a otra persona en duelos multijugador en tiempo real.**

🎮 Live: https://snapclash-plum.vercel.app

Built at Supabase Builder Day · Manta (10 Dic 2026).

## Cómo jugar
1. Crea tu cuenta (email + contraseña).
2. **Crear cartas**: toma o elige hasta 5 fotos → la IA genera nombre, elemento, ataque/defensa/vida y una habilidad.
3. **Crear sala** y comparte el código / link → tu rival se une.
4. Ambos tienen **60 s** para elegir hasta 5 cartas (o tomar fotos nuevas en ese momento).
5. Las cartas se enfrentan ronda por ronda con ventajas de elemento y habilidades (quemadura, escudo, curación, doble golpe, perforar, drenaje, aturdir).
6. También puedes jugar solo **Vs Objetos Rebeldes** (CPU).

## Supabase
- **Auth** – email/password
- **Database** – `cards` (colección de cada jugador) y `battles` (salas) con RLS
- **Storage** – bucket `card-images` con las fotos
- **Realtime** – sincroniza la sala: unión, cuenta regresiva, mazos listos y resultado
- **Edge Functions** – `generate-card` llama a un modelo de visión para crear la carta (con generador local de respaldo)

La batalla se simula de forma determinista (semilla = id de la sala), así ambos jugadores ven exactamente la misma pelea.

Todas las cartas, nombres y criaturas son originales.

## Dev
```bash
npm i && npm run dev   # requiere VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env
```
