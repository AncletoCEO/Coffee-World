# QA — Iteración 1: protocolo E2E, harness headless y smoke de navegador

- **Change:** `production-ready` (slug definido por Lead)
- **Rama:** `test/e2e-protocol` (base `origin/develop` @ `b58795d`, rebasada 2026-12-01)
- **Fecha:** 2026-12-01
- **Autor:** QA-Coffee
- **Alcance escrito:** `e2e/**` y este archivo. Cero cambios en producción.
- **Entorno:** Windows, Node 26.13.0, npm 11.20.0. Build de producción: 211,12 kB.
- **Entregables:**
  - `e2e/README.md` — protocolo manual paso a paso (comando / esperado / observado).
  - `e2e/full-run.spec.ts` + `e2e/sim.ts` — partida completa con reloj simulado y azar sembrado.
  - `e2e/transcript.spec.ts` — transcripción literal de los pasos del protocolo.
  - `e2e/browser-smoke.mjs` - smoke real en Edge headless vía CDP (sin Playwright); capturas opt-in con `--screenshots`.
  - `e2e/artifacts/browser-smoke.json` - último resultado del smoke, con rutas relativas.

---

## 1. Cómo se ejecutó (reproducible)

```powershell
cd C:\repos\CW-qa
npm.cmd ci
npx.cmd vitest run --config e2e/vitest.config.ts e2e/full-run.spec.ts   # 14 tests: 10 ✅ / 4 ❌
npx.cmd vitest run --config e2e/vitest.config.ts e2e/transcript.spec.ts # 5 ✅
cd angular-app; npm.cmd run build -- --base-href ./
cd ..; node e2e/browser-smoke.mjs                                     # 13 checks, 11 ✅ / 2 ❌
```

Baseline de tests que **no** son de QA (verificación de contexto):

| Suite | Comando | Resultado |
|---|---|---|
| Motor (raíz) | `npm.cmd test` | **47/47 ✅** (5,6 s) |
| Angular | `cd angular-app; npm.cmd test -- --watch=false` | **65/65 ✅** (8,4 s en Node 26) |
| Build producción | `npm.cmd run build -- --base-href ./` | ✅ 211,12 kB, `index.html` con `<base href="./">` |

El harness corre en ~7 s, no requiere navegador y no mockea reglas: importa
`createInitialState`, `produceCoffee`, `tickThursday`, `serializeState`,
`fightBoss`, etc. de `game-engine.ts`, y despacha con `runCommand` de
`commands.ts`. Solo reemplaza `Date.now` (reloj) y `Math.random` (semilla
`mulberry32(20261201)`), igual que el loop de `game-engine.service.ts`.

---

## 2. Resumen ejecutivo

| Bloque | Veredicto | Motivo |
|---|---|---|
| Primer arranque / onboarding | **PARCIAL** | Arranca y responde; no explica `work` ni tiene "Empezar acá". |
| Actos 1–6 | **APROBADO** | Los 6 bosses alcanzables y derrotables con el build que arma un jugador. |
| Persistencia (`save`/`load`/`reset`) | **RECHAZADO en develop** | La vida del boss no persiste y `load` miente sin partida. Con `fix/engine-p0` los 5 tests de persistencia pasan (verificado). |
| Feliz Jueves / Buen Finde | **RECHAZADO (P0)** | Nivel 5 inalcanzable: se estanca en nivel 3. Un jueves = 15 h reales. |
| Roguelike | **RECHAZADO (P0)** | No se puede entrar sin post-game; forzado, es un stub con farmeo de bonus. |
| Créditos / post-game | **RECHAZADO** | Créditos de una línea, sin transición; post-game inalcanzable. |
| Navegador desktop | **APROBADO** | Sin errores de consola, sin 404, prompt y HUD funcionan. |
| Navegador mobile 390×844 | **RECHAZADO en develop** | `100vh` y `font-size:14px` (G-P1-18). Con `feat/terminal-ux` el smoke da 13/13. |
| Pipeline (contexto) | **RECHAZADO** | `deploy-pages.yml` sigue sin `pull_request` ni `concurrency`. |

