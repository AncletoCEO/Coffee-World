# Copy deck — Terminal guiada

Versión: 1.0 · 2026-12-02
Dueño del copy: Design-Coffee. Aplica: Dev-Coffee.
Fuente de verdad de los textos visibles. Ningún texto de este deck se cambia sin actualizar este archivo.

## Convenciones

- **Voseo rioplatense, consistente:** `vos`, `tenés`, `podés`, `sabés`; imperativos `escribí`, `probá`, `comprá`, `elegí`, `mirá`, `caminá`, `volvé`, `apretá`, `tocá`. Nunca `tú`, `puedes`, `escribe`, `prueba`.
- **Un solo idioma visible: español.** Los alias en inglés siguen funcionando, pero las instrucciones y los nombres visibles van en español. El inglés aparece solo entre paréntesis en la ayuda (`trabajar (work)`).
- **Números:** los umbrales y el progreso usan el entero exacto con punto de miles (`3.000`, `8.100`, `(40/3.000)`). No usar la abreviatura `k`/`M` de `formatNumber` para umbrales ni progreso: `3,0 k` no sirve como objetivo. El HUD puede abreviar el café acumulado.
- **Placeholders:** `{...}` los interpola Dev. No dejar llaves visibles.
- **Puntuación:** las oraciones terminan en punto; el objetivo, el HUD y las filas de tabla no llevan punto final.
- **Emoji:** se mantiene el set actual (`🥅 🛒 ⚔️ ❤️ 💾 🗺️ 🧭 🧱 🔒 ❓ ✍️ ⏳ ✅ ✔ ✖ ★ 🎬 🏆 💀 💥 📧 ☕ 👑`). No agregar emoji nuevos sin actualizar este deck.
- **Separadores:** HUD y objetivo con ` · `; tablas y filas de ayuda con ` — `.
- **Errores:** siempre dicen qué escribir a continuación. Un error sin acción siguiente es un bug de copy.

---

## 1. Onboarding

Se reemplaza el bloque de `narrateOpening()` y se elimina la línea de `narrateObjective()` (el objetivo pasa a la barra persistente).

| ID | Texto literal |
|---|---|
| ONB-01 | `Bienvenido a Ancleto's Coffee World.` |
| ONB-02 | `Sos el nuevo barista del imperio y el café no se hace solo.` |
| ONB-03 | `Para arrancar, escribí "work" y ganá 20 café.` |
| ONB-04 | `Con 10 café comprás la Máquina Verde: escribí "buy machine" y el café se junta solo.` |
| ONB-05 | `Escribí "help" (o "ayuda") cuando quieras ver todos los comandos.` |

Notas:
- Un solo `work` da 20 café y la máquina cuesta 10: el onboarding pide **un** `work`, no dos (`ECO-03`).
- No se imprime la línea `🥅 Primer objetivo: 2 × "work"...`; el objetivo vive arriba y no se repite en el scrollback.
- El bloque se imprime una sola vez por partida nueva. Al cargar una partida no se repite (`ONB-*` no se muestran).

---

## 2. HUD persistente

### 2.1 Formato desktop (ancho ≥ 640 px)

| ID | Texto literal |
|---|---|
| HUD-01 | `Café: {coffee}  ·  CPS: {cps}  ·  ❤️ Vida: {hp}/{max}  ·  Acto {act}: {actName}  ·  Jefe {pct}%` |
| HUD-02 | `Café: {coffee}  ·  CPS: {cps} (×{multiplier})  ·  ❤️ Vida: {hp}/{max}  ·  Acto {act}: {actName}  ·  Jefe {pct}%` |
| HUD-03 | `⏰ Jueves {hh:mm}  ·  Puntos: {points}/{required}` |

### 2.2 Formato mobile (ancho < 640 px)

| ID | Texto literal |
|---|---|
| HUD-04 | `Café: {coffee} · CPS: {cps} · ❤️ {hp}/{max}` |
| HUD-05 | `Acto {act}: {actName} · Jefe {pct}%` |
| HUD-06 | `⏰ {hh:mm} · {points}/{required}` |

Notas:
- `{hp}/{max}` es vida actual/máxima. Es obligatorio mostrarla siempre (`CONTRACT CBT-03`).
- La barra puede ocupar dos líneas en mobile; nunca scroll horizontal ni texto cortado (`A11Y-02`).
- `CPS` se explica en la ayuda y en `estado`, no en la barra.
- `{pct}` es el **progreso al jefe**: `floor(totalCoffee / spawnAt * 100)`, con tope 100. Se etiqueta `Jefe {pct}%`; no usar `Acto {act} ({pct}%)`.
- Con campaña completa, reemplazar por `🏆 Campaña completa (100%)`.

---

## 3. Objetivo persistente

### 3.1 Reglas de derivación

Se muestra **un** objetivo, siempre sobre el prompt, fuera del scrollback. Precedencia:

| Orden | Condición | ID |
|---|---|---|
| 1 | `totalCoffee === 0` (nada ganado todavía) | O1 |
| 2 | `upgrade1.owned === 0` (ya ganó café, no compró la máquina) | O2 |
| 3 | `upgrade1.owned > 0` y `totalCoffee < 2400` (dentro o fuera de la mazmorra) | O3 |
| 4 | `totalCoffee >= 2400`, `acto === 1`, fuera de la mazmorra | O4 |
| 5 | `totalCoffee >= 2400`, `acto === 1`, dentro de la mazmorra | O5 |
| 6 | Acto `N ≥ 2`, `totalCoffee < spawnAt` del jefe (dentro o fuera) | O6 |
| 7 | Acto `N ≥ 2`, `totalCoffee >= spawnAt`, fuera de la mazmorra | O7 |
| 8 | Acto `N ≥ 2` dentro de la mazmorra | O8 |

