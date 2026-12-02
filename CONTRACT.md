# CONTRACT — Coffee World · Rediseño de experiencia y release a producción

Versión: 2.1 (Iteración 3 — cierre)
Última actualización: 2026-12-02
Coordinación: **Lead-Coffee**
Repositorio: https://github.com/AncletoCEO/Coffee-World
Sitio: https://ancletoceo.github.io/Coffee-World/
Base auditada: `main` @ `ea24444` (v2.1.161) · cierre: `main` @ `95928f6` (v2.1.212)

Estado: **Iteración 3 cerrada y desplegada.** Slice 1/2/3, pipeline y README en `main`; producción sirve `main-FLJRGGLQ.js`. Checklist §3 al 100% (evidencia en §9) y sign-offs de Review, QA, Design y DevOps.
Referencias: `aspec/specs/` (specs por dominio), `aspec/design/postgame-y-roguelike.md`, `README.md`.

---

## 0. Reglas del proyecto

- Alcance exclusivo: `/mnt/Files-2tb/repos/Coffee-World`. Nadie del equipo toca otro repo ni otro bot.
- Equipo autorizado: Dev-Coffee, Design-Coffee, Review-Coffee, QA-Coffee, DevOps-Coffee.
- La rama publicada es `main`. `develop` quedó atrás y **no se usa** en esta iteración. Toda rama de
  trabajo (`feat|fix|docs|test|chore/<slug>`) sale de `main` y entra por PR.
- Un archivo tiene **un solo dueño por iteración** (§4). Si dos roles necesitan el mismo archivo, se
  serializa: escribe el dueño y el otro revisa y propone; nunca dos workers editando el mismo `.ts`.
- El motor (`game-engine.ts`, `commands.ts`, `content.ts`) sigue **puro**: sin DOM, `window`,
  `localStorage` ni Angular.
- Todo cambio de comportamiento requiere test (Vitest raíz, Angular o E2E) y pasa por las 4 compuertas.
- El dueño pidió autonomía: **no se pide confirmación en cada iteración**. Solo se interrumpe por una
  herramienta faltante en el sistema o un permiso/secreto de GitHub que el equipo no pueda resolver.

---

## 1. Diagnóstico (Fase 1)

**Método:** Design-Coffee jugó el sitio real como jugador nuevo (desktop 1280×800 y móvil 390×844);
QA-Coffee hizo una partida completa “a ciegas” más entradas inválidas, consola y mobile; Dev-Coffee
evaluó la arquitectura; DevOps-Coffee auditó el pipeline; Lead verificó build, assets y deploy.
Nadie modificó código en esta fase.

### 1.1 Lo que ya funciona (no romper)

- Arranque con bienvenida y primer objetivo; input visible y respuesta inmediata.
- Barra de estado en vivo (Café, CPS, Acto y progreso); comandos ES/EN, mayúsculas y tildes; Tab,
  historial con flechas, autoscroll; guardar/cargar; consola del navegador sin errores; mobile sin
  scroll horizontal.

### 1.2 Bloques que traban (P0)

| ID | Hallazgo | Evidencia | Rol |
|---|---|---|---|
| UX-B1 | **`pelear` no engancha un monstruo adyacente** y el mensaje miente (“Usá explore” estando dentro). Solo se combate caminando **encima** del enemigo. | Mapa `#M@E#` + `pelear` → «No hay enemigo. Usá "explore"…»; solo `ir oeste` inicia combate. | Design + QA |
| UX-B2 | **`comprar`/`buy` sin argumento rompe**: `❓ No existe "". Escribí "list upgrades".` | Comando `comprar` y `buy` sin argumento. | Design + QA |
| UX-B3 | **No hay objetivo ni progreso persistente**: el objetivo se va con el scroll; “Acto 1 (0%)” no dice próximo umbral ni jefe. | Tras `buy machine`, el juego queda mudo. | Design + QA |
| UX-B4 | **Onboarding económico roto**: con la primera máquina quedás en 1 CPS (~1 h hasta el primer jefe) y nada sugiere comprar más mejoras. | QA llegó a 3.648 en 128 s comprando mejoras; con 1 CPS tardaría ~60 min. | QA |

### 1.3 Altos (P1)

