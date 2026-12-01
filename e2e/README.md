# Protocolo E2E — Coffee World (Iteración 1 de QA)

Este directorio es el arnés de QA. Permite **jugar la partida completa de forma
reproducible** (a mano y en automatización) antes de que Dev/DevOps cierren sus
fixes, y deja evidencia numérica de dónde se rompe.

- **Bajo prueba:** `origin/develop` @ `b58795d` (2026-12-01).
- **Motor:** `angular-app/src/app/game-engine/{game-engine,commands,content}.ts`.
- **Dueño de este directorio:** QA-Coffee. No se toca código de producción.
- **Resultado en develop:** 15 de 19 tests E2E verdes. Rojos: G-P0-1 (post-game) y
  G-P0-3 (roguelike) + G-P1-7 y G-P1-6, que ya están verdes en `fix/engine-p0`.
  Smoke: 11/13 checks (fallan `font-size:14px` y `100vh`); con `feat/terminal-ux`
  quedan 13/13. Detalle en `aspec/changes/production-ready/qa.md`.

---

## 0. Cómo correr todo

Requisitos: Windows, Node ≥ 20 (probado con 26.13.0), `npm.cmd`/`npx.cmd`.
No hace falta instalar Playwright: el smoke usa Edge/Chrome ya instalados vía
CDP (ver §5).

```powershell
# 1) dependencias (solo la primera vez, en este worktree de QA)
cd C:\repos\CW-qa
npm.cmd ci

# 2) harness headless: partida completa con reloj simulado y azar sembrado
npx.cmd vitest run --config e2e/vitest.config.ts e2e/full-run.spec.ts

# 3) transcripción de los comandos de este protocolo (resultado observado)
npx.cmd vitest run --config e2e/vitest.config.ts e2e/transcript.spec.ts

# 4) build de producción y smoke real en navegador
cd C:\repos\Coffee-World\angular-app
npm.cmd run build -- --base-href ./
cd C:\repos\CW-qa
node e2e/browser-smoke.mjs "C:\repos\Coffee-World\angular-app\dist\angular-app\browser"
```

Salidas:

| Archivo | Qué deja |
|---|---|
| `e2e/full-run.spec.ts` | Tablas de bosses, jueves, estado final y persistencia. Falla hoy en G-P0-1, G-P0-3, G-P1-7 y G-P1-6. |
| `e2e/transcript.spec.ts` | Mensajes exactos del motor para cada paso manual, con una aserción por bloque. |
| `e2e/browser-smoke.mjs` | `e2e/artifacts/browser-smoke.json` (rutas relativas). Las capturas se generan solo con `--screenshots` y no se commitean. |
| `e2e/sim.ts` | El "bot": usa el parser real y el motor real, sin mocks de reglas. |

> El harness reemplaza `Date.now` por un reloj simulado (1 tick = 1 s) y
> `Math.random` por un PRNG con semilla (`mulberry32(20261201)`), y lo restaura
> en `finally`. Las únicas funciones que se llaman son las reales de
> `game-engine.ts`/`commands.ts`, igual que el loop de `game-engine.service.ts`.
> Las aserciones son sobre estado del motor, no sobre copy.

---

## 1. Primer arranque

Abrir `http://localhost:8080/Coffee-World/` (o `http://localhost:8123/Coffee-World/`
con el smoke). El servicio imprime la bienvenida y el objetivo.

