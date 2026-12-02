# Post-game y roguelike — reglas, valores y textos finales

Iteración 1 de diseño. Fecha: 2026-12-01. Dueño del documento: Design-Coffee.
Alcance: fija reglas, números y copy para G-P0-1, G-P0-2, G-P0-3, G-P1-12, G-P1-13,
G-P1-15, G-P1-17, G-P1-1, G-P1-10 y los textos de §5.5 del `CONTRACT.md`.

Este documento **no modifica código**. Las constantes y strings de §6 son propuesta de
contenido para que Dev los implemente en `content.ts`, `game-engine.ts`, `commands.ts` y
`game-engine.service.ts` según la propiedad de archivos de §2 del contrato.

Regla de estilo: todo el texto de juego usa **voseo** ("escribí", "comprá", "tenés") y
**español rioplatense**. Los identificadores internos (`salaReuniones`) nunca se muestran.

---

## 1. Resumen ejecutivo y prioridad

| Bloque | Qué fija | Prioridad |
|---|---|---|
| §2 Feliz Jueves | Ritmo, umbrales, puntos, eventos, Favor de Oficina, verificación | **P0 imprescindible** |
| §3 Roguelike | Run de 5 eventos, Reserva, derrota/victoria, anti-farm, textos de eventos | **P0 imprescindible** |
| §4.1–4.4 | Desbloqueo, intro, panel, Finde, reset, créditos | **P0 imprescindible** (textos que bloquean el loop) |
| §4.5–4.7 | Boss, errores, onboarding/help | **P1** |
| §5.1–5.2 | Spawns de bosses, diálogos reubicados, claves vs. `displayName` | **P0** para spawns/claves; P1 para el resto del guion |
| §5.3 | Voseo, tildes y glosario | **P1** en mensajes de sistema; P2 en el corpus viejo |
| §6 | Constantes y shapes exactos | Referencia para Dev |
| §9 | Addendum I2: combate, offline, alias y P2 | **P1** (desbloquea 2.3/2.4) |

**Definición de terminado de esta iteración:** Dev puede implementar §2, §3 y §9 sin inventar
ningún número ni texto, y §2.6/§3.4 cierran con las cuentas de este documento.

---

## 2. Balance del Feliz Jueves

### 2.1 Ritmo y reloj

El loop sigue corriendo cada **1 segundo real** (`setInterval(1000)`), pero el reloj del
jueves avanza **30 segundos de juego por tick**:

```
THURSDAY_START = 32.400        // 09:00
THURSDAY_END   = 86.400        // 24:00
THURSDAY_TICK_SECONDS = 30     // +30 de reloj por cada tick real de 1 s
Jueves completo = (86.400 − 32.400) / 30 = 1.800 s = 30 min reales
```

- Un jueves dura **30 min reales exactos** (dentro del rango 30–45 min del contrato).
- El reloj **se pausa** durante el Buen Finde y durante el cierre de pestaña (no hay
  catch-up del jueves; el catch-up offline de G-P1-14 solo aplica a la producción de café).
- Reloj mostrado: `HH:MM` del jueves, más "faltan Xh Ym" calculado con el ritmo nuevo.
- El jueves **no se puede abandonar**: `jueves` activa/consulta; una vez activo, termina a
  las 24:00. (Si el jugador cierra la pestaña, el reloj queda donde estaba y sigue al volver.)

### 2.2 Puntuación: de dónde salen los puntos

`buenFindePoints` es la **puntuación del jueves en curso**. Se resetea a 0 al subir de nivel
y se conserva al 30% al fallar (ver 2.3). Fuentes:

| Fuente | Valor | Cuándo se acredita | Tope |
|---|---|---|---|
| **Supervivencia** | **+250 por hora de juego completada** | Al cruzar cada hora del reloj (10:00, 11:00 … 24:00) | 15 h → **3.750** |
| **Maldición superada** | **+120 / +90 / +150** según el evento (tabla 2.4) | Cuando la maldición **termina sola**, no al empezar | Sin tope (limitado por 1 activa por tipo) |
| **Mejora comprada** | **+30** | Al comprar cualquier mejora durante el jueves | **10 compras → 300** |
| **Finde alcanzado** | **+0** (el Finde no puntúa) | — | — |

No se dan puntos por usar bendiciones ni por café de emergencia: esas acciones se pagan con
**Favor de Oficina** (§2.5), no con la puntuación que destraba el Finde.

**Sin puntos por jefes.** Al desbloquear el Jueves ya derrotaste a los 6, así que
`derrotar_boss` es inalcanzable durante el jueves. Se elimina de `THURSDAY_POINTS` y la
llamada en `fightBoss`; si en el futuro hay jefes de jueves, se define un valor explícito.

Implementación: agregar `points` al evento activo y acreditar en el tick en que
`duration` llega a 0 (no en `triggerThursdayEvent`). La hora se acredita comparando
`floor((thursdayTime − 32.400) / 3.600)` contra `thursdayHoursScored`.

### 2.3 Umbrales y regla de fallo

```
FRIDAY_THRESHOLDS = [1.000, 1.800, 2.600, 3.400, 4.200]   // índice = fridayLevel (0..4)
getRequiredFridayPoints(state) = FRIDAY_THRESHOLDS[min(state.fridayLevel, 4)]
POST_GAME_COMPLETION_FRIDAY_LEVEL = 5
```

- **Éxito** (puntos ≥ umbral a las 24:00): `fridayLevel += 1`, `buenFindePoints = 0`,
  arranca el Buen Finde de 10 min. Se sube **un nivel por jueves**.
- **Fallo** (puntos < umbral): `buenFindePoints = floor(puntos × 0,30)`,
  `thursdayTime = 32.400`, se limpian los eventos y se vuelve a intentar.
- **Nunca hay pérdida acumulativa entre niveles**: el éxito resetea la puntuación y el
  umbral depende solo de `fridayLevel`. Esto elimina el pozo que hoy converge (G-P0-1).
- **Buen Finde**: `FRIDAY_DURATION_MS = 600.000` (10 min reales), CPS ×3. El reloj del
  jueves está pausado; al terminar se vuelve a 09:00 con 0 puntos.
- Después del nivel 5, cada jueves extra sigue pidiendo 4.200 y da un "Finde de exhibición":
  sube `fridayLevel` para estadísticas (sin contenido nuevo) y mantiene el ×3.

**Intención de diseño:** el Jueves es una carrera de 5 ciclos (tour narrativo), no un muro de
dificultad; la tensión viene de los eventos y de no dejar maldiciones colgadas. El desafío
rejugable vive en el roguelike (§3).

### 2.4 Eventos del jueves

Chequeo cada **60 s reales** (60 ticks), probabilidad **0,55**. Son **30 chequeos** por
jueves → **16,5 eventos esperados**. Distribución: 75% maldiciones, 25% bendiciones.
**Máximo 1 evento activo por tipo**: si el tipo sorteado ya está activo, se descarta ese
chequeo (no se reemplaza por otro tipo, para que la cuenta de 2.6 sea conservadora).

**Duración en ticks, no en segundos de reloj.** `content.ts` guarda las duraciones como
ticks del loop y **1 tick = 1 s real**. Por eso se cargan **240 / 180 / 120 / 120 / 180
ticks** (4 / 3 / 2 / 2 / 3 min reales) y el chequeo es cada **60 ticks** (30 por jueves).
El reloj del jueves avanza 30 s de juego por tick (§2.1), pero las duraciones de evento no
se escalan: se cuentan en ticks reales.

| Evento | Tipo | Efecto | Duración (ticks = s reales) | Puntos al terminar | Prob. |
|---|---|---|---|---|---|
| Reunión Improvisada | maldición | CPS ×0,5 | 240 (4 min) | **+120** | 0,30 |
| Mail del Jefe | maldición | cooldown de correo ×2 | 180 (3 min) | **+90** | 0,25 |
| Café Agotado | maldición | CPS ×0,3 | 120 (2 min) | **+150** | 0,20 |
| Hora Feliz | bendición | CPS ×2,0 | 120 (2 min) | 0 | 0,15 |
| Home Office | bendición | CPS ×1,5 | 180 (3 min) | 0 | 0,10 |

Reglas:
- Duración máxima: **240 ticks (240 s reales / 4 min)**, por debajo del tope de 5 min de
  G-P1-12.
- Los efectos se aplican **multiplicativamente** solo entre eventos de distinto tipo; como
  hay 1 por tipo, el peor caso real es ×0,5 × 0,3 = **×0,15** y dura como máximo mientras
  se solapan (≤ 4 min), no media hora.
