# Zodia — Modelo de Monetización Amigable (No Agresivo)

Principio rector: **nadie paga para poder usar Zodia ni para ganar combates en Zelios.** Todo el valor social y jugable base es 100% gratuito; el pase opcional (`Zodia+`) desbloquea comodidades, personalización y calidad de vida sin caer en *pay-to-win*.

## Niveles (`users.plan_tier` en D1)

| Nivel | Precio objetivo (CLP) | Qué incluye |
| :--- | :--- | :--- |
| **`free`** | \$0 | Perfil astral, Lectura del Día + TTS estándar del navegador, Conectar (swipe, prompts, Like con nota, Destino del Día, Cita a Ciegas), 1 Superlike/día (2 con racha ≥ 3d), Muro, Chats efímeros, Zelios completo y juegos casuales. |
| **`founder`** | Gratis (marcha blanca) | Todos los beneficios base + **Insignia exclusiva de Fundador** permanente para los primeros usuarios registrados antes del lanzamiento oficial + acceso anticipado a pruebas. |
| **`plus` (`Zodia+`)** | Referencia \$2.990 – \$4.990 / mes | **Comodidades y cosméticos**: voces TTS HD neuronales en R2 (lecturas diarias cacheadas por signo/categoría), insignia visual `Zodia+`, filtros avanzados ilimitados en Conectar (signos múltiples + numerología + intereses), temas y fondos exclusivos de chat/perfil, y recompensas cosméticas en Zelios (tintes/marcos, cero daño extra). |

## Hoja de ruta técnica para activar pagos
1. Conectar pasarela local Chile/LATAM (**MercadoPago / Flow**) o **Stripe** para webhooks server-side.
2. Al confirmarse suscripción, actualizar `users.plan_tier = 'plus'` en D1 (y degradar a `'free'` al vencer).
3. **Nunca** bloquear mensajes mutuos ni mostrar paywalls intrusivos al abrir la app.
4. Revisar alcance de Gachapón en **Zelios**: mantenerlo orientado a **cosméticos/apariencia y artesanía** con Polvo Estelar obtenido jugando.