| # | Comando exacto | Resultado esperado | Resultado observado (baseline) |
|---|---|---|---|
| 1.1 | — | Bienvenida + objetivo + prompt enfocado | `Bienvenido a Ancleto's Coffee World.` / `Escribe "help"…` / `🥅 Objetivo: producí café, comprá mejoras y derrotá al primer boss.` HUD `Café: 0 | CPS: 0 | Acto 1… (0%)` |
| 1.2 | `help` | Lista de comandos agrupada | 13 líneas `=== COMANDOS ===` (sin "Empezar acá"; G-P1-17) |
| 1.3 | `status` | Café/CPS/Total, carisma/fuerza, acto, `0/6` bosses | `Café: 0 | CPS: 0 | Total: 0` · `Carisma: 0 | Fuerza Cafetera: 0` · `Acto 1… (0%) | Bosses derrotados: 0/6` · `Logros: 0` |
| 1.4 | `work` | +20 café | `Trabajaste duro. Ganaste 20 café.` |
| 1.5 | `work` (de nuevo) | Rechazo por cooldown, con segundos | `Espera 5 segundos antes de trabajar de nuevo.` |
| 1.6 | `buy machine` | Compra +1 CPS +1 carisma | `Compraste Máquina Verde. CPS: 1.` (HUD pasa a `CPS: 1`) |
| 1.7 | `buy charlas` | Error por falta de café | `No tienes suficiente café (necesitas 100).` |
| 1.8 | `list upgrades` | 10 upgrades con costo y estado | Muestra clave interna (`upgrade1: …`), sin `✓/bloqueado` (G-P2) |

**Observado:** el loop arranca y responde, pero `work` no se explica en el
onboarding y `help` no tiene "Empezar acá" (G-P1-17).

---

## 2. Actos 1–6 (historia)

### 2.1 Regla de avance

1. Producir café hasta que `totalCoffee >= boss.spawnAt` **del acto actual**
   (el acto es `bosses derrotados + 1`).
2. Entrar a la dungeon del boss: `explore <alias>`.
3. Caminar hasta la casilla `B` con `go north|south|east|west`.
4. `fight` cada 2 s hasta bajar la vida a 0.
5. Al ganar, sube el acto y se abre la dungeon del siguiente.

Daño por golpe: `floor((carisma + fuerza) * 0.5)` al boss, `* 0.3` a monstruos.
Comprar queda bloqueado cuando `totalCoffee >= fin del acto` hasta derrotar al
boss (excepto upgrades de combate).

### 2.2 Recetas por acto (comandos exactos)

Aliases de dungeon: `sala reuniones`, `cafeteria oscura`, `casa damian`,
`bodega secreta`, `posada perros`, `oficina central`.
Los avisos del juego muestran la **clave interna** (`salaReuniones`), que
`explore` rechaza: hay que usar el alias con espacios (G-P1-1).

| Acto | Boss | `spawnAt` | Entrada | Camino hasta `B` | Golpes (harness) | Tiempo de pelea |
|---|---|---|---|---|---|---|
| 1 | Damián Rebelde (200 HP) | 750 | `explore sala reuniones` | `go north` | 25 | 50 s |
| 2 | Crisis de Arganaraz (400 HP) | 4.000 | `explore cafeteria oscura` | `go north` · `go east` · `go north` · `go east` | 18 | 36 s |
| 3 | Minion de Lucía (600 HP) | 8.500 | `explore casa damian` | `go north` · `go east` · `go east` · `go east` | 16 | 32 s |
| 4 | Sonrisa Inquebrantable (1.000 HP) | 17.500 | `explore bodega secreta` | `go north` · `go east` · `go east` · `go east` | 18 | 36 s |
| 5 | Niebla Azul (1.500 HP) | 27.500 | `explore posada perros` | `go north` · `go east` | 21 | 42 s |
| 6 | Lucía Final (3.000 HP) | 47.500 | `explore oficina central` | `go north` · `go north` · `go east` | 33 | 66 s |

Ciclo manual entre boss y boss: `work` en cuanto esté disponible, comprar lo
que alcance (`list upgrades` → `buy <upgrade>`), y esperar que `totalCoffee`
llegue al `spawnAt`. El harness hace exactamente eso (45 `work`, 104 `buy`).

### 2.3 Qué se observa en el acto 1 (transcripción literal)

```
⚔️ ¡Damián Rebelde espera en salaReuniones!      ← clave interna, no copiable
Boss pendiente: Damián Rebelde en salaReuniones. ¡Ve a enfrentarlo!
explore sala reuniones
  Entrando a Sala de Reuniones...
  ⚔️ BOSS DETECTADO: Damián Rebelde está esperándote en esta dungeon.
  #####
  #.B.#
  #M@E#
  #####
go north
  ⚔️ ¡Encuentras a Damián Rebelde! Usa 'fight'.
  👑 Boss: Damián Rebelde (200/200 HP)
fight
  ¡Atacas a Damián Rebelde! Daño: 8. Vida: 192/200     ← con carisma 17
```