`{total}` es `totalCoffee` exacto, sin abreviar. `{target}` es `spawnAt` del jefe del acto (`2400`, `8100`, `17100`, `27100`, `47100`, `47500`). `{alias}` es el alias de `explore` que ya usa `getDungeonAlias()`.

### 3.2 Textos

**Acto 1**

| ID | Condición | Texto literal |
|---|---|---|
| O1-F | `totalCoffee === 0`, desktop | `🥅 Objetivo: 1) Trabajar (0/1) · 2) Comprar la Máquina Verde (10 café) · 3) Juntar 3.000 de café total → Damián` |
| O1-C | `totalCoffee === 0`, mobile | `🥅 1/5 Trabajar (0/1) → "work"` |
| O2-F | falta la máquina, desktop | `🥅 Objetivo: 1) Trabajar ✔ · 2) Comprar la Máquina Verde (10 café) · 3) Juntar 3.000 de café total → Damián` |
| O2-C | falta la máquina, mobile | `🥅 2/5 Comprar la Máquina Verde → "buy machine"` |
| O3-F | máquina comprada, desktop | `🥅 Objetivo: 1) Trabajar ✔ · 2) Comprar la Máquina Verde ✔ · 3) Juntar 3.000 de café total ({total}/3.000) → Damián` |
| O3-C | máquina comprada, mobile | `🥅 3/5 Juntar 3.000 de café total ({total}/3.000)` |
| O4-F | jefe disponible, fuera de la mazmorra, desktop | `🥅 Objetivo: 3) Juntar 3.000 de café total ✔ · 4) Explorar la Sala de Reuniones → "explorar sala de reuniones"` |
| O4-C | jefe disponible, fuera de la mazmorra, mobile | `🥅 4/5 Explorar la Sala de Reuniones → "explorar sala de reuniones"` |
| O5-F | dentro de la Sala de Reuniones, desktop | `🥅 Objetivo: 4) Explorar la Sala de Reuniones ✔ · 5) Derrotar a Damián → "pelear"` |
| O5-C | dentro de la Sala de Reuniones, mobile | `🥅 5/5 Derrotar a Damián → "pelear"` |

**Acto `N ≥ 2`** (usar `{actName}`, `{target}`, `{boss}`, `{dungeon}`, `{alias}` del estado)

| ID | Condición | Texto literal |
|---|---|---|
| O6-F | juntando café, desktop | `🥅 Acto {N}: juntar {target} de café ({total}/{target}) → {boss} en {dungeon}` |
| O6-C | juntando café, mobile | `🥅 Acto {N}: juntar {target} café ({total}/{target})` |
| O7-F | jefe disponible, fuera de la mazmorra, desktop | `🥅 Acto {N}: explorar {dungeon} → "explorar {alias}"` |
| O7-C | jefe disponible, fuera de la mazmorra, mobile | `🥅 Acto {N}: explorar {dungeon} → "explorar {alias}"` |
| O8-F | dentro de la mazmorra, desktop | `🥅 Acto {N}: derrotar a {boss} → "pelear"` |
| O8-C | dentro de la mazmorra, mobile | `🥅 Acto {N}: derrotar a {boss} → "pelear"` |

**Transiciones**

| ID | Texto literal |
|---|---|
| O9 | `🎬 Acto {N}: {actName}` |
| O10 | `⚔️ {boss} te espera en {dungeon}.` |
| O11 | `   Escribí: explorar {alias}` |

Notas:
- El objetivo se deriva del estado; no se guarda como texto.
- No se imprime en el scrollback ni se repite cada tick (`UX-01`).
- Al cargar una partida, se calcula desde el primer render (`CONTRACT` §1.1).
- `O9` reemplaza el `🎬 Acto N` actual. `O10`/`O11` reemplazan `describePendingBoss()` y el aviso de `enterDungeon()`, con `explorar` en español.

---

## 3.3 Hitos de CPS

Se acreditan una sola vez por partida al cruzar el total acumulado; un save cargado por encima de un umbral los recibe al entrar.

| ID | Café total | Log | Toast (3 s) |
|---|---|---|---|---|
| HIT-01 | 100 | `🎁 Hito: +1 CPS.` | `🎁 Hito 100: +1 CPS` |
| HIT-02 | 400 | `🎁 Hito: +1 CPS.` | `🎁 Hito 400: +1 CPS` |
| HIT-03 | 750 | `🎁 Hito: +2 CPS.` | `🎁 Hito 750: +2 CPS` |
| HIT-04 | 1.000 | `🎁 Hito: +2 CPS.` | `🎁 Hito 1.000: +2 CPS` |

Total: **+6 CPS** al llegar a 1.000. El **toast** dura 3 s, no es modal, no suena, va con `aria-hidden="true"` y no duplica el anuncio de `aria-live`; el CPS del HUD pulsa en verde. El log conserva el mensaje. No se repiten al volver a chequear ni al recargar.

---

## 4. Sugerencias contextuales

### 4.1 Hint e ítems

| ID | Texto literal |
|---|---|
| SUG-01 | `Tab completa` (desktop; visible junto al prompt) |
| SUG-02 | `Tocá para completar` (mobile/pointer coarse) |
| SUG-03 | `{command} — {description}` |
| SUG-04 | `+{n} más…` (si se recorta la lista; no clickeable) |