- Los puntos se acreditan **al expirar**. Si el jueves termina con una maldición activa, esa
  maldición no paga: es la tensión de "no dejar eventos colgados".
- Texto al activarse: `⚠️ Reunión Improvisada: -50% CPS por 4 min.` (y equivalente por evento).
- Texto al expirar: `✅ Sobreviviste Reunión Improvisada: +120 puntos.`

**Copy final de los 5 eventos (`onStart` / `onEnd`)** — cierra el `TODO(design)` de #36;
estos strings son los definitivos:

| Evento | `onStart` | `onEnd` |
|---|---|---|
| Reunión Improvisada | `⚠️ Reunión Improvisada: -50% CPS por 4 min.` | `✅ Sobreviviste Reunión Improvisada: +120 puntos.` |
| Mail del Jefe | `📧 Mail del Jefe: cooldown de correo ×2 por 3 min.` | `✅ Sobreviviste Mail del Jefe: +90 puntos.` |
| Café Agotado | `☕ Café Agotado: -70% CPS por 2 min.` | `✅ Sobreviviste Café Agotado: +150 puntos.` |
| Hora Feliz | `🎉 Hora Feliz: +100% CPS por 2 min.` | `✅ Terminó Hora Feliz.` |
| Home Office | `🏠 Home Office: +50% CPS por 3 min.` | `✅ Terminó Home Office.` |

### 2.5 Favor de Oficina (bendición y emergencia)

Moneda separada para que las acciones no compitan con el umbral del Finde (G-P1-13).

```
favorOficina (FO): entero, arranca en 0, tope 200.
Gana: +10 por maldición superada (al expirar), +15 por completar el jueves (haya o no Finde),
      +25 extra si además alcanzás el Finde.
Bendición ("blessing"): cuesta 30 FO → CPS ×2 durante 600 ticks (10 min reales).
Café de emergencia ("emergency"): cuesta 20 FO → +100 + (CPS × 60) de café.
```

- El tope **200** se aplica **en cada suma** (cada ingreso clampea a 200). Un jueves normal
  **sin arrastre** cierra en **160** (120 + 15 + 25) sin recorte; el margen de 40 absorbe un
  jueves con 16 maldiciones. Si venías con saldo alto, el excedente se pierde al llegar a 200.
- Con 160 FO alcanza para **3 bendiciones (90) + 3 emergencias (60)** en el mismo jueves, con
  10 de resto. El FO que sobra se acumula hasta 200 (no se resetea entre jueves).
- **Bendición: máximo 1 activa.** Si ya hay una, `blessing` rechaza el uso y no descuenta FO.
- **Emergencia: cooldown de 300 s** entre usos (`emergencyCooldownUntil`), para que no se
  spammee con el FO acumulado.
- La emergencia suma a `coffee` **pero no a `totalCoffee`**: es un rescate, no progreso.
- `blessing`/`emergency` requieren jueves **activo** (reloj > 0 y < 24:00), no solo
  desbloqueado, y FO suficiente. El panel `jueves` muestra el FO disponible.

### 2.6 Verificación numérica (debe cerrar)

**Jueves esperado (30 min, esperanza con 12,375 maldiciones):**

```
Chequeos:            30
Eventos:             30 × 0,55             = 16,5
Maldiciones:         16,5 × 0,75           = 12,375
Puntos por maldición: 0,40×120 + 0,33×90 + 0,27×150 = 118,0
Puntos de eventos:   12,375 × 118          = 1.460
Puntos de supervivencia: 15 h × 250        = 3.750
Puntos de mejoras:   10 × 30               =   300
TOTAL ESPERADO (E):                         = 5.510
Umbral nivel 5:                             = 4.200
Margen:              5.510 − 4.200         = 1.310  (+31,2%)
```

> El cuadro es una **esperanza** (12,375 maldiciones). Con **12 maldiciones exactas** el
> total siempre es múltiplo de 30: `3.750 + 300 + 30(4a+3b+5c)`. El reparto **5 Reunión +
> 4 Mail + 3 Café** da `5×120 + 4×90 + 3×150 = 1.410`, o sea **5.460**; **5.466 no es
> alcanzable** porque 1.416 no es múltiplo de 30. El test 2 usa 5.460.
> No se suman puntos por jefes: `derrotar_boss` se elimina por inalcanzable (§2.2).

**Caso conservador (10 maldiciones: 3 Reunión + 4 Mail + 3 Café, sin compras):**

```
Maldiciones: 360 + 360 + 450 = 1.170
Supervivencia:                3.750
Total:                        4.920  > 4.200  ✔
```

**Piso absoluto (0 eventos, 0 compras):** `3.750`. Solo el nivel 5 (4.200) puede fallar:

```
Intento 1: 3.750 < 4.200 → falla; arrastre = floor(3.750 × 0,30) = 1.125
Intento 2: 1.125 + 3.750 = 4.875 ≥ 4.200 → pasa
```

**Tiempo hasta nivel 5:**

```
5 jueves × 30 min + 5 Findes × 10 min = 200 min (3 h 20) si no falla ningún nivel.
Peor caso (solo falla el nivel 5, una vez): 6 jueves + 5 Findes = 230 min (3 h 50).
```

**Por qué el ciclo no converge:** la puntuación se resetea a 0 al subir de nivel y el umbral
es fijo por nivel; el fallo solo deja un arrastre del 30% para el intento siguiente. Como el
piso (3.750) supera `0,70 × 4.200 = 2.940`, **ningún nivel puede fallar dos veces**. El
peor caso está acotado a 230 min y el esperado es 200 min.

**Tests que Dev debe escribir:**

1. `tickThursday` avanza el reloj 30 por tick; 1.800 ticks completan el jueves.
2. Con 12 maldiciones en el reparto **5 Reunión + 4 Mail + 3 Café** (1.410 puntos) y 10
   compras, el total es **5.460** (1.410 + 3.750 + 300) y se alcanzan los 5 niveles. 5.510 es
   la esperanza con 12,375; 5.466 no es alcanzable (1.416 no es múltiplo de 30).
3. Un jueves con 0 eventos y 0 compras deja 3.750; al fallar el nivel 5, el arrastre es
   1.125 y el segundo intento pasa.
4. Una maldición activa no se duplica; sus puntos se acreditan al expirar, no al empezar.
5. Los eventos se cargan con duración **240/180/120/120/180 ticks** y el chequeo corre cada
   **60 ticks**: 30 chequeos por jueves. 1 tick = 1 s real (el reloj del jueves sí avanza 30 s
   de juego por tick).
6. FO: 12 maldiciones + cierre + Finde = **160** (tope 200, no se clampea a 120); una segunda
   bendición con una activa se rechaza sin descontar FO; la emergencia respeta 300 s.

---

## 3. Spec del roguelike (G-P0-3)

### 3.1 Estructura de la run

- Se desbloquea con `postGameCompleted = true` (nivel 5 de Finde).
- Una run son **5 eventos fijos, en orden**, resueltos con `risk` o `safe`.
- Recurso propio: **Reserva (RR)**, arranca en **80**. No toca `coffee` ni `totalCoffee`.
- Cada evento tiene dos opciones; la run se resuelve evento por evento.
- **Derrota inmediata** si `RR ≤ 0` al resolver un evento.
- **Victoria** si se resuelven los 5 eventos con `RR > 0`.
- La run se cierra **automáticamente** al resolver el evento 5: no queda abierta.
- `endrun` antes del evento 5 = **retiro voluntario**: 0 recompensa y cooldown de 10 min.
- El estado de la run se persiste (se puede cerrar la pestaña y continuar).

### 3.2 Los 5 eventos

Valores: `RR` = Reserva, `PTS` = puntuación de la run. `random()` inyectado, uniforme [0,1).

**1. Reunión Urgente**
> "Ancleto convoca una reunión que pudo ser un mail. La sala huele a café recalentado."

| Opción | Efecto |
|---|---|
| **A) Colgar y seguir produciendo** (`risk`) | 55%: `+25 PTS` — "Colgaste. El café siguió saliendo: +25 puntos." / 45%: `−20 RR` — "Ancleto lo notó. −20 de Reserva." |
| **B) Asistir y cubrirte** (`safe`) | `−15 RR`, `+10 PTS` — "Fuiste, asentiste y volviste. −15 de Reserva, +10 puntos." |

**2. Correo del Jefe**
> "Un mail con 47 destinatarios y un 'urgente' en el asunto. Nadie sabe qué pide."

