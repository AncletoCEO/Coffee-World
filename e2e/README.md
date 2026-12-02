# Protocolo E2E — Coffee World (signoff Iteración 2)

Este directorio es el arnés de QA. Permite **jugar la partida completa de forma
reproducible** (a mano y en automatización), y deja evidencia numérica.

- **Bajo prueba:** `origin/develop` @ `f688a11` (2026-12-01), con #43 (2.4),
  #42 (2.3), #39 (2.2), #36 (2.1), #33/#34, #25, #26 y #19 mergeados.
- **Motor:** `angular-app/src/app/game-engine/{game-engine,commands,content}.ts`.
- **Dueño de este directorio:** QA-Coffee. No se toca código de producción.
- **Resultado:** 25/25 tests E2E y smoke **15/15** con `--full` (27 pasos de
  juego real). Veredicto APROBADO. Detalle en
  `aspec/changes/production-ready/qa.md`.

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
cd ..; node e2e/browser-smoke.mjs --full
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
| 1.2 | `ayuda` | Arranque accionable + comandos | `=== EMPEZAR ACÁ ===` con 6 pasos y luego `=== COMANDOS ===` bilingüe | ✅ |
| 1.3 | `estado` | Café/CPS/vida/acto, `0/6` | `Café: 0 | CPS: 0 | Vida: 100/100` · `Acto 1… (0%) | Jefes derrotados: 0/6` |
| 1.4 | `trabajar` | +20 café | `Ganaste 20 café.` |
| 1.5 | `trabajar` (de nuevo) | Rechazo por cooldown | `Esperá 5s…` |
| 1.6 | `comprar maquina` | +1 CPS +1 carisma | `Máquina Verde` comprada |
| 1.7 | `comprar charlas` | Error por falta de café | `No tienes suficiente café…` |
| 1.8 | `story` | Lista del guion desbloqueado | `=== GUION DESBLOQUEADO ===` |

**Observado:** el onboarding abre con "EMPEZAR ACÁ" y `trabajar` como primer paso
accionable (G-P1-17 cerrado en 2.4).

---

## 2. Actos 1–6 (historia)

### 2.1 Regla de avance

1. Producir café hasta `totalCoffee >= boss.spawnAt` del acto actual.
2. Entrar a la dungeon: `explore <alias>`.
3. Caminar hasta la casilla `B` con `ir norte|sur|este|oeste`.
4. `fight` cada 2 s hasta bajar la vida a 0.
5. Al ganar, sube el acto y se abre la dungeon siguiente.

Daño al jefe: `max(14, floor((carisma + fuerza) * 0.6))`. El jefe que sobrevive
contrataca y baja `playerHealth`; al llegar a 0 te expulsa de la mazmorra,
restaura la vida y conserva el daño del jefe. Comprar queda bloqueado al llegar
al fin del acto hasta derrotar al jefe.

### 2.2 Recetas por acto

| Acto | Jefe | `spawnAt` | Entrada | Camino hasta `B` |
|---|---|---|---|---|
| 1 | Damián Rebelde (200 HP) | 2.400 | `explorar sala de reuniones` | `ir norte` |
| 2 | Crisis de Arganaraz (400 HP) | 8.100 | `explorar cafeteria oscura` | `ir norte` · `ir este` · `ir norte` · `ir este` |
| 3 | Esbirro de Lucía (600 HP) | 17.100 | `explorar casa damian` | `ir norte` · `ir este` · `ir este` · `ir este` |
| 4 | Sonrisa Inquebrantable (1.000 HP) | 27.100 | `explorar bodega secreta` | `ir norte` · `ir este` · `ir este` · `ir este` |
| 5 | Niebla Azul (1.500 HP) | 47.100 | `explorar posada perros` | `ir norte` · `ir este` |
| 6 | Lucía Final (3.000 HP) | 47.500 | `explorar oficina central` | `ir norte` · `ir norte` · `ir este` |

Los **hitos de CPS** se acreditan al cruzar 100/400/750/1.000 de café total (+1/+1/+2/+2 CPS, +6 total), una vez por partida; el recorrido E2E puede llegar con `settotal` y verificar el CPS en `status`.

### 2.3 Qué se observa (transcripción literal)

```
⚔️ Damián Rebelde te espera en Sala de Reuniones.        ← displayName + comando copiable (G-P1-1 cerrado)
   Escribí: explore sala de reuniones
explorar sala de reuniones
  Entrando a Sala de Reuniones...
  ⚔️ BOSS DETECTADO: Damián Rebelde está esperándote en esta dungeon.
ir norte
  ⚔️ ¡Encuentras a Damián Rebelde! Usa 'pelear'.
  👑 Boss: Damián Rebelde (200/200 HP)
pelear
  ¡Atacas a Damián Rebelde! Daño: 14. Vida: 186/200      ← daño mínimo §9.1
  ⚔️ Damián Rebelde contrataca: -18 de vida (82/100)
```

### 2.4 Resultado observado (harness, semilla 20261201)

El harness derrota a los 6 jefes navegando los mapas reales y confirma `6/6` y
acto 6. Los golpes y tiempos exactos dependen del build que arma el bot y se
imprimen en cada corrida; con §9.1 el peor caso ya no es una pelea de 200 golpes:
el daño mínimo es 14 al jefe y el jefe contrataca.

**Veredicto del bloque: APROBADO.**

---