Reglas:
- La lista aparece **solo al escribir**; con el input vacío no se muestra nada.
- Se filtran los comandos válidos para el acto/estado. Los bloqueados no se ofrecen como disponibles.
- `Tab` completa; `Tab` repetido recorre; flechas arriba/abajo recorren. El clic solo rellena el input (`DOC-02`).
- Máximo 6 ítems visibles; el resto se resume con `SUG-04`.
- No listar comandos de desarrollo.

### 4.2 Descripciones de comandos

| Comando visible | Descripción literal |
|---|---|
| `trabajar` | `Ganá café a mano (cada 5 s).` |
| `comprar` | `Comprá una mejora.` |
| `lista` | `Mirá mejoras o logros.` |
| `estado` | `Mirá café, total, CPS, vida y acto.` |
| `mazmorras` | `Mirá las mazmorras y su estado.` |
| `explorar` | `Entrá a una mazmorra.` |
| `mapa` | `Mirá el mapa de la mazmorra.` |
| `ir` | `Movete por la mazmorra.` |
| `pelear` | `Atacá al enemigo que tenés al lado.` |
| `salir` | `Salí de la mazmorra (solo en la E).` |
| `jefe` | `Mirá el jefe actual o el próximo.` |
| `correo` | `Mandá un correo por café (cada 2 min).` |
| `donar` | `Doná 100 café por +25% de CPS durante 90 s.` |
| `guardar` | `Guardá ahora.` |
| `cargar` | `Recargá el último guardado.` |
| `historia` | `Releé los diálogos desbloqueados.` |
| `historial` | `Mirá los comandos que usaste.` |
| `limpiar` | `Limpiá la pantalla.` |
| `ayuda` | `Mirá todos los comandos.` |
| `reparar` | `Normalizá valores inválidos.` |
| `reiniciar` | `Borrá la partida y empezar de cero.` |

Bloqueados (solo si el estado todavía no los habilitó; en sugerencias no se muestran, en la ayuda van en “Próximamente”):

| Comando | Descripción |
|---|---|
| `jueves` | `Mirá el Feliz Jueves.` |
| `bendicion` | `Gastá Favor de Oficina en ×2 CPS.` |
| `emergencia` | `Gastá Favor de Oficina en café.` |
| `roguelike` | `Jugá 5 eventos con riesgo.` |
| `arriesgar` | `Arriesgá en el evento actual.` |
| `cubrir` | `Cubrite en el evento actual.` |
| `retirarse` | `Abandoná la partida.` |
| `creditos` | `Mirá los créditos (al terminar la historia).` |

### 4.3 Sugerencias de argumento

| Contexto | Texto literal |
|---|---|
| `comprar ` | `{name} — {cost} café · ✔ alcanza` / `{name} — {cost} café · ✖ faltan {faltan}` |
| `explorar ` | `{dungeon} — ✔ disponible` / `🔒 Acto {n}` / `✅ completada` |
| `ayuda ` | `{command} — {description}` |
| `lista ` | `mejoras — Mejoras y costos.` / `logros — Logros desbloqueados.` |
| `ir ` | `norte — Arriba.` / `sur — Abajo.` / `este — Derecha.` / `oeste — Izquierda.` |

---

## 5. Errores que reparan

| ID | Cuándo | Texto literal |
|---|---|---|
| ERR-01 | Comando desconocido con sugerencia | `❓ No conozco "{typed}". ¿Quisiste decir "{suggested}"? Escribí "ayuda" para ver todos los comandos.` |
| ERR-02 | Comando desconocido sin sugerencia | `❓ No conozco "{typed}". Escribí "ayuda" para ver todos los comandos.` |
| ERR-03 | Enter vacío | `✍️ No escribiste nada. Para empezar, escribí "work". Para ver todo, "ayuda".` |
| ERR-04 | `ayuda` con destino desconocido | `❓ No conozco "{target}". Escribí "ayuda" para ver los comandos.` |
| BUY-01 | `comprar`/`buy` sin argumento | `🛒 Falta el nombre de la mejora. Tu café: {saldo}.` |
| BUY-02 | Fila de mejora en ese listado | `{name} — {cost} café — {effects} — ✔ alcanza` / `{name} — {cost} café — {effects} — ✖ faltan {faltan}` |
| BUY-03 | Cierre del listado | `Escribí "comprar <mejora>", por ejemplo "comprar maquina".` |
| BUY-04 | Mejora desconocida | `❓ No existe la mejora "{target}". Escribí "lista mejoras" para ver el catálogo.` |
| BUY-05 | Sin café suficiente | `❌ No te alcanza: {name} cuesta {cost} café y tenés {saldo}. Te faltan {faltan}.` |
| BUY-06 | Mejora bloqueada porque el acto está cerrado | `🔒 El Acto {act} está cerrado: derrotá a {boss} para desbloquear esta mejora.` |
| MAP-01 | Pared | `🧱 Pared. Probá "ir norte", "ir sur", "ir este" o "ir oeste".` |
| MAP-02 | Dirección inválida | `🧭 Movete con "ir norte", "ir sur", "ir este" o "ir oeste".` |
| MAP-03 | `mapa` fuera de mazmorra | `🗺️ No estás en una mazmorra. Escribí "mazmorras" para ver las disponibles.` |
| MAP-04 | `salir` fuera de mazmorra | `🗺️ No estás en una mazmorra. Escribí "mazmorras" para ver las disponibles.` |
| SAL-01 | `salir` dentro, fuera de la E | `No estás en la salida. La E está en el mapa; usá "mapa" para ubicarla.` |
| SAL-02 | Pisar la E (sin auto-salir) | `Estás en la salida. Escribí "salir" para irte.` |
| SAL-03 | `salir` en la E / ayuda | `Salir reinicia el combate: los enemigos vuelven a su vida máxima.` |
| SAL-04 | `salir` exitoso | `Saliendo de la mazmorra. Vida al máximo.` |
| EXP-01 | Mazmorra desconocida | `🗺️ No conozco la mazmorra "{target}". Escribí "mazmorras" para ver las disponibles.` |
| EXP-02 | Mazmorra bloqueada | `🔒 {dungeon} se abre en el Acto {act}.` |
| STORY-01 | Número de historia inválido | `Número inválido: "{target}". Escribí "historia" para ver la lista.` |
| STORY-02 | Historia todavía bloqueada | `El diálogo {n} todavía no está desbloqueado (podés leer del 1 al {unlocked}).` |
| RESET-01 | `reiniciar` sin confirmación | `⚠️ Esto borra toda la partida y no se puede deshacer. Si estás seguro, escribí "reiniciar confirmar".` |
| RESET-02 | `reiniciar confirmar` | `🧹 Juego reiniciado.` |
| LOAD-01 | `cargar` sin guardado | `💾 Todavía no hay ningún guardado. El juego guarda solo cada 15 segundos.` |
| DON-01 | Donación sin café | `❌ No te alcanza: donar cuesta 100 café y tenés {saldo}. Te faltan {faltan}.` |