| Opción | Efecto |
|---|---|
| **A) Responder con copia a todos** (`risk`) | 60%: `+10 RR`, `+20 PTS` — "Quedaste como el que resuelve: +10 de Reserva, +20 puntos." / 40%: `−25 RR` — "Respondiste a todos y a nadie: −25 de Reserva." |
| **B) Archivar** (`safe`) | `−10 RR`, `+5 PTS` — "Archivado. −10 de Reserva, +5 puntos." |

**3. Falla de Maquinaria**
> "La Máquina Verde escupe vapor y un ruido que no está en el manual."

| Opción | Efecto |
|---|---|
| **A) Arreglarla a mano** (`risk`) | 50%: `+30 PTS` — "La máquina ronronea otra vez: +30 puntos." / 50%: `−30 RR` — "Te llevaste un susto y una quemadura: −30 de Reserva." |
| **B) Llamar al técnico** (`safe`) | `−20 RR`, `+15 PTS` — "El técnico vino, cobró y la dejó andando: −20 de Reserva, +15 puntos." |

**4. Oportunidad de Boost**
> "Matías ofrece duplicar el turno de la máquina. Suena a trampa y a café gratis."

| Opción | Efecto |
|---|---|
| **A) Doble turno** (`risk`) | 65%: `+20 RR`, `+20 PTS` — "El turno rindió: +20 de Reserva, +20 puntos." / 35%: `−15 RR` — "La máquina pidió auxilio: −15 de Reserva." |
| **B) Cobrar el favor** (`safe`) | `+10 RR`, `0 PTS` — "Matías te debe una: +10 de Reserva." |

**5. Jefe Sorpresa**
> "La puerta se abre sin golpear. Es tu jefe, con una sonrisa que ya viste en el Acto 4."

| Opción | Efecto |
|---|---|
| **A) Enfrentarlo** (`risk`) | 50%: `+50 PTS` — "Se fue sin decir nada: +50 puntos." / 50%: `−35 RR` — "Te dejó hablando solo: −35 de Reserva." |
| **B) Negociar** (`safe`) | `−25 RR`, `+25 PTS` — "Negociaste un aplazamiento: −25 de Reserva, +25 puntos." |

**Presentación de cada evento (final, cierra el `TODO(design)` de `describeRogueEvent`):**

```
🎮 Evento {i}/5 — {nombre}
"{intro}"
Arriesgar (risk): {label} — {p}% {good} / {100−p}% {bad}
Cubrirte (safe): {label} — {outcome}
Reserva: {rr} | Puntos: {pts}
```

- `{i}` es 1-based; `{nombre}` es el nombre del evento.
- `{good}`/`{bad}` muestran solo los deltas distintos de 0 (`+25 PTS`, `−20 RR`); si ambos son
  0, `sin cambios`.
- `{outcome}` de `safe` muestra su delta: `−15 RR +10 PTS`, `+10 RR` o `−25 RR +25 PTS`.
- La línea de estado va siempre al final, después de las dos opciones.

**Apertura de la run:**

```
🎮 PARTIDA ROGUELIKE #{n} — 5 eventos, 80 de Reserva.
Cada evento tiene dos opciones: arriesgar (puede salir mal) o cubrirte (gasta Reserva).
Escribí "risk" para arriesgar o "safe" para cubrirte.
```

**Cierre — victoria:**

```
🏁 PARTIDA GANADA: sobreviviste los 5 eventos con {rr} de Reserva y {pts} puntos.
Bonus permanente: +{2|4}% CPS. Bonus acumulado: +{total}%.
```

**Cierre — derrota:**

```
💀 PARTIDA PERDIDA en "{evento}": la Reserva llegó a 0.
Sin bonus esta vez. Próximo intento en 5 minutos.
```

**Cierre — retiro:**

```
🚪 Te retiraste. Sin recompensa.
Próximo intento disponible en 10 minutos.
```

### 3.3 Recompensa, derrota y anti-farm

```
Victoria:  +2% CPS permanente.
           Si runScore ≥ 70 → +4% en total (2% base + 2% extra).
           Cap acumulado: +40% (persistentBonuses.cps = 1 + min(0.40, bonus)).
Derrota:   0% y mensaje con el evento que la causó. No toca el guardado principal.
Retiro:    0% y cooldown de 10 min (roguelikeCooldownUntil).
Entrada:   no da nada. roguelikeRuns se incrementa al entrar (estadística),
           roguelikeWins solo al ganar. El bonus se aplica SOLO al cerrar con victoria.
```

- Entrar y salir 10 veces no cambia el CPS: el bonus depende de `roguelikeWins`, no de
  `roguelikeRuns`, y `endrun` no acredita victoria (test obligatorio).
- `enterRoguelikeMode` rechaza si hay una run activa o si el cooldown está vigente.
- `persistentBonuses.cps` se sigue aplicando en `calculateEffectiveCPS`; el HUD debe mostrar
  el multiplicador efectivo (G-P1-4).
- Se deprecia `nextRunMultiplier` (queda en 1.0 por compatibilidad de saves; no se usa).

### 3.4 Verificación numérica

```
Camino seguro (5 veces `safe`):
  RR: 80 −15 −10 −20 +10 −25 = 20 > 0 → victoria
  PTS: 10 + 5 + 15 + 0 + 25 = 55 → +2% CPS

Camino de riesgo esperado (5 veces `risk`):
  RR esperada: 80 −9 −4 −15 +7,75 −17,5 = 42,25 > 0 → victoria
  PTS esperados: 13,75 + 12 + 15 + 13 + 25 = 78,75 → +4% CPS

Derrota posible (mala suerte en 1, 2, 3 y 4):
  RR: 80 −20 −25 −30 −15 = −10 → derrota antes del evento 5
```

- Una run son 5 comandos: ~1–2 min. Para el cap +40% hacen falta 10 victorias perfectas
  (~20 min) o 20 victorias seguras (~40 min).
- No hay farmeo por entrar/salir: el ingreso es 0 y el retiro tiene cooldown.

**Tests que Dev debe escribir:**

1. Camino seguro completo → victoria, `roguelikeWins` +1, bonus +2%.
2. Secuencia de fallos 1-2-3-4 → derrota, sin bonus.
3. 10 × (`enter` + `endrun`) → `roguelikeWins` sigue en 0 y `persistentBonuses.cps` en 1,0.
4. El bonus se aplica en `calculateEffectiveCPS` después de la victoria.

---

## 4. Textos finales (copiar a `content.ts`)

Convención: `{...}` son placeholders que Dev interpola. Voseo y tildes ya aplicados.

### 4.1 Desbloqueo e intro del Feliz Jueves

**Al desbloquear (6 bosses + 100.000 de café total):**

```
🎉 ¡FELIZ JUEVES MODE DESBLOQUEADO!
El imperio está a salvo, pero el reloj sigue marcando jueves.
Escribí "jueves" para entrar al Jueves Eterno.
```

**Primera activación (`jueves`, reloj en 0):**

```
⏰ FELIZ JUEVES MODE — 09:00
Ancleto te mira desde su taza rota: "Excelente trabajo, campeón. Pero… ¿sabías que el jueves nunca termina?"
Tenés 15 horas de oficina (30 minutos reales) para juntar 1.000 puntos de Buen Finde y llegar al finde.
Sobreviví las maldiciones, usá tu Favor de Oficina y no dejes eventos colgados.
```

**Jueves ya activo (`jueves` con reloj > 0):**

```
⏰ FELIZ JUEVES — {HH:MM} (faltan {Xh Ym})
Buen Finde: {puntos}/{umbral} puntos | Nivel {n}
Favor de Oficina: {fo}/200
Eventos activos:
{lista o "Ninguno. Aprovechá para producir."}
Próximo hito: nivel {n+1} con {umbral} puntos.
```

Si `fridayLevel ≥ 5`, la última línea cambia a:
`Nivel máximo (5). Cada jueves extra es un Finde de exhibición.`

**Finde activo (`jueves` con `fridayUnlocked = true`):**

```
🍹 BUEN FINDE ACTIVO — CPS ×3 | quedan {mm}:{ss}
Favor de Oficina: {fo}/200 | Nivel {n} de Finde
Al terminar volvés al jueves a las 09:00 con 0 puntos. El nivel {n} se conserva.
```

La primera línea es la línea de Finde activo; las otras dos completan el panel mientras dura.
El reloj del jueves está pausado y no se muestran eventos: se limpian al desbloquear el Finde.
`{mm}:{ss}` es el tiempo restante con dos dígitos (ej. `09:59`); al llegar a 0 el tick cierra el
Finde y aplica el reset.

**Jueves bloqueado:**

```
⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 de café total.
Te faltan {bosses} jefes y {cafe} café.
```