### 2.4 Resultado observado (harness, semilla 20261201)

| Acto | Boss | Derrotado | Ticks simulados | Golpes | Café total al spawn | Carisma / Fuerza |
|---|---|---|---|---|---|---|
| 1 | Damián Rebelde | ✅ | 50 | 25 | 759 | 17 / 0 |
| 2 | Crisis de Arganaraz | ✅ | 36 | 18 | 4.018 | 42 / 5 |
| 3 | Minion de Lucía | ✅ | 32 | 16 | 8.543 | 57 / 20 |
| 4 | Sonrisa Inquebrantable | ✅ | 36 | 18 | 17.627 | 79 / 35 |
| 5 | Niebla Azul | ✅ | 42 | 21 | 27.520 | 92 / 55 |
| 6 | Lucía Final | ✅ | 66 | 33 | 47.549 | 106 / 80 |

**Veredicto del bloque: APROBADO** (los 6 bosses son alcanzables y derrotables
jugando normal). Observaciones de UX: G-P1-1 (clave interna), G-P1-7 (la vida del
boss no persiste), G-P1-10 (el acto salta antes del café).

### 2.5 Aviso de "Acto completado" (G-P1-10)

Al cruzar 2.000 de café total ya se narra `Boss del Acto 1: Damián Rebelde`,
cuando el acto recién se cierra al derrotarlo. Reproducir: con `totalCoffee` en
1.999, hacer `work` y mirar el log; el aviso aparece antes de la pelea.

---

## 3. Persistencia: `save` / `load` / recarga a mitad de boss / `reset confirm`

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 3.1 | `save` | Confirma guardado | `Juego guardado.` y guarda en `localStorage` (`SAVE_VERSION = 2`) |
| 3.2 | Recargar la página (F5) | Misma partida, sin repetir objetivo | Estado restaurado; **vuelve a imprimir** bienvenida y objetivo (G-P1-… "Al cargar partida existente se repite Bienvenido") |
| 3.3 | `load` con partida | Carga el save | `Juego cargado.` |
| 3.4 | `load` **sin** partida | Avisar que no hay nada | `Juego cargado.` (falso éxito, G-P1-6) |
| 3.5 | Pelear el boss 1, bajarle vida y recargar | La vida acumulada persiste (o avisa el reinicio) | `deserializeState` pone `currentBoss = null` y `state.bosses[].health` queda intacto: al re-entrar, el boss vuelve a **200/200**. Test `G-P1-7`: `200 → 199 → 200` (G-P1-7) |
| 3.6 | `exit` en mitad de pelea y volver a entrar | Conserva daño o avisa | `exitDungeon` limpia `currentBoss`: se cura a full (G-P1-7) |
| 3.7 | `reset` | Pide confirmación | `⚠️ Esto borra toda la partida. Escribe "reset confirm" para confirmar.` |
| 3.8 | `reset confirm` | Resetea y avisa | El comando devuelve `Juego reseteado.` y el servicio agrega `Juego reseteado. Nueva partida.` + objetivo: **mensaje duplicado** (G-P2) |

**Veredicto del bloque: RECHAZADO en develop** por G-P1-7 (la vida del boss no
persiste) y G-P1-6 (`load` miente). El guardado en sí funciona. Con
`fix/engine-p0` los 5 tests de persistencia pasan.

---

## 4. Feliz Jueves completo