Notas:
- `ERR-01` usa la distancia mínima sobre los comandos y alias visibles; si no hay candidato razonable, `ERR-02`.
- `reiniciar` ya no pide `reset confirm` en inglés; `confirmar` es la forma visible (`TXT-01`). `reset confirm` puede seguir aceptándose como alias silencioso por compatibilidad, pero no se muestra.
- El Enter vacío no agrega `> ` al scrollback ni al historial.

---

## 6. Combate

| ID | Cuándo | Texto literal |
|---|---|---|
| FGT-01 | Atacar monstruo | `⚔️ Atacás a {monster}: -{damage} HP. Vos {hp}/{max} · {monster} {mhp}/{mmax}.` |
| FGT-02 | Contraataque del monstruo | `💥 {monster} contraataca: -{counter} HP. Vos {hp}/{max} · {monster} {mhp}/{mmax}.` |
| FGT-03 | Monstruo derrotado | `🏆 Derrotaste a {monster}. +{reward} café.` |
| FGT-04 | Atacar jefe | `⚔️ Atacás a {boss}: -{damage} HP. Vos {hp}/{max} · {boss} {bhp}/{bmax}.` |
| FGT-05 | Contraataque del jefe | `💥 {boss} contraataca: -{counter} HP. Vos {hp}/{max} · {boss} {bhp}/{bmax}.` |
| FGT-06 | Jefe derrotado | `🏆 ¡Victoria! Derrotaste a {boss}. +{reward} café.` |
| FGT-07 | Cooldown de ataque | `⏳ Podés atacar en {seconds}s.` |
| FGT-08 | `pelear` fuera de mazmorra | `🗺️ No estás en una mazmorra. Entrá con "explorar <mazmorra>".` |
| FGT-09 | `pelear` dentro, sin enemigo al lado | `⚔️ No tenés ningún enemigo al lado. Caminá hacia un M o un B disponible y volvé a escribir "pelear".` |
| FGT-10 | Primer `pelear` con enemigo adyacente (engancha y ataca en el mismo comando) | `⚔️ Enganchaste a {enemy} ({hp}/{max} HP).` |
| FGT-11 | Derrota del jugador | `💀 Te quedaste sin fuerzas. {enemy} te saca de {dungeon}.` |
| FGT-12 | Derrota del jugador, segunda línea | `No perdés café ni progreso. Vida al máximo; la mazmorra se reinicia.` |
| FGT-13 | Daño al moverse en combate (si aplica) | `💥 {monster} te golpea al moverte: -{counter} HP. Vos {hp}/{max}.` |
| FGT-14 | Estado de combate en el mapa | `⚔️ En combate: {monster} · {hp}/{max} HP` |
| FGT-15 | Estado del jefe en el mapa | `👑 Jefe: {boss} · {hp}/{max} HP` |
| FGT-16 | Jefe todavía no disponible | `👑 {boss} todavía no está disponible. Aparece a los {spawnAt} de café total.` |
| FGT-17 | Encuentro con jefe disponible | `⚔️ Encontraste a {boss}. Escribí "pelear" para atacar.` |
| FGT-18 | Jefe dañado en el combate actual | `⚠️ {boss} ya tiene {hp}/{max} HP.` |
| FGT-19 | Leyenda del mapa | `@ = Vos · M = Monstruo · B = Jefe · E = Salida · P = Entrada · # = Pared` |