### 4.2 Finde, fallo y reset

**Finde alcanzado:**

```
🎉 ¡BUEN FINDE DESBLOQUEADO!
Cerraste el jueves con {puntos} puntos (umbral {umbral}). Nivel {n} de Finde.
Ahora sí: 10 minutos de ×3 CPS. Aprovechá.
```

**Jueves fallado:**

```
🕛 Se terminó el jueves. Juntaste {puntos} de {umbral} puntos.
Te quedan {arrastre} puntos de arrastre para el próximo intento.
El reloj vuelve a las 09:00. El jueves nunca termina.
```

**Fin del Finde:**

```
⏰ Se terminó el Buen Finde. Vuelta al jueves.
Nivel {n} conservado.
```

> **Decisión (cierra el `TODO(design)` de `endFriday`):** se **omite** la línea "Café
> producido durante el finde". No se agrega `fridayCoffeeProduced` en 2.4: sería un campo de
> estado + migración solo para una línea cosmética, y el café ya está visible en el HUD. Si se
> quiere en el futuro, va con su propio cambio de esquema.

**Reset de jueves (helper `resetThursday`):**

```
🔄 Nuevo jueves, 09:00. Arrastre: {puntos} puntos.
Eventos limpios. A darle otra vez.
```

**Bendición:**

```
🙏 Bendición usada: ×2 CPS por 10 minutos. Favor de Oficina: {fo}/200.
```

**Emergencia:**

```
☕ Café de emergencia: +{cantidad} café. Favor de Oficina: {fo}/200.
```

**Sin FO:**

```
🙏 Necesitás 30 de Favor de Oficina (tenés {fo}). Sobreviví maldiciones para ganarlo.
```

### 4.3 Créditos + logro

**`credits` (7 líneas):**

```
🏆 ANCLETO'S COFFEE WORLD
Un juego sobre café, jefes y un jueves que no termina.
Dirección general: Ancleto, el mejor CEO del mundo.
Café: la Máquina Verde, el Sifón Japonés y 19 perros guardianes.
Reparto: Damián (900% de aporte), Arganaraz (renuncia operística), Matías (CEO honorario), Lucía (sonrisa inquebrantable).
Agradecimiento especial: a vos, que escribiste "work" cuatro mil veces.
El café es un viaje sin fin. Nos vemos el jueves.
```

**Logro asociado (agregar a `ACHIEVEMENTS`):**

```ts
{ threshold: 6, key: 'Leyenda Cafetera', stat: 'defeatedBosses', icon: '👑' }
```

Mensaje de desbloqueo estándar: `👑 ¡LOGRO DESBLOQUEADO: Leyenda Cafetera!`

**`credits` bloqueado:**

```
Los créditos se desbloquean al derrotar a los 6 jefes y llegar a 100.000 de café total.
```

### 4.4 Boss: victoria, derrota y próximo objetivo

**Victoria contra un boss normal:**

```
🏆 ¡Victoria! Derrotaste a {jefe}.
+{recompensa} café | Acto {acto+1}: {nombreActo}
Próximo jefe: {proximoJefe} en {displayName}.
Escribí: explore {alias}
```

**Victoria contra Lucía Final:**

```
🏆 ¡Victoria! Derrotaste a Lucía Final.
El imperio cafetero está a salvo… por ahora.
Escribí "credits" para ver el cierre.
```

**Derrota (cuando exista vida de jugador, G-P1-9):**

```
💀 Te quedaste sin fuerzas. {jefe} te devuelve a la entrada.
Vida restaurada. Podés volver a intentarlo cuando quieras.
```

**Boss no disponible:**

```
👑 {jefe} todavía no está disponible. Aparece a los {spawnAt} de café total.
```

### 4.5 Catálogo de errores unificado

Una sola tabla de mensajes para todo el juego. Dev los usa tal cual; no se inventa copy
por comando.

| Clave | Disparador | Texto |
|---|---|---|
| `no_coffee` | compra sin café | `❌ No te alcanza: necesitás {costo} café y tenés {cafe}.` |
| `cooldown` | acción en espera | `⏳ Esperá {segundos}s.` |
| `act_locked` | compra bloqueada por acto | `🔒 Acto {acto} cerrado. Derrotá a {jefe} para comprar esto.` |
| `dungeon_locked` | mazmorra no disponible | `🔒 {displayName} se abre en el acto {acto}.` |
| `no_enemy` | `fight` sin objetivo | `⚔️ No hay enemigo. Usá "explore" para entrar a una mazmorra.` |
| `not_in_dungeon` | `map`/`exit`/`go` fuera | `🗺️ No estás en una mazmorra. Usá "dungeons" para ver las disponibles.` |
| `unknown_command` | comando inválido | `❓ No conozco "{comando}". Escribí "help" o "ayuda".` |
| `unknown_upgrade` | `buy` inválido | `❓ No existe "{nombre}". Escribí "list upgrades".` |
| `no_save` | `load` sin partida | `💾 No hay partida guardada. Escribí "save" para crear una.` |
| `reset_confirm` | `reset` sin confirmar | `⚠️ Esto borra toda la partida. Escribí "reset confirm".` |
| `bad_direction` | `go` inválido | `🧭 Direcciones: north/norte, south/sur, east/este, west/oeste.` |
| `wall` | movimiento contra pared | `🧱 Pared. Probá otra dirección.` |
| `thursday_locked` | `jueves` sin desbloqueo | `⏰ El Feliz Jueves se abre al derrotar a los 6 jefes y llegar a 100.000 café.` |
| `no_fo_blessing` | bendición sin FO | `🙏 Necesitás 30 de Favor de Oficina (tenés {fo}).` |
| `no_fo_emergency` | emergencia sin FO | `☕ Necesitás 20 de Favor de Oficina (tenés {fo}).` |
| `blessing_active` | bendición ya activa | `🙏 Ya hay una bendición activa. Esperá a que termine.` |
| `emergency_cooldown` | emergencia en enfriamiento | `⏳ El café de emergencia está en enfriamiento: {segundos}s.` |
| `rogue_locked` | `rogue` sin post-game | `🎮 El roguelike se abre al completar el Feliz Jueves (nivel 5 de Finde).` |
| `rogue_active` | `rogue` con run en curso | `🎮 Ya hay una partida en curso. Terminála o retirate con "endrun".` |
| `rogue_no_run` | `risk`/`safe`/`endrun` sin run | `🎮 No hay partida roguelike activa. Escribí "rogue" para empezar.` |
| `rogue_cooldown` | entrada en cooldown | `⏳ La próxima partida está disponible en {segundos}s.` |

### 4.6 Onboarding del primer comando

**Apertura de partida nueva (`narrateOpening`):**

```
Bienvenido a Ancleto's Coffee World.
Sos el nuevo barista del imperio y el café no se hace solo.
Escribí "work" para ganar 20 café. Con 10 comprás tu primera máquina: "buy machine".
Escribí "help" (o "ayuda") cuando quieras el listado completo.
```

**Objetivo (`narrateObjective`):**

```
🥅 Primer objetivo: "work" → "buy machine" → 2.400 de café total para que aparezca Damián.
```

**Partida cargada (no repetir la bienvenida):**

```
💾 Partida cargada. Café: {cafe} | CPS: {cps} | Acto {acto}: {nombreActo}.
Escribí "status" para el detalle o "help" para los comandos.
```

### 4.7 `help` con "Empezar acá"

```
=== EMPEZAR ACÁ ===
1. work                      - ganá café a mano (5 s de espera)
2. buy machine               - tu primera máquina (+1 CPS)
3. status                    - café, CPS y acto actual
4. explore sala de reuniones - entrá a la primera mazmorra
5. fight                     - atacá al enemigo o jefe
6. help <comando>            - ayuda de un comando puntual

=== COMANDOS ===
status                     - Estadísticas
list upgrades|achievements - Listar mejoras o logros
buy [mejora]               - Comprar mejora (ej: buy machine)
work / mail / donate       - Trabajar, mandar correo, donar
dungeons                   - Mazmorras y su estado
explore [mazmorra]         - Entrar a una mazmorra
go north|south|east|west   - Moverse (norte/sur/este/oeste)
map / fight / exit         - Mapa, atacar, salir
boss                       - Estado del jefe
jueves / blessing / emergency - Feliz Jueves
rogue / risk / safe / endrun  - Roguelike
save / load / reset confirm - Persistencia
credits / fixnan / help
```

Alias ES mínimos obligatorios: `ayuda`, `estado`, `comprar`, `trabajar`, `correo`,
`donar`, `mazmorras`, `explorar`, `ir`, `mapa`, `pelear`, `salir`, `guardar`, `cargar`,
`reiniciar`, `jefe`.

