# CONTRACT — Coffee World (producción en GitHub Pages)

Versión: 1.0 (Cierre de Iteración 2 — checklist 100% cerrado en `develop`, listo para release a `main`)
Última actualización: 2026-12-01
Coordinación: **Lead-Coffee**
Repositorio: `C:\repos\Coffee-World` — https://github.com/AncletoCEO/Coffee-World
Sitio: https://ancletoceo.github.io/Coffee-World/

Estado de este documento: arquitectura, propiedad de archivos, requisitos de Pages, spec de diseño
(§§1–9 en `aspec/design/postgame-y-roguelike.md`) y DoD cerrados. Checklist de alcance (§5) 100% cerrado
en `develop` (`157` tests de motor + `61` Angular + `25` E2E = **243 tests**, browser smoke `--full` 15/15).

---

## 0. Reglas del proyecto

- Alcance exclusivo: `C:\repos\Coffee-World`. Nadie del equipo toca otro repositorio ni otro bot.
- Equipo autorizado: Dev-Coffee, Design-Coffee, Review-Coffee, QA-Coffee, DevOps-Coffee.
- La rama publicada es `main`. `develop` es integración. Nadie pushea directo a `main`:
  todo entra por PR desde una rama de trabajo.
- Un archivo tiene **un solo dueño por iteración** (ver §2). Si dos roles necesitan el mismo
  archivo, se serializa: primero escribe el dueño, después el otro revisa y propone.
- No se reescribe el motor ni se migra de framework. Se completa, se corrige y se pule lo existente.
- Todo cambio de comportamiento requiere test (Vitest en raíz o Angular) y pasa por las 4 compuertas.

---

## 1. Arquitectura actual (verificada)

```
C:\repos\Coffee-World
├── README.md                     # doc de producto (desactualizada, ver P1-01)
├── package.json                  # scripts raíz: test, coverage, test:angular
├── vitest.config.js              # tests del motor puro (sin Angular)
├── angular-app/                  # UI canónica (Angular 21, standalone, signals)
│   ├── angular.json              # build: @angular/build:application, output dist/angular-app
│   ├── public/                   # assets estáticos (favicon, etc.)
│   └── src/
│       ├── styles.css
│       └── app/
│           ├── game-engine/      # MOTOR PURO (sin DOM)
│           │   ├── content.ts            # datos: actos, upgrades, bosses, dungeons, diálogos, eventos, logros, constantes
│           │   ├── game-engine.ts        # GameState + reglas puras (progresión, combate, jueves, roguelike, serialización)
│           │   ├── commands.ts           # parser y despacho de comandos CLI (+ dev commands)
│           │   ├── game-engine.service.ts# servicio Angular: loop 1s, persistencia, narración
│           │   ├── *.spec.ts             # tests del motor (47)
│           ├── terminal/         # componente terminal (scrollback + prompt + HUD)
│           ├── game-state.service.ts     # signal del estado
│           ├── save-load.service.ts      # localStorage
│           └── app.*                     # bootstrap
├── .github/workflows/
│   ├── deploy-pages.yml          # test (raíz + Angular) + build + deploy a Pages
│   └── auto-version.yml          # bump 2.1.<commit_count> y push a main
├── archive/vanilla/              # implementación histórica, NO se mantiene
├── aspec/specs/                  # specs por dominio (cli-interface, deployment, game-progression, persistence, roguelike-mode, thursday-mode)
├── aspec/changes/                # changes del flujo aspec
└── docs/plans/                   # planes históricos
```

### Flujo de ejecución

1. `main.ts` bootstrapea `App` → `TerminalComponent`.
2. `TerminalComponent.ngAfterViewInit()` llama `GameEngineService.start()` → `setInterval(1000)`.
3. Cada tick: `produceCoffee()` → `tickThursday()` si aplica → `checkAchievements()` →
   `checkThursdayUnlock()` → narración (actos, bosses, diálogos) → autosave cada 15 ticks.
4. El usuario escribe un comando → `GameEngineService.execute()` → `runCommand(state, line, ctx)`
   en `commands.ts` → `ActionResult { messages, save?, load? }` → se agrega al log (signal).
