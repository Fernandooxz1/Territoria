# Territoria — Plan Maestro de Arquitectura y Desarrollo por Fases

> **Estado:** Etapa 1 (Fases 1–5) completada. **Etapa 2 · Fases 1–5 y Fase 8 completadas y verificadas** (mapa vivo, ⚙ Ajustes + audio real/rotación musical, Fortificaciones base, probabilidad + Parte de guerra, Niebla de guerra, zoom/paneo PC+táctil, vista móvil, `iniciar-territoria.bat` y guía de despliegue). Pendientes opcionales: **Fase 6** (Eventos globales) y **Fase 7** (Habilidades de comandante).

---

## 1. Visión General y Decisiones Cerradas

**Territoria** es un juego de mesa estratégico virtual pensado para jugar entre amigos: tanto **online cada uno desde su casa** (PC o celular, sin servidores pagos ni configuración de router) como **local en la misma PC (Hot-seat)** cuando se juntan en persona.

### Resumen de definiciones acordadas
| Área | Decisión cerrada |
| :--- | :--- |
| **Nombre** | **Territoria** |
| **Estética** | **Mesa de guerra retro / pergamino**: tablero envejecido, madera oscura, detalles en bronce/lacre y tipografía táctica clásica. |
| **Modos de juego** | Híbrido: **Online P2P** (Opción A: WebRTC `PeerJS`, Host Autoritativo) + **Local Hot-seat** en la misma PC. |
| **Distribución** | **100% Web estática** (sin `.exe` pesado ni alertas de Windows). Se sube gratis a GitHub Pages / Cloudflare Pages para entrar con 1 clic desde **PC o celular sin descargar nada**, y se incluye `iniciar-territoria.bat` para abrirlo local en Windows. |
| **Portada (Landing)** | Nickname + color + emblema persistidos arriba, **3 tarjetas principales** (*Crear Sala Online*, *Unirse a Sala*, *Jugar Local en esta PC*) y acceso a **3 Slots de Partidas Guardadas**. |
| **8 Emblemas** | 1. **URSS** (Hoz, Martillo y Estrella Roja) · 2. **Águila Occidental / CIA** · 3. **Alianza Atlántica (OTAN)** · 4. **Corona Imperial / RAF** · 5. **Sol de Oriente** · 6. **Cóndor Andino** · 7. **Guardia Republicana (Laureles)** · 8. **Cascos Azules**. *(Estrictamente sin simbología nazi/fascista).* |
| **Códigos de sala** | Códigos dictables `PALABRA + 2 dígitos` (ej. `AGUILA44`, `CONDOR19`, `BUNKER72`) mapeados internamente a `territoria-room-<CODIGO>` + link directo `?room=AGUILA44`. **Sin modo espectador.** |
| **Permisos del Lobby** | **El Host elige color y emblema primero** y es el único que configura las reglas y arranca la partida. Los invitados eligen entre los colores y emblemas disponibles. |
| **Reconexión y Guardado** | `playerToken` en `localStorage` para retomar el mismo asiento si se corta internet o se apaga la PC (espera en vivo + opción del Host de reasignar asiento si cambia de PC a celular). **Hasta 3 Slots** de guardado (*Guardar y Salir* + copia de respaldo en clientes por si cae el Host). |
| **Pausa y Reloj** | Botón de **Pausa** en partida + **Reloj configurable**: *Sin límite* / *Por turno* / *Tipo Ajedrez*. |
| **Copywriting y Tipografía** | **Textos minimalistas y naturales** (cero frases explicativas largas ni tono "hecho por IA", sin muletillas como "(chill)", sin tutoriales molestos en pantalla). **Tipografía cartográfica/naval en pergamino** (`Cinzel` para títulos/encabezados + `Alegreya Sans` para lectura clara, sin cursivas ilegibles). |
| **Apuntado en vivo ("8 Ball Pool")** | Eventos ligeros en tiempo real: todos ven qué país selecciona el jugador activo, una flecha/mira apuntando al país que evalúa atacar antes de tirar y los dados rodando sincronizados. |
| **Reglas TEG configurables** | • **Mazo de 50 cartas reales (País + Símbolo)** con bono **+2 ejércitos** y explicación integrada en UI.<br>• **Reagrupamiento**: *Libre* vs *Clásico estricto*.<br>• **Bono de continente**: *Colocación libre* vs *Obligatoria en el continente*.<br>• **15 Objetivos oficiales** balanceados según cantidad de jugadores (2 a 6). |
| **Social y Arte** | • Reacciones rápidas sanas: **3 emojis** (`😠`, `😂`, `❓`) + **3 frases** (*"¡Gracias!"*, *"¡Bien jugado!"*, *"¿Estás seguro?"*). Sin sistema de pactos.<br>• **Animación de reparto inicial** de países y objetivos.<br>• **Artes SVG propios** para cartas (**Cañón**, **Globo**, **Barco**, **Comodín**) con animación de **mazo mezclando y giro 3D** al robar carta. |
| **Mapa y Móvil** | **Zoom y paneo** del mapa (rueda/arrastre en PC, *pinch-to-zoom* en celular, botones `+ / − / Centrar`) + layout responsive para unirse desde el celular sin instalar nada. |
| **Backlog futuro** | **Bots / CPU** para rellenar asientos vacíos (no se implementa en estas 6 fases iniciales). |