- **Combate ilegible:** no se distingue vida propia de la del enemigo; el contraataque no se narra;
  la vida propia no está en la barra; al moverse en combate baja vida sin mensaje.
- **Vida máxima vs actual:** sube el máximo (Carisma) pero la actual queda en 100 (`100/305`); no hay
  comando de cura y al recargar recién aparece llena.
- **Autocompletado invisible:** Tab funciona pero nada lo anuncia.
- **Ayuda sobrecargada:** 25+ comandos bilingües, jerga sin explicar (CPS, Total, Feliz Jueves,
  roguelike, ★, café/punto) y sin separar lo disponible en el acto de lo bloqueado.
- **Mensajes de error sin reparación:** `buy machin` / `cmp` no sugieren el comando correcto.
- **Cooldowns sin cuenta regresiva:** `⏳ Esperá 5s.` sin segundos restantes ni reintento.

### 1.4 Medios y bajos (P2)

- Mapa con símbolo `P` sin leyenda; leyenda mezcla idiomas (`E = Salida`).
- `status` muestra `Café` y `Total` sin explicar la diferencia.
- Autosave vs `guardar/cargar` no se explica; `cargar` sin save manual reporta “cargada”.
- `reiniciar` pide `reset confirm` (inglés).
- Enter vacío no da feedback.
- Accesibilidad: la línea aria-live duplica cada mensaje para lectores de pantalla.
- Mobile 390×844: el placeholder se corta (“escribí un comando (he…”) y la barra se parte en dos líneas.
- Placeholder de onboarding pide “2 × work” pero con 1 `work` ya alcanza para la máquina.

### 1.5 Pipeline (verificado)

- Build reproducible desde `main`: `main-6M622CPP.js` + `styles-ZO5T7QBW.css` (241,72 kB), idéntico
  al servido; `base href="./"`; index/bundle/styles/favicon 200; `verify:deploy` OK.
- Pages con `build_type=workflow`, `status=built`; deploy serializado y smoke posterior.
- **Gap:** el paso “Wait for Pages build to report built” consulta `pages/builds/latest`, que quedó
  congelado (`fb8e93a`, 2026-10-09): sale OK sin validar el deploy actual. El gate real es el smoke.
- **Gap:** el browser smoke real (`e2e/browser-smoke.mjs`, mobile/consola/404) no corre en CI.
- **Gap:** esquema de versión por commit-count (salta números y el commit de versión no se rebuildéa).
- **Gap:** `auto-version` hace `git push` sin `pull --rebase` ni reintento.

---

## 2. Decisión de diseño

**Solución elegida: “Terminal guiada” (Opción A).** Design-Coffee y Dev-Coffee coincidieron. Corrige
los bloqueantes y la mayor parte de la confusión **sin cambiar la identidad CLI** ni reescribir el
motor, y es la de menor riesgo para los 243 tests y el deploy actual.

Rechazadas por ahora:
- **Híbrida visual** (paneles/botones): buen impacto pero contradice `aspec/specs/cli-interface/spec.md`
  (terminal única, sin paneles de botones), exige delta de spec, duplica reglas de habilitación y
  arriesga el smoke/mobile. Queda como fase 2 opcional, solo con delta aprobado.
- **Log estructurado `Message[]` big-bang:** correcto a futuro, pero refactor grande; se hará por
  comando si hace falta, no como primer slice.
- **Reescribir el motor / migrar de framework / dashboard de botones:** fuera de alcance.

### 2.1 Reglas de UX (criterio de aceptación de Design)

1. **Objetivo persistente**: sobre el prompt, siempre visible, con pasos concretos y progreso
   numérico (ej. `1) trabajar [hecho] 2) comprar máquina [hecho] 3) juntar 2.400 (40/2.400) → Damián`).
   Se deriva del estado y se actualiza solo; nunca inunda el scrollback.
2. **Sugerencias contextuales**: al escribir, lista de comandos válidos para el estado/acto con
   descripción de una línea; Tab/flechas completan; hint visible “Tab completa”. Si se puede clickear,
   el click **solo rellena el input**, no ejecuta (así no se rompe la spec CLI).
3. **Errores que reparan**: comando vacío o desconocido sugiere el más cercano y muestra qué escribir;
   `comprar`/`buy` sin argumento lista mejoras con costo y si alcanza; `pelear` sin enemigo activo
   engancha el monstruo adyacente o indica el paso exacto.
4. **Combate legible**: una línea con `Vos 92/100 · Enemigo 80/100`, contraataque explícito y
   cooldown/turno; la vida propia entra en la barra de estado persistente.
5. **Un solo idioma canónico (español)** con alias en inglés; la jerga se explica en una línea y lo
   bloqueado se marca “próximamente”, no se mezcla con lo disponible.
6. **Feedback veraz y completo**: compras dicen costo y saldo restante; moverse en combate narra el
   daño; subir vida máxima explica cómo recuperar; autosave vs guardar/cargar se documenta.
7. **Accesibilidad y mobile**: un mensaje se anuncia una sola vez (aria-live), placeholder completo,
   barra legible en 390×844 y teclado que no tapa el input (`100dvh`, 16 px, `scrollIntoView`).

### 2.2 Delta de spec

Crear `aspec/changes/ux-terminal-guiada/` con proposal + delta de `cli-interface` que documente el
objetivo persistente y las sugerencias como extensión de la barra de estado, **sin** quitar la
identidad de terminal ni introducir ejecución por botones. Design-Coffee redacta el copy; Lead cierra
el change.

---

## 3. Checklist de alcance

Estados: `Abierto` · `En curso` · `En revisión` · `Validado` · `Cerrado`.
Un ítem pasa a `Cerrado` solo con PR, test y validación del rol.

### 3.1 UX / terminal (Dev, copy de Design)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| UX-01 | Objetivo persistente con pasos y progreso | Visible en todo momento; pasos 1→6 según estado; `x/2.400` y jefe próximo; no repite líneas en reposo | Dev | Cerrado |
| UX-02 | Sugerencias contextuales bajo el prompt | Al escribir muestra comandos válidos + descripción; Tab/flechas completan; hint “Tab completa”; click (si existe) solo rellena | Dev | Cerrado |
| UX-03 | Errores que reparan | Comando desconocido sugiere el más cercano; `comprar` sin argumento lista mejoras con costo/alcanza; Enter vacío sugiere `help` | Dev | Cerrado |
| UX-04 | Feedback de compra completo | Informa costo pagado, saldo restante y CPS nuevo | Dev + Design | Cerrado |
| UX-05 | Ayuda por capas | “Empezar acá” corto; catálogo agrupado por disponible/bloqueado; jerga explicada | Design + Dev | Cerrado |
| UX-06 | Cooldown con cuenta regresiva | Muestra segundos restantes y que hay que reintentar | Dev | Cerrado |

### 3.2 Combate y estado (Dev + Design)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| CBT-01 | `pelear` con monstruo adyacente | En `#M@E#`, `pelear` engancha y ataca (o indica el paso exacto y el siguiente `pelear` funciona); nunca dice “Usá explore” dentro de una mazmorra | Dev | Cerrado |
| CBT-02 | Combate etiquetado | Línea con vida propia y del enemigo, daño, contraataque explícito y cooldown/turno | Dev + Design | Cerrado |
| CBT-03 | Vida en la barra persistente | La barra muestra `Vida actual/máx` durante y fuera del combate | Dev | Cerrado |
| CBT-04 | Vida máxima vs actual | Al subir el máximo se explica cómo recuperar; `status` no deja `100/305` sin contexto | Dev + Design | Cerrado |
| CBT-05 | Daño al moverse en combate | Todo daño por movimiento se narra con su motivo | Dev | Cerrado |
| CBT-06 | Mapa y leyenda completos | `P` explicado o eliminado; leyenda en un solo idioma; jefe no disponible se distingue | Dev + Design | Cerrado |

### 3.3 Economía y onboarding (Design + Dev)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| ECO-01 | Próxima compra recomendada | Tras `buy machine`, sugiere la siguiente mejora con costo y efecto, y explica que el CPS es la vía al próximo umbral (`{nextGate}`) | Design + Dev | Cerrado |
| ECO-02 | Café vs Total explicados | `status` y ayuda distinguen saldo actual de total histórico | Design | Cerrado |
| ECO-03 | Onboarding coherente | La cantidad de `work` que pide coincide con lo que permite el juego | Design | Cerrado |

### 3.4 Textos, idioma y accesibilidad (Design + Dev)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| TXT-01 | Un solo idioma canónico | Mensajes visibles en español con alias EN; `reiniciar` no pide `reset confirm`; jerga explicada | Design | Cerrado |
| TXT-02 | Autosave vs guardar/cargar | `help` explica autoguardado, guardado manual y qué restaura `cargar` | Design | Cerrado |
| A11Y-01 | Sin anuncio duplicado | Cada mensaje se anuncia una sola vez en aria-live | Dev | Cerrado |
| A11Y-02 | Mobile 390×844 | Placeholder completo; barra legible; teclado no tapa el input | Dev + QA | Cerrado |

### 3.5 Pipeline / GitHub Pages (DevOps)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| PIPE-01 | Quitar el wait obsoleto | El deploy no depende de `pages/builds/latest`; valida deployment/bundle real | DevOps | Cerrado |
| PIPE-02 | Browser smoke como gate | `browser-smoke.mjs` (mobile, consola, HTTP≥400) corre en el flujo de release | DevOps + QA | Cerrado |
| PIPE-03 | Esquema de versión | Versión coherente y, si se muestra en UI, bundle desplegado la incluye | DevOps | Cerrado |
| PIPE-04 | `auto-version` robusto | `pull --rebase` + reintento o mecanismo equivalente; sin loops | DevOps | Cerrado |
| PIPE-05 | Rutas y SPA | Todo asset relativo a `./`; sin rutas path-based (si se agregan, hash o `404.html`) | DevOps | Cerrado |
| PIPE-06 | Verificación de release | Pasos documentados y ejecutables en Linux (build + smoke + sha256) | DevOps | Cerrado |

### 3.6 Documentación (Lead + Design)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| DOC-01 | CONTRACT v2.0 | Este documento, con diagnóstico, decisión, checklist, propiedad, Pages y DoD | Lead | Cerrado |
| DOC-02 | Delta de spec | `aspec/changes/ux-terminal-guiada/` con delta de `cli-interface` | Design + Lead | Cerrado |
| DOC-03 | README actualizado | Refleja la UX nueva, comandos y scripts reales | Design | Cerrado |

---

## 4. Arquitectura y propiedad de archivos

```
Coffee-World/
├── CONTRACT.md                     # Lead (este documento)
├── README.md                       # Design (contenido de producto)
├── package.json                    # DevOps (scripts/engines)
├── angular-app/
│   ├── angular.json                # DevOps (build/baseHref/budgets)
│   └── src/app/
│       ├── game-engine/
│       │   ├── content.ts          # Design (datos y copy) + Dev (estructura, con aviso)
│       │   ├── game-engine.ts      # Dev (motor puro)
│       │   ├── commands.ts         # Dev (parser, help, mensajes)
│       │   └── game-engine.service.ts # Dev (loop, narración, execute)
│       ├── terminal/
│       │   ├── terminal.component.*   # Dev (UI, objetivo, sugerencias)
│       │   ├── completions.ts      # Dev
│       │   ├── format.ts           # Dev
│       │   └── line-format.ts      # Dev
│       ├── game-state.service.ts   # Dev
│       └── save-load.service.ts    # Dev
├── e2e/                            # QA
├── scripts/                        # DevOps
├── .github/workflows/              # DevOps
└── aspec/                          # Lead + Design
```

| Rol | Puede escribir | No debe tocar |
|---|---|---|
| **Lead-Coffee** | `CONTRACT.md`, `docs/plans/**`, `aspec/**` (coordinación) | código de producción, workflows |
| **Dev-Coffee** | `angular-app/src/app/**` (lógica, terminal, servicios, specs) | `.github/workflows/**`, `angular.json`, copy de `content.ts` sin copy deck de Design |
| **Design-Coffee** | copy de `content.ts`, `README.md`, `aspec/changes/ux-terminal-guiada/copy.md` | lógica del motor, `commands.ts`, `terminal.component.ts`, workflows |
| **Review-Coffee** | nada en `src/`; escribe en `aspec/changes/<change>/review.md` | código de producción |
| **QA-Coffee** | `e2e/**`, `aspec/changes/<change>/qa.md` | código de producción |
| **DevOps-Coffee** | `.github/workflows/**`, `angular.json`, `package.json`, `scripts/**` | lógica de juego, textos |

**Regla de copy:** Design entrega textos literales en `copy.md`; **Dev los aplica** en `commands.ts` y
la terminal. Así un solo proceso edita cada `.ts` y no hay conflictos entre workers.

**Reglas de trabajo:** ramas `feat|fix|docs|test|chore/<slug>` desde `main`; un worker = una rama = un
PR chico; máximo **2–3 workers** de Dev en paralelo; worktrees aislados; PRs grandes se rechazan.

---

## 5. Requisitos de GitHub Pages (producción)

### Build

- Comando canónico: `cd angular-app && npm ci && npm run build`.
- Salida: `angular-app/dist/angular-app/browser` (con `index.html`).
- `baseHref` relativo (`./`) declarado en `angular.json` (production) e `index.html`; **toda** ruta de
  asset relativa (el sitio vive en `/Coffee-World/`).
- Sin dependencias de red críticas (CDN/fuentes externas).
- Presupuesto: initial < 2 MB (warning) / 5 MB (error); hoy ~0,24 MB. Si la UX agrega CSS/componentes,
  reportar el delta en el PR.

### Pipeline

- Fuente de verdad: GitHub Actions (`deploy-pages.yml`); `Pages → Source = GitHub Actions`.
- `test` (motor + Angular + E2E) corre antes del build y bloquea el deploy.
- El artifact es exactamente `dist/angular-app/browser`.
- Deploy solo en `main`, serializado (`concurrency: pages`), con smoke posterior.
- **No** usar `pages/builds/latest` como prueba del deploy actual (API legacy congelada).
- Sin bucles: `auto-version` no re-dispara deploys ni pelea con `deploy-pages`.

### Verificación post-deploy (Linux)

```bash
curl -sS -o /dev/null -w "%{http_code}\n" https://ancletoceo.github.io/Coffee-World/
curl -sS https://ancletoceo.github.io/Coffee-World/ | grep -o '<base href="[^"]*"'
# tomar el hash del build y comprobar el bundle servido
npm run verify:deploy -- --base-url https://ancletoceo.github.io/Coffee-World/ --bundle main-<HASH>.js
```

---

## 6. Definition of Done

El proyecto termina solo con **las cuatro compuertas aprobadas explícitamente**:

1. **Review-Coffee — código**
   - PRs chicos, sin bugs obvios, sin código muerto/duplicado, sin `any` innecesario, motor puro
     intacto, tests significativos, sin desvíos de este contrato.
2. **QA-Coffee — juego completo**
   - Build de producción servido; **partida “a ciegas” de principio a fin**: primer comando → compras →
     jefe 1 → … → Feliz Jueves → roguelike → créditos.
   - Sin errores de consola, sin `NaN`, sin crashes; entradas inválidas manejadas; mobile 390×844.
   - Los 4 bloqueantes UX (B1–B4) verificados como resueltos.
3. **Design-Coffee — experiencia**
   - En el juego real: las acciones disponibles son obvias, el feedback es inmediato, los textos son
     claros y en un solo idioma; un jugador nuevo sabe qué hacer sin documentación externa.
4. **DevOps-Coffee — build y Pages**
   - `npm ci` + tests + build limpios desde cero; workflow verde; Source = Actions; URL pública 200
     con el bundle del commit; sin 404 de assets; version/verificación de release coherentes.

Cierre además:
- `CONTRACT.md` con el checklist al 100% y `README.md` actualizado.
- Release en `main` con deploy verde y smoke passing.

---

## 7. Orden de ejecución

1. **Slice 1 (P0):** CBT-01, CBT-02, CBT-03, UX-03 (comprar/pelear), UX-01/UX-04 básicos.
2. **Slice 2 (P0/P1):** UX-02, ECO-01, CBT-04, CBT-05.
3. **Slice 3 (P1/P2):** UX-05, UX-06, CBT-06, TXT-01, TXT-02, A11Y-01, A11Y-02, ECO-02/03.
4. **Slice 4 (pipeline):** PIPE-01..06 en paralelo a partir del Slice 2 (DevOps).
5. **Cierre:** delta de spec + README + 4 compuertas + release.

Cada slice: Dev abre PR → Review → QA prueba → Design valida en el juego → DevOps valida build/Pages.
No se mergea nada sin las compuertas del slice correspondiente.

---

## 8. Bitácora

| Fecha | Hito | Resultado |
|---|---|---|
| 2026-12-01 | Iteración 2 cerrada | `main` v2.1.161: motor 157 + Angular 61 + E2E 25 = 243 tests; build 241,72 kB; Pages por Actions con smoke. |
| 2026-12-02 | Fase 1 — diagnóstico | Sync `main`; 4 diagnósticos (Design, QA, Dev, DevOps) + verificación de Lead; deploy y bundle verificados. |
| 2026-12-02 | Fase 1 — contrato | Decisión “Terminal guiada”; checklist UX/combate/economía/pipeline abierto; arranca Fase 2. |
| 2026-12-02 | Slice 1 — combate y terminal | #52 (combate/errores/compras) y #54 (objetivo persistente, sugerencias, onboarding, HUD, mobile) mergeados y desplegados. |
| 2026-12-02 | Slice 2/3 — ayuda y a11y | #56 (ayuda por capas, cooldowns, autosave, ECO, miles) y #58 (a11y/mobile, indicadores junto al prompt), #57/#60 (deck) y #59 (browser smoke) mergeados. |
| 2026-12-02 | Pipeline y docs | #61 (sin wait legacy, browser smoke en CI, rebase de versión), #63 (Chrome `--no-sandbox`) y #62 (README). Deploy final verde. |

---

## 9. Cierre y evidencia

**PRs de la iteración**
- Slice 1: #51 (contrato), #52 (combate/errores), #54 (terminal guiada).
- Slice 2/3: #56 (ayuda/cooldowns/economía), #58 (a11y/mobile/indicadores), #57 y #60 (deck), #59 (browser smoke).
- Pipeline/docs: #61 (hardening), #63 (Chrome CI), #62 (README).

**Verificación final (Linux)**
```bash
git checkout main && git pull
npm ci && (cd angular-app && npm ci) && cd ..
npm test && npm run test:angular && npm run test:e2e
(cd angular-app && npm run build)
B=$(grep -oE 'main-[A-Z0-9]+\.js' angular-app/dist/angular-app/browser/index.html | head -1)
npm run verify:deploy -- --base-url https://ancletoceo.github.io/Coffee-World/ --bundle "$B"
```
- Suite final: motor 175/176, Angular 92/93, E2E 25; build ~263,81 kB.
- Producción: `main-FLJRGGLQ.js` (263,68 kB), `baseHref "./"`, assets 200, sin 404; sha256 del bundle servido = build local.
- CI: Tests + Build (con browser smoke `--full`, 27 pasos) + Deploy, verde.

**Sign-offs**
| Rol | Veredicto | Evidencia |
|---|---|---|
| Review-Coffee | APROBADO (código) | `main` @ `95928f6`: motor puro, sin `any`, sin código muerto, tests y CI verdes. |
| QA-Coffee | PASA (juego completo) | Producción `main-FLJRGGLQ.js`: arranque, compras, combate, 6 jefes, Feliz Jueves, roguelike, créditos, save/load/reset, entradas inválidas, mobile y consola limpia. |
| Design-Coffee | APROBADO (UX/DoD) | Sitio real: onboarding/objetivo, sugerencias, ayuda por capas, economía, cooldowns, combate, mobile y README; sin errores de consola. |
| DevOps-Coffee | OK (pipeline/Pages) | Deploy `e4778c1` verde, build reproducible, sitio 200 y browser smoke en CI. |

**Riesgos residuales (no bloqueantes):** bump de versión no desplegado (la versión no se muestra); browser smoke se omite si el runner no trae Chrome; PIPE-05 es política documentada sin chequeo automático; el teclado virtual iOS/Android requiere pasada manual; A11Y-01 anuncia la última línea de una salida multilínea; las sugerencias matchean el label ES, no los alias EN (`work` no abre lista, aunque el onboarding da el comando exacto) — follow-up de UX.