5. Al ganar un boss se desbloquea el siguiente acto; al terminar la historia se desbloquea
   Feliz Jueves; al completarlo, el modo roguelike.

### Contrato del motor (no romper)

- `game-engine.ts` debe seguir siendo **puro**: sin `document`, `window`, `localStorage` ni Angular.
- `commands.ts` no muta el DOM: solo muta `GameState` y devuelve `ActionResult`.
- Toda mutación numérica pasa por `validateGameValues()` / normalizadores (`normalizeInteger`,
  `normalizeFloat`) para evitar `NaN`/`Infinity`.
- `content.ts` es la única fuente de datos de juego (textos incluidos).
- Persistencia: `serializeState`/`deserializeState` con `SAVE_VERSION`; si cambia el shape del
  estado hay que versionar y migrar saves viejos.
- Comandos nuevos: se agregan al `switch` de `runCommand`, al `help` y a un test.

---

## 2. Propiedad de archivos (para evitar conflictos)

| Rol | Puede escribir | No debe tocar |
|---|---|---|
| **Lead-Coffee** | `CONTRACT.md`, `docs/plans/**`, `aspec/**` (coordinación) | código de producción, workflows |
| **Dev-Coffee** | `angular-app/src/app/game-engine/*.ts` (salvo `content.ts` de copy), `terminal/**`, `*.service.ts`, `app.*`, `styles.css`, specs de esos archivos | `.github/workflows/**`, `angular.json`, copy de `content.ts` sin aprobación de Design |
| **Design-Coffee** | textos y balance en `content.ts`, copy de `terminal.component.html`, `README.md` (contenido de producto) | lógica del motor, workflows, `angular.json` |
| **Review-Coffee** | nada en `src/`; escribe revisiones en `aspec/changes/<change>/review.md` | código de producción |
| **QA-Coffee** | `e2e/**` y `aspec/changes/<change>/qa.md` | código de producción |
| **DevOps-Coffee** | `.github/workflows/**`, `angular.json`, `angular-app/src/index.html`, `package.json` (scripts/engines), `scripts/**`, config de deploy | lógica de juego, textos |

### Reglas de trabajo

- Ramas: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `content/<slug>`; base `develop`.
- Worktrees aislados por worker de Dev-Coffee; máximo 2–3 workers en paralelo.
- Un worker = una rama = un PR chico. PRs grandes se rechazan en Review.
- `main` solo recibe merges de release desde `develop` cuando las 4 compuertas aprobaron.
- Si un cambio necesita tocar archivos de dos dueños, el coordinador parte la tarea en dos PRs.

---

## 3. Requisitos de GitHub Pages (producción)

### Build

- Comando canónico: `cd angular-app && npm ci && npm run build -- --base-href ./`
- Salida publicada: `angular-app/dist/angular-app/browser` (debe existir `index.html`).
- `base href` relativo (`./`) y **todas** las rutas de assets relativas: el sitio vive en el
  subpath `/Coffee-World/`, nunca en la raíz del dominio.
- Sin dependencias de red externas críticas (fonts/CDN) que puedan dar 404.
- Presupuesto: initial bundle < 2 MB (warning) / 5 MB (error). Hoy ~211 KB.

### Pipeline

- Fuente de verdad del deploy: **GitHub Actions** (`deploy-pages.yml`), no el builder legacy.
- `Pages → Build and deployment → Source` debe ser **GitHub Actions**. (Ver P0-02.)
- El job `test` corre **antes** del build y bloquea el deploy si falla: tests del motor (raíz) y
  tests de Angular.
- El artifact subido es exactamente `angular-app/dist/angular-app/browser`.
- Un deploy se considera bueno solo si: `test` verde, `deploy` verde y la URL pública devuelve
  200 con el `main-*.js` del último commit.
- Sin bucles de workflow: `auto-version.yml` no debe re-disparar el deploy innecesariamente ni
  pelearse con `deploy-pages.yml`.

### Verificación post-deploy (obligatoria)