**Resultado del harness:** `15 de 19` tests E2E verdes en develop. Los 4 rojos
son G-P0-1, G-P0-3, G-P1-7 y G-P1-6. Los dos últimos son los que Review pidió
asertar y **ya están verdes en `fix/engine-p0`** (corrí el mismo harness sobre esa
rama: los 5 tests de persistencia pasan). Cuando esa rama se mergee, quedan
exactamente los 2 rojos esperados: G-P0-1 y G-P0-3. El veredicto no depende de un
test aislado: cada bloque tiene su propio `it`, así que el diagnóstico numérico
se emite completo aunque falle uno.

### 2.1 Verificación contra las ramas de Dev (preview del merge)

| Rama | Qué se corrió | Resultado |
|---|---|---|
| `fix/engine-p0` (`6ab2dd5`) | `full-run.spec.ts -t Persistencia` | **5/5 ✅** (G-P1-6 y G-P1-7 pasan) |
| `fix/engine-p0` | `full-run.spec.ts` completo | 12 ✅ / 2 ❌: siguen G-P0-1 (150/1000 en los 10 jueves) y G-P0-3 |
| `feat/terminal-ux` (`edbbd39`) | `browser-smoke.mjs` sobre su build | **13/13 ✅** (`font-size:16px`, `height:100dvh`) |

Conclusión: el harness no se acopla a copy ni a implementaciones; cuando las
ramas de Dev se mergeen, los checks correspondientes pasan solos.

---

## 3. Matriz de casos

Leyenda: ✅ cumple · ❌ falla · ⚠️ cumple con observación.

### 3.1 Primer arranque

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-01 | Bienvenida y objetivo | cargar la página | Bienvenida + objetivo + prompt enfocado | `Bienvenido a Ancleto's Coffee World.` + `🥅 Objetivo: producí café…` | ✅ |
| QA-02 | `help` | `help` | Comandos agrupados, con arranque claro | 13 líneas; no dice cómo arrancar | ⚠️ |
| QA-03 | `status` inicial | `status` | Todo en 0, acto 1, `0/6` | `Café: 0 | CPS: 0 | Total: 0` · `0/6` | ✅ |
| QA-04 | Primer `work` | `work` | +20 café | `Trabajaste duro. Ganaste 20 café.` | ✅ |
| QA-05 | Cooldown de `work` | `work` de nuevo | Rechazo con segundos | `Espera 5 segundos antes de trabajar de nuevo.` | ✅ |
| QA-06 | Primera compra | `buy machine` | +1 CPS +1 carisma | `Compraste Máquina Verde. CPS: 1.`; HUD `CPS: 1` | ✅ |
| QA-07 | Compra sin café | `buy charlas` | Error claro | `No tienes suficiente café (necesitas 100).` | ✅ |
| QA-08 | `list upgrades` | `list upgrades` | Nombre visible + estado | Clave interna y sin bloqueo | ⚠️ |