Notas:
- `FGT-10` ya no pide un segundo `pelear`: es la primera línea del mismo output y el comando sigue con `FGT-01` (monstruo) o `FGT-04` (jefe). El `Enganchaste…` es breve y el ataque es inmediato.
- `FGT-17` sigue siendo el caso de caminar sobre el tile del jefe: ahí sí hay que escribir `pelear` después. No confundir con `FGT-10`.
- Toda línea de combate etiqueta **las dos vidas**. Nunca un `Vida: 90/100` sin decir de quién es (`FGT-01`).
- El contraataque se narra siempre que el enemigo sobreviva (`FGT-02`, `FGT-05`, `FGT-13`).
- `P` deja de ser un símbolo sin explicar: es la entrada de la mazmorra.
- `E` y `B` son símbolos de mapa, no abreviaturas en inglés: la leyenda los explica en español (`Salida`, `Jefe`). Si Dev los renombra, actualiza mapas y tests en el mismo PR.
- La vida propia también vive en el HUD (`CONTRACT` CBT-03), no solo en el mapa.
- Salir o ser derrotado **reinicia la mazmorra**: jefe y monstruos vuelven a su vida máxima; no se conserva daño entre salidas/derrotas (`SAL-03`, `FGT-12`, `VID-06`).

---

## 7. Cooldowns y tiempo

| ID | Cuándo | Texto literal |
|---|---|---|
| CD-01 | `work` en cooldown | `⏳ Esperá {seconds}s para volver a trabajar.` |
| CD-02 | Indicador vivo de trabajo | `⏳ Trabajo en {seconds}s` |
| CD-03 | Trabajo listo | `✅ Trabajo listo` |
| CD-04 | Correo en cooldown | `⏳ Correo disponible en {seconds}s.` |
| CD-05 | Donación en cooldown | `⏳ Donación disponible en {seconds}s.` |
| CD-06 | Pelea en cooldown | `⏳ Podés atacar en {seconds}s.` |
| CD-07 | Indicador vivo de pelea | `⏳ Pelea en {seconds}s` |
| CD-08 | Pelea lista | `✅ Pelear listo` |
| CD-09 | Emergencia en cooldown | `⏳ El café de emergencia está en enfriamiento: {seconds}s.` |
| CD-10 | Roguelike en cooldown | `⏳ La próxima partida está disponible en {seconds}s.` |

Notas:
- `CD-02`/`CD-07` se muestran junto al prompt y se actualizan cada segundo. Al llegar a 0 se reemplazan por `CD-03`/`CD-08` (`✅ … listo`), que permanece mientras la acción esté disponible; en pelea, solo con enemigo activo.
- La línea de rechazo (`CD-01`, `CD-04`, `CD-05`, `CD-06`) también dice los segundos que faltan: el jugador sabe cuándo reintentar.

---

## 8. Ayuda por capas

### 8.1 Bloques

| ID | Texto literal |
|---|---|
| AYU-01 | `=== EMPEZAR ACÁ ===` |
| AYU-02 | `=== DISPONIBLE AHORA ===` |
| AYU-03 | `=== PRÓXIMAMENTE ===` |
| AYU-04 | `=== GLOSARIO ===` |
| AYU-05 | `=== CATÁLOGO ===` |

### 8.1.1 Variantes de ayuda

**`ayuda` (corta, por defecto):**

```text
=== EMPEZAR ACÁ ===
<bloque 8.2>
=== DISPONIBLE AHORA ===
<entradas de 8.3 disponibles>
Escribí "ayuda todo" para el catálogo completo.
```

**`ayuda todo` (o `ayuda completo`):**

```text
=== PRÓXIMAMENTE ===          (solo si hay grupos bloqueados)
<bloque 8.4>
=== GLOSARIO ===
<bloque 8.5>
=== CATÁLOGO ===              (todas las entradas, incluidas las bloqueadas)
<entradas de 8.3, también las de “Cuando se desbloquean”>
```

- La corta no imprime `PRÓXIMAMENTE` ni `GLOSARIO`; el catálogo completo queda detrás de `ayuda todo`.
- La completa no repite `EMPEZAR ACÁ` ni `DISPONIBLE AHORA`.
- `ayuda <comando>` sigue siendo puntual (8.6).

### 8.2 Empezar acá (literal)

```text
1. trabajar (work)               — ganá café a mano (cada 5 s)
2. comprar maquina               — tu primera máquina: +1 CPS (10 café)
3. estado (status)               — café disponible, total, CPS, vida y acto
4. explorar sala de reuniones    — entrá a la primera mazmorra
5. pelear                        — atacá al enemigo que tenés al lado
6. ayuda <comando>               — explicación de un comando puntual
   Tip: "correo" suma desde 50 café cada 2 min; es el mejor ingreso temprano.
```

### 8.3 Disponible ahora

Se listan solo los comandos habilitados por el estado/acto. Son los que salen en `ayuda` corta; `ayuda todo` usa el catálogo completo, incluidas las entradas bloqueadas.

| Comando visible | Descripción literal |
|---|---|
| `trabajar (work)` | `Ganá café a mano (cada 5 s).` |
| `comprar <mejora> (buy)` | `Comprá una mejora. Ejemplo: "comprar maquina". El costo sube 15% por unidad.` |
| `lista mejoras` | `Efecto, cantidad, costo y café/punto de cada mejora.` |
| `lista logros` | `Logros desbloqueados.` |
| `estado (status)` | `Café disponible, total juntado, CPS, vida, acto y jefes.` |
| `mazmorras (dungeons)` | `Mazmorras con estado y jefe.` |
| `explorar <mazmorra>` | `Entrá a una mazmorra. Ejemplo: "explorar sala de reuniones".` |
| `ir norte / sur / este / oeste` | `Movete dentro de la mazmorra.` |
| `mapa / pelear / salir` | `Mapa, ataque y salida.` |
| `jefe (boss)` | `Jefe activo o el próximo, con su mazmorra.` |
| `correo (mail)` | `Mandá un correo por café (cada 2 min).` |
| `donar (donate)` | `Doná 100 café por +25% de CPS durante 90 s.` |
| `guardar (save)` | `Guardá ahora. El juego también guarda solo.` |
| `cargar (load)` | `Recargá el último guardado.` |
| `historia [N] (story)` | `Diálogos desbloqueados; "historia N" lee uno.` |
| `historial (history)` | `Comandos usados, numerados.` |
| `limpiar (clear)` | `Limpiá la pantalla. No borra la partida.` |
| `ayuda <comando>` | `Ayuda de un comando puntual.` |
| `reiniciar (reset)` | `Borrá la partida y empezar de cero. Pide confirmación.` |
| `reparar (fixnan)` | `Normalizá valores inválidos.` |

