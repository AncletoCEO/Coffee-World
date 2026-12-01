# Protocolo E2E — Coffee World (Iteración 1 de QA)

Este directorio es el arnés de QA. Permite **jugar la partida completa de forma
reproducible** (a mano y en automatización), y deja evidencia numérica de dónde
se rompe.

- **Bajo prueba:** `origin/develop` @ `c1f40c7` (2026-12-01), con #36 (Jueves
  2.1), #33 (deuda E2E), #34 (`test:e2e`), #25, #26 y #19 mergeados.
- **Motor:** `angular-app/src/app/game-engine/{game-engine,commands,content}.ts`.
- **Dueño de este directorio:** QA-Coffee. No se toca código de producción.
- **Resultado:** 21 de 22 tests E2E verdes. Solo queda **G-P0-3** (roguelike,
  rebanada 2.2 en curso).
  Smoke: **13/13** checks. Detalle en `aspec/changes/production-ready/qa.md`.

---

## 0. Cómo correr todo

Requisitos: Windows, Node ≥ 20 (probado con 26.13.0), `npm.cmd`/`npx.cmd`.
No hace falta instalar Playwright: el smoke usa Edge/Chrome ya instalados vía
CDP (ver §7).

```powershell
# 1) dependencias (solo la primera vez, en este worktree de QA)
cd C:\repos\CW-qa
npm.cmd ci

# 2) harness headless: partida completa con reloj simulado y azar sembrado
npx.cmd vitest run --config e2e/vitest.config.ts

# 3) build de producción y smoke real en navegador
cd angular-app; npm.cmd run build -- --base-href ./
cd ..; node e2e/browser-smoke.mjs
```

Salidas:

| Archivo | Qué deja |
|---|---|
| `e2e/full-run.spec.ts` | Partida completa, persistencia, fixes de la iteración y probes. |
| `e2e/transcript.spec.ts` | Mensajes exactos del motor para cada paso manual, con una aserción por bloque. |
| `e2e/browser-smoke.mjs` | `e2e/artifacts/browser-smoke.json` con `baseCommit` (SHA de develop) y rutas relativas. Capturas opt-in con `--screenshots`, fuera del repo. |
| `e2e/sim.ts` | El "bot": usa el parser real y el motor real, sin mocks de reglas. |

> El harness reemplaza `Date.now` por un reloj simulado (1 tick de UI = 1 s) y
> `Math.random` por un PRNG con semilla (`mulberry32(20261201)`), y restaura el
> reloj en `finally`. Las aserciones son sobre estado del motor, nunca sobre
> copy.

---

## 1. Primer arranque

Abrir `http://localhost:8080/Coffee-World/`. El servicio imprime la bienvenida.

| # | Comando exacto | Resultado esperado | Resultado observado |
|---|---|---|---|
| 1.1 | — | Bienvenida + objetivo + prompt enfocado | `Bienvenido a Ancleto's Coffee World.` / `🥅 Objetivo: producí café…`; HUD `Café: 0 | CPS: 0 | Acto 1… (0%)` |
| 1.2 | `help` | Comandos agrupados | 13 líneas, ahora con `story [N]`; sigue sin "Empezar acá" (G-P1-17) |
| 1.3 | `status` | Café/CPS/Total, acto, `0/6` | `Café: 0 | CPS: 0 | Total: 0` · `Acto 1… (0%) | Bosses derrotados: 0/6` |
| 1.4 | `work` | +20 café | `Trabajaste duro. Ganaste 20 café.` |
| 1.5 | `work` (de nuevo) | Rechazo por cooldown | `Espera 5 segundos antes de trabajar de nuevo.` |
| 1.6 | `buy machine` | +1 CPS +1 carisma | `Compraste Máquina Verde. CPS: 1.` |
| 1.7 | `buy charlas` | Error por falta de café | `No tienes suficiente café (necesitas 100).` |
| 1.8 | `story` | Lista del guion desbloqueado | `=== GUION DESBLOQUEADO ===` + `Usá "story N" para leer un diálogo completo.` |

**Observado:** el loop arranca y responde. Sigue pendiente el onboarding
accionable (G-P1-17, Design).

---

## 2. Actos 1–6 (historia)

### 2.1 Regla de avance