---

## 2. Explicación de Regla: Cartas con País (+2 Ejércitos)

En el TEG original, cada una de las 50 cartas tiene **un país dibujado + un símbolo** (por ejemplo: *Argentina — Globo*, *China — Cañón*, *Brasil — Barco*), más los comodines.

Sirven para **dos cosas distintas**:
1. **Para canjear de a 3 cartas** (lo que ya tenemos hoy): juntás 3 símbolos iguales o 3 distintos y los cambiás por `+4, +7, +10, +15...` ejércitos.
2. **Para cobrar +2 ejércitos extra por país propio**: si tenés la carta de *Argentina* en tu mano **y además** en ese momento *Argentina* es tuyo en el mapa, podés tocar el botón **Reclamar +2** en esa carta durante tu fase de *Incorporar* y aparecen **2 ejércitos gratis directamente en Argentina**.
   - **No perdés la carta**: la seguís guardando en tu mano para futuros canjes (pero cada carta deja cobrar su `+2` **una sola vez** mientras esté en tu mano).
   - Esto le da mucha táctica a qué países conviene defender o conquistar antes de terminar el turno.

---

## 3. Arquitectura Modular del Proyecto

Desacoplamos el **motor de reglas puro** del **transporte** (Local o Red P2P) y de la **interfaz**. De esa manera, toda la lógica de combate, objetivos y cartas es única y determinística, y el Host online actúa como autoridad para evitar trampas o desincronizaciones.

```mermaid
flowchart LR
    UI["UI (Portada / Lobby / Tablero SVG)"] -->|"Intenciones y Acciones"| TR{"Transporte"}
    TR -->|"Modo Local"| HS["HotseatTransport"]
    TR -->|"Modo Online Host"| NH["PeerHostTransport (Autoritativo)"]
    TR -->|"Modo Online Invitado"| NC["PeerClientTransport"]
    HS --> ENG["GameEngine (Reglas Puras)"]
    NH --> ENG
    NC <-->|"WebRTC P2P (PeerJS)"| NH
    NH -->|"Estado público + mano/objetivo privado"| NC
    ENG --> SAVE["Storage (3 Slots + Perfil)"]
```