Cuando se desbloquean, se mueven a “Disponible ahora”:

| Comando visible | Descripción literal |
|---|---|
| `jueves (thursday)` | `Activá o consultá el Feliz Jueves.` |
| `bendicion (blessing)` | `Gastá 30 de Favor de Oficina en ×2 CPS por 10 min.` |
| `emergencia` | `Gastá 20 de Favor de Oficina en café inmediato (cada 5 min).` |
| `roguelike (rogue)` | `Iniciá una partida de 5 eventos.` |
| `arriesgar (risk)` | `Resolvé el evento actual arriesgando Reserva.` |
| `cubrir (safe)` | `Resolvé el evento actual gastando Reserva.` |
| `retirarse (endrun)` | `Abandoná la partida sin recompensa (cada 10 min).` |

### 8.4 Próximamente (solo en `ayuda todo`)

```text
🔒 Feliz Jueves — al derrotar a los 6 jefes y juntar 100.000 café.
🔒 Bendición y emergencia — dentro del Feliz Jueves.
🔒 Roguelike — al completar el Feliz Jueves (nivel 5).
🔒 Créditos — al derrotar a los 6 jefes y llegar a 100.000 café.
```

Se muestran solo las líneas cuyo contenido sigue bloqueado; al desbloquearse, desaparecen de esta sección. No se imprimen en `ayuda` corta.

### 8.5 Glosario (solo en `ayuda todo`)

```text
CPS: café por segundo que juntás automáticamente.
Café disponible: lo que tenés para gastar ahora.
Total juntado: todo el café que juntaste desde el inicio; no baja cuando comprás.
Carisma: sube tu daño y tu vida máxima.
Fuerza Cafetera: sube tu daño y tu vida máxima.
Acto: etapa de la historia; avanza cuando derrotás al jefe.
café/punto: cuánto café cuesta cada punto de mejora (más bajo, mejor).
★: la mejor relación café/punto de la lista.
```

### 8.6 Ayuda puntual

`ayuda <comando>` usa la descripción de la tabla 8.3. Si el comando está bloqueado, agrega la condición de 8.4. Si no existe, `ERR-04`.

---

## 9. Estado, Café y Total

| ID | Texto literal |
|---|---|
| EST-01 | `Café disponible: {coffee} · Total juntado: {total} · CPS: {cps}` |
| EST-02 | `Carisma: {charisma} · Fuerza Cafetera: {strength}` |
| EST-03 | `❤️ Vida: {hp}/{max} — te curás al entrar o salir.` |
| EST-04 | `❤️ Vida: {hp}/{max}` (si está al máximo) |
| EST-05 | `Acto {act}: {actName} · Jefe {pct}% · Jefes derrotados: {defeated}/{total}` |
| EST-06 | `Logros: {n}` |
| EST-07 | `⏰ Jueves {hh:mm} · Puntos: {points}/{required} · Finde nivel {level}` |
| EST-08 | `⚔️ {boss} te espera en {dungeon}.` |
| EST-09 | `   Escribí: explorar {alias}` |

Notas:
- `Café disponible` es el saldo gastable; `Total juntado` es el histórico que no baja al comprar (`ECO-02`).
- `EST-03` solo si `hp < max`; si está llena, `EST-04`.

---

## 10. Compras y listas

| ID | Texto literal |
|---|---|
| SHOP-01 | `🛒 Compraste {name} por {cost} café. Te quedan {saldo}. CPS: {cps}.` |
| SHOP-02 | `❤️ Vida máxima: {max}. Te curás al entrar o salir.` (solo si la mejora sube Carisma o Fuerza Cafetera) |
| SHOP-03 | `Mejoras (★ = mejor relación café/punto):` |
| SHOP-04 | `{name} — {effects} — tenés {owned} — {cost} café — {ratio} café/punto{ ★}` |
| SHOP-05 | `★ = mejor relación café/punto. "café/punto" = cuánto café cuesta cada punto de mejora.` |
| SHOP-06 | `Ningún logro aún.` |
| SHOP-07 | `Logros:` |

Notas:
- `SHOP-01` es obligatorio: costo pagado, saldo restante y CPS nuevo (`UX-04`). Los costos se muestran redondeados al entero; el saldo también.
- `SHOP-04` reemplaza `x0` por `tenés 0`, y `★` se explica en `SHOP-05`.
- `{effects}` usa `+{n} CPS`, `+{n} Carisma`, `+{n} Fuerza`, separados por ` `, en ese orden.
- `{ratio}` con coma decimal (`5,0`), como hoy.

### 10.1 Recomendación de próxima compra (ECO-01)

| ID | Texto literal |
|---|---|
| REC-01 | `💡 Próxima compra: {name} — {cost} café ({effects}). {missing} CPS: {cps} → {cpsNext}. {tail}` |