1. Producir café hasta `totalCoffee >= boss.spawnAt` del acto actual.
2. Entrar a la dungeon: `explore <alias>`.
3. Caminar hasta la casilla `B` con `go north|south|east|west`.
4. `fight` cada 2 s hasta bajar la vida a 0.
5. Al ganar, sube el acto y se abre la dungeon siguiente.

Daño al boss: `floor((carisma + fuerza) * 0.5)`. Comprar queda bloqueado al
llegar al fin del acto hasta derrotar al boss (salvo upgrades de combate).

### 2.2 Recetas por acto

| Acto | Boss | `spawnAt` | Entrada | Camino hasta `B` | Golpes | Pelea |
|---|---|---|---|---|---|---|
| 1 | Damián Rebelde (200 HP) | 750 | `explore sala reuniones` | `go north` | 25 | 50 s |
| 2 | Crisis de Arganaraz (400 HP) | 4.000 | `explore cafeteria oscura` | `go north` · `go east` · `go north` · `go east` | 18 | 36 s |
| 3 | Minion de Lucía (600 HP) | 8.500 | `explore casa damian` | `go north` · `go east` · `go east` · `go east` | 16 | 32 s |
| 4 | Sonrisa Inquebrantable (1.000 HP) | 17.500 | `explore bodega secreta` | `go north` · `go east` · `go east` · `go east` | 18 | 36 s |
| 5 | Niebla Azul (1.500 HP) | 27.500 | `explore posada perros` | `go north` · `go east` | 21 | 42 s |
| 6 | Lucía Final (3.000 HP) | 47.500 | `explore oficina central` | `go north` · `go north` · `go east` | 33 | 66 s |

### 2.3 Qué se observa (transcripción literal)

```
⚔️ ¡Damián Rebelde espera en salaReuniones!      ← clave interna (G-P1-1, abierto)
explore sala reuniones
  Entrando a Sala de Reuniones...
  ⚔️ BOSS DETECTADO: Damián Rebelde está esperándote en esta dungeon.
go north
  ⚔️ ¡Encuentras a Damián Rebelde! Usa 'fight'.
  👑 Boss: Damián Rebelde (200/200 HP)
fight
  ¡Atacas a Damián Rebelde! Daño: 8. Vida: 192/200     ← con carisma 17
```

### 2.4 Resultado observado (harness, semilla 20261201)

| Acto | Boss | Derrotado | Ticks | Golpes | Café total al spawn | Carisma / Fuerza |
|---|---|---|---|---|---|---|
| 1 | Damián Rebelde | ✅ | 50 | 25 | 759 | 17 / 0 |
| 2 | Crisis de Arganaraz | ✅ | 36 | 18 | 4.018 | 42 / 5 |
| 3 | Minion de Lucía | ✅ | 32 | 16 | 8.543 | 57 / 20 |
| 4 | Sonrisa Inquebrantable | ✅ | 36 | 18 | 17.627 | 79 / 35 |
| 5 | Niebla Azul | ✅ | 42 | 21 | 27.520 | 92 / 55 |
| 6 | Lucía Final | ✅ | 66 | 33 | 47.549 | 106 / 80 |

**Veredicto del bloque: APROBADO.** Observación abierta: el aviso sigue
mostrando la clave interna `salaReuniones`, que `explore` rechaza (G-P1-1).

---

## 3. Persistencia: `save` / `load` / recarga a mitad de boss / `reset confirm`

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 3.1 | `save` | Confirma y guarda | `Juego guardado.` (`SAVE_VERSION = 3`) |
| 3.2 | Recargar (F5) | Restaura y avisa | Estado restaurado; el servicio reimprime bienvenida/objetivo |
| 3.3 | `load` con partida | Carga el save | `Juego cargado.` |
| 3.4 | `load` **sin** partida | Avisar que no hay nada | `💾 No hay partida guardada. Escribí "save" para crear una.` ✅ |
| 3.5 | Pelear el boss 1, bajarle vida y recargar | Persiste el daño | ✅ `200 → 199 → 199`: el daño se sincroniza en `state.bosses` y vuelve al pisar `B` (G-P1-7 cerrado) |
| 3.6 | `exit` en mitad de pelea y volver | Conserva daño | ✅ mismo mecanismo que 3.5 |
| 3.7 | `reset` | Pide confirmación | `⚠️ Esto borra toda la partida. Escribe "reset confirm" para confirmar.` |
| 3.8 | `reset confirm` | Resetea una vez | El comando y el servicio imprimen dos mensajes similares (P2, abierto) |
| 3.9 | Save viejo (`SAVE_VERSION - 1`) | Migra y defaultea campos | ✅ `5000` café, Finde `750`/nivel `2`, `roguelikeWins: 0` |