### Estructura actual del proyecto
```text
teg/
├── index.html                  # Shell principal (Portada, Lobby, Tablero y Modales)
├── README.md                   # Documentación técnica y guía de uso
├── PLAN.md                     # Plan maestro por fases y backlog
├── assets/
│   └── audio/                  # Música (tavern.mp3) y efectos (.ogg / typewriter.mp3)
├── css/
│   ├── theme-retro.css         # Paleta pergamino, madera oscura, bronce, lacre y fuentes
│   ├── landing-lobby.css       # Portada, perfil, 8 emblemas, 3 slots y sala de espera
│   └── board.css               # Tablero SVG, mira táctica, reloj, cartas 3D y reacciones
└── js/
    ├── main.js                 # Arranque, router de vistas, loop de reloj y eventos UI
    ├── vendor/
    │   └── peerjs.min.js       # PeerJS 1.5.4 embebido (WebRTC P2P sin CDN)
    ├── data/
    │   ├── map-data.js         # 50 países, polígonos SVG, adyacencias y SEA_EDGES
    │   ├── emblems.js          # 8 emblemas SVG históricos/estratégicos (sin simbología nazi)
    │   ├── objectives.js       # 15 objetivos oficiales del TEG balanceados por N jugadores
    │   └── cards.js            # Mazo real de 50 cartas de país + 2 comodines
    ├── engine/
    │   ├── rules.js            # Combate (incl. Fuerte +1), refuerzos, canjes y victoria
    │   ├── state.js            # Estado, Fuertes, estadísticas y filtrado privado por jugador
    │   ├── actions.js          # Reductor autoritativo único (Local y Host Online)
    │   ├── clock.js            # Reloj (Sin límite / Por turno / Tipo Ajedrez)
    │   └── odds.js             # Calculadora exacta de probabilidad (cadena de Markov)
    ├── net/
    │   ├── room-code.js        # Códigos dictables (ej. AGUILA44) y enlaces ?room=...
    │   ├── peer-host.js        # Host autoritativo PeerJS, reconexión, reasignación y reanudación
    │   ├── peer-client.js      # Cliente invitado PeerJS
    │   └── storage.js          # Perfil, 3 Slots, ajustes personales, playerToken y backup
    └── ui/
        ├── landing.js          # Portada, perfil, 3 Slots y mesa local (color/emblema por jug.)
        ├── lobby.js            # Sala de espera, reglas del Host y selección de color/emblema
        ├── map-renderer.js     # Mapa SVG por capas, fichas por rango, torres Fuerte y mira
        ├── card-art.js         # Artes SVG retro de cartas, mazo mezclando/3D flip y reparto
        ├── reactions.js        # 3 emojis + 3 frases rápidas con cooldown y burbujas flotantes
        ├── settings.js         # Modal ⚙ Ajustes personales (música, puerto, SFX, Modo liviano)
        ├── audio.js            # Rotación musical, ambiente de puerto in-game y SFX reales
        └── modals.js           # Turno, conquista con dados, reagrupar, guardar, pausa y victoria
```

---

## 4. Plan de Desarrollo por Fases

Cada fase deja el juego **funcionando y probado** antes de pasar a la siguiente.

### Fase 1 — Refactor Modular, Estética Pergamino/Mesa de Guerra y Nueva Portada
- **Modularización**: migrar el `index.html` monolítico actual a la estructura limpia (`css/` + `js/`) usando ES Modules nativos (sin bundlers complejos).
- **Tema retro / pergamino**: rediseñar la paleta hacia mesa de madera oscura, pergamino envejecido en paneles/cartas, sellos de lacre y bordes en bronce, manteniendo la máxima legibilidad del mapa.
- **Nueva Portada ("Territoria")**:
  - Barra superior de perfil del jugador: **Nickname** + **Color** + **8 Emblemas SVG** (URSS, Águila Occidental, Alianza Atlántica, Corona Imperial, Sol de Oriente, Cóndor Andino, Guardia Republicana, Cascos Azules), guardados en `localStorage`.
  - **3 tarjetas principales**: *Crear Sala Online*, *Unirse a Sala con Código* y *Jugar Local en esta PC*.
  - **Gestor de 3 Slots de Guardado**: vista de los 3 espacios para guardar, renombrar, borrar o reanudar partidas (con compatibilidad o migración limpia del guardado actual).
- **Criterio de prueba**: el modo *Jugar Local* funciona al 100% sobre la nueva arquitectura modular y estética, con los 3 slots operativos.

### Fase 2 — Capa de Red P2P (`PeerJS`), Códigos Dictables y Lobby Multijugador
- **Generador de códigos dictables**: diccionario de palabras estratégicas + 2 dígitos (ej. `AGUILA44`, `TIGRE18`, `MAPA77`), con botón **"Copiar enlace de invitación"** (`?room=AGUILA44`) que lleva directo a unirse desde PC o celular.
- **Sala de espera (Lobby)**:
  - **Host Autoritativo**: solo el Host configura las reglas (meta de países, objetivos secretos, modo de reagrupamiento, bono de continente, reloj) y pulsa *Empezar partida*.
  - **Turnos de elección**: el Host elige primero su color y emblema; los invitados ven la lista en vivo y eligen entre los colores/emblemas libres.
  - **Bloqueo sin espectadores**: si la sala está llena o la partida ya empezó (y no es un jugador reconectándose), se rechaza el ingreso con aviso claro.
