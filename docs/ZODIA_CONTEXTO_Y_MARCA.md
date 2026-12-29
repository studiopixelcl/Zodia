# ZODIA — Documento Maestro de Contexto, Producto & Identidad de Marca

> **Propósito de este documento:** Servir como **base de contexto oficial** para conversaciones con IA (ej. Gemini), creación de contenido para **Instagram** y **TikTok**, diseño de piezas gráficas, guiones, copys y campaña de lanzamiento de **Zodia** (en marcha blanca bajo `https://zodia.studiopixel.cl/zodia`).

---

## 1. ¿Qué es Zodia? (Elevator Pitch)

**Zodia** (*por Studio Pixel*) es una **plataforma social, de citas conscientes y entretenimiento cósmico** donde la **astrología, la numerología y la afinidad elemental** se combinan con una **red social en vivo** y un **ecosistema de videojuegos RPG y casuales** (todo en una sola PWA móvil).

- **Eslogan principal:** *Astrología & Compatibilidad Consciente*
- **Promesa de marca:** *"Conexiones auténticas basadas en quién eres realmente."*
- **Enfoque de público:** Jóvenes y adultos **mobile-first** (18–35 años, habla hispana / Chile y Latinoamérica) interesados en:
  - Citas más reales y con temas de conversación profundos (sin el vacío de deslizar sin contexto).
  - Astrología, compatibilidad de signos, elementos y numerología.
  - Redes sociales ligeras con humor, reflexiones y comunidad.
  - Videojuegos RPG tácticos, gacha, colección de equipo y juegos casuales rápidos.
- **Estado actual:** Marcha blanca activa en producción — **Web App / PWA** instalable en iPhone y Android.
- **URL oficial:** `https://zodia.studiopixel.cl/zodia`
- **Idioma / mercado base:** Español (`es-CL`, neutro/cercano para toda LATAM).
- **Creador / Estudio:** **Studio Pixel** (`studiopixel.cl`).

---

## 2. Arquitectura y qué contiene Zodia (qué se puede hacer)

La app se organiza en **6 pestañas principales** en la barra inferior móvil:

### 1) Citas (`Radar del Éter`)
- Exploración de perfiles compatibles basada en **signo solar, elemento (Fuego, Tierra, Aire, Agua), camino de vida (numerología) y sinastría**.
- Etiquetas de intención (*Citas y Pareja*, *Conexión Casual*, *Amistad Cósmica*).
- Experiencia visual de tarjetas con fotos reales, bio e intereses.
- **Match** mutuo con modal de celebración animada.
- **Citas a ciegas cósmicas** (*Speed Dating Astral* / revelación progresiva).

### 2) Matches (`Vínculos & Conexiones`)
- Lista de sintonías mutuas y conversaciones activas con % de compatibilidad.
- **Historias efímeras de 24h** (subir foto o pensamiento).
- **Chat en tiempo real** con:
  - **Fotos temporales / de una sola vez** (*foto efímera*).
  - **Fechas agrupadas**, acceso directo para **ver el perfil** de la persona con quien hablas y **personalización del chat** (colores y fondos).
  - **Compatibilidad / sinastría** integrada.
  - **Oráculo Rompehielos** y **Pregunta para Dos** para iniciar conversaciones sin quedarse en blanco.
  - Reacciones en mensajes y confirmación de lectura.

### 3) Muro (`Resonancias`)
- Red social comunitaria con publicaciones de texto, **fotos subidas desde el dispositivo**, **encuestas interactivas** y **etiqueta de música**.
- **5 reacciones:** `❤️ Me encanta`, `😂 Risa`, `🔥 Fuego`, `✨ Conecto`, `🔮 Místico`.
- **Comentarios con ❤️ Me gusta**, edición y borrado propio.
- **Filtros por pestaña:** *Para Ti*, *Afines*, *Guardados* (sincronizados en la nube) y *Mis Posts*.
- **Filtros por tema y elemento**, más **búsqueda en vivo** por texto, autor o signo.
- **Enlace directo para compartir** cualquier publicación.
- **Cápsula Cósmica Diaria** integrada.

### 4) Lecturas (`Oráculo & Carta Astral`)
- Cálculo automático del **perfil astral** al registrarse a partir de la fecha de nacimiento.
- **Signo solar, elemento, arquetipo, número de camino de vida (numerología), luz y sombra**.
- **Tránsitos diarios** y lectura energética personalizada.
- **Audio ambiental de meditación 432Hz** (botón de auriculares en la cabecera).

### 5) Juegos (`Arcadia Astral`)
Dividida en **Pack RPG Astral** (con héroe, nivel, EXP, inventario, Polvo Estelar, racha y misiones diarias **compartidas y sincronizadas en la nube**) y **Juegos Casuales**:

- **⭐ Zelios · Crónicas Tácticas (Juego Principal):**
  - RPG táctico por turnos en tableros isométricos 7×7 a 9×9 con zoom y desplazamiento táctil.
  - Inspirado en el lore original *Crónicas de Zodia* (con **Mave / Zelio**, **Dax el Arquitecto**, **Reina Kormin**, **Bestias Cristalizadas**).
  - **5 capítulos jugables:**
    1. *El Bosque Arcaico* — Ruinas del Pedestal (Normal)
    2. *Salón del Gran Portal* — Bastión Imperial (Jefe: Reina Kormin)
    3. *Villa de Oakhaven* — Plaza del Pilar Extractor (Desafío)
    4. *Valle del Eco* — Forja Antigua de los Arquitectos (Jefe)
    5. *Operación Espejismo* — Garganta del Convoy Imperial (Élite)
  - Mecánicas tácticas profundas tipo Dofus/Wakfu: **Línea de Visión (LdV)**, coberturas, **Placaje / Huida**, **3 PM de movimiento**, ventaja elemental (`▲ +35%` / `▼ -25%`), golpes críticos dorados, **Escáner de Dax** para ver debilidades y **Laboratorio** de pruebas libres.
  - **Taller de Dax:** equipar, mejorar armas/armaduras/reliquias (+1 a +10) y fabricar planos.
  - **Compañeros (Gacha):** invocación con Polvo Estelar (pity garantizado, estrellas ★1–★5) y equipo compartido.
  - **Banda sonora adaptativa propia** (5 pistas: Menú, Taller, Batalla, Jefe y Victoria) + efectos de sonido tácticos.
  - **Victoria con botín RNG** (Común, Raro, Épico, Legendario) con animaciones por rareza.
- **Chronicles of the Zodia:** RPG clásico de conquista de las **12 Casas del Zodíaco**, forja cósmica, árbol de habilidades, mascotas astrales, coliseo PvP y co-op de sinastría.
- **Zodia Arena:** arena táctica 2v2 / Todos vs Todos con modo **Live / OBS** (integrable con streams de TikTok Live / TikFinity).
- **Ludo Astral (Casual):** juego de tablero elemental de 4 facciones (Fuego, Tierra, Aire, Agua) para partidas rápidas.
- **Desafío del Firmamento *(próximamente)*:** trivia y duelos de conocimiento astrológico.

### 6) Perfil (`Espejo`)
- Perfil astral completo del usuario, edición de foto con encuadre cósmico (`3:4` y `1:1`), galería, bio, ubicación e intereses.
- **Racha Cósmica Diaria** e insignias desbloqueables.
- **Misiones & Racha Diaria de 7 días** (recompensa Día 7: Arma Legendaria + bono **1ª Victoria del Día ×1.5** + **Cofre Dorado**).
- **Notificaciones en tiempo real** (push móvil + centro de notificaciones con agrupación, filtros y limpieza).
- **Modo Offline** para consultar tu carta natal sin conexión.

---

## 3. Identidad Visual, Paleta de Colores y Tipografía

### Estética y tono visual
- **Concepto:** *Neo-Misticismo Cibernético / Astral Minimalista* (oscuro, elegante, luminoso, con efecto **glassmorphism** translúcido — **nunca** recargado ni esotérico anticuado).
- **Sensación:** Noche profunda del espacio + destellos de neón cian, energía cósmica violeta y detalles dorados sagrados.
- **Referencias visuales:** Tarjetas translúcidas con bordes finos brillantes, destellos suaves (glow), geometría astral minimalista, iconografía limpia de trazo fino y retratos/armas de estilo fantasía astral moderna.

### Paleta de colores oficial (exacta de la app)

| Rol | Nombre | Hex | Uso recomendado en redes |
| :--- | :--- | :--- | :--- |
| Fondo principal | **Void Space** | `#07080D` | Fondos de posts, reels, stories, portadas |
| Fondo profundo | **Deep Cosmos** | `#030308` | Degradados, barras, marcos oscuros |
| Panel / Tarjeta | **Glass Navy** | `#0D101C` | Cajas de texto, cards, infografías (65%–90% opacidad) |
| Primario / Acento | **Ether Cyan** | `#06B6D4` | Botones, highlights, líneas de brillo, palabras clave |
| Secundario luminoso | **Sky Nebula** | `#38BDF8` | Títulos secundarios, glows suaves, íconos |
| Acento místico | **Astral Violet** | `#A855F7` | Degradados, etiquetas de misterio/oráculo/compatibilidad |
| Acento premium | **Astral Gold** | `#FBBF24` | Rareza legendaria, rachas, numerología, badges VIP |
| Acento social/citas | **Match Pink** | `#EC4899` | Matches, likes, energía romántica |
| Texto principal | **Starlight White** | `#F8FAFC` | Titulares y cuerpo de texto |
| Texto secundario | **Lunar Slate** | `#94A3B8` | Subtítulos, pies de foto, metadatos |

