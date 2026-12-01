# QA — Signoff final de la Iteración 2 (DoD §6.2)

- **Change:** `production-ready`
- **Rama:** `test/qa-final-signoff` (base `origin/develop` @ `f688a11`, con #36, #39, #42, #43)
- **Fecha:** 2026-12-01
- **Autor:** QA-Coffee
- **Alcance escrito:** `e2e/**` y este archivo. Cero cambios en producción.
- **Entorno:** Windows 11, Node 26.13.0, npm 11.20.0, Edge 158 (CDP).
- **Veredicto:** **APROBADO por QA-Coffee** para el release a `main`.

---

## 1. Cómo se ejecutó (reproducible)

```powershell
cd C:\repos\CW-qa
npm.cmd test                                                            # 156/156 ✅
npm.cmd run test:angular                                                # 61/61 ✅
npm.cmd run test:e2e                                                    # 25/25 ✅
cd angular-app; npm.cmd run build                                       # 233 kB ✅ (<base href="./">)
cd ..; node e2e/browser-smoke.mjs --full                                # 15/15 ✅
```

| Suite | Comando | Resultado |
|---|---|---|
| Motor (raíz) | `npm.cmd test` | **156/156 ✅** (~112 s) |
| Angular | `npm.cmd run test:angular` | **61/61 ✅** (~20 s) |
| Harness E2E | `npm.cmd run test:e2e` | **25/25 ✅** |
| Build producción | `cd angular-app && npm.cmd run build` | ✅ 233 kB, `<base href="./">` |
| Smoke navegador | `node e2e/browser-smoke.mjs --full` | **15/15 ✅** (27 pasos de juego real) |

El harness corre en ~1,5 s con reloj simulado y `Math.random` sembrado; usa el
motor real (`game-engine.ts`), el parser real (`commands.ts`) y el loop del
servicio. El smoke usa Edge headless vía CDP, sin Playwright.

---

## 2. Resumen ejecutivo

| Bloque | Veredicto | Evidencia |
|---|---|---|
| Primer arranque / onboarding | **APROBADO** | `ayuda` abre con "EMPEZAR ACÁ" (1→6) |
| Actos 1–6 | **APROBADO** | 6/6 jefes derrotados, acto 6 |
| Combate con vida/derrota/expulsión | **APROBADO** | derrota expulsa, restaura vida y conserva daño |
| Persistencia (save/load/reset) | **APROBADO** | roundtrip, v6, boss a mitad, `load` sin save |
| Progreso offline | **APROBADO** | CPS × tiempo, tope 8 h, mínimo 60 s |
| Feliz Jueves / Favor de Oficina | **APROBADO** | 1.800 ticks = 30 min; nivel 5 en 5 ciclos |
| Roguelike | **APROBADO** | 5 eventos, victoria/derrota/retiro, anti-farm |
| Créditos y logro | **APROBADO** | 7 líneas + `Leyenda Cafetera` |
| Navegador desktop y mobile | **APROBADO** | 15/15; `100dvh`, 16 px, sin errores/404/NaN |
| Pipeline | **APROBADO** | `test:e2e` bloqueante, CI en PR, deploy serializado |

**Resultado global:** todas las suites verdes. No encontré bugs bloqueantes.

---

## 3. Matriz de casos

Leyenda: ✅ cumple · ❌ falla · ⚠️ cumple con observación.

### 3.1 Arranque, compras y alias ES

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-01 | Bienvenida y objetivo | Bienvenida + primer paso + prompt | `Bienvenido a Ancleto's Coffee World.` + `EMPEZAR ACÁ` en `ayuda` | ✅ |
| QA-02 | `ayuda` (help) | Lista bilingüe con arranque | 6 pasos de arranque + `=== COMANDOS ===` | ✅ |
| QA-03 | `estado` (status) | Café, CPS, vida, acto, jefes | `Café: … | CPS: … | Vida: 100/100 | … | Jefes derrotados: n/6` | ✅ |
| QA-04 | `trabajar` (work) | +20 café y cooldown | `Ganaste 20 café`; segundo intento no acredita | ✅ |
| QA-05 | `comprar maquina` | +1 CPS +1 carisma | Máquina Verde comprada | ✅ |
| QA-60 | Alias ES de la §9.3 | `ayuda`, `trabajar`, `comprar`, `mazmorras`, `explorar`, `pelear`, `guardar`, `cargar`, `historial`, `limpiar`, `creditos` | Todos ejecutan la acción canónica | ✅ |

> Observación menor: `historia` no es alias de `story` (el diseño §9.3 no define
> alias para `story`; `historial` es el historial de comandos). No bloquea.

### 3.2 Actos, combate y mazmorras

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-09..14 | Jefes 1..6 | Alcanzables y derrotables | ✅ 6/6, acto 6 | ✅ |
| QA-15 | Bloqueo de compra por acto | Bloquea y pide jefe | ✅ | ✅ |
| QA-16 | Aviso de jefe | Nombre visible + comando copiable | ✅ `… te espera en Sala de Reuniones` + `explore sala de reuniones` | ✅ |
| QA-18 | Mazmorra cerrada | Rechazo por acto | ✅ | ✅ |
| QA-19 | Monstruo por tile | Vida persiste, no se ataca a distancia | ✅ (QA-56) | ✅ |
| QA-58 | Derrota en combate | Expulsa, restaura vida, conserva daño y no pierde café | ✅ `inDungeon=false`, vida al máximo, jefe con daño | ✅ |

### 3.3 Persistencia y offline

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-21 | Roundtrip de save | Café, total, upgrades, `SAVE_VERSION` | ✅ v6 | ✅ |
| QA-22/23 | `cargar` con/sin save | Restaura / avisa sin mentir | ✅ `result.load` correcto | ✅ |
| QA-24 | Boss a mitad de pelea | Conserva daño | ✅ `200 → 199 → 199` | ✅ |
| QA-25/26 | `reiniciar` sin/con confirmar | Pide confirmación; resetea una vez | ✅ mensaje único | ✅ |
| QA-59 | Progreso offline | CPS × tiempo, tope 8 h, mínimo 60 s | ✅ 2 h acreditan 7.200 s; 20 h se cortan en 8 h; 30 s no acredita | ✅ |

### 3.4 Feliz Jueves / Favor de Oficina

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-27 | Desbloqueo | 6 jefes + 100.000 | ✅ | ✅ |
| QA-28 | Panel `jueves` | Hora, puntos, umbral, eventos, Finde | ✅ panel completo | ✅ |
| QA-55 | Reloj | 1.800 ticks × 30 s = 30 min | ✅ | ✅ |
| QA-30/31 | Post-game | 3.750 base; nivel 5 en 5 jueves | ✅ niveles 1→5, `postGameCompleted` | ✅ |
| QA-57 | Fallo por umbral | Nivel 4 (4.200) sin eventos: 3.750 < 4.200 | ✅ no Finde, retiene 1.125 (30 %) | ✅ |
| QA-32/33 | Finde | ×3 CPS por 10 min y cierre | ✅ | ✅ |

### 3.5 Roguelike

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-34 | Entrada sin post-game | Rechazo | ✅ | ✅ |
| QA-35 | Entrada con post-game | Run de 5 eventos, Reserva 80 | ✅ `PARTIDA ROGUELIKE #1` | ✅ |
| QA-36 | `arriesgar`/`cubrir` | Riesgo, costo, derrota posible | ✅ eventos con RR y puntos | ✅ |
| QA-37 | Cierre | Victoria con bonus; derrota/retiro sin bonus | ✅ `PARTIDA GANADA` y bonus al cerrar | ✅ |
| QA-38 | Anti-farmeo | 10 × entrar/retirarse no paga | ✅ `roguelikeWins` no cambia | ✅ |

### 3.6 Créditos, logro y estado final

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-39 | Créditos bloqueados | Rechazo con motivo | ✅ | ✅ |
| QA-40 | Créditos completos | 5–8 líneas + logro | ✅ 7 líneas | ✅ |
| QA-61 | Logro de historia | `Leyenda Cafetera` | ✅ en `achievements` y `lista logros` | ✅ |
| QA-41 | Estado final sano | Sin NaN/Infinity | ✅ `coffee 10.148.077 · total 10.246.036 · cps 601 · 6/6 · acto 6 · Finde 5 · postGame ✅` | ✅ |
| QA-54 | `story` | Mensaje completo y relectura | ✅ | ✅ |

### 3.7 Navegador (build de producción, `/Coffee-World/`)

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-42 | Build servido como Pages | 200, assets relativos | ✅ `<base href="./">`, 0 × 404 | ✅ |
| QA-43 | Sin errores | 0 consola/excepciones | ✅ 0/0 | ✅ |
| QA-44 | Juego real en UI | `--full`: 27 pasos (combate, 6 jefes, jueves, roguelike, créditos, guardar/cargar) | ✅ 27/27 marcadores | ✅ |
| QA-45 | HUD | `Café` sube tras trabajar | ✅ `0 → 20` | ✅ |
| QA-46 | Mobile 390×844 | Prompt visible, sin zoom/solapamiento | ✅ `promptBottom 832`, `100dvh`, 16 px | ✅ |
| QA-47/48 | Teclado mobile | `100dvh` + 16 px | ✅ | ✅ |
| QA-62 | Sin NaN en UI | Log/HUD sin `NaN`/`Infinity` | ✅ | ✅ |

> El smoke valida **copy visible al usuario a propósito**: es una prueba de UI de
> extremo a extremo. Las reglas se asertan por estado en `full-run.spec.ts`.

### 3.8 Pipeline (dueño DevOps)

| ID | Caso | Esperado | Obtenido | Estado |
|---|---|---|---|---|
| QA-49/50 | Suites | Motor 156, Angular 61 | ✅ | ✅ |
| QA-51 | Build | 233 kB, base relativa | ✅ | ✅ |
| QA-52/53 | CI | `test:e2e` bloqueante, PR y concurrency | ✅ | ✅ |

---

## 4. Bugs

| ID | Título | Estado |
|---|---|---|
| B-01 | Post-game inalcanzable (G-P0-1) | **Cerrado** (#36: 3.750 base, nivel 5 en 5 jueves) |
| B-02 | Jueves de 15 h (G-P0-2) | **Cerrado** (#26: 30 s/tick, 1.800 ticks) |
| B-03 | Roguelike stub (G-P0-3) | **Cerrado** (#39: run real de 5 eventos) |
| B-04 | Guion no se muestra (G-P0-4) | **Cerrado** (#26: mensaje completo + `story`) |
| B-05 | Vida del boss no persiste (G-P1-7) | **Cerrado** (#26) |
| B-06 | Avisos con clave interna (G-P1-1) | **Cerrado** (2.3: `displayName` + comando copiable) |
| B-07 | Feedback falso (G-P1-6) | **Cerrado** (#26) |
| B-08 | Créditos de una línea (G-P1-15) | **Cerrado** (2.4: 7 líneas) |
| B-09 | Mobile 100vh/14 px (G-P1-18) | **Cerrado** (#25) |
| B-10 | Onboarding (G-P1-17) | **Cerrado** (2.4: "EMPEZAR ACÁ") |
| B-11 | `jueves` sin panel (G-P1-11) | **Cerrado** (#26) |
| B-12 | `reset confirm` duplicado | **Cerrado** (2.4: un solo mensaje) |
| B-13 | CI sin PR/concurrency (P0-02/P0-03) | **Cerrado** (#19) |
| B-14 | `README.md` desactualizado (P1-04) | **Abierto** (Design): dice Motor 47 / Angular 60; la medición es 156 / 61 |

**No hay bugs bloqueantes abiertos.** B-14 es deuda de documentación de Design,
no de gameplay; no afecta el DoD §6.2.

Observaciones menores (no bloqueantes):
- `historia` no es alias de `story`; el diseño §9.3 no lo define.
- El mensaje de `reiniciar` sin confirmar dice `reset confirm` aunque el alias
  recomendado es `reiniciar confirmar` (cosmético).

---

## 5. Cobertura del harness y límites

**Cubre:** arranque, alias ES, compras, 6 jefes con navegación real, combate con
vida/derrota, persistencia real, migración v2→v6, offline con tope, jueves y
post-game, roguelike con victoria/anti-farm, créditos, logro, `NaN`/`Infinity`,
smoke de navegador con red/consola/mobile y flujo completo acelerado.

**No cubre:** teclado virtual real en iOS/Android (solo causa raíz; falta
dispositivo) y el deploy real a Pages (lo valida DevOps con la URL pública).

**Determinismo:** semilla `20261201`; el escenario de fallo del nivel 4 aísla los
eventos con `disableThursdayEvents` para verificar el umbral 4.200.

---

## 6. Veredicto final de QA — DoD §6.2

**APROBADO.** La partida se juega de principio a fin en el build de producción:
primer comando → compras → combate → jefes 1..6 → Feliz Jueves (5 niveles) →
roguelike → créditos con logro → offline → `guardar`/`cargar`/`reiniciar`.

| Compuerta | Veredicto | Evidencia |
|---|---|---|
| Partida completa de principio a fin | **APROBADO** | 25/25 E2E + 27/27 pasos en navegador |
| Persistencia | **APROBADO** | roundtrip v6, boss a mitad, `load` sin save |
| Feliz Jueves / post-game | **APROBADO** | 5 jueves, nivel 5, `postGameCompleted` |
| Roguelike | **APROBADO** | run real, victoria/derrota/anti-farm |
| Créditos y logro | **APROBADO** | 7 líneas + `Leyenda Cafetera` |
| Desktop y mobile | **APROBADO** | 15/15, 0 errores/404/NaN |
| Pipeline | **APROBADO** | suites y `test:e2e` verdes en CI |

Condición externa a QA: confirmar el teclado virtual en un dispositivo
iOS/Android real (G-P1-18, cerrado en #25) y actualizar `README.md` (B-14,
Design). Ninguna de las dos bloquea el gameplay.

---

## 7. Entregables de esta pasada

- `e2e/full-run.spec.ts`: +3 tests (alias ES, offline, derrota en combate) y
  aserción del logro `Leyenda Cafetera`.
- `e2e/browser-smoke.mjs`: comandos ES por defecto y modo `--full` con 27 pasos
  reales en el build de producción.
- `e2e/artifacts/browser-smoke.json`: última corrida `--full`, `baseCommit
  f688a11`, 15/15 checks.
- `e2e/README.md`: protocolo actualizado (jueves 2.1, roguelike 2.2, combate,
  offline, alias y créditos).