- **Privacidad en red**: el Host envía el estado público del tablero a todos, pero filtra los paquetes privados para que **cada jugador reciba únicamente sus propias cartas y su objetivo secreto**.
- **Criterio de prueba**: dos o más pestañas/dispositivos conectados en sala real `AGUILA44`, sin que un cliente pueda ver en memoria las cartas u objetivo de otro.

### Fase 3 — Apuntado en Vivo ("8 Ball Pool"), Reconexión, Pausa y 3 Slots Online
- **Apuntado en vivo**: transmisión de intenciones (`hover/select/aim`) sin saturar la red, dibujando una mira/flecha táctica animada cuando el rival evalúa atacar de un país a otro antes de tirar los dados, más sincronización visual de los dados rodando.
- **Reconexión tolerante a fallos**:
  - `playerToken` persistido en `localStorage`: si se corta internet o se apaga la PC de un amigo, al reabrir el enlace recupera su asiento automáticamente.
  - **Reasignación de emergencia**: si un jugador pasa de la PC al celular, el Host puede liberar su asiento con un clic para que tome el control con el nuevo dispositivo.
- **Copia de respaldo y 3 Slots**:
  - Botón **Guardar y Salir** en los 3 Slots (el Host puede reabrir una sala cargando un slot y los jugadores retoman sus asientos).
  - Copia de respaldo del estado público en clientes para poder reconstruir una sala si falla la PC del Host.
- **Pausa y Reloj**:
  - Botón de **Pausa** (con cartel global y freno del reloj).
  - **Reloj configurable**: *Sin límite*, *Tiempo por turno* o *Reloj tipo Ajedrez* (bolsa de tiempo por jugador con aviso sonoro en los últimos 15s).
- **Criterio de prueba**: desconectar/recargar un cliente en mitad de una partida y retomar su asiento intacto; pausar y reanudar reloj; guardar en Slot 2 y relanzar sala.

### Fase 4 — Reglas Completas del TEG Configurable
- **Mazo real de 50 cartas (País + Símbolo)**: cada carta lleva uno de los 50 países + símbolo (*Globo*, *Cañón*, *Barco*) o *Comodín*. Implementación del botón **Reclamar +2** cuando el país de la carta es propio, con tooltip/ayuda clara en pantalla.
- **Opciones configurables por el Host**:
  - **Reagrupamiento**: *Libre* (actual) vs *Clásico estricto* (las tropas movidas en reagrupar quedan marcadas y no vuelven a moverse ese turno).
  - **Bono de continente**: *Libre* vs *Obligatorio* (los ejércitos ganados por dominar un continente deben colocarse dentro de ese continente antes de los libres).
- **15 Objetivos oficiales**: completar los 15 objetivos clásicos del TEG (ocupación + destrucción) con **balanceo automático según cantidad de jugadores** (2, 3, 4, 5 o 6) para evitar objetivos imposibles o regalados.
- **Criterio de prueba**: batería de tests de reglas (mazo de 50 sin duplicados, +2 una sola vez, reagrupar estricto, bono obligatorio de continente y los 15 objetivos).

### Fase 5 — Arte de Cartas, Animaciones de Reparto/Mazo y Reacciones Rápidas
- **Artes SVG propios para cartas**: ilustraciones estilo grabado/pergamino retro para **Cañón**, **Globo**, **Barco** y **Comodín**, integradas en la mano del jugador y en modales.
- **Animación de reparto inicial**: secuencia rápida al arrancar la partida donde se reparten los 50 territorios y se entrega el objetivo secreto con efecto visual en vivo.
- **Animación de robo de carta**: al terminar el turno tras conquistar, aparece un **mazo mezclándose** y una carta hace **giro 3D (*flip*)** revelando si tocó Cañón, Globo, Barco o Comodín (junto con su país).
- **Reacciones rápidas sanas**: barra discreta con **3 emojis** (`😠`, `😂`, `❓`) y **3 frases** (*"¡Gracias!"*, *"¡Bien jugado!"*, *"¿Estás seguro?"*) que flotan como globito junto al emblema del jugador con cooldown anti-spam.
- **Criterio de prueba**: validar animaciones fluidas sin bloquear inputs y sincronización de reacciones entre pares.