### 3.2 Actos 1–6

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-09 | Boss 1 | `explore sala reuniones` + `go north` + `fight`×25 | Damián 200→0, acto 2 | ✅ 50 s simulados, 25 golpes, carisma 17 | ✅ |
| QA-10 | Boss 2 | `explore cafeteria oscura` + `n/e/n/e` + `fight`×18 | Arganaraz 400→0, acto 3 | ✅ 36 s, 18 golpes, carisma 42 | ✅ |
| QA-11 | Boss 3 | `explore casa damian` + `n/e/e/e` + `fight`×16 | Minion 600→0, acto 4 | ✅ 32 s, 16 golpes, carisma 57 | ✅ |
| QA-12 | Boss 4 | `explore bodega secreta` + `n/e/e/e` + `fight`×18 | Sonrisa 1.000→0, acto 5 | ✅ 36 s, 18 golpes, carisma 79 | ✅ |
| QA-13 | Boss 5 | `explore posada perros` + `n/e` + `fight`×21 | Niebla 1.500→0, acto 6 | ✅ 42 s, 21 golpes, carisma 92 | ✅ |
| QA-14 | Boss 6 | `explore oficina central` + `n/n/e` + `fight`×33 | Lucía 3.000→0, historia completa | ✅ 66 s, 33 golpes, carisma 106 | ✅ |
| QA-15 | Bloqueo de compra por acto | `totalCoffee >= fin de acto` sin boss derrotado | Bloquea y pide derrotar al boss | ✅ `Acto N bloqueado: derrota a X…` (permite upgrades de combate) | ✅ |
| QA-16 | Aviso de boss | tick con boss disponible | Nombre visible + comando copiable | `⚔️ ¡Damián Rebelde espera en salaReuniones!` (clave interna) | ❌ |
| QA-17 | Mapa y movimiento | `explore` + `go` | Mapa con `@`, `M`, `B`, `E` | ✅, con leyenda | ✅ |
| QA-18 | Dungeon cerrada | `explore oficina central` en acto 1 | Rechazo por acto | ✅ `Mazmorra no disponible: derrota al boss del acto anterior.` | ✅ |
| QA-19 | Monstruo opcional | pisar `M` | Encuentro + `fight` | ✅ `¡Encuentras a Actitud Tóxica! (Vida: 100)` | ✅ |
| QA-20 | Vida de boss al salir/recargar | pegar 1 golpe y `exit`/F5 | Conserva daño o avisa | Vuelve a 200/200 sin aviso | ❌ |

### 3.3 Persistencia

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-21 | `save` + roundtrip | `serializeState` → `deserializeState` | Conserva café, total, upgrades y `SAVE_VERSION` | ✅ | ✅ |
| QA-22 | `load` con partida | guardar + `load` | Restaura y pide cargar | ✅ `result.load = true` | ✅ |
| QA-23 | `load` sin partida | `load` en partida nueva | Avisa que no hay save, no pide cargar | `result.load = true` (falso éxito) | ❌ |
| QA-24 | Recarga a mitad de boss | boss 200→199 + save/load + re-entrar | Persiste el daño | 200 (se curó) | ❌ |
| QA-25 | `reset` sin confirmar | `reset` | Pide confirmación | `⚠️ Esto borra toda la partida…` | ✅ |
| QA-26 | `reset confirm` | `reset confirm` | Resetea una sola vez | Comando + servicio = mensaje duplicado | ⚠️ |
| QA-26b | Migración de save | payload con `SAVE_VERSION - 1` y sin campos nuevos | Migra a `SAVE_VERSION` y defaultea los campos | ✅ 5000 café, Finde 750/nivel 2, `roguelikeWins 0` | ✅ |

> QA-23 y QA-24 son los que Review pidió probar de verdad. En develop fallan;
> con `fix/engine-p0` los 5 tests de persistencia pasan (ver §2.1).

### 3.4 Feliz Jueves / Buen Finde

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-27 | Desbloqueo | 6 bosses + `totalCoffee ≥ 100.000` | Aviso de modo | ✅ `🎉 ¡FELIZ JUEVES MODE DESBLOQUEADO!` | ✅ |
| QA-28 | Activación e info | `jueves` | Hora, puntos, umbral, eventos, Finde restante | Solo `⏰ … Son las 9:00 AM` | ❌ |
| QA-29 | Eventos | ticks cada 300 s | Mensaje + efecto acotado | ✅ 59–85 eventos/jueves; los curse se apilan | ⚠️ |
| QA-30 | Cierre y Finde (ciclos 1–3) | 54.000 ticks | Niveles 1, 2, 3 | ✅ 2.850/1.000 · 3.865/2.000 · 4.064/4.000 | ✅ |
| QA-31 | Ciclos 4–10 | 54.000 ticks | Nivel 4 (8.000) y 5 (16.000) | ❌ 1.294/8.000; al fallar queda ×0,3 → 1.198… se estanca | ❌ |
| QA-32 | Cierre del Finde | 2 h simuladas | Vuelve al jueves | ✅ `⏰ El Buen Finde ha terminado…` | ✅ |
| QA-33 | Bonus del Finde | comprar/observar CPS | ×3 | ✅ `getCpsMultiplier` aplica ×3 | ✅ |