**Veredicto del bloque: APROBADO.** Tests: roundtrip con
`serializeState`/`deserializeState`, boss a mitad de pelea, `load` sin partida y
migración v2→v3.

---

## 4. Feliz Jueves completo

Se desbloquea con `totalCoffee >= 100.000` y 6 bosses. El reloj corre a
**30 s de juego por tick de 1 s**: un jueves son **1.800 ticks = 30 min reales**
(`THURSDAY_TICK_SECONDS = 30`). Con §2.2 cada hora de juego paga **250 puntos**
(15 h → **3.750 base**) y los eventos pagan al expirar. Umbrales del Finde:
`1.000 / 1.800 / 2.600 / 3.400 / 4.200`.

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 4.1 | `status` al llegar a 100.000 | Aviso de modo | `🎉 ¡FELIZ JUEVES MODE DESBLOQUEADO!` |
| 4.2 | `jueves` | Activación + panel completo | `⏰ FELIZ JUEVES — 09:00`, `faltan 15h 00m`, `Buen Finde: 0/1000 puntos | Nivel 0`, eventos activos y próximo hito |
| 4.3 | `status` | Panel resumido | `⏰ Jueves 09:00 | Puntos: 0/1000 | Finde nivel 0` |
| 4.4 | Esperar ticks | Eventos con puntos al expirar, uno por tipo | ✅ 10–17 eventos por jueves |
| 4.5 | Cierre nivel 0 (1.800 ticks) | 3.750 ≥ 1.000 → Finde | ✅ `¡BUEN FINDE DESBLOQUEADO!`, nivel 1, puntos a 0 |
| 4.6 | 5 jueves | Niveles 1..5 y post-game | ✅ nivel 1→2→3→4→5; `postGameCompleted = true` en el ciclo 5 |
| 4.7 | Finde activo | CPS ×3 por 10 min y cierre | ✅ `FRIDAY_DURATION_MS = 600000`; al vencer vuelve al jueves a las 09:00 |
| 4.8 | Fallo real: nivel 4 sin eventos | 3.750 < 4.200 → no Finde | ✅ no desbloquea, nivel 4 se conserva y retiene **1.125** (30 %) |

**Resultado:** cada jueves dura 1.800 ticks (30 min reales). Los 3.750 puntos base
alcanzan para nivel 0–3, y con eventos también para el 4; el post-game se cierra
en **5 ciclos**. El escenario de fallo se prueba aislando los eventos
(`disableThursdayEvents`) para verificar el umbral 4.200 y la retención del 30 %.