### Fase 6 — (Movida a Etapa 2 · Fase 8)
> Se ejecuta como Fase 8 de la Etapa 2, después de los cambios del mapa.
- **Zoom y paneo del mapa**: rueda del mouse y arrastre en PC; gesto *pinch-to-zoom* (2 dedos) y arrastre en pantalla táctil; botones flotantes `+`, `−` y `Centrar`.
- **Experiencia móvil sin descargas**: ajuste responsive de paneles/modales para que quien se una desde el celular por el link de WhatsApp pueda tocar países, ver su objetivo, tirar dados y reagrupar cómodamente sin instalar ninguna app.
- **Distribución simple**: script `iniciar-territoria.bat` para levantar servidor local en 1 clic desde Windows + guía corta (`README.md`) para publicarlo gratis en **GitHub Pages / Cloudflare Pages** en 2 minutos (indispensable para que tus amigos entren desde el celular con un enlace).
- **Criterio de prueba**: prueba en viewport móvil (`390x844`) y escritorio (`1280x800`), zoom/paneo funcionando sin romper clics en polígonos.

### Backlog Futuro (Fuera del alcance actual)
- **Bots / Jugadores CPU**: asientos automáticos con niveles *Normal* y *Agresivo* para completar mesas de 2 o 3 amigos.

#### Solo ideas anotadas (no planificadas)
- **Temas de mesa alternativos**: Pergamino Naval / Radar Guerra Fría / Satelital Vintage.
- **Capitales**: un país capital por jugador con bono y castigo si cae.
- **Mapas alternativos**: Sudamérica/Argentina, Europa, mapa rápido de 25 países.

#### Descartadas por ahora
- Replay "¿Qué pasó?" (se juega en tiempo real).
- Pactos y diplomacia.
- Pizarra para dibujar.
- "Atacar hasta quedar con X".
- Popups de confirmación.

---

## 5. Etapa 2 — Plan por Fases

### Principio rector: tres capas de configuración que no se mezclan
| Capa | Quién la define | Dónde vive | Ejemplos |
|---|---|---|---|
| **Reglas base** | Siempre activas | `engine/` | Fortificaciones, combate y canjes |
| **Reglas de sala (opcionales)** | El anfitrión en el Lobby o al configurar la partida local | `state.rules` y `lobby.rules`, sincronizadas por el Host | Reloj, Probabilidad visible, Niebla de guerra, Eventos globales, Habilidades de comandante, Reagrupamiento, Bono de continente |
| **Ajustes personales** | Cada jugador en su propio dispositivo | `localStorage` (`territoria_settings`) | Música ambiente y su volumen, volumen de efectos, Modo liviano |

Toda regla nueva pasa por `applyGameAction` en el Host autoritativo, y todo dato oculto se filtra en `buildFilteredState`. Lo visual no toca el motor.

### Fase 1 — Mapa vivo y fichas de tropas (solo visual, sin cambiar reglas)
- **Arreglo pendiente:** al ganar una tirada simple y conquistar, mostrar los dados igual que cuando se pierde. *Cómo:* guardar `st.lastRollSummary` (dados, pares y bajas) en `actions.js` aunque `st.battle` pase a `null`. El panel de combate y el modal de conquista muestran ese resumen hasta el próximo `START_BATTLE` o cambio de fase.
- **Detalles del pergamino:** curvas topográficas suaves en tierra, olas grabadas en el mar, rosa de los vientos y barquitos mínimos sobre las rutas marítimas. *Cómo:* SVG estático en una capa `<g id="decor-layer">` que se construye **una sola vez**. Hay que reestructurar `renderMap` en capas estáticas (fondo, decoración, rutas, costas), que se crean una vez, y capas dinámicas (colores, fichas, resaltados), que se actualizan en cada render. Hoy se reconstruye todo con `innerHTML` en cada jugada, y separar las capas además mejora el rendimiento.
- **Fichas por rango de tropas:** 1–4 ficha redonda, 5–9 escudo con doble aro, 10 o más fortaleza o estrella con borde dorado. *Cómo:* función `tokenTier(armies)` en `map-renderer.js` que elige la forma SVG. El número sigue siempre visible.
- **Vecinos al pasar el mouse:** se iluminan las fronteras de los vecinos, incluidos los cruces marítimos, cuya ruta punteada también se resalta. *Cómo:* un mapa precalculado país → elementos `path`, y alternar la clase `.neighbor-hint` sin re-renderizar. Es independiente de la mira táctica y no se transmite por red.
- **Rendimiento en equipos modestos:** animaciones solo con `transform` y `opacity`, respetando `prefers-reduced-motion`. Sumar el **Modo liviano** como ajuste personal: apaga las animaciones decorativas y los filtros `feDropShadow`. Las olas y los barquitos quedan quietos por defecto, con un movimiento muy lento solo si el Modo liviano está apagado.