### 3.5 Roguelike

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-34 | Entrada sin post-game | `rogue` | Rechazo claro | ✅ `❌ Debes completar el post-game…` | ✅ |
| QA-35 | Entrada con post-game | forzar `postGameCompleted` + `rogue` | Run con recursos y objetivo | `🎮 Run #1 iniciada. Bonus CPS x1.10.` (paga al entrar) | ❌ |
| QA-36 | `risk` / `safe` | 5 eventos | Riesgo/recompensa, derrota posible | `risk`: −25 % café y +55 puntos; `safe`: +20 café; sin derrota | ❌ |
| QA-37 | `endrun` | `endrun` | Recompensa solo al completar | Entrega bonus igual; no hay condición de victoria | ❌ |
| QA-38 | Farmeo de bonus | `rogue`→`endrun` repetido | Sin acumulación | `persistentBonuses.cps = 1 + 0,1·runs` hasta ×2 (10 entradas) | ❌ |

### 3.6 Créditos y estado final

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-39 | Créditos bloqueados | `credits` al inicio | Rechazo con motivo | `Los créditos se desbloquean al completar la historia.` | ✅ |
| QA-40 | Créditos completos | 6 bosses + 100.000 + `credits` | 5–8 líneas + logro + transición | Una línea: `🏆 Ancleto's Coffee World — …` | ❌ |
| QA-41 | Estado final sano | 10 jueves + run | Sin NaN/Infinity | `coffee 285.387.196 · cps 601 · 6/6 · acto 6 · 29 logros · 0 campos no finitos` | ✅ |

### 3.7 Navegador (build de producción, subpath `/Coffee-World/`)

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-42 | Build servido como Pages | `http-server` lógico bajo subpath | 200 y assets relativos | ✅ `<base href="./">`; `main-*.js` 200 | ✅ |
| QA-43 | Carga sin errores | abrir página | Sin excepciones ni 404 | ✅ 0 errores, 0 excepciones, 0 HTTP ≥ 400 | ✅ |
| QA-44 | Prompt responde | teclado real: `help`, `status`, `work` | Log con respuestas | ✅ `=== COMANDOS ===`, `Café: 0`, `Ganaste 20 café` | ✅ |
| QA-45 | HUD se actualiza | `work` | `Café` sube | ✅ `Café: 0 → 20` | ✅ |
| QA-46 | 390×844: prompt visible | emulación mobile | Prompt dentro del viewport | ✅ `promptBottom 832 ≤ 844` | ✅ |
| QA-47 | 390×844: sin zoom iOS | `font-size` del input | ≥ 16 px | ❌ 14 px | ❌ |
| QA-48 | 390×844: teclado | alto del host | `dvh/svh` | ❌ `100vh` | ❌ |

### 3.8 Pipeline (contexto, dueño DevOps)

| ID | Caso | Cómo | Esperado | Obtenido | Estado |
|---|---|---|---|---|---|
| QA-49 | Tests de motor | `npm.cmd test` | 47 ✅ | ✅ 47/47 | ✅ |
| QA-50 | Tests Angular | `npm.cmd test -- --watch=false` | 65 ✅ | ✅ 65/65 (Node 26) | ✅ |
| QA-51 | Build de producción | `npm.cmd run build -- --base-href ./` | < 2 MB y `base href` relativo | ✅ 211,12 kB | ✅ |
| QA-52 | CI en PR | leer `deploy-pages.yml` | `pull_request` a main/develop | ❌ solo `push` a `main` | ❌ |
| QA-53 | Deploys serializados | leer `deploy-pages.yml` | `concurrency` | ❌ no existe | ❌ |

---

## 4. Bugs encontrados