Se desbloquea con `totalCoffee >= 100.000` **y** 6 bosses derrotados
(`checkThursdayUnlock`). El harness llega ahí a los ~1.800 ticks simulados de la
partida; después de Lucía Final falta producir los ~52.000 restantes.

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 4.1 | `status` al llegar a 100.000 | Aviso de modo desbloqueado | `🎉 ¡FELIZ JUEVES MODE DESBLOQUEADO!` + `Usa el comando "jueves"…` |
| 4.2 | `jueves` | Activa a las 09:00 y muestra el panel | `⏰ Feliz Jueves Mode activado. Son las 9:00 AM del jueves.` (sin hora/puntos/eventos: G-P1-11) |
| 4.3 | `status` | Panel del jueves | `⏰ Jueves 09:00 | Puntos: 0/1000 | Finde nivel 0` |
| 4.4 | Esperar ticks | Eventos cada 300 s con 40 % de probabilidad, con mensaje | P. ej. `⚠️ Reunión improvisada! -50% producción por 30 min` (`eventsEncountered` 59–85 por jueves) |
| 4.5 | Cierre del día (86.400 s) | Si `buenFindePoints >= requerido`, desbloquea Buen Finde | Ciclo 1: 2.850/1.000 → ✅ nivel 1 · Ciclo 2: 3.865/2.000 → ✅ nivel 2 · Ciclo 3: 4.064/4.000 → ✅ nivel 3 |
| 4.6 | Ciclo 4 en adelante | Debería poder subir a nivel 4 y 5 | ❌ 1.294/8.000; al fallar quedan 1.198 (×0,3). Se estanca en nivel 3 para siempre |
| 4.7 | Buen Finde activo | CPS ×3 por 2 h y cierre automático | ✅ `state.fridayUnlocked`, `multiplier *= 3`; al vencer `⏰ El Buen Finde ha terminado. Vuelta al jueves...` |

**Resultado:** ciclos 1–3 desbloquean Finde; del 4 al 10 nunca se alcanza el
umbral (8.000) porque al fallar se retiene el 30 %. Puntos por ciclo:
`2850 → 3865 → 4064 → 1198 → 1094 → 1318 → 1040 → 1122 → 1131 → 1134`.
Nivel máximo alcanzable: **3**. `postGameCompleted` (nivel 5) nunca se activa.

**Veredicto del bloque: RECHAZADO (P0, G-P0-1).**

> Ritmo real: 54.000 ticks de 1 s por jueves = **15 h de reloj real** (G-P0-2).
> El harness lo simula en ~1 s de CPU, pero un humano no puede jugarlo así.

---

## 5. Roguelike

Hoy **no se puede probar una run** porque depende de `postGameCompleted`, que es
inalcanzable (§4). Forzando el estado (`state.postGameCompleted = true`) se
observa el stub:

| # | Comando | Esperado (diseño) | Observado |
|---|---|---|---|
| 5.1 | `rogue` sin post-game | Rechazo claro | `❌ Debes completar el post-game para el modo roguelike.` |
| 5.2 | `rogue` con post-game | Iniciar run con recursos/objetivo | `🎮 Run #1 iniciada. Bonus CPS x1.10.` — **paga el bonus al entrar**, antes de jugar (G-P0-3) |
| 5.3 | `rogue` otra vez | Impedir doble entrada | `⚠️ Ya estás en una run roguelike.` (bien) |
| 5.4 | `risk` × N | Costo y posible derrota | `-25 % del café, +55 puntos Buen Finde`; sin derrota ni eventos |
| 5.5 | `safe` × N | Costo bajo / progreso | `+20 café` gratis, sin límite |
| 5.6 | `endrun` | Cierre y recompensa **solo si se completó** | `🏁 Run completada. Runs totales: 1. Bonus CPS x1.10.` |
| 5.7 | Entrar/salir repetido | No acumular bonus | Cada `rogue` suma `roguelikeRuns` y aplica `persistentBonuses.cps = 1 + 0.1·runs` (tope ×2) sin jugar: **farmeo infinito** |

**Veredicto del bloque: RECHAZADO (P0, G-P0-3).**

---

## 6. Créditos y estado final

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 6.1 | `credits` antes de terminar | Bloqueado con motivo | `Los créditos se desbloquean al completar la historia.` |
| 6.2 | `credits` con 6 bosses y 100.000 | Créditos reales (5–8 líneas), logro y transición al post-game | Una sola línea: `🏆 Ancleto's Coffee World — creado por el universo de Ancleto. ¡Gracias por jugar!` (G-P1-15) |
| 6.3 | Estado final (harness, 10 jueves) | Post-game y run completados | `coffee 285.387.196 · total 285.485.254 · cps 601 · carisma 125 · fuerza 120 · bosses 6/6 · acto 6 · 29 logros · jueves ✅ · Finde nivel 3 · postGame ❌ · sin NaN` |