**Veredicto del bloque: APROBADO** (G-P0-1 cerrado por #36).

---

## 5. Roguelike

Ahora se puede entrar (el post-game es alcanzable), pero sigue siendo un stub:

| # | Comando | Esperado (design) | Observado |
|---|---|---|---|
| 5.1 | `rogue` sin post-game | Rechazo claro | `❌ Debes completar el post-game para el modo roguelike.` |
| 5.2 | `rogue` con post-game | Run de 5 eventos con Reserva 80 | `🎮 Run #1 iniciada. Bonus CPS x1.10.` — **paga el bonus al entrar** |
| 5.3 | `risk` / `safe` | Riesgo, derrota y puntaje | `risk`: −25 % café; `safe`: +20 café; sin derrota ni evento |
| 5.4 | `endrun` | Recompensa solo con victoria | Entrega bonus igual |
| 5.5 | 10 × entrar/salir | Sin farmeo | Acumula `persistentBonuses.cps` hasta ×2 |

**Veredicto del bloque: RECHAZADO (P0, G-P0-3).**

---

## 6. Créditos y estado final

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 6.1 | `credits` antes de terminar | Bloqueado con motivo | `Los créditos se desbloquean al completar la historia.` |
| 6.2 | `credits` con 6 bosses y 100.000 | 5–8 líneas, logro y transición | Una sola línea (G-P1-15 abierto) |
| 6.3 | Estado final (harness, 5 jueves) | Post-game completado | `coffee 10.148.077 · total 10.246.036 · cps 601 · carisma 125 · fuerza 120 · bosses 6/6 · acto 6 · 26 logros · jueves ✅ · Finde nivel 5 · postGame ✅ · sin NaN` |

**Veredicto del bloque: RECHAZADO** por G-P1-15 (créditos de una línea y sin
transición). El desbloqueo funciona.

---

## 7. Smoke en navegador (build de producción)

`e2e/browser-smoke.mjs` levanta `dist/angular-app/browser` bajo
`/Coffee-World/`, abre Edge/Chrome headless (CDP, sin Playwright), escribe
`help`, `status` y `work` con teclado real y mide.

| Check | Resultado |
|---|---|
| `index.html` con `<base href="./">` | ✅ |
| La terminal renderiza (`#cli-input`) | ✅ |
| `help` responde | ✅ |
| `status` responde con estadísticas | ✅ |
| `work` responde (`Ganaste 20 café`) | ✅ |
| HUD se actualiza tras `work` | ✅ `Café: 0 → 20` |
| Errores de consola / excepciones JS | ✅ ninguno |
| Respuestas HTTP ≥ 400 (assets bajo subpath) | ✅ ninguna |
| 390×844: prompt dentro del viewport | ✅ `promptBottom 832 ≤ 844` |
| 390×844: `font-size` del input ≥ 16 px | ✅ 16 px (media query mobile) |
| 390×844: alto declarado con `dvh/svh` | ✅ `100dvh` |
| Assets bajo `/Coffee-World/` sin 404 | ✅ |

El check de `dvh` lee las declaraciones CSS reales de las reglas `[_nghost-…]`
que genera Angular y, como fallback, el texto de los `<style>` del host. No usa
el `height` computado, que siempre resuelve a px y daría un falso negativo.

Las capturas son opt-in (`--screenshots`) y quedan fuera del repo
(`.gitignore`); el JSON guarda rutas relativas.

**Qué valida el smoke:** a propósito comprueba **copy visible al usuario**
(`help`, `status`, `work`, HUD): es una prueba de extremo a extremo de la UI. Las
reglas se asertan por estado en `full-run.spec.ts`; acá interesa que el jugador
vea respuestas reales en pantalla.

**Por qué no Playwright:** ya hay Edge y Chrome instalados y Node 26 trae
`WebSocket`, así que el smoke corre sin instalar nada. Si el equipo quiere
Playwright, la instalación toca `package.json` (dueño DevOps). El ejecutable se
puede forzar con `CHROME_PATH`, `EDGE_PATH` o `BROWSER_PATH`.

**Teclado móvil:** CDP headless no puede achicar solo el *visual viewport*; por
eso se verifica la causa raíz (dvh y font-size). Queda la pasada manual en
iOS/Android que pide G-P1-18 (cerrado en #25, pendiente de confirmación en
dispositivo real).

**Veredicto del bloque: APROBADO** (13/13). Pendiente la confirmación en
dispositivo real.

---

## 8. Resumen de veredictos

| Bloque | Veredicto | Bugs que lo bloquean |
|---|---|---|
| Primer arranque / onboarding | PARCIAL | G-P1-17 |
| Actos 1–6 | **APROBADO** | observación G-P1-1 |
| Persistencia | **APROBADO** | — (P2: mensaje duplicado de reset) |
| Feliz Jueves / Buen Finde | **APROBADO** | — (G-P0-1 cerrado por #36) |
| Roguelike | RECHAZADO (P0) | G-P0-3 |
| Créditos / post-game | RECHAZADO | G-P1-15 (el post-game ya se alcanza) |
| Navegador (desktop y mobile 390×844) | **APROBADO** | confirmación en dispositivo real |
| Pipeline | **APROBADO** | `pull_request`, `concurrency` y `workflow_dispatch` presentes |

Matriz completa, evidencia y archivo:línea en
`aspec/changes/production-ready/qa.md`.
