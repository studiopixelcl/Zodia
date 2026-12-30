# Arquitectura Multijugador & Raids de Zelios

Documento técnico de referencia para habilitar combates en tiempo real en **Zelios** (PvP, Co-op y Jefes Supremos) sobre la infraestructura actual de Cloudflare (`zodia-web` + D1).

## 1. Objetivo y Modos Soportados
- **Duelos PvP**: 1v1, 2v2, 3v3 y 4v4 por turnos simultáneos o alternados.
- **Co-op Historia / Desafíos**: Escuadras de 2 a 4 jugadores contra enemigos del Mapa Estelar.
- **Jefes Supremos (Raids)**: 4 jugadores vs. 1 Jefe Supremo con fases, glifos y reacciones elementales coordinadas.
- **Salas Privadas**: Invitación directa a amigos (reutilizando `vinculos` / `resonances` y compañeros sincronizados desde `/api/rpg/companions`).

## 2. Infraestructura en Cloudflare
Como Next.js en Cloudflare Pages (`@cloudflare/next-on-pages`) no aloja WebSockets persistentes con estado compartido en memoria, se recomienda desplegar un **Worker dedicado (`zelios-realtime`)** con **Durable Objects + Hibernatable WebSockets**:

1. **Autenticación**: El cliente solicita un ticket JWT corto a `POST /zodia/api/rpg/room-ticket` (Edge route validada con `auth-edge.js`).
2. **Enrutamiento de Sala**: Cada `roomCode` mapea de forma determinista a una instancia de `ZeliosRoomDO` (`idFromName(roomCode)`).
3. **Motor Autoritativo Compartido**: El Durable Object importa directamente `applyZeliosAction`, `resolveElementalReaction` y `computeTreeBonuses` desde `src/zelios/`. El cliente solo envía intenciones (`ZeliosAction`), nunca resultados de daño ni drops.
4. **Persistencia Post-Partida**: Al llegar a `phase: "victory" | "defeat"`, el Worker notifica a D1 (Polvo Estelar, EXP, `bondLevel` con compañeros amigos, y ranking PvP).

## 3. Protocolo de Eventos WebSocket
| Dirección | Evento | Payload clave |
|---|---|---|
| Cliente → DO | `join` | `{ ticket, unitSnapshot }` |
| Cliente → DO | `ready` | `{ team, spawnPos }` |
| Cliente → DO | `action` | `{ seq, action: ZeliosAction }` |
| DO → Sala | `state` | `{ seq, state: ZeliosMatchState }` |
| DO → Sala | `reaction` | `{ name, bonusDamage, targetId }` |
| DO → Sala | `finish` | `{ winnerTeam, rewardsByUser }` |

## 4. Clima Ambiental & Eventos de Temporada
Cada sala/evento puede activar una regla global (`weather`) que modifica el tablero:
- **Tormenta Solar**: +15% daño de Fuego, `Vaporización` amplía su daño +4.
- **Marea Astral**: +1 Zodia Regen a unidades de Agua.
- **Viento del Éter**: +1 PM el turno 1 a todas las unidades.

## 5. Política No Agresiva del Gachapón
Alineada con la filosofía de monetización amigable de Zodia:
- El poder de combate proviene del **gameplay**, **Árbol de la Vida**, **taller de Dax**, **sets de equipo** y **misiones de recolección**.
- El **Gachapón** se reserva exclusivamente para **variantes cosméticas, skins de tablero, títulos y marcos visuales** (sin estadísticas pay-to-win).
- Los **Compañeros Jugadores en Tiempo Real** permiten añadir amigos reales desde `/api/rpg/companions`, conservando su progreso y subiendo el **Nivel de Vínculo** al jugar juntos.