**Veredicto del bloque: RECHAZADO** por G-P1-15 (créditos de una línea y sin
transición). El desbloqueo en sí funciona.

---

## 7. Smoke en navegador (build de producción)

`e2e/browser-smoke.mjs` levanta `dist/angular-app/browser` bajo
`/Coffee-World/`, abre Edge headless (CDP, sin Playwright), escribe `help`,
`status` y `work` con eventos de teclado reales y mide.

| Check | Resultado |
|---|---|
| `index.html` con `<base href="./">` | ✅ |
| La terminal renderiza (`#cli-input`) | ✅ |
| `help` responde | ✅ |
| `status` responde con estadísticas | ✅ |
| `work` responde (`Ganaste 20 café`) | ✅ |
| HUD se actualiza tras `work` | ✅ `Café: 0 → 20` |
| Errores de consola / excepciones JS | ✅ ninguno |
| Respuestas HTTP ≥ 400 (incluye assets bajo subpath) | ✅ ninguna |
| 390×844: prompt dentro del viewport | ✅ (`promptBottom 832 ≤ 844`) |
| 390×844: `font-size` del input ≥ 16 px | ❌ 14 px en develop; ✅ 16 px con `feat/terminal-ux` |
| 390×844: alto declarado con `dvh/svh` | ❌ `height:100vh` en develop; ✅ `100dvh` con `feat/terminal-ux` |

El check de `dvh` lee las declaraciones CSS reales (las reglas `[_nghost-…]` que
genera Angular), no el `height` computado: eso siempre resuelve a px y nunca
podría detectar `dvh`. Así el check falla por el bug real y pasa solo cuando la
regla fuente usa `dvh`/`svh`.

Las capturas son opt-in (`node e2e/browser-smoke.mjs --screenshots`) y quedan
fuera del repo (`.gitignore`); el JSON guarda rutas relativas.

**Por qué no Playwright:** ya hay Edge y Chrome instalados y Node 26 trae
`WebSocket`, así que el smoke corre sin instalar nada. Si el equipo quiere
Playwright, la instalación (`npm i -D @playwright/test` + `npx playwright install`)
toca `package.json` (dueño DevOps) y debe coordinarse. El ejecutable se puede
forzar con `CHROME_PATH`, `EDGE_PATH` o `BROWSER_PATH` (también busca rutas
típicas de Windows, Linux y macOS).

**Teclado móvil:** CDP headless no puede achicar solo el *visual viewport*; al
achicar el device metrics también se achica el layout viewport y el prompt
"seguiría visible". Por eso el smoke verifica la causa raíz (dvh y font-size) y
queda pendiente la pasada manual en iOS/Android que pide G-P1-18.

**Veredicto del bloque: RECHAZADO en develop** por G-P1-18 (mobile), aunque el
juego funciona sin errores en desktop. Con `feat/terminal-ux` aplicado, 13/13
checks verdes.

---

## 8. Resumen de veredictos

| Bloque | Veredicto | Bugs que lo bloquean |
|---|---|---|
| Primer arranque / onboarding | PARCIAL | G-P1-17 |
| Actos 1–6 | **APROBADO** | observaciones G-P1-1/7/10 |
| Persistencia | RECHAZADO en develop | G-P1-7 y G-P1-6 (verdes en `fix/engine-p0`) |
| Feliz Jueves / Buen Finde | RECHAZADO (P0) | G-P0-1, G-P0-2 |
| Roguelike | RECHAZADO (P0) | G-P0-3 |
| Créditos / post-game | RECHAZADO | G-P1-15, G-P0-1 |
| Navegador (desktop) | **APROBADO** | — |
| Navegador (mobile 390×844) | RECHAZADO en develop | G-P1-18 (verde en `feat/terminal-ux`) |

Matriz completa, evidencia y archivo:línea en
`aspec/changes/production-ready/qa.md`.