- `{name}` usa `otra {mejora}` si es la misma que se acaba de comprar.
- `{missing}` es `Ya te alcanza.` o `Te faltan {n}.`
- `{tail}`: `Sigue siendo la mejor relación café/punto; el CPS es la vía a {nextGate}.` cuando hay alguna mejora alcanzable; `Es la opción más barata para seguir; el CPS es la vía a {nextGate}.` cuando no.
- `{nextGate}` es el `spawnAt` del jefe del acto actual: **3.000** en Acto 1, 8.100 en Acto 2, etc. No hardcodear 3.000 en actos posteriores.

---

## 11. Persistencia (autosave vs guardar/cargar)

| ID | Texto literal |
|---|---|
| SAVE-01 | `💾 Guardado. El autoguardado también está activo.` |
| SAVE-03 | `💾 Todavía no hay ningún guardado. El juego guarda solo cada 15 segundos.` |
| SAVE-04 | `💾 Autoguardado: el juego guarda solo cada 15 segundos y al cerrar la pestaña. "guardar" fuerza un guardado ahora; "cargar" recarga el último.` |
| SAVE-05 | `💾 Partida recargada. Café: {coffee} · CPS: {cps} · Acto {act}: {actName}.` |
| SAVE-06 | `Escribí "estado" para el detalle o "ayuda" para los comandos.` |

Notas:
- `SAVE-04` va en `ayuda guardar` y `ayuda cargar` (`TXT-02`).
- `SAVE-05` no repite la bienvenida ni el objetivo; el objetivo persistente ya está arriba.
- No prometer “punto de restauración separado”: hay un solo espacio de guardado que también usa el autoguardado.

---

## 12. Vida máxima vs actual

| ID | Texto literal |
|---|---|
| VID-01 | `❤️ Vida: {hp}/{max} — te curás al entrar o salir.` |
| VID-02 | `❤️ Vida: {hp}/{max}` (al máximo) |
| VID-03 | `❤️ Vida máxima: {max}. Te curás al entrar o salir.` |
| VID-04 | `Entrando a {dungeon}... Vida al máximo.` |
| VID-05 | `💀 Te quedaste sin fuerzas. {enemy} te saca de {dungeon}.` |
| VID-06 | `No perdés café ni progreso. Vida al máximo; la mazmorra se reinicia.` |

Notas:
- `VID-03` se agrega al mensaje de compra cuando la mejora sube Carisma o Fuerza Cafetera (ambos suben la vida máxima).
- `VID-01` evita el `100/305` sin contexto (`CONTRACT CBT-04`).
- `VID-04` reemplaza `Entrando a {dungeon}...` a secas.

---

## 13. Placeholder, mobile y accesibilidad

| ID | Texto literal |
|---|---|
| MOB-01 | `escribí un comando (help)` (desktop) |
| MOB-02 | `escribí un comando` (mobile; entra completo en 390×844) |
| MOB-03 | `Tab completa` (desktop, hint visible) |
| MOB-04 | `Tocá para completar` (mobile/touch, solo si las sugerencias son clickeables) |

Notas:
- `MOB-02` es el placeholder corto; no se corta (`A11Y-02`). En <640 px el label `ancleto@coffee:~$` se oculta visualmente (sigue en el DOM para lectores) y el `::placeholder` usa 14 px con input de 16 px para entrar completo; en desktop el label se mantiene.
- El input usa 16 px en mobile para que el teclado no haga zoom.
- Un mensaje se anuncia una sola vez en `aria-live` (`A11Y-01`): el scrollback no es una región viva y el anunciador no repite la última línea.
- El objetivo persistente no se anuncia en cada tick; solo cambia visualmente.

---

## 14. Reiniciar

| ID | Texto literal |
|---|---|
| RST-01 | `⚠️ Esto borra toda la partida y no se puede deshacer. Si estás seguro, escribí "reiniciar confirmar".` |
| RST-02 | `🧹 Juego reiniciado.` |

`reset confirm` puede seguir aceptándose como alias por compatibilidad, pero **no se muestra** (`TXT-01`).

---

## 15. Inventario y coherencia de textos existentes

### 15.1 Se mantienen (revisados)

- `Trabajaste duro. Ganaste {earned} café.` — correcto; el cooldown se explica aparte.
- `📧 Correo enviado: +{reward} café.` — correcto.
- Diálogos de `DIALOGUES`, títulos, narradores y mensajes — se mantienen **salvo** los `Escribí: explore ...` (ver 15.3).
- Nombres de mejoras, jefes, mazmorras, eventos del Jueves y logros — se mantienen.
- Créditos — se mantienen.

### 15.2 Se ajustan

| Archivo/actual | Reemplazo |
|---|---|
| `status` con Café, CPS y Total en una línea | `EST-01` |
| `status`: `❤️ Vida: 100/305` sin contexto | `EST-03` / `EST-04` |
| `list upgrades`: `x0` | `tenés 0` (`SHOP-04`) |
| `list upgrades`: `★` sin glosario | `SHOP-03` + `SHOP-05` |
| `list upgrades`: `café/punto` sin glosario | `AYU-04` glosario |
| `help`: bloque único de 25 líneas | `AYU-01..05`, secciones 8.2–8.5 |
| `help reiniciar`: `Requiere "reiniciar confirmar"` | `RST-01`, `RST-02` |
| `describeLoadedGame()` | `SAVE-05`, `SAVE-06` |
| `map`/`salir` fuera de mazmorra: `Usá "dungeons"` | `MAP-03` / `MAP-04` |
| `explore` sin argumento: `explore {alias}` | `explorar {alias}` |
| `describePendingBoss()`: `Escribí: explore …` | `O10` / `O11` |
| `load` sin save: `No hay partida guardada` | `SAVE-03` |
| `load` con save: banner `Partida cargada…` | `SAVE-05` + `SAVE-06` |

