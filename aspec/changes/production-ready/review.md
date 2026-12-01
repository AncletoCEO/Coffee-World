# Revisión de código — iteración 1 · PRs #19, #20, #21, #24, #25 y #26

- Fecha: 2026-12-01
- Revisor: Review-Coffee
- Base: `develop` (b58795d, con #20, #21, #23, #27 y #28 mergeados)
- Alcance: #19 `chore/deploy-reliable`, #20 `chore/auto-version`, #21 `chore/test-env`,
  #24 `test/e2e-protocol`, #25 `feat/terminal-ux`, #26 `fix/engine-p0`
- Contrato de referencia: `CONTRACT.md` §2 (propiedad), §3 (Pages), §5.1 (pipeline), §5.2–5.4
  (alcance de juego), §6 (DoD), `aspec/design/postgame-y-roguelike.md`

## Veredictos

| PR | Rama | Estado | Veredicto |
|---|---|---|---|
| #19 | `chore/deploy-reliable` | abierto, re-revisado en 8ec85d1 | **APROBADO** — 1 menor |
| #21 | `chore/test-env` | mergeado (50e7dc6) | **APROBADO** — 4 menores |
| #20 | `chore/auto-version` | mergeado (818ff48) | **APROBADO** — 3 menores |
| #26 | `fix/engine-p0` | abierto (6ab2dd5) | **APROBADO** — 4 menores / 1 consulta |
| #25 | `feat/terminal-ux` | abierto (edbbd39) | **APROBADO** — 4 menores |
| #24 | `test/e2e-protocol` | abierto (ef5693d) | **CAMBIOS PEDIDOS** — 3 importantes, 6 menores |

Ningún PR tiene hallazgos bloqueantes. Los "menores" son mejoras concretas que no justifican
frenar el merge; en #26 y #25 pido que queden anotados para la iteración 2 si no se tocan ahora.

Orden de merge recomendado (el de Lead): **#19 → #21 → #20** (los dos últimos ya están en
`develop`) **→ #26 → #25 → #24**. #24 va último: sus rojos son la evidencia de G-P0-1/G-P0-3 y su
copy/números están fijados al `develop` de hoy, así que se actualiza después de que entren motor y
terminal (ver I-1 de #24).

#19 fue re-revisado después de rebasar: los tres hallazgos de la primera pasada ya están resueltos
(`concurrency` pasó al job `deploy`, `.nvmrc` como fuente de versión y el smoke valida el CSS).

No mergeé nada. Rama de esta revisión: `review/iteracion-1-pipeline`.

---

## #19 — `ci(pages): deploys serializados, checks en PR y smoke test real`

**Veredicto: APROBADO** (re-revisado en `8ec85d1`, rebasado sobre `develop` con #20 y #21)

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

**Veredicto: APROBADO** (6ab2dd5)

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

**Veredicto: APROBADO** (edbbd39)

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

**Veredicto: CAMBIOS PEDIDOS**

### Hallazgos

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| **importante** | `e2e/browser-smoke.mjs:379-383` | El check de `dvh/svh` **no puede pasar nunca**: `hostHeightStyle` es `host.height`, o sea el valor computado (`"844px"`), no el declarado. `getComputedStyle` resuelve siempre a px, así que `/dvh|svh/` jamás matchea. Hoy falla por el bug real (G-P1-18), pero después del fix de Dev sigue fallando y el smoke queda RECHAZADO para siempre. **Verificado en vivo contra el build de #25**: con `100dvh` ya en el CSS, el check sigue en rojo (12/13 checks OK, este no). | Leer la regla real: recorrer `document.styleSheets`/`cssRules` y buscar `dvh`/`svh` en las reglas que apliquen a `app-terminal`, o comparar la altura de un elemento sonda con `height:100dvh` contra `window.innerHeight` con y sin barra simulada. |
| **importante** | `e2e/full-run.spec.ts:89, 101-103` y `e2e/sim.ts:392, 400` | Las aserciones del roguelike y de créditos dependen de copy que la spec de diseño **ya reemplazó**: `'Run #'` → `🎮 PARTIDA ROGUELIKE #{n}`, `'Run completada'` → `🚪 Te retiraste…`, `'Gracias por jugar'` → créditos de 7 líneas. Cuando Dev implemente G-P0-1/G-P0-3, el harness va a dar rojo por texto y no por gameplay. | Asertar sobre estado (`state.roguelikeEventIndex`, `state.roguelikeWins`, `state.postGameCompleted`, `state.creditsUnlocked`) y no sobre copy; para los mensajes, exportar las constantes desde `content.ts` o matchear el ícono/estructura. Ver también `'El Buen Finde ha terminado'` (`sim.ts:380`), que cambia a `Se terminó el Buen Finde`. |
| **importante** | `e2e/full-run.spec.ts:120-148` y `e2e/sim.ts:206-213` | El bloque llamado "Persistencia" no prueba persistencia: `save`/`load` solo devuelven flags que el servicio aplica (`applyResult`), y el sim las ignora; no hay `serializeState`/`deserializeState` ni storage. Las dos únicas aserciones son sobre el golpe al boss. Una regresión de save/load no lo pone rojo. | Usar `serializeState` + `deserializeState` (motor puro) o cablear `SaveLoadService` con el `Storage` en memoria de #21. Y asertar el bug: `reloadedHealth === healthAfterHit` debe ser rojo hasta que G-P1-7 se arregle. |
| menor | `aspec/changes/qa-e2e-iteration-1/qa.md` | El change acordado para la iteración es `production-ready`; este archivo vive en otra carpeta. | Moverlo a `aspec/changes/production-ready/qa.md`. |
| menor | `aspec/changes/qa-e2e-iteration-1/qa.md:34` y QA-50 | Afirma `65/65 en Node 26` sin condición; con la base de la rama (sin `test-setup.ts`, que entró en #21) el resultado medido en Node 26.13.0 es **13/65**. | Al rebasar sobre `develop` (ya con #21) el número pasa a ser cierto; aclarar igual la condición. |
| menor | `e2e/transcript.spec.ts` | Las 5 specs no tienen ninguna aserción: si un paso deja de responder, la transcripción queda más corta y el test sigue verde. | `expect(messages.length).toBeGreaterThan(0)` por paso, o snapshot de la transcripción. |
| menor | `e2e/sim.ts:198` | `Date.now = () => this.now` se aplica global y nunca se restaura (el `afterAll` de `full-run.spec.ts:57-59` está vacío). Con aislamiento por archivo no explota, pero queda frágil. | Guardar el `Date.now` original y restaurarlo en `afterAll`. |
| menor | `e2e/artifacts/browser-smoke.json` | Guarda rutas absolutas (`C:\repos\CW-qa\…`) y `generatedAt`: cada corrida ensucia el diff. Además las dos capturas suman ~330 KB binarios. | Sanear las rutas en el JSON y decidir si las PNG van al repo o a `.gitignore`. |
| menor | `e2e/browser-smoke.mjs:61-73` | El smoke solo encuentra Edge/Chrome en rutas de Windows, así que no puede correr en CI (`ubuntu-latest`). | Dejarlo explícito como limitación en `qa.md`/README, o tomar el binario de `EDGE_PATH`/`CHROME_PATH` y fallar con mensaje claro (ya hace esto último). |

### Lo que está bien

- **Usa el motor real, sin mocks de reglas**: importa `createInitialState`, `produceCoffee`,
  `tickThursday`, `endFriday`, `getLatestDialogueIndex`, etc. y despacha con `runCommand`, igual que
  `game-engine.service.ts`. `devMode: false`: no se ayuda con comandos de dev.
- **Determinismo verificado**: corrí el harness dos veces y las únicas diferencias fueron los
  tiempos de vitest; las tablas de bosses y jueves salieron idénticas. La única aleatoriedad del
  motor pasa por `random` inyectado (`tickThursday`/`triggerThursdayEvent`) y no hay `new Date()` ni
  `getDay()` en el motor, así que no depende de TZ ni de la máquina.
- **Los dos rojos son exactamente los P0 documentados**, con números que cierran: la tabla de
  jueves muestra `#1 2850/1000`, `#2 3865/2000`, `#3 4064/4000`, `#4…#10 ~1.0k–1.3k/8000 → nivel 3`.
- **Un fallo real hace fallar el test**: cada bloque tiene su `it` y asertá estado, así que el
  diagnóstico se emite completo aunque falle uno (y el failure message trae la serie de jueves).
- **El smoke falla de verdad**: `process.exit(1)` salvo `veredicto === 'APROBADO'`, y el JSON
  commiteado muestra `RECHAZADO` con los dos checks en rojo.
- **Sin código de producción**: solo `e2e/**` y `aspec/**`. No toca `angular-app/src`, `content.ts` ni workflows.
- **No contamina CI**: el `vitest.config.js` de la raíz incluye solo `game-engine/*.spec.ts`, así que
  los rojos esperados de #24 no rompen `npm test`.
- Honestidad sobre el límite: el teclado virtual no se puede emular con CDP y lo dice (`keyboardNote`).

### Verificación ejecutada

```
# sin tocar el worktree de QA: worktree detached en C:\repos\CW-qa-review + junction a node_modules
npx.cmd vitest run --config e2e/vitest.config.ts
  Test Files 1 failed | 1 passed (2)   Tests 2 failed | 13 passed (15)   Duration 9.46s
  FAIL ... > alcanza el post-game (nivel 5 de Buen Finde) jugando normal
  FAIL ... > desbloquea el roguelike y completa una run con recursos y cierre

# dos corridas del mismo spec, diff de salida
  únicas diferencias: "Start at" y "Duration"  → harness determinista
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