#### Colores por elemento (para series temáticas en IG/TikTok)
- **🔥 Fuego** (Aries, Leo, Sagitario): Naranja solar `#FB923C` / Carmesí `#F43F5E`
- **🌱 Tierra** (Tauro, Virgo, Capricornio): Esmeralda `#34D399` / Jade `#10B981`
- **💨 Aire** (Géminis, Libra, Acuario): Cian etéreo `#22D3EE` / Celeste `#38BDF8`
- **🌊 Agua** (Cáncer, Escorpio, Piscis): Azul abisal `#3B82F6` / Índigo `#818CF8`

### Tipografías oficiales
- **Títulos / Display / Marca:** **`Cinzel`** (serif elegante, espaciado ligero `letter-spacing: 0.03em`, da aire mítico y premium).
- **Cuerpo / UI / Subtítulos en video:** **`Space Grotesk`** (sans-serif geométrica moderna, muy legible en móvil y Reels/TikTok).
- *Alternativas rápidas en Canva/CapCut si no están:* `Cormorant Garamond` / `Trajan` (en lugar de Cinzel) y `DM Sans` / `Plus Jakarta Sans` (en lugar de Space Grotesk).

### Tono de voz de la marca
- **Cercano, ingenioso, luminoso y consciente** (nunca fatalista ni genérico de "horóscopo de diario").
- Mezcla **misticismo moderno + humor cotidiano + gaming** (*"No es que te ignore, es que su elemento Aire ya cambió de plano astral 😂"*).
- Directo para móvil: frases cortas, ganchos rápidos en los primeros 2 segundos, llamados a la acción simples (*"Comenta tu signo"*, *"¿Con qué elemento te llevas peor?"*, *"Pruébala gratis en el link de la bio"*).

---

## 4. Estrategia para Instagram y TikTok

### Biografías listas para usar

**Instagram (máx. 150 caracteres):**
> ✨ Astrología, citas conscientes y RPG táctico en un solo lugar.
> 🔥 Descubre tu compatibilidad real + juega Zelios.
> 👇 Pruébala gratis (marcha blanca)
> `zodia.studiopixel.cl/zodia`

**TikTok (máx. 80 caracteres):**
> ✨ Citas según tu signo + Muro + RPG Zelios 🎮
> 👇 Marcha blanca gratis
> `zodia.studiopixel.cl/zodia`

### Ideas de `@usuario` (handle)
Prioridad en orden (usar el **mismo** en Instagram y TikTok si está libre):
1. `@zodia.app`
2. `@zodia.cl` *(ideal si el foco inicial es Chile)*
3. `@somoszodia`
4. `@zodia.cosmos`
5. `@zodia.oficial`
6. `@zodia.studiopixel`

### Pilares de contenido (para no quedarse sin ideas)
1. **Humor Zodiacal & Situaciones de Citas (alcance viral — 35%)**
   - *"Cómo responde cada elemento cuando lo dejan en visto."*
   - *"Red flags según tu signo (y cómo defenderte)."*
   - *"Match de Fuego + Agua: amor eterno o drama en 48h."*
2. **Astrología & Numerología Educativa Rápida (guardados y compartidos — 25%)**
   - *"Qué significa tu número de Camino de Vida."*
   - *"Por qué siempre te atraen los mismos signos."*
   - *"Tu Luz vs. tu Sombra según tu elemento."*
3. **Gameplay & Lore de Zelios / Pack RPG (diferenciador único — 20%)**
   - Clips de combates tácticos con golpes críticos, música adaptativa, gacha de compañeros y **Taller de Dax**.
   - *"Historia de Crónicas de Zodia: ¿Quién es la Reina Kormin?"*
   - Directos futuros en **TikTok Live** usando **Zodia Arena (modo OBS)**.
4. **Producto / Detrás de Escenas / Marcha Blanca (conversión — 20%)**
   - Demos cortas de pantalla en iPhone mostrando: *Oráculo Rompehielos*, *fotos temporales*, *reacciones en el Muro* (`😂`, `🔥`, `🔮`).
   - *"Estamos construyendo Zodia en vivo: ¿qué función agregamos?"* (genera comunidad y beta testers).

