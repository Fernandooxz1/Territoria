# Territoria

Juego de mesa de estrategia por turnos inspirado en el TEG (50 países, 6 continentes), pensado para jugar entre amigos tanto **online P2P** desde cada casa (PC o celular) como **local en la misma PC**.

100% web estática (HTML + CSS + ES Modules nativos, sin build ni servidor de backend).

---

## Estado del proyecto

- **Etapa 1 (Fases 1–5) — Completada:** Arquitectura modular, estética medieval de mesa de guerra y pergamino (`Cinzel` + `Alegreya Sans`), perfil con 8 emblemas SVG, 3 slots de guardado con autoguardado y reanudación online, multijugador P2P WebRTC (`PeerJS` local, Host autoritativo, códigos dictables `AGUILA44`, enlace `?room=CODIGO`), mira táctica en vivo (*8 Ball Pool*), reloj configurable (*Sin límite*, *Por turno*, *Tipo Ajedrez*), pausa global, mazo de 50 cartas + 2 comodines con bono `+2`, 15 objetivos oficiales balanceados, artes SVG + animación 3D de robo y barra de reacciones rápidas.
- **Etapa 2 (Fases 1, 2, 3, 4, 5 y 8) — Completada:**
  - **Mapa ilustrado en pergamino con máscara costera exacta al pixel** (`assets/map-parchment-clean.jpg` + `assets/map-landmask.png`), acuarela `mix-blend-mode: multiply`, bordes internos orgánicos (`#ink-roughen`) y coincidencia 100% entre fronteras visuales y reglas en los 50 países.
  - **Fichas por rango de tropas** (1–4 redonda, 5–9 escudo doble aro, 10+ fortaleza dorada) y dados visibles también al conquistar.
  - **Sonido y ajustes personales** (`⚙ Ajustes`): música medieval alternando pista MP3 y banda sonora épica procedural, ambiente de puerto en partida y efectos `.ogg` reales + *Modo liviano*.
  - **Fortificaciones base** (`🏰 Fuerte (-3)` en Incorporar, máx. 2 activos, 1/turno, `+1` al dado defensor más alto).
  - **Probabilidad exacta de combate** (cadena de Markov, regla de sala opcional) y estadísticas **Parte de guerra** al finalizar.
  - **Niebla de guerra opcional** con filtrado real en el Host (`armies: null`, fuertes ocultos, FX y mira filtrados).
  - **Zoom y paneo sincronizado** (rueda, arrastre, *pinch-to-zoom* táctil y botones `+` / `−` / `⌖`), diseño responsive móvil (`390×844`) y lanzador local `iniciar-territoria.bat`.
- **Etapa 3 (Pulido, Solidez P2P y UX) — Completada:**
  - Clic derecho inteligente para quitar tropas colocadas en el turno (`Shift + clic derecho` quita hasta 5) o deseleccionar/cancelar en ataque y reagrupar.
  - Atajos de teclado (`Esc`, `Espacio`, `Enter`, `+`/`-`/`0`), modales propios en pergamino (cero `confirm()` nativos), sistema de toasts, protección contra `F5`/cierre accidental (`beforeunload`), heartbeat `PING/PONG` cada 5s, reconexión automática de 3 intentos, botón pantalla completa (`⛶`), título dinámico `⚔ Tu turno · Territoria` y favicon SVG.
- **Opcionales futuros (Etapa 2 · Fases 6–7):** Eventos globales y Habilidades de comandante (`PLAN.md`).

---

## Controles y atajos rápidos

| Acción | Control |
|---|---|
| Colocar 1 / 5 ejércitos (Inicio e Incorporar) | `Clic izquierdo` / `Shift + Clic izquierdo` en país propio |
| Quitar 1 / 5 ejércitos recién colocados en el turno | `Clic derecho` / `Shift + Clic derecho` en ese país |
| Deseleccionar país o cancelar combate abierto | `Clic derecho` en el mapa o tecla `Esc` |
| Pasar pantalla de turno / Tirar dados en combate | `Espacio` |
| Confirmar reagrupamiento, conquista o diálogo | `Enter` |
| Acercar / Alejar / Centrar mapa | Rueda del mouse, pellizco táctil o teclas `+`, `-`, `0` |
| Reagrupar rápido (hasta 5 tropas) | `Shift + Clic izquierdo` sobre el país vecino propio |

---

## Arquitectura

