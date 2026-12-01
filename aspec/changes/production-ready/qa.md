# QA — Iteración 1: protocolo E2E, harness headless y smoke de navegador

- **Change:** `production-ready`
- **Rama:** `test/e2e-debt` (base `origin/develop` @ `bc07ace`; #24 mergeado en `1cf1a4d`)
- **Fecha:** 2026-12-01
- **Autor:** QA-Coffee
- **Alcance escrito:** `e2e/**` y este archivo. Cero cambios en producción.
- **Entorno:** Windows, Node 26.13.0, npm 11.20.0. Build de producción: 211 kB.
- **Entregables:** `e2e/README.md`, `e2e/full-run.spec.ts` + `e2e/sim.ts`,
  `e2e/transcript.spec.ts`, `e2e/browser-smoke.mjs`,
  `e2e/artifacts/browser-smoke.json`.

---

## 1. Cómo se ejecutó (reproducible)

```powershell
cd C:\repos\CW-qa
npm.cmd ci
npx.cmd vitest run --config e2e/vitest.config.ts                            # 22 tests: 20 ✅ / 2 ❌
cd angular-app; npm.cmd run build -- --base-href ./
cd ..; node e2e/browser-smoke.mjs                                          # 13 checks: 13 ✅
```

Baseline de tests que **no** son de QA:

| Suite | Comando | Resultado |
|---|---|---|
| Motor (raíz) | `npm.cmd test` | **78/78 ✅** (47 de `game-engine.spec` + 31 de `commands.spec`) |
| Angular | `cd angular-app; npm.cmd test -- --watch=false` | **132/132 ✅** (78 del motor duplicados por P1-06 + 54 de Angular/terminal) |
| Build producción | `npm.cmd run build -- --base-href ./` | ✅ 211 kB, `<base href="./">` |

**Delta de tests E2E entre cf4f474 y f4838d5 (para Review):** se pasó de 19 a
22 tests. Los 3 nuevos son:

1. `G-P1-8`: el monstruo conserva la vida por tile y no se ataca desde lejos.
2. `G-P0-4`: el guion imprime el mensaje completo y `story N` lo relee.
3. `G-P0-2/G-P1-11`: el jueves corre a 30 s por tick (1.800 ticks) y el panel informa.

Los 19 anteriores ya estaban en cf4f474 (14 de partida/persistencia + 5 de
transcripción); no se eliminó ni relajó ninguno.

El harness corre en ~1,5 s, no requiere navegador y no mockea reglas: importa
`createInitialState`, `produceCoffee`, `tickThursday`, `serializeState`,
`deserializeState`, `getThursdayClock`, etc. de `game-engine.ts`, y despacha con
`runCommand` de `commands.ts`. Reemplaza `Date.now` (reloj simulado) y
`Math.random` (semilla `mulberry32(20261201)`) y los restaura en `finally`.

---

## 2. Resumen ejecutivo

| Bloque | Veredicto | Motivo |
|---|---|---|
| Primer arranque / onboarding | **PARCIAL** | Arranca y responde; no explica `work` ni tiene "Empezar acá" (G-P1-17). |
| Actos 1–6 | **APROBADO** | Los 6 bosses alcanzables y derrotables. |
| Persistencia | **APROBADO** | Roundtrip real, daño del boss, `load` sin save y migración v2→v3. |
| Feliz Jueves / Buen Finde | **RECHAZADO (P0)** | Reloj y panel cerrados, pero no se llega ni al nivel 1: 120–262/1000 (G-P0-1). |
| Roguelike | **RECHAZADO (P0)** | Sigue siendo un stub (G-P0-3). |
| Créditos / post-game | **RECHAZADO** | Créditos de una línea (G-P1-15) y post-game inalcanzable. |
| Navegador desktop y mobile | **APROBADO** | 13/13, incluido `100dvh` y 16 px; falta confirmación en dispositivo real. |
| Pipeline | **APROBADO** | `pull_request`, `concurrency` y `workflow_dispatch` en `deploy-pages.yml`. |

**Resultado del harness:** 20 de 22 tests verdes. Los 2 rojos son exactamente
**G-P0-1** y **G-P0-3**, los esperados para la iteración 2.

---

## 3. Matriz de casos

Leyenda: ✅ cumple · ❌ falla · ⚠️ cumple con observación.

### 3.1 Primer arranque

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-01 | Bienvenida y objetivo | Bienvenida + objetivo + prompt | `Bienvenido a Ancleto's Coffee World.` + `🥅 Objetivo…` | ✅ |
| QA-02 | `help` | Comandos con arranque claro | 13 líneas, con `story [N]`; sin "Empezar acá" | ⚠️ |
| QA-03 | `status` inicial | Todo en 0, acto 1, `0/6` | `Café: 0 | CPS: 0 | Total: 0` · `0/6` | ✅ |
| QA-04 | Primer `work` | +20 café | `Trabajaste duro. Ganaste 20 café.` | ✅ |
| QA-05 | Cooldown de `work` | Rechazo con segundos | `Espera 5 segundos antes de trabajar de nuevo.` | ✅ |
| QA-06 | Primera compra | +1 CPS +1 carisma | `Compraste Máquina Verde. CPS: 1.` | ✅ |
| QA-07 | Compra sin café | Error claro | `No tienes suficientes café (necesitas 100).` | ✅ |
| QA-08 | `list upgrades` | Nombre visible + estado | Clave interna y sin `✓/bloqueado` | ⚠️ |

### 3.2 Actos 1–6

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-09 | Boss 1 | Damián 200→0, acto 2 | ✅ 50 s, 25 golpes, carisma 17 | ✅ |
| QA-10 | Boss 2 | Arganaraz 400→0, acto 3 | ✅ 36 s, 18 golpes | ✅ |
| QA-11 | Boss 3 | Minion 600→0, acto 4 | ✅ 32 s, 16 golpes | ✅ |
| QA-12 | Boss 4 | Sonrisa 1.000→0, acto 5 | ✅ 36 s, 18 golpes | ✅ |
| QA-13 | Boss 5 | Niebla 1.500→0, acto 6 | ✅ 42 s, 21 golpes | ✅ |
| QA-14 | Boss 6 | Lucía 3.000→0, historia completa | ✅ 66 s, 33 golpes | ✅ |
| QA-15 | Bloqueo de compra por acto | Bloquea y pide boss | ✅ (permite upgrades de combate) | ✅ |
| QA-16 | Aviso de boss | Nombre visible + comando copiable | `⚔️ ¡Damián Rebelde espera en salaReuniones!` (clave interna) | ❌ |
| QA-17 | Mapa y movimiento | Mapa con `@`, `M`, `B`, `E` | ✅, con leyenda | ✅ |
| QA-18 | Dungeon cerrada | Rechazo por acto | ✅ | ✅ |
| QA-19 | Monstruo opcional | Encuentro + `fight` | ✅ | ✅ |
| QA-20 | Vida de boss al recargar | Conserva daño | ✅ `200 → 199 → 199` | ✅ |
| QA-56 | Monstruo por tile (G-P1-8) | No se ataca a distancia ni revive | ✅ vida 97 se conserva al salir y volver; `currentMonster` se limpia | ✅ |

### 3.3 Persistencia

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-21 | `save` + roundtrip | Conserva café, total, upgrades y versión | ✅ `serializeState`/`deserializeState` | ✅ |
| QA-22 | `load` con partida | Restaura y pide cargar | ✅ `result.load = true` | ✅ |
| QA-23 | `load` sin partida | Avisa, no pide cargar | ✅ `💾 No hay partida guardada…`, `result.load` falsy | ✅ |
| QA-24 | Recarga a mitad de boss | Persiste el daño | ✅ 199 tras save/load y re-entrada | ✅ |
| QA-25 | `reset` sin confirmar | Pide confirmación | ✅ | ✅ |
| QA-26 | `reset confirm` | Resetea una sola vez | Comando + servicio = mensaje duplicado (P2) | ⚠️ |
| QA-26b | Migración de save | Payload `SAVE_VERSION - 1` migra a la actual | ✅ 5000 café, Finde 750/nivel 2, `roguelikeWins 0` | ✅ |

### 3.4 Feliz Jueves / Buen Finde

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-27 | Desbloqueo | 6 bosses + 100.000 | ✅ aviso de modo | ✅ |
| QA-28 | Activación e info | Panel completo | ✅ `FELIZ JUEVES — 09:00`, `faltan 15h 00m`, puntos/umbral, eventos activos, próximo hito | ✅ |
| QA-29 | Eventos | Mensaje + efecto acotado | ✅ 8–17 eventos/jueves; las maldiciones todavía se apilan (G-P1-12) | ⚠️ |
| QA-55 | Reloj 30 s/tick | 1.800 ticks = 30 min | ✅ `simSeconds = 1800`, vuelve a 09:00 al cerrar | ✅ |
| QA-30 | Cierre y Finde | Nivel 1 con 1.000 puntos | ❌ no se llega: 150/1000 en el mejor ciclo | ❌ |
| QA-31 | 10 jueves | Niveles 1..5 | ❌ 150, 150, 225, 262, 213, 153, 120, 231, 219, 170 | ❌ |
| QA-32/33 | Finde ×3 y cierre | 2 h y vuelta al jueves | No alcanza a activarse en partida normal | ⚠️ |

### 3.5 Roguelike

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-34 | Entrada sin post-game | Rechazo claro | ✅ | ✅ |
| QA-35 | Entrada con post-game | Run de 5 eventos | `🎮 Run #1 iniciada. Bonus CPS x1.10.` (paga al entrar) | ❌ |
| QA-36 | `risk`/`safe` | Riesgo, derrota, puntaje | `risk`: −25 % café; `safe`: +20 café; sin derrota | ❌ |
| QA-37 | `endrun` | Recompensa solo con victoria | Entrega bonus igual | ❌ |
| QA-38 | Anti-farmeo | Sin acumulación por entrar/salir | Acumula hasta ×2 | ❌ |

### 3.6 Créditos y estado final

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-39 | Créditos bloqueados | Rechazo con motivo | ✅ | ✅ |
| QA-40 | Créditos completos | 5–8 líneas + transición | Una línea (G-P1-15) | ❌ |
| QA-41 | Estado final sano | Sin NaN/Infinity | ✅ `coffee 9.166.785 · total 9.264.843 · cps 601 · 6/6 · acto 6 · 26 logros` | ✅ |
| QA-54 | `story` y mensaje completo | Se imprime el guion y `story N` lo relee | ✅ mensaje completo en el tick y en `story 2` | ✅ |

### 3.7 Navegador (build de producción, subpath `/Coffee-World/`)

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-42 | Build servido como Pages | 200 y assets relativos | ✅ | ✅ |
| QA-43 | Carga sin errores | Sin excepciones ni 404 | ✅ 0/0/0 | ✅ |
| QA-44 | Prompt responde | `help`, `status`, `work` | ✅ | ✅ |
| QA-45 | HUD se actualiza | `Café` sube | ✅ `0 → 20` | ✅ |
| QA-46 | 390×844: prompt visible | Dentro del viewport | ✅ `promptBottom 832 ≤ 844` | ✅ |
| QA-47 | 390×844: sin zoom iOS | `font-size` ≥ 16 px | ✅ 16 px | ✅ |
| QA-48 | 390×844: teclado | `dvh/svh` declarado | ✅ `100dvh` (cssRules + fallback) | ✅ |

### 3.8 Pipeline (dueño DevOps)

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-49 | Tests de motor | 78 ✅ | ✅ 78/78 | ✅ |
| QA-50 | Tests Angular | 132 ✅ | ✅ 132/132 | ✅ |
| QA-51 | Build de producción | 211 kB, base relativa | ✅ | ✅ |
| QA-52 | CI en PR | `pull_request` a main/develop | ✅ presente | ✅ |
| QA-53 | Deploys serializados | `concurrency` + dispatch | ✅ presentes | ✅ |

---

## 4. Bugs

Se mantiene la numeración del primer reporte para que el seguimiento sea
continuo. Estado al `edefcaf`: 9 cerrados, 5 abiertos.

| ID | Título | Severidad | Dueño | Estado |
|---|---|---|---|---|
| B-01 | Post-game inalcanzable (G-P0-1) | P0 | Dev + Design | **Abierto** (iteración 2) |
| B-02 | Un jueves dura 15 h reales (G-P0-2) | P0 | Dev + Design | **Cerrado** (#26: 30 s/tick, 1.800 ticks = 30 min) |
| B-03 | Roguelike stub con farmeo (G-P0-3) | P0 | Dev + Design | **Abierto** (iteración 2) |
| B-04 | El guion no se muestra (G-P0-4) | P0 | Dev | **Cerrado** (#26: mensaje completo + `story`) |
| B-05 | Vida del boss no persiste (G-P1-7) | P1 | Dev | **Cerrado** (#26: `syncBossHealth`, `200 → 199 → 199`) |
| B-06 | Avisos con clave interna (G-P1-1) | P1 | Dev + Design | **Abierto** (iteración 2) |
| B-07 | Feedback falso (G-P1-6) | P1 | Dev | **Cerrado** (#26: `hasSave`, `map`/`exit` reales, `fixnan` valida) |
| B-08 | Créditos de una línea (G-P1-15) | P1 | Design + Dev | **Abierto** (iteración 2) |
| B-09 | Mobile `100vh` + 14 px (G-P1-18) | P1 | Dev | **Cerrado** (#25: `100dvh` y 16 px en 390×844) |
| B-10 | Onboarding sin primer paso (G-P1-17) | P1 | Design | **Abierto** (iteración 2) |
| B-11 | `jueves` no informa (G-P1-11) | P1 | Dev | **Cerrado** (#26: panel con hora, puntos, eventos y Finde) |
| B-12 | `reset confirm` duplicado | P2 | Dev | **Abierto** |
| B-13 | CI sin `pull_request`/`concurrency` (P0-02/P0-03) | P0 pipeline | DevOps | **Cerrado** (#19) |
| B-14 | `README.md` desactualizado (P1-04) | P1 | Design | **Abierto**: dice Motor 47 y Angular 60; medido 78 y 132 |

### 4.1 Detalle de los abiertos

#### B-01 — Post-game inalcanzable (G-P0-1)
- **Estado:** Abierto (iteración 2). **Dueño:** Dev + Design.
- **Esperado:** llegar a `fridayLevel 5` y `postGameCompleted` jugando normal.
- **Obtenido:** los 10 jueves dan `150, 150, 225, 262, 213, 153, 120, 231, 219, 170`
  contra `BASE_FRIDAY_POINTS = 1000`. Nunca se desbloquea ni el nivel 1; `rogue`
  siempre rechaza.
- **Evidencia:** `e2e/full-run.spec.ts` → “alcanza el post-game…”. No se relaja.

#### B-03 — Roguelike stub con farmeo (G-P0-3)
- **Estado:** Abierto (iteración 2). **Dueño:** Dev + Design.
- **Obtenido:** `risk` resta 25 % del café, `safe` regala +20 sin límite, no hay
  victoria/derrota y `enterRoguelikeMode` aplica el bonus al entrar.
  Entrar/salir 10 veces da ×2 CPS.
- **Evidencia:** QA-35…QA-38. El harness ya aserta `roguelikeWins`,
  `roguelikeEventIndex` y `bonusAfterEnter === bonusBefore`, así que pasa solo
  cuando se implemente el design. No se relaja.

#### B-06 — Avisos de boss con clave interna (G-P1-1)
- **Obtenido:** `⚔️ ¡Damián Rebelde espera en salaReuniones!`, `Boss pendiente: … en salaReuniones`,
  `dungeons` lista `- salaReuniones`; `explore salaReuniones` es rechazado.

#### B-08 — Créditos de una línea (G-P1-15)
- **Obtenido:** `🏆 Ancleto's Coffee World — … ¡Gracias por jugar!` (sin logro ni
  transición al post-game).

#### B-10 — Onboarding sin primer paso accionable (G-P1-17)
- **Obtenido:** la bienvenida no explica `work` y `help` no tiene "Empezar acá".

#### B-12 — `reset confirm` duplicado
- **Obtenido:** comando (`Juego reseteado.`) + servicio (`Juego reseteado. Nueva partida.`).

#### B-14 — `README.md` desactualizado (P1-04)
- **Obtenido:** `README.md:75` dice “Motor: 47 tests” y `README.md:77` “Angular: 60
  tests”; la medición es 78/78 y 132/132.

### 4.2 Cerrados y verificados por QA

| ID | Bug | Cómo se verificó |
|---|---|---|
| B-02 | G-P0-2 jueves de 15 h | 1.800 ticks de 30 s = 30 min (`simSeconds = 1800`) |
| B-04 | G-P0-4 guion | Mensaje completo en el tick + `story 2` (QA-54) |
| B-05 | G-P1-7 vida del boss | `200 → 199 → 199` tras save/load y re-entrada (QA-24) |
| B-07 | G-P1-6 feedback falso | `load` sin save, `map`/`exit` reales y `fixnan` que corrige NaN (QA-23) |
| B-09 | G-P1-18 mobile | `100dvh` y 16 px en 390×844 (QA-47/48) |
| B-11 | G-P1-11 panel del jueves | Panel completo con hora, puntos, eventos y Finde (QA-28) |
| B-13 | P0-02/P0-03 pipeline | `pull_request`, `concurrency`, `workflow_dispatch` (QA-52/53) |

Además quedaron verdes por tests de #25/#26 (fuera del harness E2E): G-P1-2
(historial/autocompletado), G-P1-3 (autoscroll), G-P1-4 (HUD con CPS efectivo),
G-P1-8 (monstruo por tile, también cubierto por QA-56) y G-P1-16 (logros).

---

## 5. Cobertura del harness y límites

**Cubre:** primer arranque, compras, 6 bosses con navegación real por mapa,
desbloqueo del jueves, 10 ciclos, cierre del día, persistencia real (roundtrip,
boss a mitad de pelea, migración v2→v3, `load` sin save), monstruo por tile,
guion completo, roguelike, créditos, `NaN`/`Infinity` y el smoke de navegador con
red/consola/mobile.

**No cubre (deuda declarada):**
- Teclado virtual real en iOS/Android (solo causa raíz; falta dispositivo).
- Monstruos de dungeon como camino obligatorio (son opcionales por diseño).
- `donate`/`mail`/`blessing`/`emergency` en la partida completa (tienen tests de
  motor en raíz; no son camino crítico).
- Deploy real a Pages (lo cubre DevOps).

**Determinismo:** semilla `20261201`. El estancamiento del jueves se reproduce
con cualquier semilla porque el puntaje por ciclo queda muy por debajo de 1.000.

---

## 6. Veredicto final de QA

| Compuerta | Veredicto | Condición para pasar |
|---|---|---|
| Partida completa de principio a fin | **RECHAZADO** | Cerrar B-01 y B-03 (P0, iteración 2) |
| Persistencia | **APROBADO** | — |
| Navegador desktop | **APROBADO** | — |
| Navegador mobile | **APROBADO** | Confirmación en dispositivo real |
| Pipeline | **APROBADO** | — |
| Créditos / onboarding | **RECHAZADO** | B-06/B-08/B-10/B-14 (textos, iteración 2) |

**QA no aprueba el cierre de la iteración 2 todavía.** Todo lo que se mergeó en
#25, #26 y #19 quedó verificado y verde en el harness. Quedan exactamente los dos
P0 de gameplay (post-game y roguelike) y los textos de créditos/onboarding. La
condición de cierre es que `e2e/full-run.spec.ts` quede 17/17 y el smoke 13/13.

---

## 7. Deuda de la próxima pasada (iteración 2)

#24 quedó mergeado en `develop` (`1cf1a4d`) y el cierre documental en `bc07ace`.
Los cinco menores que marcó Review se resolvieron así:

| # | Deuda | Estado |
|---|---|---|
| 1 | Hardcode del monstruo en G-P1-8 | **Corregido**: usa `createDungeons()` y `MONSTER_DAMAGE_FACTOR`; localiza la `M` en el mapa real y calcula el daño esperado |
| 2 | B-14 con Motor 47 | **Actualizado**: B-14 ahora registra que `README.md` dice Motor 47 / Angular 60 y la medición es 78 / 132 |
| 3 | `browser-smoke.json` con `generatedAt` | **Corregido**: se quitó; el JSON es estable y solo lleva `baseCommit` |
| 4 | Copy en `help`/`work` | **Corregido**: `transcript.spec.ts` aserta estado (café +20, cooldown 0, boss activo, `thursdayTime 32400`), no textos |
| 5 | Script `test:e2e` | **Pendiente de DevOps**: `package.json` es suyo; QA no lo toca |

Próximo paso: cuando entre la rebanada **2.1 (Jueves)**, rebasear este harness,
correrlo y reportar. **G-P0-1** tiene que empezar a pasar con 2.1 y **G-P0-3**
con 2.2; hasta entonces siguen rojos a propósito.
