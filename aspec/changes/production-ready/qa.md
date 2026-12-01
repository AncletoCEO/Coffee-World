# QA — Iteración 1: protocolo E2E, harness headless y smoke de navegador

- **Change:** `production-ready`
- **Rama:** `test/e2e-protocol` (rebasada sobre `origin/develop` @ `edefcaf`)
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
| Motor (raíz) | `npm.cmd test` | **47/47 ✅** |
| Angular | `cd angular-app; npm.cmd test -- --watch=false` | **65/65 ✅** |
| Build producción | `npm.cmd run build -- --base-href ./` | ✅ 211 kB, `<base href="./">` |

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
| QA-49 | Tests de motor | 47 ✅ | ✅ | ✅ |
| QA-50 | Tests Angular | 65 ✅ | ✅ | ✅ |
| QA-51 | Build de producción | 211 kB, base relativa | ✅ | ✅ |
| QA-52 | CI en PR | `pull_request` a main/develop | ✅ presente | ✅ |
| QA-53 | Deploys serializados | `concurrency` + dispatch | ✅ presentes | ✅ |

---

## 4. Bugs

### 4.1 Abiertos

#### B-01 — Post-game inalcanzable
- **Severidad:** P0 (G-P0-1). **Dueño:** Dev + Design. **Estado:** Abierto (iteración 2).
- **Pasos:** partida completa + 10 jueves.
- **Esperado:** llegar a `fridayLevel 5` y `postGameCompleted`.
- **Obtenido:** `150/1000`, `150`, `225`, `262`, `213`, `153`, `120`, `231`,
  `219`, `170`. Nunca se desbloquea ni el nivel 1; `rogue` siempre rechaza.
- **Causa:** puntaje por evento/jueves insuficiente contra `BASE_FRIDAY_POINTS = 1000`
  (`content.ts`, `game-engine.ts:709`).
- **Evidencia:** `e2e/full-run.spec.ts` → test “alcanza el post-game…”.

#### B-02 — Roguelike stub con farmeo de bonus
- **Severidad:** P0 (G-P0-3). **Dueño:** Dev + Design. **Estado:** Abierto.
- **Obtenido:** `risk` resta 25 % del café, `safe` regala +20 sin límite, no hay
  victoria/derrota y `enterRoguelikeMode` aplica el bonus al entrar
  (`game-engine.ts:905-940`). Entrar/salir 10 veces da ×2 CPS.
- **Evidencia:** QA-35…QA-38.

#### B-03 — Avisos de boss con clave interna
- **Severidad:** P1 (G-P1-1). **Dueño:** Dev + Design. **Estado:** Abierto.
- **Obtenido:** `⚔️ ¡Damián Rebelde espera en salaReuniones!`, `Boss pendiente: … en salaReuniones`,
  `dungeons` lista `- salaReuniones`; `explore salaReuniones` es rechazado.
- **Evidencia:** `e2e/transcript.spec.ts` → acto 1.

#### B-04 — Créditos de una línea
- **Severidad:** P1 (G-P1-15). **Dueño:** Design + Dev. **Estado:** Abierto.
- **Obtenido:** `🏆 Ancleto's Coffee World — … ¡Gracias por jugar!` (una línea, sin
  logro ni transición).

#### B-05 — Onboarding sin primer paso accionable
- **Severidad:** P1 (G-P1-17). **Dueño:** Design. **Estado:** Abierto.
- **Obtenido:** la bienvenida no explica `work` y `help` no tiene "Empezar acá".

#### B-06 — Mensaje duplicado en `reset confirm`
- **Severidad:** P2. **Dueño:** Dev. **Estado:** Abierto.
- **Obtenido:** comando (`Juego reseteado.`) + servicio (`Juego reseteado. Nueva partida.`).

#### B-07 — Pendientes de iteración 2 (sin regresión nueva)
G-P1-5 (alias ES), G-P1-9 (combate sin riesgo), G-P1-10 (diálogo de acto antes
del boss), G-P1-12 (maldiciones apiladas), G-P1-13 (moneda única), G-P1-14
(sin offline). Siguen abiertos según `CONTRACT.md`.

### 4.2 Cerrados y verificados por QA en esta iteración

| Bug | Cómo se verificó | Evidencia |
|---|---|---|
| G-P0-2 jueves de 15 h | 1.800 ticks de 30 s = 30 min | QA-55: `simSeconds = 1800` |
| G-P0-4 guion no se muestra | Mensaje completo en el tick + `story N` | QA-54 |
| G-P1-2 sin historial/autocompletado | Cubierto por tests de #25 (fuera del harness E2E) | `npm test` 65/65 |
| G-P1-3 scrollback no sigue el tick | Ídem | `npm test` 65/65 |
| G-P1-4 HUD con CPS base | Ídem | `npm test` 65/65 |
| G-P1-6 feedback falso | `load` sin save + `map`/`exit` reales | QA-23 |
| G-P1-7 vida del boss | `200 → 199 → 199` tras save/load | QA-24 |
| G-P1-8 monstruo pegado | Vida por tile y limpieza al salir | QA-56 |
| G-P1-11 panel del jueves | Panel completo con hora, puntos, eventos y Finde | QA-28 |
| G-P1-16 logros contaminados | Cubierto por #26 (fuera del harness) | `npm test` 47/47 |
| G-P1-18 mobile | `100dvh` y 16 px en 390×844 | QA-47/48 |
| P0-02/P0-03 pipeline | `concurrency`, `pull_request`, `workflow_dispatch` | QA-52/53 |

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
| Partida completa de principio a fin | **RECHAZADO** | Cerrar B-01 y B-02 (P0, iteración 2) |
| Persistencia | **APROBADO** | — |
| Navegador desktop | **APROBADO** | — |
| Navegador mobile | **APROBADO** | Confirmación en dispositivo real |
| Pipeline | **APROBADO** | — |
| Créditos / onboarding | **RECHAZADO** | B-03/B-04/B-05 (textos, iteración 2) |

**QA no aprueba el cierre de la iteración 2 todavía.** Todo lo que se mergeó en
#25, #26 y #19 quedó verificado y verde en el harness. Quedan exactamente los dos
P0 de gameplay (post-game y roguelike) y los textos de créditos/onboarding. La
condición de cierre es que `e2e/full-run.spec.ts` quede 17/17 y el smoke 13/13.