---

## 5. Coherencia de guion y nombres

### 5.1 Spawns de bosses y diálogos reubicados (G-P1-10)

Hoy el jefe 1 aparece a 750 y el acto 1 termina en 4.000: el acto salta antes que el café y
el diálogo "¡Hemos completado el Acto 1!" (umbral 2.000) sale después de cerrarlo. Regla
nueva: **cada jefe de los actos 1–5 aparece 400 de café antes del fin de su acto** (el acto 6
abre directamente con Lucía), y cada acto tiene su línea de "jefe disponible" en el mismo
umbral.

| Boss | Acto | `spawnAt` nuevo | Umbral del diálogo "Boss del Acto N" | Fin de acto |
|---|---|---|---|---|
| Damián Rebelde | 1 | **2.400** | 2.400 | 4.000 |
| Crisis de Arganaraz | 2 | **8.100** | 8.100 | 8.500 |
| Minion de Lucía | 3 | **17.100** | 17.100 | 17.500 |
| Sonrisa Inquebrantable | 4 | **27.100** | 27.100 | 27.500 |
| Niebla Azul | 5 | **47.100** | 47.100 | 47.500 |
| Lucía Final | 6 | **47.500** | 47.500 | 100.000 |

> **Actualización (rediseño UX, 2026-12-02):** el gate del acto 1 bajó de 3.600 a **2.400** y se
> agregaron hitos de CPS (+1 a 100, +1 a 400, +2 a 750, +2 a 1.000; **+6 CPS** en total),
> derivados de `totalCoffee` y aplicados una sola vez. El resto de la tabla no cambia.

Cambios de contenido asociados:

- Mover el diálogo **"Boss del Acto 1: Damián Rebelde"** de 2.000 a **2.400**.
- Agregar "Boss del Acto 2/3/4/5/6" en los umbrales de la tabla, con el formato:
  `"El jefe de este acto te espera: {displayName}. Escribí: explore {alias}"`.
- Renombrar el diálogo de **8.500** de "Sonrisa Inquebrantable" a **"La Sonrisa se Instala"**
  (el jefe con ese nombre es del acto 4). Mantener el texto actual.
- **Acto 6 invertido:** los diálogos de 47.500 a 100.000 dicen que Lucía ya fue neutralizada
  (47.500 "Lucía Ha Sido Neutralizada"), pero el jefe aparece a 47.500. Regla: el anuncio del
  jefe en 47.500 no se gatea; **el epílogo (55.000 en adelante) solo se muestra con los 6
  jefes derrotados** (`requiresBosses: 6`). Agregar el campo opcional `requiresBosses?:
  number` a `Dialogue` y filtrarlo en `getLatestDialogueIndex`.
- **Niebla Azul:** el jefe es del acto 5 (47.100) pero el diálogo de 90.000 recién "divisa"
  la niebla. Añadir la presentación en 47.100 y cambiar el título de 90.000 a
  **"La Niebla Azul Volvió"** con el texto: "La niebla azul volvió a posarse sobre los posos.
  Esta vez no parece un jefe… parece una invitación." (puente al post-game).
- Opcional P2: agregar un diálogo en 2.400 ("La Lista de la Vergüenza Crece") para que no
  quede un hueco de 1.000 a 2.400.

### 5.2 Claves internas vs. `displayName` y comando copiable (G-P1-1)

**Regla:** ningún mensaje muestra la clave interna. Los avisos de jefe usan:

```
⚔️ {jefe} te espera en {displayName}.
   Escribí: explore {alias}
```

Tabla única (boss ↔ dungeon):

| Clave interna | `displayName` | Alias canónico (comando) | Boss |
|---|---|---|---|
| `salaReuniones` | Sala de Reuniones | `explore sala de reuniones` | Damián Rebelde |
| `cafeteriaOscura` | Cafetería Oscura | `explore cafetería oscura` | Crisis de Arganaraz |
| `casaDamian` | Casa de Damián | `explore casa de damián` | Minion de Lucía |
| `bodegaSecreta` | Bodega Secreta | `explore bodega secreta` | Sonrisa Inquebrantable |
| `posadaPerros` | Posada de los Perros | `explore posada de los perros` | Niebla Azul |
| `oficinaCentral` | Oficina Central | `explore oficina central` | Lucía Final |

**Resolución de `explore` (una sola función, sin tabla extensa):**

```
normalizar(s) = s.toLowerCase()
                 .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                 .replace(/\s+/g, ' ').trim()
```

Acepta: clave interna (`salaReuniones` → `salareuniones`), `displayName` normalizado y alias
con o sin tildes. `dungeons` lista `displayName` + comando + estado (`⚔️ jefe disponible`,
`🔒 acto N`, `✅ completada`), nunca la clave.

Actualizar `commands.spec.ts:49`, que hoy espera `salaReuniones` en la salida de `dungeons`.

### 5.3 Voseo, tildes y glosario

**Glosario de términos visibles:**

| Hoy | Nuevo |
|---|---|
| boss | **jefe** (el comando `boss` se mantiene) |
| dungeon | **mazmorra** |
| upgrade | **mejora** |
| run | **partida** |
| CPS | **CPS** (definir en help: "café por segundo") |
| mail | **correo** |
| work | **trabajar** |

**Reemplazos de voseo (los que están en pantalla):**

`Escribe`→`Escribí`, `Espera`→`Esperá`, `Usa`→`Usá`, `No tienes`→`No tenés`,
`Necesitas`→`Necesitás`, `Puedes`→`Podés`, `Derrota a`→`Derrotá a`, `Explora`→`Explorá`,
`Prueba`→`Probá`, `Compra`→`Comprá`, `Gana`→`Ganá`, `Trabaja`→`Trabajá`, `Envía`→`Enviá`,
`Dona`→`Doná`, `Guarda`→`Guardá`, `Carga`→`Cargá`, `Confirma`→`Confirmá`, `Elige`→`Elegí`,
`Toca`→`Tocá`, `Vuelve`→`Volvé`, `Conserva`→`Conservá`, `Mira`→`Mirá`, `Ir`→`Andá`.

**Tildes en alias visibles:**

- `cafeteria oscura` → **`cafetería oscura`** (aceptar sin tilde en silencio).
- `casa damian` → **`casa de damián`**.
- `posada perros` → **`posada de los perros`**.
- `Sonrisa Inquebrantable` se mantiene (nombre propio del jefe).

**Mensajes concretos a corregir:**

- `"No hay enemigos. Explora dungeons."` → `"⚔️ No hay enemigo. Usá 'explore' para entrar a una mazmorra."`
- `"Espera antes de atacar de nuevo."` → `"⏳ Esperá {s}s."`
- `"No puedes ir ahí."` / `"¡Pared! No puedes pasar."` → `"🧱 Pared. Probá otra dirección."`
- `"Mazmorra no disponible: derrota al boss del acto anterior."` → `"🔒 {displayName} se abre en el acto {acto}."`
- `"Juego reseteado."` duplicado → un solo mensaje.