### Fase 2 — Ajustes personales y ambiente sonoro de barco
- **Panel ⚙ Ajustes:** un modal con botón en la barra superior y en la portada. *Cómo:* nuevo `js/ui/settings.js` y `storage.js` → `loadSettings` / `saveSettings` (`territoria_settings`). Incluye: Música ambiente (on/off y volumen), Efectos (volumen) y Modo liviano. Los ajustes nunca viajan por red.
- **Ambiente "en alta mar":** olas suaves, crujido de madera y una campana lejana ocasional, bajito y desactivado o al 25% por defecto. *Cómo:* Web Audio procedural en `audio.js`, sin archivos externos. Un buffer de ruido marrón en bucle con filtro pasabajos y un LFO lento de ganancia hacen las olas, más eventos aleatorios espaciados (crujido o campana cada 20–45 s). Se pausa con `visibilitychange` cuando la pestaña está oculta. Arranca recién después de la primera interacción del usuario, por la política de autoplay.

### Fase 3 — Fortificaciones (regla base, siempre activa)
- **Regla:** en *Incorporar* podés gastar **3 ejércitos libres** para construir un **Fuerte** en un país propio. Máximo **2 fuertes activos por jugador** y **1 construcción por turno**. No se construyen en las rondas iniciales ni con ejércitos del bono obligatorio de continente.
- **Efecto:** al defender desde un país con Fuerte, el **dado más alto del defensor suma +1** (tope 6). Si el país es conquistado, el Fuerte se destruye; no se captura.
- **Cómo:** `st.map[país].fort = true`. Acción `BUILD_FORT` en `actions.js` que entra al `undoStack` y se puede deshacer. `rollBattle(att, def, { defBonus })` en `rules.js`, usado tanto por la tirada simple como por "Atacar hasta el final". En la UI, un botón "Fuerte (−3)" en Incorporar cuando hay un país propio seleccionado, y el icono de torre sobre la ficha. Las reglas sumadas a la Etapa 2 (los Fuertes y luego Eventos, Niebla, Habilidades) se agregan a la ayuda `?` del panel de *Cartas* o a un `?` nuevo de reglas.
- **Equilibrio:** cuesta lo mismo que 3 tropas. Conviene en cuellos de botella, como Islandia o Kamchatka, pero no frena un ataque masivo.

### Fase 4 — Combate legible: probabilidad y estadísticas
- **Probabilidad visible (regla de sala, Sí/No):** en el panel de combate muestra "Conquista: 78%" para atacar hasta el final y el resultado esperado de una tirada simple. *Cómo:* nuevo `js/engine/odds.js` con cálculo exacto por cadena de Markov de las reglas del TEG (atacante hasta 3 dados con tropas − 1, defensor hasta 3, el empate gana el defensor). Incluye el +1 del Fuerte, se memoiza por (att, def, fuerte) y se limita a 40×40, con aproximación por encima de eso.
- **Estadísticas de fin de partida:** el jugador más conquistador, el país más disputado (más cambios de dueño), el país con peor suerte en dados (más bajas en defensa), la batalla más sangrienta, el jugador con mejor y con peor racha de dados y las pérdidas totales por jugador. *Cómo:* `st.stats` que actualiza `actions.js` en el Host autoritativo, sin datos privados. Se muestra en el modal de victoria con un diseño sobrio de "parte de guerra".

### Fase 5 — Niebla de guerra (regla de sala opcional, permanente toda la partida)
- **Regla:** cada jugador ve los ejércitos de **sus países y los limítrofes**, incluidos los cruces marítimos. El resto del mapa muestra el color del dueño pero las tropas como `?`. Las totales de ejércitos ajenos en la tabla de jugadores también se ven como `?`, mientras que la cantidad de países sí se ve.
- **Cómo:** en online, `buildFilteredState` reemplaza `armies` por `null` en los países no visibles para cada destinatario, así que es privacidad real porque el dato no llega al cliente. En local hot-seat, se oculta solo en el render para el jugador de turno, aprovechando el cartel de cambio de turno. El registro de combates sigue siendo público, porque una batalla revela tropas. La probabilidad se calcula solo con datos visibles; el país atacado siempre es limítrofe.