### B-01 — Post-game inalcanzable: el Buen Finde se estanca en nivel 3
- **Severidad:** P0 (bloqueante de producto, G-P0-1)
- **Dueño:** Dev-Coffee + Design-Coffee
- **Pasos:** jugar la partida completa (harness) y dejar correr 10 jueves.
- **Esperado:** llegar a `fridayLevel 5` y `postGameCompleted = true` jugando normal.
- **Obtenido:** ciclos `2.850/1.000` ✅ · `3.865/2.000` ✅ · `4.064/4.000` ✅ ·
  `1.294/8.000` ❌ · y del 5 al 10 siempre ~1.000–1.300 contra 8.000. Nivel máximo: 3.
- **Causa:** al fallar el jueves se retiene el 30 % (`THURSDAY_POINT_RETENTION_RATIO = 0.3`,
  `content.ts:340`) y el umbral es exponencial (`BASE_FRIDAY_POINTS * 2^level`,
  `game-engine.ts:589-591`, `content.ts:342-343`). La serie converge por debajo de 8.000.
- **Evidencia:** `e2e/full-run.spec.ts` → test “alcanza el post-game…”; tabla `=== JUEVES ===`.
- **Criterio de cierre:** test que simule N jueves y demuestre los 5 niveles.

### B-02 — Un jueves dura 15 h reales
- **Severidad:** P0 (G-P0-2)
- **Dueño:** Dev-Coffee + Design-Coffee
- **Esperado:** 30–45 min reales (reloj acelerado o catch-up).
- **Obtenido:** 54.000 ticks de 1 s = **15 h** de `09:00` a `24:00`
  (`game-engine.service.ts:47-50`, `game-engine.ts:582-584` y `:603-626`).
- **Evidencia:** `simSeconds = 54.000` por ciclo en la tabla de jueves.

### B-03 — Roguelike: stub sin derrota y bonus farmeable
- **Severidad:** P0 (G-P0-3)
- **Dueño:** Dev-Coffee + Design-Coffee
- **Esperado:** run con N eventos, recursos, derrota posible y recompensa solo al cerrar.
- **Obtenido:** `risk` solo resta 25 % del café, `safe` regala +20 sin límite, no hay
  condición de victoria/derrota y `enterRoguelikeMode` aplica `applyPermanentBonuses`
  al **entrar** (`game-engine.ts:721-757`): entrar/salir 10 veces da ×2 CPS sin jugar.
- **Evidencia:** QA-35…QA-38; `e2e/full-run.spec.ts` → test del roguelike.

### B-04 — El guion de `content.ts` no se muestra nunca
- **Severidad:** P0 (G-P0-4)
- **Dueño:** Dev-Coffee
- **Esperado:** imprimir `DIALOGUES[].message` y ofrecer `story`/`story N`.
- **Obtenido:** el tick solo imprime `📧 Nueva historia: "<título>" (<narrador>).`
  (`game-engine.service.ts:91-96`). `message` no se referencia en ningún `.ts` de producción.
- **Evidencia:** `e2e/transcript.spec.ts` → “¿Aparece en la narración? false”.

### B-05 — La vida del boss no persiste (recargar/salir lo cura)
- **Severidad:** P1 (G-P1-7)
- **Dueño:** Dev-Coffee
- **Pasos:** pegar 1 golpe a Damián (200→199), `exit` o F5.
- **Esperado:** conservar el daño o avisar el reinicio.
- **Obtenido:** `exitDungeon` (`game-engine.ts:441-447`) y `deserializeState`
  (`:779-782`) ponen `currentBoss = null`; al volver está 200/200.
- **Evidencia:** `e2e/full-run.spec.ts` → “G-P1-7” (200 → 199 → 200).
- **Verificado:** con `fix/engine-p0` el test pasa (el daño se sincroniza en
  `state.bosses` y se restaura al pisar `B`).

### B-06 — Los avisos de boss dan la clave interna
- **Severidad:** P1 (G-P1-1)
- **Dueño:** Dev-Coffee + Design-Coffee
- **Obtenido:** `⚔️ ¡Damián Rebelde espera en salaReuniones!`, `Boss pendiente: … en salaReuniones`,
  `dungeons` lista `- salaReuniones`; `explore salaReuniones` es rechazado por
  `DUNGEON_ALIASES` (`content.ts:239-252`, `commands.ts:200-206`).