```text
Territoria/
├── index.html                  # Vistas (Portada, Lobby, Tablero), favicon SVG y modales
├── iniciar-territoria.bat      # Lanzador Windows offline (PowerShell nativo, busca puerto libre)
├── README.md                   # Documentación y guía de publicación
├── PLAN.md                     # Historial y plan maestro por etapas
├── assets/
│   ├── map-parchment-clean.jpg # Mapa ilustrado en pergamino sin fronteras políticas internas
│   ├── map-landmask.png        # Máscara costera 1200×700 exacta al pixel
│   └── audio/                  # Música (tavern.mp3) y efectos (.ogg / typewriter.mp3)
├── css/
│   ├── theme-retro.css         # Paleta pergamino/madera/bronce/lacre y tipografía
│   ├── landing-lobby.css       # Estilos de Portada, Slots y Lobby
│   └── board.css               # Tablero 1200:700, acuarela, mira, reloj, cartas 3D, toasts y móvil
└── js/
    ├── main.js                 # Coordinador principal, atajos, reloj y ciclo de vida
    ├── vendor/peerjs.min.js    # PeerJS 1.5.4 local (WebRTC P2P)
    ├── data/
    │   ├── map-data.js         # 50 países, polígonos recortados por máscara, fronteras y SEA_EDGES
    │   ├── emblems.js          # 8 emblemas SVG (sin simbología nazi/fascista)
    │   ├── objectives.js       # 15 objetivos oficiales balanceados por N jugadores
    │   └── cards.js            # Mazo oficial de 50 cartas de país + 2 comodines
    ├── engine/
    │   ├── rules.js            # Combate (incl. Fuerte +1), refuerzos, canjes y victoria
    │   ├── state.js            # Estado inicial, stats, Fuertes y filtrado privado de Niebla
    │   ├── actions.js          # Reductor autoritativo único (Local y Host Online)
    │   ├── clock.js            # Reloj por turno y tipo ajedrez
    │   └── odds.js             # Calculadora exacta de probabilidad (cadena de Markov)
    ├── net/
    │   ├── room-code.js        # Códigos dictables y URLs de invitación ?room=...
    │   ├── peer-host.js        # Host autoritativo P2P, heartbeat PING/PONG y reconexión
    │   ├── peer-client.js      # Cliente P2P con reconexión automática (3 reintentos)
    │   └── storage.js          # Perfil, 3 Slots seguros, ajustes personales y backup local
    └── ui/
        ├── landing.js          # Portada, perfil, 3 Slots y mesa local
        ├── lobby.js            # Sala de espera y reglas configurables por el Host
        ├── map-renderer.js     # Mapa SVG con máscara costera, fichas por rango, Fuertes y zoom
        ├── card-art.js         # Artes SVG de cartas, animación 3D de robo y reparto
        ├── reactions.js        # Barra de reacciones rápidas y burbujas flotantes
        ├── settings.js         # Modal ⚙ Ajustes personales
        ├── feedback.js         # Modal propio de confirmación en pergamino y pila de toasts
        ├── audio.js            # Rotación musical, ambiente de puerto in-game y SFX reales
        └── modals.js           # Turno, conquista con dados, reagrupar, guardar, pausa y victoria
```

---

## Cómo jugar Local en tu PC (sin internet)

Hacé doble clic en **`iniciar-territoria.bat`**. Levanta un servidor local seguro con PowerShell nativo de Windows (busca puerto libre entre `8765` y `8775`) y abre automáticamente el navegador cuando está listo.

---

## Auto-deploy gratuito en Cloudflare Pages (conectado a GitHub)

Como Territoria es 100% estático (sin build ni backend), podés vincular este repositorio una sola vez a **Cloudflare Pages** para que **cada `git push` a `main` publique automáticamente la nueva versión** en ~15 segundos:

1. Entrá a [dash.cloudflare.com](https://dash.cloudflare.com/) → **Compute (Workers & Pages)** → **Create** → pestaña **Pages** → **Import an existing Git repository** (*Connect to Git*).
2. Autorizá tu cuenta de GitHub y seleccioná el repositorio **`Fernandooxz1/Territoria`** → **Begin setup**.
3. En **Build settings**, dejá todo limpio (sin framework ni build):
   - **Production branch:** `main`
   - **Framework preset:** `None`
   - **Build command:** *(dejar vacío)*
   - **Build output directory:** `/` *(o dejar vacío)*
4. Tocá **Save and Deploy**.

A partir de ese momento, cada vez que subas un cambio a GitHub (`git add .`, `git commit -m "..."`, `git push`), Cloudflare Pages actualizará tu enlace HTTPS automáticamente.