### Fase 6 — Eventos globales (regla de sala opcional: Off / cada 3 rondas / cada 4 rondas)
- **Mecánica:** al completar N rondas se revela un evento de un mazo barajado, con un cartel y una ficha de "Evento activo" en la barra lateral. Dura **exactamente 1 ronda completa**, así todos lo juegan una vez, lo que lo hace simétrico y justo.
- **Eventos:**
  1. *Tormenta Atlántica:* cerradas las rutas marítimas para atacar y reagrupar.
  2. *Movilización general:* +2 ejércitos para todos en Incorporar.
  3. *Niebla repentina:* se activa la Niebla de guerra de la Fase 5 por esa ronda (se saltea si ya está activa).
  4. *Invierno crudo:* todos los defensores suman +1 al dado más alto (no se acumula con el Fuerte).
  5. *Ofensiva general:* los empates los gana el atacante.
  6. *Mercado negro:* los canjes de cartas valen +3.
- **Cómo:** `st.round` se incrementa cuando el turno vuelve al primer jugador vivo después de las rondas iniciales. `st.activeEvent = { id, endsAtRound }`. Nueva tabla `SEA_EDGES` en `map-data.js` con los pares limítrofes por mar, que también usa la Fase 1 para resaltar vecinos. Los efectos se leen en `actions.js` y `rules.js` a través de una sola función `eventModifiers(st)`, para no desparramar condiciones por el código.

### Fase 7 — Habilidades de comandante (regla de sala opcional: Off / Al azar)
- **Clave del equilibrio:** las habilidades **no dependen del emblema**, que sigue siendo puramente estético, y **se reparten al azar sin repetir**, así que nadie elige "la mejor". Cada una se usa **una vez por partida**, solo en tu turno y en una fase específica, ninguna gana la partida directamente y todas tienen un valor estimado parecido, equivalente a unas 4 tropas. Son **públicas** desde el inicio: todos ven qué tiene cada uno, lo que permite planificar contra ellas y evita la sensación de injusticia. Los valores se ajustan en una única tabla `js/data/abilities.js` con un campo `valorEstimado`, para calibrarlos después de probar.
- **Habilidades (7):**
  1. *Puente aéreo:* reagrupar hasta 5 ejércitos entre 2 países propios no limítrofes.
  2. *Inteligencia:* ver la mano de cartas de un rival y, con Niebla, todo el mapa durante tu turno.
  3. *Invierno defensivo:* un país propio defiende con +1 en el dado más alto hasta tu próximo turno (no se acumula con el Fuerte).
  4. *Movilización relámpago:* +4 ejércitos en un país propio durante Incorporar.
  5. *Asalto anfibio:* en un ataque por ruta marítima, durante todo ese combate, los empates los gana el atacante.
  6. *Sabotaje:* destruir un Fuerte enemigo limítrofe o quitarle 2 ejércitos a un país enemigo limítrofe (mínimo 1).
  7. *Bloqueo:* un país enemigo limítrofe no puede atacar en el próximo turno de su dueño.
- **Cómo:** `player.ability = { id, used }` se reparte en `createGameState` igual que los objetivos. Una acción `USE_ABILITY` con validación por tipo en `actions.js`. En la UI, un botón de habilidad en la barra lateral que solo se habilita en la fase correcta, y al usarla un cartel público visible para todos.

### Fase 8 — Zoom y paneo, móvil y lanzador (ex Fase 6 de la Etapa 1)
- Se mantiene igual que lo descrito en la Fase 6 original: zoom con rueda del mouse y pellizco táctil, paneo, botones + / − / Centrar, diseño responsive para celular (390×844), `iniciar-territoria.bat` y guía para publicar en GitHub Pages o Cloudflare Pages. *Cómo:* transformar el `viewBox` de las capas SVG (mapa, mira, efectos) en conjunto, distinguiendo arrastre de clic con un umbral de unos 6 px para no romper los clics en los países.

---