## 3. Persistencia: `save` / `load` / recarga a mitad de jefe / `reset confirm`

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 3.1 | `guardar` (save) | Confirma y guarda | `Partida guardada.` (`SAVE_VERSION = 6`) |
| 3.2 | Recargar (F5) | Restaura y avisa | Estado restaurado + `Partida cargada…` (sin repetir bienvenida) |
| 3.3 | `cargar` (load) con partida | Carga el save | `Partida cargada. Café: … | CPS: … | Acto …` |
| 3.4 | `cargar` **sin** partida | Avisar que no hay nada | `No hay partida guardada. Escribí "save" para crear una.` ✅ |
| 3.5 | Pelear el jefe 1, bajarle vida y recargar | Persiste el daño | ✅ `200 → 199 → 199`: el daño se sincroniza en `state.bosses` y vuelve al pisar `B` (G-P1-7) |
| 3.6 | `salir` (exit) en mitad de pelea y volver | Conserva daño | ✅ mismo mecanismo |
| 3.7 | `reiniciar` (reset) | Pide confirmación | `Esto borra toda la partida. Escribí "reset confirm".` |
| 3.8 | `reiniciar confirmar` | Resetea una vez | ✅ un solo mensaje (`Juego reseteado.`) + apertura |
| 3.9 | Save viejo (`SAVE_VERSION - 1`) | Migra y defaultea campos | ✅ v5→v6: conserva café/Finde y agrega `playerHealth`/`lastSeen` |

**Veredicto del bloque: APROBADO.** Tests: roundtrip con
`serializeState`/`deserializeState`, jefe a mitad de pelea, `load` sin partida,
migración v5→v6 y offline.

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

Implementado en 2.2: run de 5 eventos, Reserva 80, victoria/derrota/retiro y
bonus solo al cerrar.

| # | Comando | Esperado (design) | Observado |
|---|---|---|---|
| 5.1 | `roguelike` sin post-game | Rechazo claro | `❌ Debes completar el post-game para el modo roguelike.` |
| 5.2 | `roguelike` con post-game | Run de 5 eventos con Reserva 80 | `🎮 PARTIDA ROGUELIKE #1 — 5 eventos, 80 de Reserva` |
| 5.3 | `arriesgar` / `cubrir` | Riesgo, costo, derrota posible | ✅ eventos con RR/puntos; la Reserva puede llegar a 0 |
| 5.4 | Cierre | Victoria paga bonus; derrota/retiro no | ✅ `PARTIDA GANADA` con bonus; derrota y retiro sin bonus |
| 5.5 | 10 × entrar/retirarse | Sin farmeo | ✅ `roguelikeWins` no cambia y el CPS no sube |

**Veredicto del bloque: APROBADO** (G-P0-3 cerrado por #39).

---

## 6. Créditos y estado final

| # | Paso | Esperado | Observado |
|---|---|---|---|
| 6.1 | `creditos` antes de terminar | Bloqueado con motivo | `Los créditos se desbloquean al derrotar a los 6 jefes y llegar a 100.000…` |
| 6.2 | `creditos` con 6 jefes y 100.000 | 5–8 líneas + logro | ✅ 7 líneas (`ANCLETO'S COFFEE WORLD`, reparto, epílogo) |
| 6.3 | Logro | `Leyenda Cafetera` | ✅ en `lista logros` |
| 6.4 | Estado final (harness, 5 jueves) | Post-game completado | `coffee 10.148.077 · total 10.246.036 · cps 601 · 6/6 · acto 6 · 26 logros · jueves ✅ · Finde nivel 5 · postGame ✅ · sin NaN` |

**Veredicto del bloque: APROBADO.**

---

## 7. Smoke en navegador (build de producción)

`e2e/browser-smoke.mjs` levanta `dist/angular-app/browser` bajo
`/Coffee-World/`, abre Edge/Chrome headless (CDP, sin Playwright), escribe
comandos con teclado real y mide. Por defecto hace el smoke básico con alias ES
(`ayuda`, `estado`, `trabajar`); con `--full` corre además 27 pasos de juego real
(combate, 6 jefes, Feliz Jueves, roguelike, créditos y logro, guardar/cargar,
historial y reiniciar).

| Check | Resultado |
|---|---|
| `index.html` con `<base href="./">` | ✅ |
| La terminal renderiza (`#cli-input`) | ✅ |
| `ayuda` (help) responde | ✅ |
| `estado` (status) responde con café y vida | ✅ |
| `trabajar` (work) responde (`Ganaste 20 café`) | ✅ |
| HUD se actualiza tras `trabajar` | ✅ `Café: 0 → 20` |
| Flujo `--full` (27 pasos) | ✅ 27/27 marcadores |
| Sin `NaN`/`Infinity` en log o HUD | ✅ |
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

**Veredicto del bloque: APROBADO** (15/15 con `--full`). Pendiente la
confirmación del teclado en un dispositivo real.

---

## 8. Resumen de veredictos

| Bloque | Veredicto | Notas |
|---|---|---|
| Primer arranque / onboarding | **APROBADO** | "EMPEZAR ACÁ" en `ayuda` |
| Actos 1–6 y combate | **APROBADO** | 6/6, derrota/expulsión con vida |
| Persistencia y offline | **APROBADO** | v6, boss a mitad, offline con tope 8 h |
| Feliz Jueves / Buen Finde | **APROBADO** | nivel 5 en 5 jueves |
| Roguelike | **APROBADO** | run real, anti-farm |
| Créditos / post-game | **APROBADO** | 7 líneas + `Leyenda Cafetera` |
| Navegador (desktop y mobile 390×844) | **APROBADO** | 15/15, sin errores/404/NaN; falta dispositivo real |
| Pipeline | **APROBADO** | `test:e2e` bloqueante + concurrency |

Deuda ajena a QA: `README.md` raíz sigue con conteos viejos (B-14, Design).
Matriz completa y veredicto final en `aspec/changes/production-ready/qa.md`.