- **Esperado:** `displayName` + comando copiable, y aceptar la clave interna.
- **Evidencia:** `e2e/transcript.spec.ts` → acto 1.

### B-07 — Feedback falso en comandos de estado
- **Severidad:** P1 (G-P1-6)
- **Dueño:** Dev-Coffee
- **Obtenido:** `load` sin partida → `Juego cargado.` (`commands.ts:88`);
  `exit` fuera de dungeon → `Saliendo de la mazmorra.` (`commands.ts:92` → `game-engine.ts:441-447`);
  `map` fuera de dungeon → línea vacía (`commands.ts:93` → `renderMap` devuelve `''`);
  `fixnan` no valida (`commands.ts:108-109`): con `cps = NaN` responde “corregidos” y sigue NaN.
- **Evidencia:** `e2e/full-run.spec.ts` → “G-P1-6” (assert de `result.load`) y
  “Probes de estado conocido” (exit/map/fixnan).
- **Verificado:** con `fix/engine-p0` el test de `load` sin partida pasa
  (`CommandContext.hasSave`); `exit`/`map`/`fixnan` siguen como probes.

### B-08 — Créditos de una línea, sin logro ni transición
- **Severidad:** P1 (G-P1-15)
- **Dueño:** Design-Coffee + Dev-Coffee
- **Obtenido:** `🏆 Ancleto's Coffee World — creado por el universo de Ancleto. ¡Gracias por jugar!`
  (`commands.ts:234-239`). No hay logro ni transición al post-game.

### B-09 — Mobile: `100vh` + input de 14 px
- **Severidad:** P1 (G-P1-18)
- **Dueño:** Dev-Coffee
- **Obtenido (390×844, build de producción):** `height:100vh` en
  `terminal.component.css:3` y `font-size:14px` en el input (`:67`). El prompt entra
  en el viewport estático (`promptBottom 832`), pero con el teclado abierto el
  `100vh` no se reduce y el zoom automático de iOS (por < 16 px) tapa el prompt.
- **Evidencia:** `e2e/browser-smoke.mjs` → checks de `font-size` y `dvh`.
- **Verificado:** con `feat/terminal-ux` el smoke da 13/13 (`font-size:16px`,
  `height:100dvh` leído de las reglas CSS reales).
- **Límite:** CDP headless no puede achicar solo el visual viewport; el smoke
  verifica la causa raíz y queda la pasada manual iOS/Android.

### B-10 — Onboarding sin primer paso accionable
- **Severidad:** P1 (G-P1-17)
- **Dueño:** Design-Coffee
- **Obtenido:** la bienvenida dice “producí café, comprá mejoras…” pero no explica
  `work` ni que con 0 CPS hay que escribir `work`. `help` no tiene “Empezar acá”.

### B-11 — `jueves` no informa nada
- **Severidad:** P1 (G-P1-11)
- **Dueño:** Dev-Coffee
- **Obtenido:** `⏰ Feliz Jueves Mode activado. Son las 9:00 AM del jueves.`
  El panel parcial vive en `status` (`game-engine.ts:578-587`, `commands.ts:99-100`).
  No informa eventos activos ni Finde restante.

### B-12 — `reset confirm` imprime el mensaje duplicado
- **Severidad:** P2
- **Dueño:** Dev-Coffee
- **Obtenido:** `commands.ts:193-198` devuelve `Juego reseteado.` y
  `game-engine.service.ts:144-154` agrega `Juego reseteado. Nueva partida.`.

### B-13 — CI sin `pull_request` ni `concurrency`
- **Severidad:** P0 de pipeline (P0-02/P0-03 del contrato)
- **Dueño:** DevOps-Coffee
- **Obtenido:** `.github/workflows/deploy-pages.yml` sigue con `on: push: branches: [main]`
  y sin bloque `concurrency`; los PRs se mergean sin tests y dos push seguidos
  pueden cancelar un deployment.

### B-14 — README desactualizado
- **Severidad:** P1 (P1-04)
- **Dueño:** Design-Coffee
- **Obtenido:** sigue diciendo 47/60 tests; hoy son 47 motor + 65 Angular.