`commands.spec.ts:37,72,79,90,117,121,122` dependen de textos viejos ("suficiente", "No hay
enemigos", "Espera", "Debes completar", "completar el post-game", "no está activo"); Dev
actualiza las aserciones junto con el copy.

---

## 6. Constantes y shapes propuestos para `content.ts` / `game-engine.ts`

Solo propuesta de contenido; la implementación es de Dev.

```ts
// ── Jueves ───────────────────────────────────────────────
export const THURSDAY_START = 32400;
export const THURSDAY_END = 86400;
export const THURSDAY_TICK_SECONDS = 30;
export const THURSDAY_EVENT_CHECK_SECONDS = 60;
export const THURSDAY_EVENT_PROBABILITY = 0.55;
export const THURSDAY_HOUR_POINTS = 250;
export const THURSDAY_UPGRADE_POINTS = 30;
export const THURSDAY_UPGRADE_POINTS_CAP = 10;
export const THURSDAY_POINT_RETENTION_RATIO = 0.30;
export const FRIDAY_THRESHOLDS = [1000, 1800, 2600, 3400, 4200];
export const FRIDAY_DURATION_MS = 600000;          // 10 min
export const POST_GAME_COMPLETION_FRIDAY_LEVEL = 5;

// ── Favor de Oficina ─────────────────────────────────────
export const FO_MAX = 200;
export const FO_PER_CURSE = 10;
export const FO_PER_THURSDAY = 15;
export const FO_PER_FRIDAY = 25;
export const BLESSING_COST_FO = 30;
export const EMERGENCY_COST_FO = 20;
export const BLESSING_DURATION_S = 600;
export const BLESSING_MAX_ACTIVE = 1;
export const EMERGENCY_COOLDOWN_MS = 300000;        // 5 min

// ── Roguelike ────────────────────────────────────────────
export const ROGUE_EVENTS = 5;
export const ROGUE_START_RESERVE = 80;
export const ROGUE_HIGH_SCORE = 70;
export const ROGUE_WIN_BONUS = 0.02;
export const ROGUE_HIGH_SCORE_BONUS = 0.02;
export const ROGUE_BONUS_CAP = 0.40;
export const ROGUE_RETIRE_COOLDOWN_MS = 600000;    // 10 min
export const ROGUE_DEFEAT_COOLDOWN_MS = 300000;    // 5 min

// ── Eventos del jueves (reemplaza THURSDAY_EVENTS) ───────
export interface ThursdayEventDef {
  name: string;
  type: 'curse' | 'blessing';
  duration: number;        // ticks de 1 s real: 240/180/120/120/180
  factor?: number;
  cooldownFactor?: number;
  points: number;          // se acredita al expirar
  probability: number;
  onStart: string;
  onEnd: string;
}
// Reunión Improvisada: duration 240, factor 0.5,   points 120, prob 0.30
// Mail del Jefe:       duration 180, cooldownFactor 2, points 90,  prob 0.25
// Café Agotado:        duration 120, factor 0.3,   points 150, prob 0.20
// Hora Feliz:          duration 120, factor 2.0,   points 0,   prob 0.15
// Home Office:         duration 180, factor 1.5,   points 0,   prob 0.10
```

**Estado nuevo (con migración de saves; defaults entre paréntesis):**

```ts
thursdayHoursScored: number;        // 0
thursdayUpgradesScored: number;     // 0
favorOficina: number;               // 0
emergencyCooldownUntil: number;     // 0
roguelikeWins: number;              // 0
roguelikeDefeats: number;           // 0
roguelikeRetired: number;           // 0
roguelikeScore: number;             // 0
roguelikeResource: number;          // 80
roguelikeEventIndex: number;        // 0
roguelikeCooldownUntil: number;     // 0
// nextRunMultiplier queda deprecado en 1.0 para no romper saves.
```

**Diálogos:** agregar `requiresBosses?: number` a `Dialogue` y filtrar en
`getLatestDialogueIndex` (los del acto 6 usan 6).

**Logros de jefes** (la clave interna es el texto visible, como en los existentes):

| Jefes | `key` / texto visible | Estado |
|---|---|---|
| 1 | `Primer Derrotado` | existente |
| 2 | `Cazador de Jefes` | existente |
| 3 | `Maestro Cafetero` | existente |
| 4 | `Veterano de Jefes` | nuevo |
| 5 | `Azote de Jefes` | nuevo |
| 6 | `Leyenda Cafetera` | nuevo |

No hay slug separado: `ACHIEVEMENTS.key` es la clave y el texto que se muestra. Los tres
nuevos van con `stat: 'defeatedBosses'` y `threshold` 4, 5 y 6.

**Logros especiales:** `Finde Diamante` (nivel 5 de Finde), `Superviviente` (primera victoria
roguelike), `Doble o Nada` (victoria con score ≥ 120). Los tres requieren una condición
especial en `checkAchievements`.

`Doble o Nada` usa **120**, no 140: es el **82,8% del máximo teórico (145)** y se alcanza sin
la run perfecta. Con 4 riesgos exitosos + 1 opción segura el score queda en 120–130; con 4
aciertos y 1 fallo, en 120–125 (salvo fallar el evento 3 o el 5, que dan 115 y 95). Exige una
buena run, pero no los 5 aciertos seguidos.

---

## 7. Checklist de implementación para Dev (sin inventar copy)

**P0 — imprescindible:**

- [ ] `THURSDAY_TICK_SECONDS = 30` y pausa del reloj durante el Finde.
- [ ] `FRIDAY_THRESHOLDS` + reset a 0 al subir de nivel + retención 30% al fallar.
- [ ] Puntos por hora (250), por maldición al expirar (120/90/150) y por mejora (30, tope 10).
- [ ] 1 evento activo por tipo, duración ≤ 240 ticks (4 min reales), puntos al expirar.
- [ ] `favorOficina` + costos 30/20, tope 200 después de los bonus de cierre; 1 bendición
      activa; emergencia con cooldown de 300 s y sin sumar a `totalCoffee`.
- [ ] Quitar `derrotar_boss` de `THURSDAY_POINTS` y la llamada en `fightBoss` (fuente
      inalcanzable post-desbloqueo).
- [ ] Run roguelike de 5 eventos, Reserva 80, derrota/victoria, recompensa solo al cerrar.
- [ ] `roguelikeWins` (no `roguelikeRuns`) para el bonus; cap +40%.
- [ ] Spawns nuevos de bosses (2.400 / 8.100 / 17.100 / 27.100 / 47.100 / 47.500).
- [ ] Avisos de jefe con `displayName` + `explore {alias}`; `explore` acepta clave interna.
- [ ] Textos de §4.1–4.4 (desbloqueo, intro, Finde, reset, créditos).

**P1 — importante:**

- [ ] Catálogo de errores §4.5 aplicado en todos los comandos.
- [ ] Onboarding §4.6 y `help` con "Empezar acá" §4.7.
- [ ] `jueves` como panel completo (hora, puntos/umbral, FO, eventos, próximo hito).
- [ ] Relocalización de diálogos §5.1 + `requiresBosses` para el acto 6.
- [ ] Voseo/tildes en mensajes de sistema y alias visibles §5.3.
- [ ] Tests de §2.6 y §3.4 (incluido el anti-farm).

**P2 — puede esperar:**

- [ ] Barrido de voseo en los 40+ diálogos viejos y en `devhelp`.
- [ ] Diálogo extra en 2.400 y epílogo de la Niebla Azul.
- [ ] Logros nuevos y mensajes de desbloqueo.
- [ ] Renombrar/encodear `POST POSTGAME.md` y `POSTGAME-PROPOSAL.md`.

---

## 8. Decisiones cerradas (para CONTRACT.md)

1. Un jueves dura **30 min reales**; tick de reloj = 30 s de juego por segundo real.
2. Umbrales **1.000 / 1.800 / 2.600 / 3.400 / 4.200**; un nivel por jueves; reset a 0 al
   subir; retención del **30%** al fallar; el nivel 5 se alcanza en **200 min** (230 con un
   fallo) y ningún nivel puede fallar dos veces.
3. Puntos: **250/hora**, **120/90/150** por maldición al expirar, **30** por mejora (tope 10).
   **Sin puntos por jefes:** `derrotar_boss` se elimina por inalcanzable.
4. Maldiciones: **1 activa por tipo**, duración máxima **240 ticks (4 min reales)**, puntos al
   terminar.
5. Bendición/emergencia se pagan con **Favor de Oficina** (tope **200**, aplicado después de
   los bonus de cierre; 30/20), no con la puntuación del Finde. 1 bendición activa y
   emergencia con cooldown de 300 s.
6. Roguelike: **5 eventos**, Reserva **80**, derrota si llega a 0, victoria al cerrar los 5;
   **+2%/+4%** CPS por victoria, cap **+40%**, solo `roguelikeWins` paga.
7. Los jefes de los actos 1–5 aparecen **400 de café antes del fin del acto**
   (2.400 / 8.100 / 17.100 / 27.100 / 47.100); el acto 6 abre con Lucía a 47.500.
   Los avisos usan `displayName` + comando copiable.

---

## 9. Addendum Iteración 2 — combate, offline, alias y P2

> Cierre para las rebanadas 2.3 y 2.4. No cambia lo ya cerrado en §2–§8; agrega los valores
> que faltaban para G-P1-9, G-P1-14, G-P1-5 y el pulido P2 de §5.4.

### 9.1 G-P1-9 — Combate con riesgo y ritmo

**Problema:** hoy no hay vida de jugador ni daño entrante; el daño mínimo es 1 y Damián
(200 HP) puede requerir 200 `fight` (~6,7 min). **Objetivo:** Damián con 0 estadísticas
≤ **15 golpes** (antes 200), jefes de los actos 2–5 en **12–17 golpes** y Lucía ≤ **28
golpes** con las estadísticas del acto. Tensión real y ningún soft-lock. El objetivo de 15
no aplica a todos los jefes: es el piso del primer boss sin estadísticas; el clímax de Lucía
se permite más largo.

**Vida del jugador:**

```
playerMaxHealth = 100 + 5 × (carisma + fuerzaCafetera)
playerHealth arranca en playerMaxHealth al entrar a una mazmorra, al ser derrotado y al cargar.
No se recupera al ganar un combate: una mazmorra desgasta.
```

**Daño del jugador** (por `fight`):

```
monstruo: max(10, floor((carisma + fuerzaCafetera) × 0,4))
jefe:     max(14, floor((carisma + fuerzaCafetera) × 0,6))
```

**Daño del enemigo** (contrataque, solo si sobrevive al golpe):

```
monstruo: 2 + 2 × actoDeLaMazmorra
jefe:     6 + 3 × actoDelJefe
```

`actoDeLaMazmorra` es el `act` del boss de esa dungeon (no el acto global): entrar a una
mazmorra vieja con acto 6 no convierte a sus monstruos en acto 6.

**Orden del intercambio:** el jugador pega primero; si el enemigo sigue vivo, contrataque.
El golpe que mata no recibe contrataque. Cooldowns sin cambios (monstruo 1 s, jefe 2 s).

**Verificación del peor caso (Damián, 200 HP, acto 1, 0 estadísticas):**

| Concepto | Valor |
|---|---|
| Daño del jugador | max(14, 0) = 14 |
| Golpes para matarlo | ceil(200 / 14) = **15** |
| Vida del jugador | 100 |
| Daño del jefe | 6 + 3×1 = 9 |
| Contrataques antes de caer | 11 (99 de daño); el 12.º lo derrota |
| HP del jefe tras el primer intento | 200 − 12×14 = **32** |
| Segundo intento | 3 golpes, gana |

Total: **15 golpes en ≤ 2 intentos**, sin perder café ni progreso. Con las estadísticas
razonables del acto 1 (carisma 10 + fuerza 20) el daño es 18 → **12 golpes** y el jugador
termina con 250 − 11×9 = **151 HP**.

**Todos los jefes con las estadísticas razonables del acto** (`carisma = acto×10`,
`fuerza = acto×20`):

| Jefe | HP | Daño jugador | Golpes | Daño jefe | Contrataques | Vida final |
|---|---|---|---|---|---|---|
| Damián | 200 | 18 | 12 | 9 | 11 | 151/250 |
| Arganaraz | 400 | 36 | 12 | 12 | 11 | 268/400 |
| Minion | 600 | 54 | 12 | 15 | 11 | 385/550 |
| Sonrisa | 1.000 | 72 | 14 | 18 | 13 | 466/700 |
| Niebla | 1.500 | 90 | 17 | 21 | 16 | 514/850 |
| Lucía | 3.000 | 108 | 28 | 24 | 27 | 352/1.000 |

Con estas estadísticas, ninguno mata al jugador en el primer intento; Lucía es la más
ajustada (352 HP de sobra). El único caso de derrota es Damián con 0 estadísticas, que se
resuelve en el segundo intento.
La tabla cumple el objetivo: Damián 0 stats = 15, actos 2–5 = 12–17 y Lucía = 28.

**Estado nuevo:** `playerHealth: number` (default `playerMaxHealth`; al cargar, clamp
1..max); `playerMaxHealth` derivado de stats. `dungeonMonsterHealth` ya existe (G-P1-8).
Migración: si falta `playerHealth`, se inicializa en `playerMaxHealth`; `SAVE_VERSION` sube
en 1 (ver §9.2).

**Derrota del jugador (HP ≤ 0):**

- Se sale de la mazmorra: `inDungeon = false`, `currentDungeonKey = null`,
  `currentMonster = null`, `currentBoss = null`.
- `playerHealth = playerMaxHealth`.
- **No se pierde café, ni progreso, ni logros.**
- **Se conserva el daño de los enemigos:** el jefe en `state.bosses[i].health` (G-P1-7) y
  los monstruos por tile en `dungeonMonsterHealth` (G-P1-8). Al volver a pisar `B` o `M`, el
  enemigo aparece con el HP guardado, no con `maxHealth`. Salir, recargar o ser derrotado no
  los cura.
- Mensaje exacto:
  ```
  💀 Te quedaste sin fuerzas. {jefe} te saca de {displayName}.
  No perdés café ni progreso. Vida restaurada; {jefe} conserva el daño que le hiciste.
  ```
- Mensaje para monstruo:
  ```
  💀 Te quedaste sin fuerzas. {monstruo} te saca de {displayName}.
  No perdés café ni progreso. Vida restaurada; {monstruo} conserva el daño que le hiciste.
  ```

**Vida visible:** `❤️ Vida: {hp}/{max}` en `status`, `map` y `boss`.

**Test:** Damián con 0 estadísticas → 12 golpes y derrota, jefe en 32 HP, segundo intento
victoria en 3; café sin cambios. Con 10/20 → victoria en 12 golpes con HP > 0.

### 9.2 G-P1-14 — Progreso offline

**Regla:** al cargar, acreditar producción por el tiempo ausente, con tope 8 h, usando **CPS
base + bonus permanente** (nunca buffs temporales).

```
lastSeen: number | null (epoch ms), se guarda en cada save (autosave 15 s, save manual y beforeunload).
elapsedMs = clamp(now − lastSeen, 0, 8 h)
offlineSeconds = floor(elapsedMs / 1000)
offlineCps = state.cps × persistentBonuses.cps
coffeeGained = floor(offlineCps × offlineSeconds)
```

- Si `lastSeen` es `null` (partida nueva o save migrado), **no hay catch-up**.
- **Migración:** `SAVE_VERSION` sube en 1 sobre la versión actual (hoy **5 → 6**; 2.1/2.2 ya
  la llevaron a 5). En saves previos: `playerHealth = playerMaxHealth` y `lastSeen = null`
  (no `0`: un `0` otorgaría 8 h falsas a cualquier save viejo).

- **Sí:** CPS base (`state.cps`) y bonus permanente del roguelike (`persistentBonuses.cps`).
- **No:** donación (+10%), Finde (×3), eventos del jueves (maldiciones/bendiciones) ni
  bendición activa. Esos buffs son de tiempo real y no se farmean cerrando la pestaña.
- **Reloj del Jueves:** no avanza offline. `thursdayTime`, eventos activos y puntos quedan
  como estaban; al volver, el reloj sigue desde donde estaba.
- **Finde:** si `fridayEndTime` venció mientras estaba ausente, el primer tick lo cierra;
  el café offline no recibe el ×3.
- **Umbral de aviso:** si `offlineSeconds < 60`, no se acredita nada y no se muestra mensaje
  (evita farmear recargas). Desde 60 s, se acredita y se avisa.
- El café offline suma a `coffee` y a `totalCoffee` (la historia avanza), pero no dispara
  puntos de Finde ni el reloj del jueves.
- `lastSeen` se actualiza a `now` después del catch-up.

**Mensaje exacto (≥ 60 s):**

```
💾 Volviste después de {Xh Ym}. Producción offline: +{coffeeGained} café.
CPS offline: {offlineCps}/s (base + bonus permanente; sin buffs temporales).
El reloj del Jueves quedó en pausa: no hay puntos de Finde offline.
```

Si se aplicó el tope: agregar `(tope 8 h)` al final de la primera línea.

**Test:** guardar con `cps=10`, `persistentBonuses.cps=1.2`, `lastSeen=T`; cargar en `T+2h`
→ +86.400 café, reloj igual, 0 puntos. Cargar en `T+10h` → tope 8 h (+345.600). Cargar en
`T+30s` → 0 y sin mensaje.

### 9.3 G-P1-5 — Alias en español y help bilingüe

**Normalización de entrada:** minúsculas, sin tildes, espacios colapsados y `trim`. Aplica a
comando, target, dirección, mazmorra y mejora. `bendición` y `bendicion` son lo mismo.

**Tabla cerrada de alias** (el alias ES es el recomendado; el EN se mantiene por
compatibilidad):

| Comando canónico | Alias ES | Alias EN |
|---|---|---|
| help | `ayuda`, `comandos` | help |
| status | `estado`, `stats` | status |
| buy | `comprar`, `compra` | buy |
| list upgrades | `lista mejoras`, `listar mejoras`, `mejoras` | list upgrades |
| list achievements | `lista logros`, `listar logros`, `logros` | list achievements |
| boss | `jefe` | boss |
| save | `guardar`, `guarda` | save |
| load | `cargar`, `carga` | load |
| reset | `reiniciar`, `resetear` | reset |
| explore | `explorar`, `entrar` | explore |
| go | `ir`, `mover` | go |
| exit | `salir` | exit |
| map | `mapa` | map |
| dungeons | `mazmorras` | dungeons |
| mail | `correo` | mail |
| work | `trabajar`, `laburar` | work |
| donate | `donar`, `donacion` | donate |
| fight | `pelear`, `atacar` | fight |
| jueves | `jueves` | thursday |
| blessing | `bendicion` | blessing |
| emergency | `emergencia` | emergency |
| rogue | `roguelike`, `incursion` | rogue |
| risk | `arriesgar`, `riesgo` | risk |
| safe | `cubrir`, `cubrirse`, `seguro` | safe |
| endrun | `retirarse`, `terminar` | endrun |
| clear | `limpiar` | clear |
| history | `historial` | history |
| story | `historia` | story |
| credits | `creditos` | credits |
| fixnan | `reparar` | fixnan |

- `reset`/`reiniciar` acepta `confirm` o `confirmar`.
- `list`, `lista` y `listar` son el mismo comando; el target define `mejoras`/`upgrades` o
  `logros`/`achievements`. `mejoras` y `logros` solos equivalen a `lista mejoras` y
  `lista logros`.
- Direcciones: `norte`/`n`, `sur`/`s`, `este`/`e`, `oeste`/`o`, más `north/south/east/west`.
- `comprar` solo agrega `maquina` (sin tilde) a `UPGRADE_ALIASES`; `maquina verde`,
  `cafe colombiano`, `verguenza`, `sifon` y `corporativos` ya existen en la tabla actual.
- `explorar` acepta `displayName` normalizado, alias y clave interna.

**Formato de `help`:** español primero y el comando EN entre paréntesis. Este bloque
**reemplaza al de §4.7**: no mantener dos listas.

```
=== EMPEZAR ACÁ ===
1. trabajar (work)              - ganá café a mano (5 s)
2. comprar maquina (buy)        - tu primera máquina (+1 CPS)
3. estado (status)              - café, CPS y acto
4. explorar sala de reuniones   - entrá a la primera mazmorra
5. pelear (fight)               - atacá al enemigo o jefe
6. ayuda <comando>              - ayuda de un comando puntual

=== COMANDOS ===
estado (status)                  - Estadísticas
lista mejoras (list upgrades)    - Mejoras y costos
lista logros (list achievements) - Logros desbloqueados
comprar (buy) [mejora]           - Comprar una mejora
trabajar / correo / donar        - Acciones de café
mazmorras (dungeons)             - Mazmorras y estado
explorar (explore) [mazmorra]    - Entrar a una mazmorra
ir (go) norte|sur|este|oeste     - Moverse
mapa / pelear / salir            - Mapa, atacar, salir
jefe (boss)                      - Estado del jefe
jueves / bendicion / emergencia  - Feliz Jueves
roguelike / arriesgar / cubrir / retirarse - Roguelike
guardar / cargar / reiniciar     - Persistencia
limpiar / historial (clear/history) - Scrollback y comandos
historia (story) [N]             - Diálogos desbloqueados
creditos / reparar / ayuda
```

**`help <comando>` (textos breves, todos con la misma forma):**

| Comando | Texto |
|---|---|
| `ayuda` | `Mostrá la ayuda. "ayuda comprar" explica un comando puntual.` |
| `estado` | `Café, CPS, acto, progreso y jefes derrotados.` |
| `comprar` | `Comprá una mejora: "comprar maquina". El costo sube 15% por unidad. "lista mejoras" muestra el catálogo.` |
| `lista mejoras` | `Listá efecto, cantidad, costo y café por punto de cada mejora.` |
| `lista logros` | `Listá los logros desbloqueados.` |
| `jefe` | `Mostrá el jefe activo o el pendiente y a qué mazmorra ir.` |
| `guardar` | `Guardá la partida en el navegador.` |
| `cargar` | `Cargá la última partida guardada.` |
| `reiniciar` | `Borrá todo. Requiere "reiniciar confirmar".` |
| `limpiar` | `Limpiá el scrollback. No borra la partida.` |
| `historial` | `Mostrá los comandos usados, numerados.` |
| `historia` | `Listá o releé los diálogos desbloqueados: "historia" o "historia N".` |
| `explorar` | `Entrá a una mazmorra: "explorar sala de reuniones".` |
| `ir` | `Movete: "ir norte", "ir sur", "ir este", "ir oeste".` |
| `salir` | `Salí de la mazmorra.` |
| `mapa` | `Dibujá el mapa de la mazmorra.` |
| `mazmorras` | `Listá mazmorras con estado y jefe.` |
| `correo` | `Mandá un correo corporativo por café (cooldown 120 s).` |
| `trabajar` | `Ganá café a mano (cooldown 5 s).` |
| `donar` | `Doná 100 café por +25% de CPS durante 90 s.` |
| `pelear` | `Atacá al enemigo o jefe activo.` |
| `jueves` | `Activá o consultá el Feliz Jueves.` |
| `bendicion` | `Gastá 30 FO en ×2 CPS por 10 min (1 activa).` |
| `emergencia` | `Gastá 20 FO en café inmediato (cooldown 5 min).` |
| `roguelike` | `Iniciá una partida de 5 eventos.` |
| `arriesgar` | `Resolvé el evento actual arriesgando Reserva.` |
| `cubrir` | `Resolvé el evento actual gastando Reserva.` |
| `retirarse` | `Abandoná la partida sin recompensa (cooldown 10 min).` |
| `creditos` | `Mostrá los créditos si completaste la historia.` |
| `reparar` | `Normalizá valores inválidos del estado.` |

### 9.4 P2 — Pulido de balance y mensajes

**`donate` / `donar`:** sube el buff para que no sea una trampa temprana.

- Cuesta 100 café; da **+25% CPS durante 90 s** (antes +10% / 60 s).
- Punto de equilibrio: `100 / (0,25 × 90) = 4,44 CPS`.
- Texto:
  ```
  ☕ Donación aceptada: -100 café, +25% CPS por 90 s.
  Retorno estimado: +{floor(cps × 0,25 × 90)} café (neto {retorno − 100}).
  ```
- Si el neto es negativo, agregar: `⚠️ Con tu CPS actual, esta donación pierde café.`
- El retorno se calcula con CPS base, sin buffs.

**`mail` / `correo`:** escala con la producción.

- Recompensa: `50 + floor(cpsBase × 30)`.
- Cooldown: 120 s (sin cambios).
- Texto: `📧 Correo enviado: +{recompensa} café.`
- A CPS 0 da 50; a CPS 100 da 3.050; a CPS 1.000 da 30.050.

**Curva `upgrade1..4`:** se mantiene; se muestra el beneficio por café (no se rebalancea en
esta iteración).

- `list upgrades` agrega `café/punto` = `costo / (cpsIncrease + charismaIncrease +
  coffeeStrengthIncrease)` y un `★` a la mejor relación. No se emite juicio automático por
  tipo de efecto (fuerza vale para combate, no para CPS): el número queda a la vista y el
  jugador decide.
- Ejemplo (x0):
  ```
  Máquina Verde          | +1 CPS +1 Carisma | x0 | costo 10  | 5,0 café/punto  ★
  Charlas Motivacionales | +5 CPS +2 Carisma | x0 | costo 100 | 14,3 café/punto
  Tamper de Acero        | +20 CPS +5 Fuerza | x0 | costo 500 | 20,0 café/punto
  Café Colombiano        | +2 Carisma        | x0 | costo 200 | 100,0 café/punto
  ```
- El costo se mantiene con decimales internos y se redondea solo al mostrar.

**Mensajes cortos que faltan:**

- Cooldown de pelea: `⏳ Esperá {s}s para volver a atacar.` (monstruo y jefe).
- Partida cargada: usar el texto de §4.6 y **no** repetir la intro/objetivo.
- Vida del jugador: `❤️ Vida: {hp}/{max}` en `status`, `map` y `boss`.
- `donate` y `mail`: los textos de arriba.
- `list upgrades`: formato de arriba.

**Tests de la iteración (además de los de §2.6/§3.4):**

1. Damián con 0 estadísticas: 12 golpes → derrota, jefe 32 HP; segundo intento 3 golpes →
   victoria; café sin cambios.
2. Offline 2 h con CPS 10 y bonus 1,2 → +86.400; reloj del jueves sin cambios.
3. Alias: `ayuda`, `estado`, `comprar maquina`, `explorar sala de reuniones`, `bendicion` y
   `arriesgar` despachan a los mismos comandos que sus versiones EN.
4. `donar` a CPS 10 devuelve +225 (neto +125); `correo` a CPS 100 da 3.050.
