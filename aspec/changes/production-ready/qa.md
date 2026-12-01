# QA — Iteración 1: protocolo E2E, harness headless y smoke de navegador

- **Change:** `production-ready`
- **Rama:** `test/e2e-jueves-2-1` (base `origin/develop` @ `c1f40c7`, con #36, #33 y #34)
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
npx.cmd vitest run --config e2e/vitest.config.ts                            # 22 tests: 21 ✅ / 1 ❌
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
| Feliz Jueves / Buen Finde | **APROBADO** | §2.2: 15 h × 250 = 3.750 puntos base; nivel 0 desbloquea y nivel 5 se alcanza en 5 jueves. El fallo del nivel 4 queda cubierto como escenario. |
| Roguelike | **RECHAZADO (P0)** | Sigue siendo un stub (G-P0-3). |
| Créditos / post-game | **RECHAZADO** | Créditos de una línea (G-P1-15); el post-game ahora sí se alcanza. |
| Navegador desktop y mobile | **APROBADO** | 13/13, incluido `100dvh` y 16 px; falta confirmación en dispositivo real. |
| Pipeline | **APROBADO** | `pull_request`, `concurrency` y `workflow_dispatch` en `deploy-pages.yml`. |

**Resultado del harness:** 21 de 22 tests verdes. El único rojo es **G-P0-3**
(roguelike), que Dev-Coffee está implementando en la rebanada 2.2. G-P0-1 ya pasa
con #36.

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
| QA-29 | Eventos | Mensaje + efecto y puntos al expirar | ✅ 10–17 eventos/jueves; las maldiciones ya no se apilan (una por tipo) | ✅ |
| QA-55 | Reloj 30 s/tick | 1.800 ticks = 30 min | ✅ `simSeconds = 1800` | ✅ |
| QA-30 | Cierre nivel 0 | 3.750 puntos base ≥ 1.000 → Finde | ✅ desbloquea, nivel 1, puntos reseteados a 0 | ✅ |
| QA-31 | 5 jueves | Niveles 1..5 y post-game | ✅ niveles 1, 2, 3, 4 y 5; `postGameCompleted = true` en el ciclo 5 | ✅ |
| QA-32/33 | Finde ×3 y cierre | 10 min, vuelta al jueves | ✅ `FRIDAY_DURATION_MS = 600000`, CPS ×3 y cierre | ✅ |
| QA-57 | Fallo real por umbral | Nivel 4 (4.200) sin eventos: 3.750 < 4.200 | ✅ no desbloquea, nivel 4 se conserva y retiene 1.125 (30 %) | ✅ |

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
| QA-41 | Estado final sano | Sin NaN/Infinity | ✅ `coffee 10.148.077 · total 10.246.036 · cps 601 · 6/6 · acto 6 · 26 logros · Finde nivel 5 · postGame ✅` | ✅ |
| QA-54 | `story` y mensaje completo | Se imprime el guion y `story N` lo relee | ✅ mensaje completo en el tick y en `story 2` | ✅ |

### 3.7 Navegador (build de producción, subpath `/Coffee-World/`)

> El smoke valida **copy visible al usuario a propósito** (`help`, `status`,
> `work` y el HUD): es una prueba de extremo a extremo de la UI, no del motor.
> Las reglas se asertan por estado en `full-run.spec.ts`; acá se verifica que el
> jugador vea respuestas reales en pantalla.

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
continuo. Estado al `c1f40c7`: 10 cerrados, 4 abiertos.

| ID | Título | Severidad | Dueño | Estado |
|---|---|---|---|---|
| B-01 | Post-game inalcanzable (G-P0-1) | P0 | Dev + Design | **Cerrado** (#36: 3.750 pts base/jueves; nivel 5 en 5 ciclos) |
| B-02 | Un jueves dura 15 h reales (G-P0-2) | P0 | Dev + Design | **Cerrado** (#26: 30 s/tick, 1.800 ticks = 30 min) |
| B-03 | Roguelike stub con farmeo (G-P0-3) | P0 | Dev + Design | **Abierto** (rebanada 2.2 en curso) |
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

#### B-03 - Roguelike stub con farmeo (G-P0-3)
- **Estado:** Abierto (rebanada 2.2). **Dueño:** Dev + Design.
- **Obtenido:** `risk` resta 25 % del café, `safe` regala +20 sin límite, no hay
  victoria/derrota y `enterRoguelikeMode` aplica el bonus al entrar
  (`bonusAfterEnter 1.1` con `bonusBefore 1`). Entrar/salir 10 veces da ×2 CPS.
- **Evidencia:** QA-35…QA-38. El harness ya aserta `roguelikeWins`,
  `roguelikeEventIndex` y `bonusAfterEnter === bonusBefore`, así que pasa solo
  cuando se implemente el design. No se relaja.

#### B-06 - Avisos de boss con clave interna (G-P1-1)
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
| B-01 | G-P0-1 post-game | #36: 3.750 puntos base por jueves; niveles 1..5 en 5 ciclos y `postGameCompleted` (QA-30/31) |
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
desbloqueo del jueves, 5 ciclos hasta el post-game, cierre del día, persistencia real (roundtrip,
boss a mitad de pelea, migración v2→v3, `load` sin save), monstruo por tile,
guion completo, roguelike, créditos, `NaN`/`Infinity` y el smoke de navegador con
red/consola/mobile.

**No cubre (deuda declarada):**
- Teclado virtual real en iOS/Android (solo causa raíz; falta dispositivo).
- Monstruos de dungeon como camino obligatorio (son opcionales por diseño).
- `donate`/`mail`/`blessing`/`emergency` en la partida completa (tienen tests de
  motor en raíz; no son camino crítico).
- Deploy real a Pages (lo cubre DevOps).

**Determinismo:** semilla `20261201`. El escenario de fallo del nivel 4 usa
`disableThursdayEvents` para aislar el puntaje base (3.750 < 4.200).

---

## 6. Veredicto final de QA

| Compuerta | Veredicto | Condición para pasar |
|---|---|---|
| Partida completa de principio a fin | **RECHAZADO** | Cerrar B-03 (roguelike, rebanada 2.2) |
| Persistencia | **APROBADO** | — |
| Feliz Jueves / post-game | **APROBADO** | — |
| Navegador desktop | **APROBADO** | — |
| Navegador mobile | **APROBADO** | Confirmación en dispositivo real |
| Pipeline | **APROBADO** | — |
| Créditos / onboarding | **RECHAZADO** | B-06/B-08/B-10/B-14 (textos, iteración 2) |

**QA no aprueba el cierre de la iteración 2 todavía.** #36 cerró G-P0-1: el
post-game se alcanza en 5 jueves (21/22 tests verdes). Queda **G-P0-3** (roguelike,
rebanada 2.2) y los textos de créditos/onboarding. La condición de cierre es que
el harness E2E completo (**22 tests**) quede verde salvo G-P0-3 y el smoke 13/13.

---

## 7. Deuda y próximos pasos (iteración 2)

#24 y la deuda E2E quedaron mergeados (`1cf1a4d` y `997431e`), y `test:e2e` en
`package.json` entró por #34 (`87d1dfc`). Los cinco menores que marcó Review:

| # | Deuda | Estado |
|---|---|---|
| 1 | Hardcode del monstruo en G-P1-8 | **Corregido**: usa `createDungeons()` y `MONSTER_DAMAGE_FACTOR`; localiza la `M` en el mapa real y la salida es la dirección inversa a la entrada |
| 2 | B-14 con Motor 47 | **Actualizado**: B-14 registra que `README.md` dice Motor 47 / Angular 60 y la medición es 78 / 132 |
| 3 | `browser-smoke.json` con `generatedAt` | **Corregido**: se quitó; el JSON es estable y solo lleva `baseCommit` |
| 4 | Copy en `help`/`work` | **Corregido**: `transcript.spec.ts` aserta estado (café +20, cooldown sin acreditar, boss activo, `thursdayTime` al activar) |
| 5 | Script `test:e2e` | **Cerrado**: #34 lo agregó (`87d1dfc`); se corre con `npm.cmd run test:e2e` |

Próximo paso: rebanada **2.2 (roguelike)**. Cuando entre, rebasear y correr el
harness; **G-P0-3** tiene que pasar con 5 eventos, Reserva, victoria/derrota,
bonus solo al cerrar y anti-farmeo.