---

## 5. Observaciones de código (pendientes del checklist, no re-diagnosticadas)

Verificadas por lectura y/o spot-check; se mantienen abiertas en `CONTRACT.md`:

| Ítem | Evidencia | Estado |
|---|---|---|
| G-P1-2 sin historial/autocompletado | `terminal.component.ts` no escucha flechas/Tab | Abierto |
| G-P1-3 el scrollback no sigue el tick | `scrollToBottom()` solo en `submit()` (`terminal.component.ts:39,52,55`) | Abierto |
| G-P1-4 HUD muestra CPS base | `state.cps` en `terminal.component.ts:25`, no `calculateEffectiveCPS` | Abierto |
| G-P1-5 comandos solo en inglés | `runCommand` no tiene alias ES (`commands.ts:81-113`) | Abierto |
| G-P1-8 monstruo pegado al tile | `movePlayer` no limpia `currentMonster` al salir (`game-engine.ts:470-508`) | Abierto |
| G-P1-9 combate sin riesgo | peor caso Damián con daño 1 = 200 `fight` × 2 s ≈ 6,7 min | Abierto |
| G-P1-10 diálogo de acto antes del boss | `content.ts:266` (umbral 2.000) vs. boss en 750 | Abierto |
| G-P1-12 maldiciones apiladas | `triggerThursdayEvent` hace `push` sin deduplicar (`game-engine.ts:628-649`) | Abierto |
| G-P1-13 bendición/emergencia gastan la moneda del Finde | `useBlessing`/`emergencyCoffee` restan `buenFindePoints` (`:702-718`) | Abierto |
| G-P1-14 sin progreso offline | no hay `lastTick` ni catch-up | Abierto |
| G-P1-16 logros contaminados | `achievements.push('Derrotaste a …')` (`:558`); solo 3 logros de boss | Abierto |

---

## 6. Cobertura del harness y límites

**Cubre:** primer arranque, compras, 6 bosses con navegación real por mapa,
desbloqueo del jueves, 10 ciclos de jueves, cierre del Finde, intento de
roguelike, créditos, persistencia de boss a mitad de pelea, probes de feedback
falso, `NaN`/`Infinity`, y el smoke de navegador con red/consola/mobile.

**No cubre (deuda declarada):**
- Teclado virtual real en iOS/Android (solo causa raíz).
- Monstruos de dungeon como camino obligatorio (son opcionales por diseño).
- `donate`/`mail`/`blessing`/`emergency` en la partida completa (tienen tests de
  motor en raíz; no son necesarios para el camino crítico).
- Deploy real a Pages (lo cubre DevOps).

**Determinismo:** semilla `20261201`. Cambiar la semilla cambia la cantidad de
eventos del jueves (±), pero el estancamiento del nivel 3 se reproduce igual
porque el umbral 8.000 es inalcanzable con la retención del 30 %.

---

## 7. Veredicto final de QA

| Compuerta | Veredicto | Condición para pasar |
|---|---|---|
| Partida completa de principio a fin | **RECHAZADO** | Cerrar B-01, B-03, B-04 (P0) |
| Persistencia | **RECHAZADO en develop** | B-05, B-07 (verdes en `fix/engine-p0`) |
| Mobile | **RECHAZADO en develop** | B-09 (verde en `feat/terminal-ux`) |
| Desktop | **APROBADO** | — |
| Pipeline | **RECHAZADO** | B-13 |

**QA no aprueba esta iteración en develop.** El juego es jugable de punta a
punta hasta los créditos y los 6 bosses, pero el post-game (jueves nivel 5 →
roguelike) es matemáticamente inalcanzable y el roguelike no existe como loop.
Después de mergear `fix/engine-p0` y `feat/terminal-ux`, el harness deja
exactamente 2 rojos: G-P0-1 y G-P0-3. Re-ejecutar `e2e/full-run.spec.ts` y
`e2e/browser-smoke.mjs` en ese punto: esos dos rojos marcan la condición de cierre.