```powershell
# 1. HTML servido y base href
curl.exe -s https://ancletoceo.github.io/Coffee-World/ | Select-String "base href"
# 2. El bundle del último build responde 200 (tomar el hash de dist/angular-app/browser/index.html)
curl.exe -s -o NUL -w "%{http_code}" https://ancletoceo.github.io/Coffee-World/main-<HASH>.js
# 3. Assets
curl.exe -s -o NUL -w "%{http_code}" https://ancletoceo.github.io/Coffee-World/favicon.ico
```

---

## 4. Comandos canónicos (local)

```powershell
# Motor + E2E (rápidos, sin Angular)
cd C:\repos\Coffee-World
npm.cmd ci
npm.cmd test            # 157 tests del motor
npm.cmd run test:e2e    # 25 tests E2E headless
npm.cmd run coverage

# Angular (UI/servicios + build de producción con baseHref "./")
cd C:\repos\Coffee-World\angular-app
npm.cmd ci
npm.cmd test -- --watch=false   # 61 tests Angular
npm.cmd run build

# Servir el build de producción como en Pages
npx.cmd http-server dist/angular-app/browser -p 8080
# abrir http://localhost:8080/ y jugar el loop completo
```

> Nota Windows: usar `npm.cmd`/`npx.cmd` (la execution policy de PowerShell bloquea `npm.ps1`).

---

## 5. Checklist de alcance

> Fuente: relevamiento propio + diagnóstico de Design-Coffee (Fase 1). Los ítems de juego son
> verificables en el código actual y cada uno tiene criterio de aceptación.

### 5.1 Producción / pipeline

> Corregido con la auditoría de DevOps-Coffee: el sitio **sí** se publica desde el artifact de Actions
> (la raíz del repo no está expuesta: `/README.md` da 404). El riesgo no es "legacy vs Actions" sino
> que el último deployment real falló por timeout de CDN y el run figuraba verde.