### 15.3 Se reemplazan por completo

| Archivo/función | Texto viejo | Nuevo ID |
|---|---|---|
| `game-engine.service.ts` `narrateOpening()` | Bienvenida de 4 líneas + `2 × "work"` | `ONB-01..05` |
| `game-engine.service.ts` `narrateObjective()` | `🥅 Primer objetivo: 2 × "work"...` | se elimina; lo reemplaza el objetivo persistente |
| `commands.ts` `HELP_LINES` | bloque actual | `AYU-*` (sección 8) |
| `commands.ts` `HELP_ENTRIES` (reset) | `Requiere "reiniciar confirmar"` | `RST-01` |
| `commands.ts` `buy()` sin `key` | `❓ No existe "". Escribí "list upgrades".` | `BUY-01..03` |
| `commands.ts` `runCommand()` default | `❓ No conozco "…". Escribí "help" o "ayuda".` | `ERR-01` / `ERR-02` |
| `commands.ts` `map()` | `Usá "dungeons"` | `MAP-03` |
| `commands.ts` `explore()` desconocida | `Mazmorras: …` | `EXP-01` |
| `commands.ts` `fight()` sin enemigo | `Usá "explore"` | `FGT-08` / `FGT-09` |
| `commands.ts` `dungeons()` | `explore {alias}` | `explorar {alias}` |
| `commands.ts` `reset()` | `Escribí "reset confirm".` | `RST-01` |
| `game-engine.ts` `fightMonster()` | `Vida: {hp}` sin etiqueta | `FGT-01` / `FGT-02` |
| `game-engine.ts` `fightBoss()` | `Vida: {hp}` sin etiqueta | `FGT-04` / `FGT-05` |
| `game-engine.ts` `work()` cooldown | `⏳ Esperá {n}s.` | `CD-01` |
| `game-engine.ts` `sendMail()` cooldown | `⏳ Esperá {n}s.` | `CD-04` |
| `game-engine.ts` `donate()` cooldown | `⏳ Esperá {n}s.` | `CD-05` |
| `game-engine.ts` `buyUpgrade()` éxito | `Compraste {name}. CPS: {cps}.` | `SHOP-01` (+`SHOP-02`) |
| `game-engine.ts` `buyUpgrade()` sin café | `❌ No te alcanza: necesitás…` | `BUY-05` |
| `game-engine.ts` `buyUpgrade()` bloqueada | `🔒 Acto N cerrado…` | `BUY-06` |
| `game-engine.ts` `renderMap()` leyenda | `@ = Tú, … E = Salida…` | `FGT-19` |
| `game-engine.ts` `renderMap()` combate | `⚔️ En combate: … HP` | `FGT-14` / `FGT-15` |
| `game-engine.ts` `enterDungeon()` | `Entrando a …` | `VID-04` |
| `game-engine.ts` `movePlayer()` muro | `Probá otra dirección.` | `MAP-01` |
| `game-engine.ts` `movePlayer()` jefe no disponible | `Aparece a los {n} de café total.` | `FGT-16` |
| `commands.ts` `describePendingBoss()` | `explore` | `O10` / `O11` |
| `content.ts` diálogos de jefes | `Escribí: explore <mazmorra>` (6 líneas) | `Escribí: explorar <mazmorra>` |

### 15.4 Cambios de copy en `content.ts` (los aplica Design cuando Dev integre)

- Diálogos de boss (actos 1–6): cambiar `Escribí: explore …` por `Escribí: explorar …`.
- No cambiar el resto de los diálogos: son guion y se mantienen.

---

## 16. Criterios de aceptación del copy

- [ ] No aparece `tú`, `puedes`, `escribe`, `prueba` ni `reset confirm` en la UI visible.
- [ ] Todo error dice qué escribir a continuación.
- [ ] `comprar` sin argumento lista mejoras con costo y si alcanza; nunca `No existe ""`.
- [ ] Toda compra informa costo, saldo y CPS nuevo.
- [ ] Toda línea de combate etiqueta vida propia y del enemigo; todo contraataque se narra.
- [ ] El objetivo muestra progreso exacto (`40/3.000`, no `3,0 k`) y no repite líneas en reposo.
- [ ] El HUD muestra vida siempre, también en mobile.
- [ ] La ayuda separa “Disponible ahora” de “Próximamente” y explica CPS, Total, ★ y café/punto.
- [ ] `guardar`/`cargar` explican el autoguardado y no prometen un punto de restauración separado.
- [ ] El placeholder entra completo en 390×844 y no hay scroll horizontal.
- [ ] Cada mensaje se anuncia una sola vez en `aria-live`.
- [ ] Los textos que los tests comparan literalmente se actualizaron en el mismo PR de Dev.

## 17. Tests que Dev debe actualizar con este copy

- `angular-app/src/app/game-engine/commands.spec.ts` (bloque de ayuda, reset, desconocidos, compras).
- `angular-app/src/app/game-engine/game-engine.service.spec.ts` (apertura, objetivo, carga, reset).
- `angular-app/src/app/game-engine/game-engine.spec.ts` (combate, cooldowns, compras, mapa).
- `angular-app/src/app/game-engine/game-engine.persistence.spec.ts` (guardado/carga).
- Specs de terminal que afirmen el placeholder o la leyenda del mapa.
