# Revisión de código — iteración 1 · PRs #19, #20, #21, #24, #25 y #26

- Fecha: 2026-12-01
- Revisor: Review-Coffee
- Base: `develop` (903a519, con #19, #20, #21, #23, #25, #26, #27, #28 y #29 mergeados)
- Alcance: #19 `chore/deploy-reliable`, #20 `chore/auto-version`, #21 `chore/test-env`,
  #24 `test/e2e-protocol`, #25 `feat/terminal-ux`, #26 `fix/engine-p0`
- Contrato de referencia: `CONTRACT.md` §2 (propiedad), §3 (Pages), §5.1 (pipeline), §5.2–5.4
  (alcance de juego), §6 (DoD), `aspec/design/postgame-y-roguelike.md`

## Veredictos

| PR | Rama | Estado | Veredicto |
|---|---|---|---|
| #19 | `chore/deploy-reliable` | mergeado (57fd132) | **APROBADO** — 1 menor |
| #21 | `chore/test-env` | mergeado (50e7dc6) | **APROBADO** — 4 menores |
| #20 | `chore/auto-version` | mergeado (818ff48) | **APROBADO** — 3 menores |
| #26 | `fix/engine-p0` | mergeado (8596a36) | **APROBADO** — 4 menores / 1 consulta |
| #25 | `feat/terminal-ux` | mergeado (903a519) | **APROBADO** — 4 menores |
| #24 | `test/e2e-protocol` | mergeado (1cf1a4d) | **APROBADO** — 5 menores |
| #33 | `test/e2e-debt` | abierto (4071849) | **APROBADO** — 3 menores |
| #34 | `chore/vitest-and-tsconfig` | abierto (84b5957) | **APROBADO** — 2 menores |
| #35 | `docs/design-i2-addendum` | abierto (158bb3f) | **APROBADO** — 2 menores |
| #36 | `feat/jueves-puntos` | abierto (8ef8c55) | **APROBADO** — 2 menores |
| #38 | `test/e2e-jueves-2-1` | abierto (62e4a02) | **APROBADO** — 1 menor |
| #39 | `feat/roguelike-real` | abierto (6810f2d) | **APROBADO** — 3 menores |
| #41 | `docs/design-close-todos` | abierto (648bf0e) | **APROBADO** — sin hallazgos |
| #40 | `chore/ci-e2e-and-cleanup` | abierto (3ac592b) | **APROBADO** — sin hallazgos, 1 observación de proceso |
| #42 | `feat/combat-offline-story` | abierto (58260f3) | **APROBADO** — 4 menores |
| #43 | `feat/cli-es-credits-polish` | abierto (00e76d3) | **APROBADO** - sin hallazgos |
| #45 | `docs/readme-and-postgame-docs` | abierto (0c25783) | **APROBADO** - 3 menores |
| #46 | `test/qa-final-signoff` | abierto (a8ca915) | **APROBADO** - 1 menor |
| #48 | `fix/voseo-help-and-story-alias` | abierto (d539c67) | **CAMBIOS PEDIDOS** - 1 importante |

Los seis PRs de la iteración 1 quedan aprobados y mergeados. #33 es la deuda de #24 (iteración 2).

Revisé #26 en `6ab2dd5` y #25 en `edbbd39`. Los SHAs que circuló Lead (`7b42d8e` y `4ab0358`) son
revisiones anteriores al último rebase. Verifiqué que el código mergeado es idéntico al revisado:

```
git diff 6ab2dd5 8596a36 -- angular-app/src/app/game-engine angular-app/src/app/game-engine.service.spec.ts
  (vacío)
git diff edbbd39 903a519 -- angular-app/src/app/terminal angular-app/src/app/app.css
  (vacío)
```

Así que no hizo falta re-revisar el rebase: el árbol de motor y de terminal que está en `develop` es
exactamente el que verifiqué.

#19 fue re-revisado después de rebasar: los tres hallazgos de la primera pasada ya están resueltos
(`concurrency` pasó al job `deploy`, `.nvmrc` como fuente de versión y el smoke valida el CSS).

No mergeé nada. Rama de esta revisión: `review/iteracion-1-pipeline`.

---

## #19 — `ci(pages): deploys serializados, checks en PR y smoke test real`

**Veredicto: APROBADO** (re-revisado en `8ec85d1` y mergeado como `57fd132`)

### Hallazgos

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `.github/workflows/deploy-pages.yml:129-133` | Si `pages/builds/latest` está `built` pero con otro commit, solo emite `::warning` y sigue como éxito. | No es bloqueante: el gate real es el hash del bundle en el smoke test. Si se quiere, pasar el mismatch a `::error`, o directamente quitar la comparación de commit y dejar solo el bundle. |

Resueltos respecto de la primera pasada (verificado en el diff actual):
- `concurrency` ahora está **en el job `deploy`**, no en el workflow: los runs de `pull_request` ya
  no comparten el grupo y un deploy en cola no puede ser descartado por un push a un PR.
- `node-version-file: '.nvmrc'` en los dos jobs: una sola fuente de versión con #21.
- `verify-deploy.mjs:68-74` valida también `styles-*.css` (corrido contra producción: `styles: 200`).

### Lo que está bien

- `pull_request` sobre `main` y `develop` y `deploy` gateado con `if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`: el deploy no puede correr en PRs.
- Permisos mínimos: `contents: read` a nivel workflow y `pages: write` + `id-token: write` **solo** en el job `deploy`. `build` sube el artifact sin permisos de Pages.
- `baseHref: "./"` en `production` + `<base href="./">` en `index.html`: el build ya no depende de flags. Verificado con build limpio (abajo).
- Un solo build: `build` compila, publica el artifact y expone el nombre del bundle; `deploy` deploya ese artifact. Se elimina la doble instalación del workflow viejo.
- `cache-dependency-path` con los dos lockfiles.
- Smoke test que falla de verdad: verificado el camino OK y el de fallo (abajo).
- `verify-deploy.mjs` sin dependencias, con `--retries`/`--delay` y `exit 1` correcto.

### Verificación ejecutada (local, Node 26.13.0)

```
# build sin flags, con los archivos de la rama
cd angular-app && npm.cmd run build
  main-6NRYCOPQ.js  211.00 kB | styles-ZO5T7QBW.css | total 211.12 kB
  Output location: angular-app\dist\angular-app
  dist/angular-app/browser/index.html -> <base href="./">, script src="main-6NRYCOPQ.js" (relativo)

# versión actual del script (incluye el check de styles)
node verify-deploy.mjs --base-url https://ancletoceo.github.io/Coffee-World/ --bundle main-6NRYCOPQ.js --retries 2
  OK ... index 200 (base href ./), bundle 200, styles: 200 styles-ZO5T7QBW.css, favicon 200   (exit 0)

node verify-deploy.mjs --base-url https://ancletoceo.github.io/Coffee-World/ --bundle main-NOPE.js --retries 1
  FALLO: el index sirve main-6NRYCOPQ.js y se esperaba main-NOPE.js   (exit 1)
```

No ejecuté el workflow: no hay runner local. La lógica YAML la revisé a mano.

---

## #20 — `chore(release): auto-version con update-version.js, locks sincronizados y anti-loop real`

**Veredicto: APROBADO** — ya mergeado en `develop` (818ff48). Los menores quedan como registro para
la próxima vez que alguien toque `auto-version.yml`.

### Hallazgos (todos menores, no bloquean)

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `.github/workflows/auto-version.yml:52-59` | No se valida que los cuatro campos de versión queden sincronizados. El bug original fue un desfase silencioso entre raíz y app; ahora el script está en el camino crítico y falla ruidoso, pero un lock desincronizado no se detecta. | Paso de 5 líneas antes del commit que compare las versiones de `package.json`, `package-lock.json`, `angular-app/package.json` y `angular-app/package-lock.json`. Opcional: test de `update-version.js` sobre un fixture. |
| menor | `.github/workflows/auto-version.yml:59` | `npm install --package-lock-only` en `angular-app` re-resuelve el árbol del lock, no solo el campo `version`. | `cd angular-app && npm version "$VERSION" --no-git-tag-version --allow-same-version` (npm actualiza app + lock), o `npm pkg set version=...` seguido de `npm install --package-lock-only`. |
| menor | `.github/workflows/auto-version.yml:71` | `git push` sin reintento: si `main` avanza mientras corre el job, el push se rechaza y queda un rojo en `main` sin bump. | 2–3 reintentos con `git pull --rebase` entre intentos. |

### Lo que está bien

- El anti-loop ahora es real: `[skip-version]` **en el propio commit** (`[skip ci]` además) y `github.actor != 'github-actions[bot]'`. Tres capas, ninguna depende del `GITHUB_TOKEN` como única defensa.
- `npm version ... --no-git-tag-version --allow-same-version` es la herramienta correcta: raíz + lock de la raíz en un paso, sin `sed` genérico que pisaba cualquier `"version"` del archivo.
- Se elimina el script `"version": "2.1.128"` de `package.json`, que `npm version` ejecutaba como lifecycle y rompía el bump. Correcto.
- `update-version.js` pasado a ESM (`node:fs`, `import.meta.url`): era un bug real que nadie veía porque el workflow no lo llamaba. Verificado que corre.
- `if git diff --cached --quiet` evita commits vacíos.
- `timeout-minutes` y `concurrency` del propio workflow presentes.

### Verificación ejecutada

```
git checkout origin/chore/auto-version -- update-version.js
node update-version.js
  Versión actualizada a v2.1.128 en angular-app/package.json   (exit 0)
```

Efecto colateral esperado: agrega el newline final a `angular-app/package.json` (una sola vez).

---

## #21 — `chore(test): entorno local determinista, Node 24 y storage garantizado`

**Veredicto: APROBADO** — ya mergeado en `develop` (50e7dc6). Con el merge, el baseline de Angular
en Node 26 pasa a 97/97 para #26 y 100/100 para #25 (verificado acá).

### Hallazgos (todos menores)

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `package.json:7-9` | `engines.node: ">=22.12.0"` habilita Node 23, 25 y 26; Angular 21 soporta `^20.19 || ^22.12 || ^24`. Justo 26 es el entorno que rompía. | `"^22.12.0 || ^24.0.0"` (o `>=22.12 <25`). |
| menor | `angular-app/angular.json:68-74` | `tsConfig` explícito es el default del builder; y `src/test-setup.ts` no está en el `include` de `tsconfig.spec.json`, así que el typecheck del editor no cubre el archivo. | Agregar `"src/test-setup.ts"` (o `src/**/*.ts`) al `include`; si el `tsConfig` no aporta nada, quitarlo. |
| menor | `angular-app/src/app/game-engine.service.spec.ts:11` y `save-load.service.spec.ts:8` | `globalThis.localStorage?.clear()` convierte "no hay storage" en no-op silencioso: el mismo síntoma que se quiere detectar. | El `setupFile` ya garantiza storage: usar acceso directo o `expect(globalThis.localStorage).toBeDefined()` antes del `clear()`. |
| menor | `.nvmrc:1` | Ningún workflow lo consume (#19 fija 24 a mano). | `node-version-file: .nvmrc` en ambos workflows. |

### Lo que está bien

- La causa raíz está bien identificada y el fix la ataca: Node 25+ define `localStorage` en `globalThis` sin `--localstorage-file` y jsdom no lo sobrescribe.
- `test-setup.ts` resuelve en este orden: `window.localStorage` de jsdom (con `try/catch` por origen inválido) y si no, un `Storage` en memoria que implementa la interfaz completa. Sin mocks sobre el servicio.
- El bug **no queda tapado**: sin `setupFiles` la suite sigue fallando 13/65 (verificado), así que la guarda `?.` de los specs no convierte el fallo en verde.
- `setupFiles` y `tsConfig` son opciones válidas del builder `@angular/build:unit-test` (verificado contra `node_modules/@angular/build/.../unit-test/schema.json`).
- `.nvmrc` = 24, alineado con los runners (Angular 21 y Node 20 deprecado).

### Verificación ejecutada

```
# baseline con main, Node 26.13.0
cd angular-app && npm.cmd test -- --watch=false
  Test Files 2 failed | 4 passed (6)   Tests 13 failed | 52 passed (65)
  TypeError: Cannot read properties of undefined (reading 'clear')
  ❯ src/app/game-engine.service.spec.ts:11 ; ❯ src/app/save-load.service.spec.ts:8

# con los archivos de chore/test-env, mismo Node 26.13.0
cd angular-app && npm.cmd test -- --watch=false
  Test Files 6 passed (6)   Tests 65 passed (65)   EXIT=0
```

---

## #26 — `fix(engine): guion, reloj del jueves, panel, feedback y persistencia`

**Veredicto: APROBADO** — revisado en `6ab2dd5`, mergeado como `8596a36` con el mismo árbol de motor

### Hallazgos

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| **consulta** | `game-engine/game-engine.ts:753-774` | No existe el tope de **1 evento activo por tipo** que fija design §2.4 / G-P1-12: `triggerThursdayEvent` pushea sin mirar los activos. Con duraciones ya en segundos reales y chequeo cada 60 s, la misma maldición se apila (el test de los 30 chequeos apila 30 Reunión Improvisada, ×0,5 cada una). | Confirmar que el tope y los puntos al expirar quedan para iteración 2. Si no, G-P1-12 sigue abierto y el PR no debe darlo por cerrado. |
| menor | `game-engine/game-engine.ts:958-962` | La migración no toca `activeThursdayEvents`: un save v2 con un evento activo conserva `duration` en la escala vieja (1800 s de juego) y ahora se descuenta 1 por tick → la maldición dura 30 min reales. | Al deserializar un save < 3, limpiar los eventos activos o normalizar `duration` a la escala nueva. |
| menor | `content.ts:341` | `FRIDAY_DURATION_MS` sigue en `7.200.000` (2 h) y design §2.3/§6 fija `600.000` (10 min). El panel y su test ya asumen 10 min, pero el Finde real dura 2 h. | Cambiar la constante o anotarlo explícitamente como iteración 2 en el PR. |
| menor | `game-engine/game-engine.ts:861-870` | Durante el Finde el panel imprime el bloque "Eventos activos: / Ninguno."; design §4.1 dice que durante el Finde no se muestran eventos. | Omitir el bloque cuando `fridayActive`. |
| menor | `game-engine/game-engine.ts:813-818` | `endFriday` → `resetThursday` retiene el 30 % de `buenFindePoints` **también después de un Finde ganado**; design §2.3 dice reset a 0 al subir de nivel. Es pre-existente, pero ahora el ciclo cierra con el reloj nuevo. | Confirmar si entra en la iteración 2 de puntos/umbrales. |

### Lo que está bien

- **Reloj (G-P0-2)**: `THURSDAY_TICK_SECONDS = 30`, 1800 ticks exactos de 09:00 a 24:00 (30 min
  reales), pausa durante el Finde y chequeo de eventos cada 60 ticks → 30 chequeos. Tres tests
  distintos lo fijan, incluido el borde de las 23:59.
- **Panel (G-P1-11)**: `getThursdayReport` es puro y usa el copy de design §4.1 al pie de la letra
  (reloj + `faltan 15h 00m`, puntos/umbral, eventos con duración, próximo hito, nivel máximo).
  `jueves` activa la primera vez y siempre imprime el panel.
- **Guion (G-P0-4)**: el tick imprime `dialogue.message` completo y `story`/`story N` relee lo
  desbloqueado, con validación de número y 5 tests de copy exacto. `help` actualizado.
- **Feedback real (G-P1-6)**: `hasSave` se inyecta desde el servicio (no un flag optimista), `load`
  sin partida no dispara `load: true`, `exit`/`map` fuera de mazmorra devuelven `ok: false` con el
  mensaje de §4.5, y `fixnan` informa cuántos valores corrigió.
- **Persistencia (G-P1-7/8)**: la vida del jefe se sincroniza con `state.bosses` en cada golpe y
  sobrevive a `serializeState`/`deserializeState`; los monstruos usan `dungeonMonsterHealth` por
  tile, se limpian al salir del tile y no se puede atacar a distancia. `createInitialState` clona
  `INITIAL_BOSSES`, así que no hay contaminación entre partidas.
- **Migración v2 → v3**: `SAVE_VERSION = 3`, `deserializeState` mezcla defaults y valida sin perder
  café/total/acto/upgrades; los logros legacy `Derrotaste a …` se descartan y se re-otorgan por
  clave sin duplicados. Test dedicado.
- **Logros (G-P1-16)**: las 6 claves de jefe coinciden con design §6 y con #28; `fightBoss` ya no
  empuja texto.
- **`content.ts`**: los textos y duraciones de eventos son los de design §2.4, no copy inventado
  (verificado contra `aspec/design/postgame-y-roguelike.md` en `develop`).
- Sin `any` nuevos, sin `console.log`, sin refactors fuera de alcance; el motor sigue puro.
- Las specs existentes se actualizaron sin debilitar aserciones: las nuevas usan `toBe` exacto y
  cubren números, no solo `toContain`.

### Verificación ejecutada (worktree detached + junction a `node_modules`)

```
npx.cmd vitest run
  angular-app/src/app/game-engine/game-engine.spec.ts (47) + commands.spec.ts (31)
  Tests 78 passed (78)

cd angular-app && npx.cmd ng test --watch=false
  Test Files 6 passed (6)   Tests 97 passed (97)
```

---

## #25 — `feat(terminal): historial, autocompletado, autoscroll, HUD y mobile`

**Veredicto: APROBADO** — revisado en `edbbd39`, mergeado como `903a519` con el mismo árbol de terminal

### Hallazgos

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `terminal/completions.ts:2`, `terminal.component.ts:187-188` | Quedan **3 `TODO(iteración 2)` en código de producción** (derivar las completions de `commands.ts`, mover `clear`/`history` al motor). | Lead pidió que no se filtren TODOs: moverlos al cuerpo del PR / a una nota de iteración o resolverlos antes del merge. |
| menor | `terminal/line-format.ts:7-13` | Los marcadores de severidad dependen del copy actual (`Necesitas`, `Espera`, `No hay`). Con el catálogo §4.5 (`Necesitás`, `Esperá`) esos errores caen a `info` y pierden el rojo. | Matchear por prefijo del catálogo o clasificar por código de error en vez de por texto. |
| menor | `terminal.component.ts:186-196` | `clear` y `history` viven en el componente (documentado: `commands.ts` era del otro worker) y `help` no los lista, aunque sí aparecen en las completions. | En iteración 2, moverlos al motor y sumarlos a `help`; mientras tanto, que `help` los mencione. |
| menor | `terminal.component.ts` (`visibleLines` + `track $index`) | El cap de 1000 líneas recorta el principio: si el usuario está scrolleado arriba, el contenido se corre y el scroll salta; con `track $index` además reutiliza nodos por posición. | Probar con el log lleno; si molesta, `track` por un id estable de línea y/o avisar al recortar. |

### Lo que está bien

- **Autoscroll (G-P1-3)**: `isPinned` por evento `(scroll)` con umbral de 8 px, `effect()` que solo
  baja si está pinned, y "enviar comando"/"enfocar input" fuerzan el fondo. No pelea con el usuario
  que está leyendo arriba. Cubierto por spec con geometría mockeada.
- **Historial (G-P1-2)**: ↑/↓ con draft preservado, sin duplicados consecutivos, sin índices fuera
  de rango.
- **Tab**: `preventDefault` (nunca dispara submit), completa comando y argumentos
  (`explore` → dungeons, `buy` → aliases ∪ keys, `list` → upgrades|achievements) y cicla con Tab
  repetido. `buy` acepta keys, así que las completions propuestas son comandos válidos.
- **HUD (G-P1-4)**: `calculateEffectiveCPS` + `getCpsMultiplier`, con `formatMultiplier` para
  `×0,5`/`×0,15` (no `×0`).
- **Mobile (G-P1-18)**: `100dvh` con fallback `100vh`, `overscroll-behavior: contain`, input a 16 px
  en mobile/coarse y `scrollIntoView` al enfocar.
- **Accesibilidad**: `role="log"` con `aria-live="off"` sobre el scrollback + región
  `visually-hidden` con `aria-live="polite"` para la última línea, y `:focus-visible` restaurado en
  input y botón.
- **Pulido P2**: colores por severidad, sin glow uniforme, `formatNumber` (k/M/B), `@for` con
  `track` sin `CommonModule`, cap de 1000 líneas.
- No toca `game-engine/**`, `save-load.service.ts`, `game-state.service.ts`, `angular.json`,
  `package.json` ni workflows: respeta la propiedad de archivos y el motor puro.

### Verificación ejecutada

```
cd angular-app && npx.cmd ng test --watch=false      → 10 files, 100 passed
npx.cmd ng build --base-href ./                      → initial total 216.00 kB, sin warnings

# smoke de #24 contra el build de #25 (Edge headless, 390x844)
  input font-size ≥ 16px                 ✓ 16px
  sin errores de consola / 404           ✓
  prompt visible, base href ./           ✓
  "alto del host usa dvh/svh"            ✗  ← falso negativo del check de #24: el CSS sí usa 100dvh
```

Dos notas de contexto: `ng build` **sin** `--base-href ./` sigue generando `<base href="/">` porque
#19 todavía no está en `develop`; con el flag (o después de #19) queda correcto. Y el check de `dvh`
del smoke de #24 falla aunque el CSS ya esté bien: es la demostración en vivo del hallazgo I-1 de #24.

---

## #24 — `test(e2e): arnes headless, protocolo manual y smoke de navegador`

**Veredicto: APROBADO** (`60f726a`, rebasado sobre `develop` `edefcaf`). Evidencia regenerada y
verificada; no queda nada bloqueante.

Verifiqué por mi cuenta sobre ese SHA:

| Qué | Resultado |
|---|---|
| Harness E2E (`npx vitest run --config e2e/vitest.config.ts`) | **22 tests, 20 verdes**; los 2 rojos son exactamente G-P0-1 y G-P0-3 (evidencia, no defecto del test) |
| Smoke de navegador (`node e2e/browser-smoke.mjs`) | **13/13 APROBADO**, `baseCommit: edefcaf`, `declaraciones cssRules: 100dvh` + `style inline con dvh: true`, `font-size 16px` |
| Motor (`npm test`) | 78/78 |
| Angular (`ng test`) | 132/132 (coincide con el 78 duplicado por P1-06 + 54 propios que reporta QA) |
| Evidencia commiteada | `browser-smoke.json` con `baseCommit: edefcaf`, veredicto APROBADO y 13 checks sin fallas |

Los tres importantes de la revisión anterior están resueltos:

- El check de `dvh` lee las declaraciones reales de `[_nghost-…]` (con fallback al texto de los
  `<style>`) y ahora pasa y falla por la razón correcta.
- `full-run.spec.ts` aserta estado (`roguelikeModeActive`, `roguelikeRuns`, `roguelikeWins`,
  `roguelikeEventIndex`, `persistentBonuses.cps`, `fridayLevel`, `postGameCompleted`, `INITIAL_BOSSES`,
  `ACTS[].end`), sin `'Run #'` ni `'Gracias por jugar'`.
- La persistencia es real: `cmdResult` espeja `applyResult` con slot de save + `hasSave`, y el spec
  usa `serializeState`/`deserializeState` para save/load, G-P1-7 y migración de un save previo.

Además entraron 3 tests nuevos que cubren huecos de la iteración 1: G-P1-8 (monstruo por tile y sin
ataque a distancia), G-P0-4 (mensaje completo + `story N`) y G-P0-2/G-P1-11 (1.800 ticks y panel).

### Menores que quedan (ninguno bloquea)

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `e2e/full-run.spec.ts` (test G-P1-8) | Hardcodea el nombre del monstruo (`'Actitud Tóxica'`) y `maxHealth` 100 en vez de leerlos de `createDungeons()`. Si Design renombra o cambia la vida, el test falla por contenido. | Tomar el monstruo y su vida de `createDungeons()['salaReuniones'].monsters['M']`. |
| menor | `aspec/changes/production-ready/qa.md` (B-14) | Cita solo el "Angular: 60" del `README`, pero el mismo bloque dice `Motor: 47 tests` y hoy son 78. | Sumar el conteo del motor a B-14 para que Design lo corrija de una. |
| menor | `e2e/artifacts/browser-smoke.json` | Se commitea con `generatedAt` y cambia en cada corrida (churn). Ahora al menos incluye `baseCommit`. | Decidir si se regenera a propósito en cada PR o se ignora como las PNG. |
| menor | `e2e/browser-smoke.mjs:312-330` | El smoke de navegador sigue matcheando copy (`=== COMANDOS ===`, `Ganaste`, `Café:`). Es estable por design §4.7. | Si se busca simetría con `full-run`, leer estado del HUD o exportar constantes. |
| menor | `package.json` (DevOps) | No hay script `test:e2e`: se corre a mano con `npx vitest --config e2e/vitest.config.ts`. | Agregarlo cuando DevOps vuelva a tocar `package.json`. |

### Lo que está bien

- **Usa el motor real, sin mocks de reglas**: importa las funciones puras y despacha con `runCommand`,
  igual que `game-engine.service.ts`. `devMode: false`: no se ayuda con comandos de dev.
- **Determinismo**: `mulberry32` sembrado, `Date.now` simulado y `dispose()` en `finally`.
- **Los dos rojos son exactamente los P0 documentados** (G-P0-1 y G-P0-3), con el diagnóstico numérico
  completo aunque falle uno.
- **El smoke falla de verdad y ahora también puede aprobar** (13/13 sobre `develop`).
- **Trazabilidad**: el JSON de evidencia registra el `baseCommit` (`edefcaf`), así que la evidencia no
  se puede confundir con la de otra base (fue justo lo que pasó con las "regresiones" de A4/A5).
- **Sin código de producción**: solo `e2e/**` y `aspec/**`.
- **No contamina CI**: el `vitest.config.js` de la raíz incluye solo `game-engine/*.spec.ts`.

### Verificación ejecutada

```
# worktree detached en 60f726a (merge-base edefcaf) + junction a node_modules
npx.cmd vitest run --config e2e/vitest.config.ts
  Tests 2 failed | 20 passed (22)   Duration 1.56s
  FAIL > alcanza el post-game (nivel 5 de Buen Finde) jugando normal            → G-P0-1
  FAIL > desbloquea el roguelike y completa una run con victoria (solo estado)  → G-P0-3

cd angular-app && npm run build        # sin flags: #19 ya está en develop
node e2e/browser-smoke.mjs
  baseCommit edefcaf — verdict APROBADO — 13/13

npm test            → 78/78
cd angular-app && ng test --watch=false → 132/132
```

---

## Checklist transversal (contrato §2, §3, §5.1, §6)

- **Propiedad de archivos:** #19/#20/#21 (DevOps) tocan `.github/workflows/**`, `angular.json`,
  `package.json` (scripts/engines), `scripts/**` y los dos specs (P0-01 está asignado a "DevOps + Dev").
  #26 (Dev) toca `game-engine/*.ts` + specs; #25 (Dev) toca `terminal/**` + `app.css`. Ningún PR
  mezcla archivos de dos dueños.
- **#24** escribe únicamente `e2e/**` y `aspec/changes/**/qa.md`, que es exactamente lo que §2
  le asigna a QA. Cero cambios en `angular-app/src`.
- **`content.ts`**: #26 lo edita, pero con los textos y valores de la spec de Design ya mergeada
  (#23/#28), no con copy inventado. Cumple la excepción de §2 ("copy de `content.ts` sin aprobación
  de Design"): acá hay aprobación escrita.
- **`angular-app/src/index.html`** ya está en la tabla de §2 después de #27; el cambio de #19 es
  `<base href>`, configuración de deploy.
- Sin `any` nuevos, sin `console.log` de debug (los de #24 son la evidencia del harness), sin
  refactors masivos ni renombres fuera de alcance.
- Los seis PRs traen descripción de qué se probó y comandos ejecutados, con evidencia reproducible.
- Los checks de #20 y #21 no corrían por falta del trigger de PR: esperado, no contó como fallo; #20
  y #21 ya están mergeados.
- `baseHref` y rutas de assets verificados bajo `/Coffee-World/` en el sitio público (200 con base `./`).
- Motor puro intacto: #26 no importa DOM/Angular en `game-engine.ts` ni en `commands.ts`; #25 no
  toca `game-engine/**`.
- Contrato de tests: 78 motor + 97 Angular (#26) y 100 Angular (#25), ejecutados acá y verdes.

## Observación para la próxima iteración

`verify-deploy.mjs` es la pieza más útil de este bloque: conviene que QA lo use como smoke test
de sus protocolos E2E y que `npm run verify:deploy` quede documentado en el `README` cuando Design
lo reescriba.

Lo que esta iteración deja abierto a propósito y no debe darse por cerrado sin iteración 2:
`FRIDAY_THRESHOLDS`/puntos por hora y por evento (G-P0-1), Favor de Oficina, tope de 1 evento por
tipo y puntos al expirar (G-P1-12), `FRIDAY_DURATION_MS` de 10 min, `help <comando>` y el catálogo
§4.5 completo.

Con #29 mergeado después de #26, hay dos cosas que tocan código ya en `develop`:
- Quitar `derrotar_boss` de `THURSDAY_POINTS` (`content.ts:352`) y la llamada en `fightBoss`
  (`game-engine.ts:653`): design dice que es inalcanzable post-desbloqueo y que se elimina.
- El TODO del panel de Favor de Oficina tiene que decir `/200`, no `/120`.

---

## #33 — `test(e2e): deuda de review (G-P1-8 sin hardcode, JSON estable, aserciones de estado)`

**Veredicto: APROBADO** (`4071849`, base `develop` `bc07ace`)

Deuda de #24, alcance exacto: `e2e/**` + `aspec/changes/production-ready/qa.md`, cero código de
producción. Verifiqué los cuatro puntos de la deuda:

| Deuda de #24 | Estado verificado |
|---|---|
| Hardcode de monstruo y vida en G-P1-8 | **Corregido**: lee `createDungeons()['salaReuniones']`, ubica la `M` en el mapa real, calcula la dirección desde `playerPos` y el daño con `MONSTER_DAMAGE_FACTOR`. |
| B-14 incompleto | **Corregido**: ahora registra `README.md:75` (Motor 47) y `:77` (Angular 60) contra 78/132 medidos. |
| `generatedAt` en `browser-smoke.json` | **Corregido y verificado**: regeneré el smoke y `git diff --exit-code e2e/artifacts/browser-smoke.json` da 0. El JSON quedó reproducible, solo con `baseCommit: bc07ace`. |
| Aserciones por estado en `transcript.spec.ts` | **Corregido**: café ganado (`20 + floor(charisma/2)`), cooldown en 0, `upgrades['upgrade1'].owned`, `cps > 0`, `currentBoss` del boss 1, `defeatedBosses`, `thursdayTime === 32400`, `roguelikeModeActive === false`. Sin matches de copy. |

### Menores que quedan

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `aspec/changes/production-ready/qa.md` (cierre, ~línea 281) | La condición de cierre sigue diciendo "`full-run.spec.ts` quede 17/17"; hoy el archivo tiene 22 tests (20 verdes + los 2 P0). | Actualizar a 20/22 o a "sin rojos nuevos además de G-P0-1 y G-P0-3". |
| menor | `aspec/changes/production-ready/qa.md` (§7, deuda 4) | Dice que el copy en `help`/`work` se corrigió con `transcript.spec.ts`, pero `browser-smoke.mjs` sigue matcheando `=== COMANDOS ===`, `Ganaste` y `Café:`. Ahí es defendible (valida lo que ve el usuario y el copy es estable por design §4.7). | Aclarar que en el smoke es intencional y que la corrección fue en el spec, no en el smoke. |
| menor | `e2e/full-run.spec.ts` (G-P1-8) | La salida del tile sigue con `go east` fijo. Si el mapa mueve la `M`, el test falla por geometría y no por el bug. | Volver al tile anterior con la dirección inversa calculada. |

### Verificación ejecutada

```
# worktree detached en 4071849 + junction a node_modules
npx.cmd vitest run --config e2e/vitest.config.ts
  Tests 2 failed | 20 passed (22)   Duration 1.63s
  los 2 rojos: G-P0-1 (post-game) y G-P0-3 (roguelike), esperados

cd angular-app && npm run build && cd ..
node e2e/browser-smoke.mjs
  baseCommit bc07ace — verdict APROBADO — 13/13
git diff --exit-code e2e/artifacts/browser-smoke.json
  exit 0  → el JSON regenerado es idéntico (la deuda de generatedAt quedó cerrada)
```

---

## #34 — `chore(test): un solo dueño por spec, script test:e2e y test-setup en tsconfig.spec`

**Veredicto: APROBADO** (`84b5957`, base `997431e`) — 2 menores.

Lo más delicado del PR era que `exclude: ["src/app/game-engine/**"]` no se llevara algún spec
que necesite Angular. Verificado que no: en `angular-app/src` hay 10 specs y **dentro de
`game-engine/` solo `commands.spec.ts` y `game-engine.spec.ts`**, los dos puros y cubiertos por el
Vitest raíz. `game-engine.service.spec.ts` es hermano del directorio, no hijo, así que sigue en
Angular (se ve compilado como `spec-app-game-engine.service` en la corrida).

Verificación propia:

```
npx.cmd vitest run            → 2 archivos, 78/78
cd angular-app && npx.cmd ng test --watch=false → 8 archivos, 54/54
cd angular-app && npx.cmd tsc -p tsconfig.spec.json --noEmit → exit 0, incluye src/test-setup.ts
gh run view 46699388608       → Tests success, Build success, Deploy skipped
```

Total: 132 tests únicos (antes 210 con 78 duplicados), sin pérdida de cobertura.

### Menores

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `angular-app/angular.json:75-77` | El `exclude` es por directorio y `game-engine.service.ts` vive dentro de ese directorio: si alguien mueve su spec junto al servicio (refactor natural), Angular lo saltearía. Hoy no se pierde en silencio porque el Vitest raíz levanta todo `game-engine/*.spec.ts` y fallaría ruidoso, pero es frágil. | Excluir por archivo: `game-engine/game-engine.spec.ts` y `game-engine/commands.spec.ts`. |
| `CONTRACT.md` §5.1 (P1-06) | El contrato pide "consolidar en un solo runner" y esto no consolida: reparte dueños por spec (que es la solución correcta y sin duplicados). | Registrar el criterio real de cierre en el contrato ("un solo dueño por spec, 0 duplicados") para que P1-06 no quede ambiguo. |

### Lo que está bien

- 0 duplicados y cada spec con un único runner; `npm test` y `test:angular` cubren conjuntos disjuntos.
- `test:e2e` agregado con el mismo comando del `e2e/README.md` y sin tocar `e2e/**`.
- No se agrega `test:e2e` al workflow todavía, con la razón escrita (2 rojos esperados); es la decisión correcta.
- P1-07 resuelto: `tsconfig.spec.json` incluye `src/test-setup.ts` y `tsc --noEmit` sale 0.
- Solo config (`angular.json`, `package.json`, `tsconfig.spec.json`): cero código de juego y cero specs editados.

---

## #35 — `docs(design): addendum Iteración 2 (§9 combate, offline, alias, P2)`

**Veredicto: APROBADO** (`158bb3f`) — 2 menores. Alcance correcto (solo
`aspec/design/postgame-y-roguelike.md`) y CI en verde (`Tests` SUCCESS, `Build` SUCCESS,
`Deploy` SKIPPED).

### Re-review: los 7 puntos de la primera pasada

| Punto | Estado |
|---|---|
| Objetivo ≤ 15 golpes vs tabla | **Resuelto**: §9.1 ahora dice "Damián con 0 estadísticas ≤ 15 (antes 200), actos 2–5 en 12–17 y Lucía ≤ 28", aclara que el 15 no aplica a todos los jefes y la tabla cumple (12/12/12/14/17/28). Queda pendiente el update de `CONTRACT.md` §5.3 que ya tomó Lead. |
| Reset de monstruos | **Resuelto**: se eliminó el reset; ahora "salir, recargar o ser derrotado no los cura" y el mensaje de derrota contra monstruo lo refleja. Alineado con G-P1-8/#26. |
| `SAVE_VERSION` | **Resuelto**: sube en 1 (3 → 4, con la salvedad de que 2.1/2.2 la muevan), `playerHealth = playerMaxHealth` y `lastSeen = null` en saves viejos, con la razón explícita de no usar 0 (daría 8 h falsas). |
| Alias `buenfinde` | **Resuelto**: queda `rogue` / `roguelike` / `incursion`. |
| Dos bloques de `help` | **Resuelto**: §9.3 declara que reemplaza a §4.7 e incluye `limpiar`/`historial` en la tabla, el bloque de help y los textos de `help <comando>`. |
| Índice §1 y nota de `UPGRADE_ALIASES` | **Resuelto**: fila de §9 agregada, "Definición de terminado" incluye §9, y la nota de `comprar` ahora dice que solo agrega `maquina`. |
| 5.466 vs 5.460 | Sin cambios en el doc (5.466 es correcto); el mensaje a Dev lo corrige Lead. |

### Menores que quedan

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `…/postgame-y-roguelike.md:3-5` | El encabezado sigue diciendo "Iteración 1 de diseño" y el alcance de las líneas 4-5 no menciona §9 ni G-P1-9/G-P1-14/G-P1-5, aunque el índice de §1 ya sí. | Actualizar el encabezado a "Iteración 1 + addendum I2 (§9)". |
| §4.7 | La remisión es solo en §9.3 ("reemplaza al de §4.7"); quien lea §4.7 primero no se entera de que está obsoleto. | Agregar en §4.7 una línea "versión vigente: §9.3". |

### Cuentas verificadas (siguen cerrando todas)

| Bloque | Cálculo | Resultado |
|---|---|---|
| Damián 0 stats | `max(14, 0)`; `ceil(200/14)` | 15 golpes; jefe queda en **32**; segundo intento 3 ✓ |
| Acto 1 razonable (10/20) | `floor(30×0,6)=18`; `ceil(200/18)=12`; vida `250` | 250−11×9 = **151** ✓ |
| Actos 2–5 | 36/12, 54/12, 72/14, 90/17 | coincide con el texto "12–17" ✓ |
| Lucía | `108` de daño, `ceil(3000/108)=28` | 352/1.000 de vida final ✓ |
| Offline | 12/s × 7.200 s y 28.800 s | 86.400 y 345.600 ✓ |
| `donar` / `correo` / café-punto | 4,44 CPS; 225 neto 125; 50/3.050/30.050; 5,0-14,3-20,0-100,0 | todas ✓ |

### Verificación ejecutada

```
git diff --stat c45315d 158bb3f
  aspec/design/postgame-y-roguelike.md | 35 +, 15 −   (segundo archivo: ninguno)

gh pr view 35 --json statusCheckRollup
  Tests (motor + Angular): SUCCESS
  Build de producción: SUCCESS
  Deploy a GitHub Pages: SKIPPED (esperado en PR)
```

---

## #36 — `feat(jueves): rebordes 2.1 (G-P0-1, G-P1-12, G-P1-13)`

**Veredicto: APROBADO** (`8ef8c55`, rebasado sobre `develop` `c3d7a87`) — 2 menores de documentación
que quedan del lado de Design.

### Re-review exprés: el importante está resuelto

| Punto | Estado |
|---|---|
| `isThursdayActive` durante el Finde | **Resuelto**: ahora exige `!state.fridayUnlocked`. Verificado en ejecución: con el Finde activo `isThursdayActive` es `false`, `useBlessing` devuelve error **sin descontar FO** (200 se mantiene), `emergency` también, y `buyUpgrade` no suma puntos ni cupo (`points` y `thursdayUpgradesScored` quedan en 0). |
| Reloj pausado en el cierre | **Resuelto**: `unlockFriday` ya no resetea el reloj; queda en `THURSDAY_END` durante el Finde y `endFriday` → `resetThursday` lo vuelve a 09:00 con 0 puntos. Verificado: después de `endFriday`, reloj 32400, puntos 0 y jueves activo otra vez. |
| Tests | Agregado el test de bloqueo durante el Finde y renombrado el del tope de FO (§2.5). |

### Menores que quedan (de Design, no de Dev)

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `aspec/design/postgame-y-roguelike.md` §2.6 | Sigue diciendo **5.466**; el código implementa **5.460**, que es el número alcanzable (los puntos por maldición son múltiplos de 30). | Actualizar §2.6 y su test 2 a 5.460. |
| `aspec/design/postgame-y-roguelike.md` §2.5 y §4.2 | "Ningún bonus de cierre se pierde" solo vale entrando con FO bajo (el test de 190 documenta que se pierden 30), y `endFriday` todavía no imprime la línea de café producido (`TODO(design)`). | Calificar la frase del tope y decidir la línea de café: agregar el contador o quitarla del copy. |

### Verificación ejecutada

```
npx.cmd vitest run                                  → 2 archivos, 98/98
cd angular-app && npx.cmd ng test --watch=false     → 8 archivos, 54/54
npx.cmd ng build                                    → OK
npx.cmd vitest run --config e2e/vitest.config.ts    → 20/22
  PASS  alcanza el post-game (nivel 5 de Buen Finde) jugando normal   ← G-P0-1 verde
  FAIL  roguelike (G-P0-3, rebanada 2.2)
  FAIL  G-P0-2/G-P1-11 (aserción vieja de QA sobre fridayUnlocked)
ci: Tests SUCCESS, Build SUCCESS, Deploy SKIPPED
```

### Lo que está bien (verificado contra §2)

- **Puntaje**: +250 por hora completada (15 → 3.750), +120/90/150 **al expirar** (no al empezar), +30 por mejora con tope 10, y **sin puntos por jefes** (`THURSDAY_POINTS` eliminada, con test que lo fija).
- **Ciclo**: `FRIDAY_THRESHOLDS = [1000, 1800, 2600, 3400, 4200]`, nivel 5 sigue pidiendo 4.200; éxito resetea a 0 y Finde de 10 min; fallo retiene 30 % y vuelve a 09:00; `endFriday` deja 0 puntos y conserva el nivel (cierra la observación de #26).
- **Eventos**: probabilidad 0.55, 30 chequeos reales, máximo 1 por evento (descarta el chequeo, no lo reemplaza), duraciones 240/180/120/120/180, copy de §2.4 y puntos al expirar.
- **FO**: tope 200, +10 por maldición superada, +15 por cerrar, +25 con Finde; bendición 30 FO ×2 por 600 ticks con **máximo 1 activa** (la segunda se rechaza sin cobrar); emergencia 20 FO, `+100 + CPS×60` **sin sumar a `totalCoffee`** y cooldown de 300 s con segundos en el mensaje.
- **Migración**: `SAVE_VERSION = 4`, campos nuevos normalizados y **eventos activos de saves v2/v3 clampeados a la duración del template** (cierra el hueco que marqué en #26), con tests de v2 y v3.
- **Panel**: FO en el panel normal y en el del Finde; durante el Finde devuelve solo las 3 líneas, sin "Eventos activos" (cierra la observación de #26).
- **Motor puro**: sin DOM/Angular; `commands.ts` solo pasa `ctx.now` a `emergencyCoffee`.
- Los 26 tests nuevos asertan números (5.460, 4.920, 3.750, 1.125, 4.875, FO 160/200) y no solo copy.

---

## #38 — `test(e2e): alinear harness con Jueves 2.1 y cerrar deuda de review`

**Veredicto: APROBADO** (`62e4a02`, base `c1f40c7`) — 1 menor.

Alcance correcto: `e2e/**` y `aspec/changes/production-ready/qa.md`, cero código de producción.
Verifiqué corriendo el harness en ese SHA: **21 de 22**, con el único rojo en G-P0-3 (espera 2.2).
El JSON de evidencia commiteado dice APROBADO, 13/13, `baseCommit c1f40c7`. CI del PR verde
(`Tests` y `Build` SUCCESS, `Deploy` SKIPPED).

### Lo que cambiaron y cómo lo verifiqué

- **G-P0-2/G-P1-11**: ahora cubre los dos desenlaces con números. Nivel 0: 15 h × 250 = 3.750 ≥
  1.000 → Finde desbloqueado, nivel 1, puntos reseteados a 0. Nivel 4: con
  `disableThursdayEvents` (fuerza `random() = 1`), 3.750 < 4.200 → falla, queda en nivel 4, reloj
  a 32.400 y `pointsAtEnd = floor(3.750 × 0,3) = 1.125`. Las dos aserciones pasaron.
- **G-P1-8**: la salida del tile usa la dirección inversa calculada, sin `go east` fijo. Cierra el
  menor que había marcado en #33.
- **`playThursdayCycle`**: ahora corta con el copy nuevo de fallo ("Se terminó el jueves") además
  del viejo, y `playFriday` corta por `fridayUnlocked` en vez de por texto. Bien.
- **qa.md**: 21/22, B-01 cerrado por #36 (3.750 base por jueves, nivel 5 en 5 ciclos), B-03 abierto
  para la 2.2, y una nota aclarando que el smoke valida copy visible a propósito. Cierra la
  observación que había quedado en #33.

### Menor

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `e2e/full-run.spec.ts:1` | El archivo arranca con BOM UTF-8 (`EF BB BF`), que aparece como cambio de primera línea en el diff. Vitest lo tolera, pero es ruido innecesario y algunas herramientas se quejan. | Guardarlo sin BOM. |

---

## #39 — `feat(roguelike): rebanada 2.2 (G-P0-3 real)`

**Veredicto: APROBADO** (`6810f2d`, base `044e423`) — 3 menores.

Verifiqué corriendo todo: **motor 110/110**, **Angular 54/54**, **E2E 22/22** (G-P0-1 y G-P0-3 los dos
en verde), build OK y CI del PR verde (`Tests` y `Build` SUCCESS, `Deploy` SKIPPED). Alcance: los 5
archivos de `game-engine/`, cero DOM/Angular.

### Contra §3 y §6 (verificado en código y en los tests)

- **Los 5 eventos fijos, en orden**, con números y copy exactos de §3.2 (chances 55/60/50/65/50 %,
  deltas de RR y PTS, intros y mensajes literales).
- **Reserva 80** en `enterRoguelikeMode`; `roguelikeResource` nunca toca `coffee` ni `totalCoffee`
  (grep: el motor roguelike no referencia `coffee`).
- **Derrota inmediata con RR ≤ 0**, contada en `roguelikeDefeats` y con cooldown de **5 min**
  (`ROGUE_DEFEAT_COOLDOWN_MS`); la victoria se evalúa después, así que morir en el quinto evento es
  derrota y no victoria.
- **Victoria al cerrar el 5.º** con RR > 0: `roguelikeWins++`, bonus **+2 %** y **+4 %** si
  `runScore ≥ 70`, con `grantRoguelikeBonus` topando el acumulado en **+40 %** (`1.4`).
- **Anti-farm**: entrar no paga (solo `roguelikeRuns`), `endrun` cierra sin bonus con cooldown de
  **10 min** y `applyPermanentBonuses` ya no deriva nada de `roguelikeRuns` (solo clampa). Los tests
  cubren el retiro sin bonus y el tope.
- **`SAVE_VERSION = 5`** con migración desde v2, v3 y v4: campos nuevos en 0, `roguelikeResource`
  en 80, `roguelikeEventIndex` clampeado a 5, `nextRunMultiplier` deprecado en 1.0 y el bonus viejo
  clampeado al 40 %. Tres tests de migración.
- **`setpostgame`** en el `switch` de dev, listado en `devhelp` junto con `tickthursday` (que también
  faltaba).
- **Persistencia de la run**: los 7 campos nuevos están en `GameState` y sobreviven
  `serializeState`/`deserializeState`, así que cerrar la pestaña y volver funciona.
- Sin `NaN`: los campos pasan por `normalizeInteger`/`normalizeFloat` en `validateGameValues`.

### Sobre los dos puntos que marcó Dev

- **(a)** `roguelikeEventIndex = ROGUE_EVENTS` en runs cerradas es correcto y está documentado; el
  evento causal de la derrota va en el mensaje (`{evento}`), y el harness E2E lo verifica así. Ok.
- **(b)** El encabezado por evento y la línea `Reserva | Puntos` están compuestos con `TODO(design)`
  donde §3.2 no fija copy. Correcto: no hay copy inventado que parezca definitivo.

### Menores

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `game-engine.ts` (`enterRoguelikeMode`, rama activa) | Si el jugador recarga a mitad de run, `rogue` responde "ya hay una partida en curso" y **no muestra el evento actual**: puede seguir con `risk`/`safe` sin saber qué está resolviendo. | Re-emitir `describeRogueEvent(state)` cuando la run ya está activa (o al cargar), para que §3.1 ("se puede continuar") sea usable de verdad. |
| `game-engine.spec.ts` | Los tests "migra un save v2 del jueves al shape **v4**" y "v3 ... al shape **v4**" quedaron con el nombre viejo; ahora el shape es v5. | Renombrarlos a v5. |
| `game-engine.ts` (`ROGUE_MESSAGES.defeat`) | Dice "la Reserva llegó a 0" aunque la Reserva puede quedar negativa (ej. −10). Es copy literal de §3.2, así que es correcto según el doc. | Nada, salvo que Design quiera matizarlo. |

---

## #41 — `docs(design): cerrar TODO(design) de #36 y #39`

**Veredicto: APROBADO** (`648bf0e`, base `21b2cb1`) — sin hallazgos. Un solo archivo
(`aspec/design/postgame-y-roguelike.md`), cero código, CI verde (`Tests` y `Build` SUCCESS,
`Deploy` SKIPPED).

Verifiqué cada cierre contra el código ya mergeado:

| Cambio | Verificación |
|---|---|
| §2.4 `onStart`/`onEnd` de los 5 eventos (TODO de #36) | Los 10 strings coinciden **carácter por carácter** con `THURSDAY_EVENTS` en `content.ts` de `develop`: Reunión, Mail, Café Agotado, Hora Feliz y Home Office. No hace falta tocar código. |
| §3.2 presentación del evento roguelike (TODO de #39) | El bloque `🎮 Evento {i}/5 — {nombre}` + intro entre comillas + `Arriesgar (risk)` + `Cubrirte (safe)` + `Reserva / Puntos` coincide con `describeRogueEvent`, `describeRogueRisk` y `describeRogueOutcome` de #39, incluido "sin cambios" cuando el delta es 0. |
| §4.2 `endFriday` sin café producido | La decisión explícita coincide con la implementación ("Nivel {n} conservado.") y justifica no agregar `fridayCoffeeProduced`. |
| §2.5 y §2.6 | Clamp de FO **en cada suma** con la salvedad del saldo alto (matchea `addFavorOficina`); `5.460` con 5/4/3 (1.410 + 3.750 + 300), caso conservador 10 maldiciones 3/4/3 = **1.170 + 3.750 = 4.920**, y "5.466 no es alcanzable porque 1.416 no es múltiplo de 30". Recalculados los dos escenarios: cierran. |
| §9.2 `SAVE_VERSION` | `5 → 6` es correcto: #36 llevó la versión a 4 y #39 a 5, así que la próxima migración (2.3) arranca desde 5. |

Sin números viejos sueltos (no quedan `5.466`, `12 × 118`, `1.180` ni `4.930` como valores) y sin
contradicciones con §1–§9. Listo para mergear antes de la 2.4.

---

## #40 — `chore(ci): e2e bloqueante en CI, coverage destrackeado y exclude explícito`

**Veredicto: APROBADO** (`3ac592b`, base `21b2cb1`) — sin hallazgos de código; una observación de
proceso. Alcance correcto: workflow, `angular.json` y borrado de `coverage/`, cero código de juego.

Verificado:

| Cambio | Verificación |
|---|---|
| `Run E2E harness` en el job `test` | El step corre `npm run test:e2e` después de los tests de Angular y antes del build, así que bloquea igual que el resto. En el run `46711634493` figura en `success`, y localmente da **22/22**. |
| `git rm -r --cached coverage` | Los 7 archivos salieron del índice y `coverage/` ya estaba en `.gitignore`. Corrí `npm run coverage` en el worktree: el reporte se genera y `git status --porcelain` queda con **0 líneas**. |
| `exclude` explícito en `angular.json` | Ahora excluye `src/app/game-engine/commands.spec.ts` y `game-engine.spec.ts` por nombre, no el directorio entero: cierra el menor que marqué en #34 y deja de depender de dónde viva cada spec. |

CI del PR verde (`Tests` + `Build` SUCCESS, `Deploy` SKIPPED en PR) y el job sigue sin permisos de
Pages.

### Observación (no bloquea)

Con el harness bloqueante, cualquier PR que cambie comportamiento visible del motor va a poner CI en
rojo aunque el código esté bien, porque el `e2e/**` es de QA. En 2.3 (combate con vida del jugador) el
`sim` de QA probablemente necesite ajustes —hoy pelea sin vida y re-entra al boss—, así que conviene
que Dev y QA coordinen el update del harness en la misma rama o que Lead lo pida como parte de la
rebanada. No es un defecto de este PR; es el costo de tener la compuerta.

---

## #42 — `feat(combat): rebanada 2.3 (combate, offline, spawns/guion y G-P1-1)`

**Veredicto: APROBADO** (`58260f3`, base `8cd2cae`) — 4 menores.

Verifiqué corriendo todo en ese SHA: **motor 132/132**, **Angular 55/55**, **E2E 22/22**, build OK
y CI del PR verde (`Tests` y `Build` SUCCESS, `Deploy` SKIPPED). Alcance correcto: Dev en
`game-engine/**` + servicio, y el commit de QA solo en `e2e/**` (dos aserciones y el BOM).

### Contra §9.1, §9.2, §5.1, §5.2 y G-P1-1

- **Combate (G-P1-9)**: vida `100 + 5×(car+fuer)`, daño `max(14, floor(0,6×…))` a jefe y
  `max(10, floor(0,4×…))` a monstruo, contrataque `6+3×acto` / `2+2×acto` con el **acto de la
  mazmorra** (no el global). El golpe que mata retorna antes del contrataque. La tabla de los 6
  jefes está en un test con los números de §9.1 (12/12/12/14/17/28 golpes y 151/268/385/466/514/352
  de vida) y el caso Damián 0 stats (15 golpes en 2 intentos, jefe en 32, café intacto).
- **Derrota**: expulsa, restaura vida y la notificación usa `displayName`; el daño del jefe y
  `dungeonMonsterHealth` sobreviven (tests de derrota por monstruo y por jefe).
- **Offline (G-P1-14)**: `applyOfflineProgress` con `now` inyectado, `lastSeen` null en partida
  nueva y en saves migrados, umbral 60 s, tope 8 h con sufijo "(tope 8 h)", CPS base × bonus
  permanente, reloj y puntos del Jueves intactos. Tests exactos: 2 h → 86.400, 10 h → 345.600,
  30 s → nada, `lastSeen` null → nada.
- **Spawns (G-P1-10)**: 3.600 / 8.100 / 17.100 / 27.100 / 47.100 / 47.500, con el diálogo de cada
  acto en el umbral de spawn y el epílogo del acto 6 (`requiresBosses: 6`) más el renombre de
  8.500 y de la Niebla en 90.000.
- **G-P1-1**: `explore` resuelve clave interna, `displayName` y alias con o sin tildes; `dungeons`
  lista `displayName` + comando + estado (⚔️/🔒/✅) sin claves internas; `boss`, el aviso del tick,
  `enterDungeon` y `devinfo` usan `displayName` y comando copiable.
- **Migración v2..v5 → v6**: `playerHealth` al máximo si falta y `lastSeen = null` (nunca 0), con
  tests de los cuatro shapes.
- **Menor de #39 resuelto**: `rogue` con run activa re-emite `describeRogueEvent`.
- Motor puro: `applyOfflineProgress` recibe `now`, sin DOM/Angular; los valores pasan por
  `normalizeInteger`/`normalizeFloat` y no hay `NaN` en los tests.

### Menores

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `game-engine.ts` (`deserializeState`) | §9.1 dice que la vida arranca al máximo "al cargar", pero un save v6 conserva el HP parcial (solo se resetea si el campo falta). En la práctica cargar siempre deja al jugador fuera de la mazmorra, así que re-entrar lo cura; solo se ve raro en `status`. | Resetear a máximo en `deserializeState` o quitar "al cargar" de §9.1. |
| `game-engine.service.ts` | §9.2 pide guardar `lastSeen` también en `beforeunload` y no hay handler: cerrar la pestaña deja el último `lastSeen` del autosave (máx. 15 s de sobre-acreditación). | Agregar el handler o aceptarlo explícitamente en el doc. |
| `content.ts` (DIALOGUES, 47.500) | "Lucía Ha Sido Neutralizada" y "Boss del Acto 6: Lucía Final" comparten umbral: el anuncio gana como último índice y el de la neutralización **nunca se muestra**. | Moverlo después de derrotar a Lucía o eliminarlo (decisión de Design). |
| `game-engine.spec.ts` | Los tests de migración siguen diciendo "al shape v4"/"al shape v5" cuando ya es v6 (tres nombres). | Renombrarlos a v6. |

---

## #43 — `feat(cli): rebanada 2.4 (alias ES, créditos, onboarding y P2)`

**Veredicto: APROBADO** (`00e76d3`, base `a2e004a`) — sin hallazgos.

Verifiqué corriendo todo en ese SHA: **motor 156/156**, **Angular 61/61**, **E2E 22/22**, build OK y
CI del PR verde (`Tests` y `Build` SUCCESS, `Deploy` SKIPPED). Alcance correcto: 12 archivos en
`angular-app/src/app/**`, cero cambios en `e2e/**`, workflows, `angular.json` ni `README.md`, y
**cero `TODO(`** en el código.

### Re-review: los cuatro puntos están resueltos

- **`thursday`**: agregado a `COMMAND_ALIASES` y con dos tests nuevos que lo cubren: un barrido por
  todos los `CANONICAL_COMMANDS`, alias y variantes de `list` que falla si alguno cae en
  "No conozco", y otro que verifica que `thursday` y `jueves` devuelven lo mismo. Es exactamente el
  test que faltaba para que esto no vuelva a pasar.
- **Banner de `load`**: ahora el servicio lo arma después de `loadState()`. Test nuevo en
  `game-engine.service.spec.ts`: save con café 777 y Acto 2, estado actual en 1 → el banner dice
  "Café: 777" y "Acto 2: Crisis".
- **Voseo**: la transición al post-game dice `Escribí "rogue"`.
- **`history`**: descarta la propia entrada del comando en curso antes de listar.

### Importante (de la pasada anterior, ya resuelto)

| Archivo:línea | Qué pasaba | Estado |
|---|---|---|
| `game-engine/commands.ts` | `thursday` caía en el default porque el refactor quitó el `case` y no lo agregó a `COMMAND_ALIASES`. | Resuelto y cubierto por el barrido de alias. |

### Menores (resueltos en esta pasada)

Los tres menores de la primera pasada también quedaron cerrados: banner de `load` generado después
de cargar (con test), voseo en la transición al post-game y `history` sin autolistarse.

### Lo que verifiqué y está bien

- **Alias ES/EN**: probé `ayuda`, `estado`, `trabajar`, `comprar maquina`,
  `lista mejoras`, `mazmorras`, `explorar sala de reuniones`, `bendicion`, `arriesgar`, `limpiar`,
  `historial`, `creditos`, `reparar`, `jefe`, `ir norte`, `salir`, `mapa`: todos resuelven.
  `maquina` agregado a `UPGRADE_ALIASES`.
- **`help` bilingüe**: bloque y textos de §9.3 literales, `help <comando>` con alias, `list` sin
  argumento devuelve su ayuda.
- **Autocompletado**: derivado de `COMMAND_NAMES`/`HELP_COMMAND_NAMES` (sin TODOs), con argumentos
  para `explore`/`buy`/`list`/`help` y alias.
- **Créditos (G-P1-15)**: 7 líneas literales de §4.3, bloqueo con el texto de §4.3 y logro
  `Leyenda Cafetera` ya presente.
- **Onboarding (G-P1-17)**: apertura de 4 líneas de §4.6, objetivo con 3.600 y bienvenida corta al
  cargar partida existente sin repetir la intro (`narrateLoadedGame`).
- **P2**: `donate` +25 % 90 s con retorno y advertencia, `mail` 50 + CPS×30, `list upgrades` con
  café/punto y ★, `status` con `/N` derivado y jefe pendiente, cooldown de pelea con segundos,
  `reset` con un solo mensaje, `devhelp`/`unlockall` reales (Lucía pendiente), `explore` sin
  argumento lista mazmorras, catálogo §4.5 aplicado, `clear`/`history` en el motor.
- **Los cuatro menores de #42**: `deserializeState` restaura `playerHealth` al máximo, `beforeunload`
  con attach/detach, `"Lucía Ha Sido Neutralizada"` gana como último índice recién con 6 jefes, y
  los tests de migración dicen v6.
- Las tres notas de Dev se cumplen: `save` con el texto nuevo, `list upgrades` sin columna de acto y
  `unlockall` dejando a Lucía pendiente.

---

## #45 — `docs: README, POSTGAME.md y voseo de §9.3`

**Veredicto: APROBADO** (`0c25783`, base `develop`) — 3 menores. Solo documentación y CI verde
(`Tests` y `Build` SUCCESS, `Deploy` SKIPPED).

### Verificación contra el juego real

- **Conteos**: motor 156, Angular 61, E2E 22 y total 239 coinciden con lo que medí en #43; el build
  de ~241 kB también.
- **Comandos**: la tabla ES/EN coincide con `COMMAND_ALIASES` de #43 (incluye `thursday`, `limpiar`,
  `historial`, `lista`/`listar`, `mejoras`/`logros`).
- **Actos, spawns y combate**: tabla de actos 0–4.000 … 47.500–100.000, spawns 3.600 / 8.100 /
  17.100 / 27.100 / 47.100 / 47.500, fórmulas de vida y daño, contrataques por acto y expulsión sin
  pérdida: todo coincide con §9.1 y el código.
- **Economía, offline, Jueves y roguelike**: `work` +20 + carisma/2, `mail` 50 + CPS×30, `donate`
  +25 % 90 s, offline 8 h con CPS base + bonus y pausa del jueves, umbrales 1.000–4.200, FO 200 con
  30/20 y cooldown 5 min, reserva 80 y +2 %/+4 % con tope +40 %: coincide con §2, §3 y §9.
- **Persistencia**: autosave 15 s, `save`/`load`/`reset confirm`, `SAVE_VERSION` con migraciones ✓.
- **POSTGAME.md**: el rename aparece como tal (0/0) y `POSTGAME-PROPOSAL.md` quedó sin el NUL (0 bytes
  NUL contra 1 en `develop`).
- **§9.3**: voseo en los textos de `help <comando>` y alias `historia` para `story` con su línea en
  el bloque de `help`.

### Menores

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `aspec/design/postgame-y-roguelike.md:894` | El checklist P2 del propio documento sigue con "Renombrar/encodear `POST POSTGAME.md`…" como pendiente, aunque este PR lo hace. | Marcarlo hecho en el mismo PR. |
| `README.md` (créditos) | Dice que `creditos` "imprime los créditos y el logro Leyenda Cafetera"; el logro se otorga al derrotar al 6.º jefe, no al imprimir créditos. | Aclarar que el logro se desbloquea con el 6.º jefe. |
| `README.md` y §9.3 | Documentan `historia` y el voseo nuevo de `help <comando>`, que todavía no están en el código; dependen del PR micro de Dev. | Mergear ambos juntos o advertir el orden. |

Nota: `CONTRACT.md:243` sigue describiendo el ítem P2 con el estado viejo ("`POSTGAME.md` no existe…");
eso lo cierra Lead en el update de contrato, no este PR.

---

## #46 — `test(e2e): signoff final de la iteración 2`

**Veredicto: APROBADO** (`a8ca915`, base `f688a11`) — 1 menor. Alcance correcto: solo `e2e/**` y
`aspec/changes/production-ready/qa.md`, cero código de producción; CI verde (`Tests` y `Build`
SUCCESS, `Deploy` SKIPPED).

### Verificación propia

```
npx.cmd vitest run --config e2e/vitest.config.ts   → 25/25
cd angular-app && npm run build                    → OK
node e2e/browser-smoke.mjs --full                  → verdict APROBADO, 15/15 checks, 0 fallas
```

El artefacto commiteado también es coherente: `baseCommit f688a11`, veredicto APROBADO, 15 checks y
`fullFlow` con 27 pasos y `missing: []`.

### Los 3 tests nuevos son significativos

- **Alias ES**: ejercita `ayuda`, `trabajar` (+20 exacto), `comprar maquina`, `estado`, `mazmorras`,
  `explorar`, `pelear`, `historial`, `guardar`, `cargar`, `limpiar` y `creditos` contra el motor real.
- **Offline**: CPS 10 con `lastSeen` de 2 h → 72.000; de 20 h → tope de 8 h; de 30 s → nada y sin
  mensaje. Cubre las tres reglas de §9.2 con números exactos.
- **Derrota en combate**: con vida 1, el golpe del jefe expulsa, limpia `currentBoss`, restaura la
  vida al máximo, deja daño acumulado en `state.bosses` y no marca al jefe como derrotado.
- Además, `achievementKeys` en el reporte agrega la evidencia de `Leyenda Cafetera` tras los 6 jefes.

El `--full` del smoke es un buen gate: 27 pasos por la UI real (combate, 6 jefes, Jueves, roguelike,
créditos, logro, save/load, historial, reset) más el chequeo de `NaN`/`Infinity` en log y HUD.

### Menor

| Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|
| `e2e/browser-smoke.mjs` (`--full`) | Los marcadores se buscan sobre el **log acumulado** de toda la sesión, así que un paso puede pasar con texto de un paso anterior (por ejemplo `derrotado`, `Reserva` o `Victoria` aparecen varias veces). | Comparar contra las líneas nuevas de cada paso (delta del log) en vez del log completo. No bloquea: hoy los 27 pasos se ejecutan y su texto se produce. |

---

## #48 — `fix(cli): voseo en help y alias historia para story`

**Veredicto: CAMBIOS PEDIDOS** (`d539c67`, base `b3be557`) — 1 importante.

Verifiqué corriendo todo: **motor 157/157**, **Angular 61/61**, **E2E 25/25**, build OK y CI del PR
verde (`Tests` y `Build` SUCCESS, `Deploy` SKIPPED). El alias `historia` está bien resuelto
(`COMMAND_ALIASES`, `HELP_LINES`, `HELP_ENTRIES`, autocompletado y tests `historia` ≡ `story`,
`ayuda historia` ≡ `ayuda story`, `complete('his')` con los tres), y el placeholder de la terminal
quedó en "escribí un comando (help)".

### Importante: tres textos no son los de §9.3

El PR existe para que Design firme el DoD de textos, y §9.3 (mergeada en #45) los fija literales.
Tres quedaron parafraseados o con un error de concordancia:

| Archivo | En el PR | En §9.3 (texto cerrado) |
|---|---|---|
| `commands.ts` — `HELP_ENTRIES` `comprar` | `... "lista mejoras" **mostrá** el catálogo.` | `... "lista mejoras" **muestra** el catálogo.` (acá el sujeto es "lista mejoras": "mostrá" es un error de concordancia) |
| `commands.ts` — `HELP_ENTRIES` `historia` | `**Mostrá los capítulos desbloqueados de la historia (o un capítulo N).**` | `**Listá o releé los diálogos desbloqueados: "historia" o "historia N".**` |
| `commands.ts` — `HELP_LINES` | `**historia / story [N]              - Guion y capítulos**` | `**historia (story) [N]             - Diálogos desbloqueados**` |

Hay que corregir los tres strings en `commands.ts` y actualizar las dos aserciones de
`commands.spec.ts` que hoy codifican la variante del PR (el test del bloque `HELP_LINES` y el de
`ayuda comprar`), más la de `ayuda story` si se toca el texto de `historia`.