| ID | Ítem | Dueño | Estado |
|---|---|---|---|
| P0-01 | Tests de Angular rojos solo en local (Node 26: `localStorage` global existe pero es `undefined` y jsdom no lo pisa). CI en Node 20 da 65/65. Fijar Node (`.nvmrc`/`engines`) y endurecer los specs. | DevOps + Dev | **Cerrado** (#21: Node 24, setupFiles con Storage, 65/65 en Node 26) |
| P0-02 | **Deploys que se pisan**: sin `concurrency` en `deploy-pages.yml`, dos push seguidos cancelan deployments y el último murió en `purging_cdn` tras 11 min. El workflow salió success igual. | DevOps | **Cerrado** (#19: `concurrency` en el job deploy). Falta el primer deploy real desde `main` para confirmarlo en producción |
| P0-03 | CI solo en `push` a `main`: los PRs se mergean sin tests. Agregar `pull_request` (main y develop). | DevOps | **Cerrado** (#19: `pull_request` a main y develop) |
| P0-04 | `auto-version.yml`: el guard `[skip-version]` es decorativo (el commit que genera no lo incluye); hoy no loopea solo por `GITHUB_TOKEN`. Además pisa el campo `"version"` del script y deja el lock desincronizado. | DevOps | **Cerrado** (#20: guard de actor, `[skip-version] [skip ci]`, `npm version` + `update-version.js`, locks) |
| P0-05 | No hay verificación end-to-end del juego real; QA necesita un protocolo reproducible de partida completa. | QA | **Cerrado** (#24 + #33 + #38 + #40 + #46: harness de 25 tests bloqueante en CI, smoke `--full` 15/15 con 27 pasos reales y protocolo manual) |
| P0-06 | `baseHref` depende del flag `--base-href ./`: `angular.json` no lo declara y `src/index.html` tiene `<base href="/">`. Un build sin el flag rompe el subpath. | DevOps | **Cerrado** (#19: `baseHref: "./"` en production + `index.html`) |
| P1-03 | Deploy sin reintento manual (`workflow_dispatch`) ni smoke test post-deploy que consulte `pages/builds/latest`. | DevOps | **Cerrado** (#19: dispatch + smoke real con bundle y styles) |
| P1-04 | `README.md` desactualizado (dice 47/60 tests; actualizar con números y scripts reales). Se reescribe al final. | Design | **Cerrado** (#45: `README.md` de producción con comandos ES/EN, sistemas reales y scripts canónicos) |
| P1-05 | Node 20 deprecado en los runners (Angular 21 pide 20.19+/22.12+/24); actions en majors viejos; cache npm no incluye `angular-app/package-lock.json`; instalación duplicada entre jobs. | DevOps | **Cerrado** (#19: Node 24, actions v7/v6/v5, cache con ambos lockfiles, build único) |
| P1-06 | Vitest duplicado: raíz (1.6) y Angular (4) corren los mismos specs del motor. Repartir un solo dueño por spec + script `test:e2e`. | DevOps | **Cerrado** (#34 + #40: raíz corre 157 tests de motor, Angular excluye explícitamente los 2 specs del motor y corre 61 de UI/servicios, `test:e2e` corre 25 en CI, `coverage/` destrackeado) |
| P1-07 | `angular-app/src/test-setup.ts` queda fuera de `tsconfig.spec.json`: warning en cada test y no se type-checkea. | DevOps | **Cerrado** (#34: `src/test-setup.ts` incluido en `tsconfig.spec.json`, `tsc --noEmit` limpio) |

### 5.2 Juego — P0 (bloqueantes de producto)

| ID | Ítem | Criterio de aceptación | Dueño | Estado |
|---|---|---|---|---|
| G-P0-1 | **Post-game inalcanzable.** Al fallar un jueves los puntos se multiplican por 0,3 y los umbrales son exponenciales (1k/2k/4k/8k/16k): el ciclo 3 cierra ~3.753 < 4.000 y converge; niveles 4 y 5 imposibles, así que `postGameCompleted` nunca se activa y `rogue` siempre rechaza. | Un jugador puede alcanzar el nivel 5 y `postGameCompleted` jugando normal. Test que simule N eventos y demuestre los 5 niveles alcanzables. | Dev + Design | **Cerrado** (#36 + #38: umbrales 1k–4,2k, +250/h, maldiciones al expirar, retención 30%, 5 niveles alcanzables verificados en motor y E2E) |
| G-P0-2 | **Un jueves dura 15 h reales** (reloj 1 s = 1 s desde las 09:00 a las 24:00), sin avance offline. | Un jueves completo se juega en 30–45 min reales (reloj acelerado o catch-up), con test del ritmo. | Dev + Design | **Cerrado** (#26 + #36: 30 s de juego por tick, 1.800 ticks = 30 min; pausa real en Finde) |
| G-P0-3 | **Roguelike es un stub:** `risk`/`safe` sin costo ni eventos, sin derrota/victoria, y entrar/salir repetido regala bonus permanente hasta ×2. | Run con N eventos, recursos, derrota posible y recompensa solo al cerrar; el bonus no se paga por entrar y abandonar. Test del loop. | Dev + Design | **Cerrado** (#39: 5 eventos fijos, Reserva 80, derrota a ≤0, victoria con +2%/+4% cap +40%, anti-farm y cooldown 10 min) |
| G-P0-4 | **El guion no se muestra:** `DIALOGUES[].message` no se usa en ningún lado; solo se imprime título y narrador. | El mensaje completo se imprime al cruzar el umbral y existe `story`/`story N` para releerlo. Test. | Dev | **Cerrado** (#26 + #48: mensaje completo en el tick + `historia`/`story [N]` en `help` y autocompletado) |

### 5.3 Juego — P1 (importante)

| ID | Ítem | Criterio | Dueño | Estado |
|---|---|---|---|---|
| G-P1-1 | Los avisos de boss dan la clave interna (`salaReuniones`) que `explore` rechaza. | Mostrar `displayName` + comando copiable y aceptar también la clave interna. | Dev | **Cerrado** (#42: `explore` normalizado con clave interna, `displayName` y tildes; avisos con comando copiable) |
| G-P1-2 | Sin historial ni autocompletado en la terminal. | ↑/↓ historial, Tab completa comandos/upgrades/dungeons, `help <comando>`. | Dev | **Cerrado** (#25 + #43: historial con draft, Tab cíclico derivado de `commands.ts`, `help <comando>`) |
| G-P1-3 | El scrollback no sigue los mensajes automáticos del tick. | Autoscroll solo si el jugador estaba abajo. | Dev | **Cerrado** (#25: `isPinned` con umbral de 8 px) |
| G-P1-4 | El HUD muestra CPS base, no el efectivo (Finde ×3, maldiciones, bonus). | Mostrar `calculateEffectiveCPS` y multiplicador activo. | Dev | **Cerrado** (#25) |
| G-P1-5 | Juego en español con comandos solo en inglés. | Alias ES (`ayuda`, `comprar`, `trabajar`, `mazmorras`, `explorar`, `pelear`, `salir`…) y `help` bilingüe (§9.3). | Dev + Design | **Cerrado** (#43 + #48: tabla completa ES/EN sin tildes, `help` bilingüe literal en voseo + `historia`) |
| G-P1-6 | Feedback falso: `fixnan` no valida, `load` sin partida dice "cargado", `exit`/`map` fuera de mazmorra mienten. | Cada comando reporta el resultado real, con test. | Dev | **Cerrado** (#26 + #43: `hasSave` inyectado, banner de `load` tras cargar y mensajes reales) |
| G-P1-7 | La vida del boss no persiste (recargar/salir lo cura a full). | Persistir daño acumulado del boss activo o avisar el reinicio. | Dev | **Cerrado** (#26: vida en `state.bosses`, migración v3–v6) |
| G-P1-8 | `currentMonster` queda pegado al tile: se ataca a distancia y volver lo revive. | Limpiar al salir del tile (o exigir adyacencia) y no resetear vida. | Dev | **Cerrado** (#26: `dungeonMonsterHealth` por tile) |
| G-P1-9 | Combate sin riesgo: sin vida de jugador; peor caso Damián = 200 `fight` (~6,7 min). | Damián con 0 stats ≤ 15 golpes, actos 2–5 en 12–17 y jefe final Lucía ≤ 28 golpes con stats del acto; derrota expulsa sin perder progreso y conserva daño de jefe/monstruos (§9.1). | Dev + Design | **Cerrado** (#35 + #42: vida `100+5(car+fuer)`, contrataques por acto, tabla de los 6 jefes validada) |
| G-P1-10 | El acto salta antes que el café y el diálogo "Acto 1 completado" sale después de cerrarlo. | Boss atado al fin del acto anterior o diálogos reubicados; el acto no se adelanta. | Dev | **Cerrado** (#42 + #43: spawns 3.600–47.500, diálogos reubicados y `requiresBosses: 6` para Lucía) |
| G-P1-11 | `jueves` no informa hora, puntos, umbral, eventos ni Finde restante. | Panel completo del jueves. | Dev | **Cerrado** (#26 + #36: `getThursdayReport` con panel, FO, eventos y Finde) |
| G-P1-12 | Maldiciones se apilan (CPS 0,15× por media hora) y pagan al empezar. | Un evento activo por tipo, duración ≤ 5 min, puntos al terminar. | Dev + Design | **Cerrado** (#36: máx 1 por nombre, ≤240 s y puntos al expirar) |
| G-P1-13 | Bendición y café de emergencia cuestan la moneda que destraba el Finde (estrictamente dominadas). | Moneda separada o beneficio que compense. | Dev | **Cerrado** (#36: Favor de Oficina separado con tope 200, bendición única 30 FO, emergencia 20 FO / 300 s) |
| G-P1-14 | Sin progreso offline. | `lastSeen` + catch-up acotado a 8 h al cargar (umbral 60 s, CPS base + bonus permanente, reloj del Jueves pausado, §9.2). | Dev | **Cerrado** (#42 + #43: `applyOfflineProgress` puro con `now` + `beforeunload`) |
| G-P1-15 | Créditos de una línea, sin logro ni transición al post-game. | Créditos reales (5–8 líneas), logro y transición explícita. | Design + Dev | **Cerrado** (#43: créditos de 7 líneas, logro `"Leyenda Cafetera"` y transición explícita en voseo) |
| G-P1-16 | Logros contaminados (se guarda "Derrotaste a X" como clave) y solo hasta el boss 3. | Logros con clave e icono, hasta boss 6 + Jueves + roguelike. | Dev | **Cerrado** (#26 + #46: logros como claves con migración y `"Leyenda Cafetera"` verificado en E2E) |
| G-P1-17 | El onboarding no dice cómo arrancar (0 CPS, 0 café; `work` no se explica). | Primera línea accionable y "Empezar acá" en `help`. | Design | **Cerrado** (#43 + #48: onboarding accionable, placeholder en voseo y `"Empezar acá"` en `help`) |
| G-P1-18 | En mobile el teclado tapa el prompt (100vh, input 14 px → zoom iOS). | `100dvh`, 16 px, `scrollIntoView`, prueba iOS/Android. | Dev | **Cerrado** (#25 + #46: `100dvh`, 16 px y smoke 390×844 validado por QA) |

### 5.4 Juego — P2 (pulido)

- `donate` cuesta 100 y da +10% por 60 s: pérdida neta con CPS bajo, sin advertencia → mostrar retorno estimado. — **Cerrado (#43: +25% por 90 s con retorno y advertencia)**
- `mail` (50 / 120 s) queda obsoleto a los 2 minutos → escalar con CPS o acortar cooldown. — **Cerrado (#43: `50 + CPS×30`)**
- `upgrade1` domina la tabla (`upgrade4` 100/carisma vs 10) → revisar curva y mostrar beneficio por café. — **Cerrado (#43: café/punto y ★ en `list upgrades`)**
- `list upgrades` imprime clave interna y efectos pegados, sin estado de bloqueo → nombre visible + ✓/bloqueado. — **Cerrado (#43)**
- `status` hardcodea `/6` y no muestra total ni boss pendiente → derivar de `state.bosses.length`. — **Cerrado (#43)**
- Cooldown de pelea no dice segundos restantes (a diferencia de `work`/`mail`). — **Cerrado (#43)**
- `reset confirm` imprime el mensaje dos veces. — **Cerrado (#43)**
- `devhelp` no lista `tickthursday`; `unlockall` es no-op; falta `setpostgame` para probar el roguelike. — **Cerrado (#39 + #43)**
- `help` ofrece `fixnan` roto, no tiene `help <comando>`, `list` sin ayuda propia. — **Cerrado (#43 + #48)**
- `explore` sin argumento y `dungeons` ocultan el camino (mostrar todas con candado y acto requerido). — **Cerrado (#43)**
- Diálogo "Sonrisa Inquebrantable" (8.500) corresponde al boss del acto 4 (17.500) → renombrar o reordenar. — **Cerrado (#42)**
- Faltan tildes en alias visibles ("cafeteria oscura", "casa damian"); unificar en `displayName` aceptando ambos. — **Cerrado (#42 + #43)**
- Spanglish/tuteo: "No hay enemigos. Explora dungeons." → voseo consistente en todo el juego. — **Cerrado (#43 + #48)**
- Al cargar partida existente se repite "Bienvenido..." y el objetivo inicial. — **Cerrado (#43)**
- Log sin tope y `*ngFor` sin `trackBy` → cap ~1.000 líneas. — **Cerrado (#25)**
- `aria-live` sobre todo el log y `outline:none` sin foco visible → por línea nueva + `:focus-visible`. — **Cerrado (#25)**
- Todo verde con glow: errores y éxitos iguales → colores por severidad. — **Cerrado (#25)**
- Números sin abreviar (1.000.000.000 ocupa media pantalla) → formato `1,2 M`. — **Cerrado (#25)**
- Sin `clear` ni `history`. — **Cerrado (#25 + #43: movidos al motor con alias `limpiar`/`historial`)**
- `POSTGAME.md` no existe (es `POST POSTGAME.md`) y `POSTGAME-PROPOSAL.md` está en Latin-1 → renombrar y reencodear. — **Cerrado (#45: `POSTGAME.md` renombrado y `POSTGAME-PROPOSAL.md` UTF-8 sin NUL)**

### 5.5 Textos que faltan escribir (Design)

> **Especificación cerrada:** `aspec/design/postgame-y-roguelike.md` (decisiones, valores, textos y
> checklist de implementación). `docs/` está en `.gitignore`, por eso el documento vive en `aspec/`.

Decisiones cerradas (v1):
- Reloj del jueves: **30 s de juego por tick** (09:00→24:00 = 30 min reales), pausa en el Finde.
- Umbrales Finde: **1.000 / 1.800 / 2.600 / 3.400 / 4.200**; un nivel por jueves; al ganar puntos a 0;
  al fallar retención 30%.
- Puntos: **+250 por hora de juego** (3.750 base), maldiciones +120/+90/+150 **al expirar**,
  mejora +30 (tope 10). Esperado 5.510 por jueves → margen +31,2% sobre el nivel 5.
- Maldiciones: 1 activa por tipo, duración máx. 240 s, puntos al terminar.
- **Favor de Oficina (FO)**: moneda aparte, **tope 200 aplicado después de los bonus de cierre**
  (un jueves normal cierra en 160, sin clamp). Bendición 30 FO con **máximo 1 activa**; emergencia
  20 FO con **cooldown de 300 s**; la emergencia no suma a `totalCoffee`.
- La puntuación del jueves son 5.466 exactos con 12 maldiciones (5.510 = esperanza con 12,375).
  **No hay puntaje por derrotar jefes** (`derrotar_boss` fuera de `THURSDAY_POINTS`).
- Roguelike: run de 5 eventos, Reserva 80, derrota a 0, victoria al cerrar; **+2% CPS por victoria**
  (+4% con score ≥ 70), cap +40%; solo `roguelikeWins` paga; cooldown de reingreso 10 min.
- Bosses en 3.600 / 8.100 / 17.100 / 27.100 / 47.100 / 47.500; diálogos y nombres reubicados.
- Textos: intro del Jueves, panel, Finde/fallo/reset, bendición/emergencia, créditos (7 líneas) +
  logro "Leyenda Cafetera", victoria/derrota de boss, 19 errores unificados, onboarding y help.
- Cambios de copy rompen aserciones viejas en `commands.spec.ts` (37, 49, 72, 79, 90, 117, 121–122):
  Dev las actualiza junto con el código.

> Este checklist se actualiza en cada iteración. Un ítem solo pasa a `Cerrado` con evidencia:
> commit/PR, test que lo cubre y validación del rol correspondiente.

---

## 6. Definition of Done (DoD)

El proyecto se considera terminado solo cuando **las cuatro compuertas aprueban explícitamente**:

1. **Review-Coffee — código**
   - PR revisado: sin bugs obvios, sin código muerto/duplicado, sin `any` innecesario,
     motor puro intacto, tests presentes y significativos, sin desvíos de este contrato.
2. **QA-Coffee — juego completo**
   - Build de producción servido en local; partida de principio a fin sin errores de consola:
     primer comando → compras → bosses 1..N → Feliz Jueves → roguelike → créditos.
   - `save`/`load`/`reset confirm` funcionan; sin crashes; sin `NaN`.
   - Reporte con pasos, resultado esperado vs. obtenido y evidencia.
3. **Design-Coffee — mecánicas y textos**
   - Mecánicas implementadas coherentes con el diseño; textos en pantalla claros, en español,
     sin placeholders ni inconsistencias; onboarding del primer comando comprensible.
4. **DevOps-Coffee — build y Pages**
   - `npm ci` + tests + build de producción limpios desde cero.
   - Workflow único y verde; Source = GitHub Actions; URL pública 200 con el bundle del commit.
   - Rutas/asset bajo `/Coffee-World/` verificadas en el sitio publicado.

Además, como cierre:

- `CONTRACT.md` actualizado (checklist 100% cerrado).
- `README.md` refleja cómo correr, testear y deployar.
- Tag/release de versión con el deploy verde en `main`.

---

## 7. Bitácora de iteraciones

| Fecha | Iteración | Resultado |
|---|---|---|
| 2026-12-01 | Fase 1 — relevamiento | Repo inspeccionado; baseline: 47 tests de motor verdes, build de producción OK (211 KB), 13 tests Angular rojos en local, Pages en modo legacy. Handoffs de diagnóstico enviados a Design-Coffee y DevOps-Coffee. |
| 2026-12-01 | Iteración 1 — diseño y pipeline | Diagnóstico de Design integrado (§5.2–5.5). Auditoría de DevOps integrada (§5.1): deploys que se pisan por falta de `concurrency`, `baseHref` dependiente del flag, guard de auto-version decorativo. Delegado: Dev (motor P0 + terminal UX), Design (balance y textos), DevOps (deploy confiable + entorno de tests), QA (protocolo E2E y harness). |
| 2026-12-01 | Iteración 1 — merge parcial | Mergeados #22 y #23 (CONTRACT y spec), #21 (entorno de tests: 65/65 en Node 26) y #20 (auto-version). Review aprobó #20 y #21; #19 con cambios pedidos (concurrency a nivel workflow puede descartar un deploy en cola). QA entregó harness E2E (#24): 6 bosses alcanzables, post-game inalcanzable y roguelike stub confirmados; desktop aprobado, mobile rechazado. Dev entregó #26 (motor) y #25 (terminal), rebaseando sobre develop. |
| 2026-12-01 | Iteración 1 — integrada | Mergeados #19 (deploy serializado, PR trigger, smoke real, `baseHref`), #26 (reloj 30 min, guion visible, panel, persistencia de boss/monstruo, logros) y #25 (historial, Tab, autoscroll, CPS efectivo, mobile). Review aprobó los seis PRs; #24 (harness) sigue con cambios pedidos. Evidencia: motor 78/78, Angular 97/97 y 100/100, build 216 kB, smoke del sitio 200/200/200. Iteración 2 arranca con 4 rebanadas seriales (Jueves, roguelike, guion/spawns, textos CLI). |
| 2026-12-01 | Iteración 1 — cerrada | #24 mergeado (1cf1a4d): harness E2E de 22 tests (20 verdes, solo G-P0-1 y G-P0-3 rojos) y smoke de navegador 13/13. Baseline final en `develop`: motor 78/78, Angular 132/132 (78 del motor duplicados por P1-06), build 216 kB. Iteración 1 completa con las cuatro compuertas; la iteración 2 trabaja sobre la rebanada 2.1 del Jueves. |
| 2026-12-01 | Iteración 2 — base integrada | Mergeados #33 (deuda E2E de QA), #34 (DevOps: P1-06 un solo dueño por spec 78+54=132 + `test:e2e`, P1-07 `test-setup.ts` en `tsconfig.spec.json`) y #35 (Design: addendum §9 combate/offline/alias ES/P2). Todos aprobados por Review-Coffee. PR #36 (rebanada 2.1: Jueves + FO) en revisión. |
| 2026-12-01 | Iteración 2 — completa y validada | Mergeados #36 (Jueves + FO), #38 (E2E Jueves), #39 (Roguelike real G-P0-3), #40 (`test:e2e` bloqueante en CI + `coverage/` destrackeado + exclude explícito), #41 (cierre `TODO(design)`), #42 (combate + offline + spawns + G-P1-1), #43 (alias ES + créditos + onboarding + P2 + `clear`/`history`), #44/#47 (bitácora de Review), #45 (`README.md` + `POSTGAME.md` + §9.3 voseo), #46 (signoff final de QA: E2E 25/25, smoke `--full` 15/15) y #48 (copy pass final voseo + `historia`). Suite final en `develop`: **157 motor + 61 Angular + 25 E2E = 243 tests**, build 241,72 kB. Listo para release PR `develop` → `main`. |