### Formatos recomendados
- **TikTok / Reels (9:16, 15–35 seg):** fondo `#07080D`, subtítulos en `Space Grotesk` blanco con palabra clave en `#06B6D4` o `#FBBF24`, título gancho superior en `Cinzel`.
- **Carruseles Instagram (4:5, 5–7 slides):** Slide 1 gancho oscuro + brillo cian/violeta, slides medios por elemento, último slide CTA *"Encuentra tu conexión en Zodia"*.
- **Historias IG:** encuestas diarias (*"¿Hoy es energía Fuego o Agua?"*), caja de preguntas para compatibilidad rápida y links a la marcha blanca.

---

## 5. Ideas de Correo Oficial (para crear Instagram, TikTok y redes)

### Opción A — Correo con dominio propio (RECOMENDADO, se ve profesional)
Si ya manejas el dominio `studiopixel.cl` (o si luego compras `zodia.app` / `zodia.cl`):
- `zodia@studiopixel.cl` *(claro, corto y oficial)*
- `hola.zodia@studiopixel.cl`
- `contacto.zodia@studiopixel.cl`
- `social.zodia@studiopixel.cl`
- *A futuro con dominio propio:* `hola@zodia.app` o `contacto@zodia.cl`

### Opción B — Correo gratuito dedicado (Gmail / Proton / Outlook)
Ideales para registrar Instagram, TikTok, YouTube Shorts, Canva, CapCut, etc. en un solo lugar:
- `zodia.app.oficial@gmail.com`
- `somoszodia.app@gmail.com`
- `hola.zodia.app@gmail.com`
- `zodia.studiopixel@gmail.com`
- `zodia.cosmos.cl@gmail.com`
- `contacto.zodia.cl@gmail.com`

**Consejo de seguridad:** activa **2FA (autenticación en dos pasos)** en ese correo y guarda un único correo de recuperación para que todas las redes de Zodia queden centralizadas y seguras.

---

## 6. Prompt Maestro listo para pegar en Gemini

Copia y pega este bloque al inicio de tu nueva conversación en Gemini:

```text
Actúa como Director Creativo, Estratega de Redes Sociales y Guionista de Contenido para Zodia (https://zodia.studiopixel.cl/zodia), un proyecto de Studio Pixel.

CONTEXTO DE ZODIA:
- Es una web app / PWA móvil en español (Chile / LATAM, actualmente en marcha blanca gratuita) que une:
  1) Citas conscientes basadas en astrología, numerología (camino de vida) y afinidad elemental (Fuego, Tierra, Aire, Agua).
  2) Chats con compatibilidad, fotos temporales de una sola vez, personalización y rompehielos del Oráculo.
  3) Muro social con fotos, encuestas, música, búsqueda, guardados y 5 reacciones (❤️ 😂 🔥 ✨ 🔮) + historias de 24h.
  4) Lecturas de carta astral, tránsitos diarios y audio de meditación 432Hz.
  5) Arcadia Astral (videojuegos integrados):
     - Zelios: RPG táctico por turnos con 5 capítulos (El Bosque Arcaico, Salón del Gran Portal, Villa de Oakhaven, Valle del Eco, Operación Espejismo), Línea de Visión, Placaje/Huida, Taller de Dax, Gacha de compañeros y música propia.
     - Chronicles of the Zodia (las 12 Casas, forja, mascotas, PvP/co-op).
     - Zodia Arena (táctico con modo Live/OBS para TikTok Live).
     - Ludo Astral (casual 4 facciones).
  6) Racha diaria, misiones del Oráculo, notificaciones en vivo y progreso sincronizado entre PC y móvil.

IDENTIDAD VISUAL:
- Estilo: Neo-misticismo cibernético / astral minimalista en modo oscuro con glassmorphism.
- Colores: Void Space #07080D, Deep Cosmos #030308, Glass Navy #0D101C, Ether Cyan #06B6D4, Sky Nebula #38BDF8, Astral Violet #A855F7, Astral Gold #FBBF24, Match Pink #EC4899, Starlight White #F8FAFC.
- Elementos: Fuego (#FB923C), Tierra (#34D399), Aire (#22D3EE), Agua (#3B82F6).
- Tipografías: Cinzel (títulos) + Space Grotesk (cuerpo y subtítulos).
- Tono: cercano, ingenioso, moderno, mezcla de misticismo, humor cotidiano de citas y gaming.

OBJETIVO:
Ayúdame a crear un plan de contenido, guiones de Reels/TikTok, carruseles de Instagram, prompts de imagen/video y copys para atraer usuarios a la marcha blanca en zodia.studiopixel.cl/zodia.

Confirma que entendiste el contexto y dime por dónde empezamos (ej: calendario de los primeros 14 días, identidad de perfil o primeros 5 guiones virales).
```