## 6. Etapa 3 — Pulido, Mapa Ilustrado (Opción B), Alineación de Fronteras y Solidez P2P (Completada)

- **Mapa ilustrado sin fronteras internas + máscara costera pixel a pixel (`Opción B`):**
  - Base `assets/map-parchment-clean.jpg` + máscara `assets/map-landmask.png` (`1200×700`) aplicada sobre `#layer-countries-mask` (`mix-blend-mode: multiply`) y `#layer-highlight`, con un único juego de fronteras internas orgánicas (`#ink-roughen`).
  - Auditoría geométrica sobre los 50 países (`Camino B`): coincidencia 100% (`0` discrepancias) entre fronteras terrestres visibles en el mapa y ataques/reagrupamientos permitidos en `RAW_BORDERS`.
- **Corrección de bugs y sellado de privacidad:**
  - Filtrado de FX (`float`, `flash`, `bounce`) y flechas de apuntado en `peer-host.js` cuando hay Niebla de guerra activa.
  - Resumen agregado sin spam de FX ni registro en `Atacar hasta el final`, robo de carta visible en `TIMEOUT_TURN`, SFX de reacciones en clientes online, limpieza de resumen viejo al cambiar de país atacante, nombres duplicados desambiguados (`Comandante (2)`) y guardado seguro ante `QuotaExceededError`.
- **Solidez P2P y prevención de accidentes:**
  - Protección `beforeunload` en partidas y salas activas, heartbeat `PING/PONG` cada 5s, reconexión automática suave de 3 intentos con `#reconnect-overlay`, reasignación limpia de sesiones *half-open* por `playerToken` y `iniciar-territoria.bat` con selección de puerto libre `8765..8775` y bloqueo de *path traversal*.
- **Ergonomía y acabado visual:**
  - Clic derecho en *Inicio/Incorporar* para quitar tropas colocadas en el turno (`Shift + clic derecho` quita hasta 5) o deshacer Fuerte del turno; clic derecho en *Atacar/Reagrupar* para cancelar/deseleccionar.
  - Atajos `Esc`, `Espacio`, `Enter` y `+`/`-`/`0`; reemplazo total de `window.confirm` por `#confirm-modal` en pergamino + pila de toasts; marco `#map-canvas-frame` ajustado exactamente a `1200:700`; botón de pantalla completa (`⛶`); título `⚔ Tu turno · Territoria` en Online y favicon SVG propio.

---

## Etapa 4 · Reglas tácticas (vanilla, no configurables)

- **Fuerte** (-3 tropas, máx. 2, 1 por turno): al defender tira **1 dado extra** y conserva los mejores. Sin tropa gratis. Se destruye al conquistar el país. No puede coexistir con un Puerto.
- **3 Cañones → Asedio**: un país propio (elegido al canjear) es *Cañonero* ese turno: ataca con **+1 dado** y **anula el Fuerte** del defensor.
- **3 Barcos → Puerto**: un país propio **con costa** (no Aral/Siberia/Mongolia/Gobi) pasa a Puerto: **+1 tropa al empezar cada turno tuyo**, máx. **2 Puertos**. Se destruye al conquistarlo. Sin defensa extra.
- **3 Globos → Puente aéreo**: en Reagrupar, **1 traslado de hasta 5 tropas** entre dos países propios cualquiera. Ese turno también se pueden reforzar países cercados.
- **3 distintas → Suministro**: **+2 tropas** extra sobre el valor del canje.
- **Pinza**: si el defensor tiene **2+ países tuyos con 2 o más tropas** a su lado, todos tus ataques contra él suman **+1 al dado más alto** (tope 6). No hace falta atacar con los dos.
- **Cerco**: un país sin ningún vecino propio (terrestre o marítimo) tiene **-1 al dado más alto** (atacando y defendiendo) y **no recibe refuerzos** en Incorporar (ni bono +2), salvo que ese turno hayas canjeado Globos. Si *todos* tus países están cercados, la restricción se levanta. El cerco arranca recién al terminar la preparación inicial.
- Marcadores en el mapa: ancla (Puerto), cañón (Cañonero del turno), anillo punteado (cercado). Las probabilidades de combate incluyen todos los modificadores (js/engine/odds.js, exactas).
- Pruebas del motor: abrir 	ests/tactics.html con el servidor local (debe decir ALL OK).
