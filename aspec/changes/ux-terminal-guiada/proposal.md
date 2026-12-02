# Proposal: Terminal guiada (objetivo persistente y sugerencias contextuales)

## Problem

La terminal funcionaba pero un jugador nuevo no sabía qué hacer después del primer `work`. El diagnóstico de Fase 1 (`CONTRACT.md` §1.2–1.4) dejó cuatro bloqueantes y varios altos:

- El objetivo se imprimía una sola vez en el scrollback y desaparecía. Después de comprar la primera máquina, el juego no daba el siguiente paso.
- El autocompletado existía, pero era invisible: solo se descubría probando `Tab`.
- Los errores no reparaban: `comprar` sin argumento respondía `No existe ""` y un comando desconocido solo mandaba a `help`.
- `pelear` con un monstruo al lado decía “No hay enemigo” y mandaba a `explore` estando dentro de la mazmorra.

Esto no se arregla con más texto en el scrollback: hace falta que la información de “qué hago ahora” y “qué puedo escribir” esté siempre a la vista, sin convertir la terminal en un tablero de botones.

## Proposed change

Extender la terminal con tres capas de ayuda, todas derivadas del estado y todas respetando la identidad CLI:

1. **Objetivo persistente** sobre el prompt, fuera del scrollback. Muestra el paso actual, los pasos completados y el progreso numérico hacia el próximo umbral y jefe. Se actualiza solo con el estado y no imprime líneas en reposo.
2. **Sugerencias contextuales** bajo el input mientras el jugador escribe. Lista solo comandos válidos para el acto y el estado, con una descripción de una línea; `Tab` completa, las flechas recorren y hay un hint visible “Tab completa”. Si se puede clickear, el clic **solo rellena el input**: nunca ejecuta.
3. **Errores que reparan** en la misma terminal: comando desconocido sugiere el más cercano, `comprar` sin argumento lista mejoras con costo y si alcanza, Enter vacío indica el primer paso, y `pelear` sin enemigo activo distingue “no estás en una mazmorra” de “caminá hacia el enemigo que tenés al lado”.

Además, este change entrega el **copy deck literal** (`copy.md`) que Dev aplica en `commands.ts`, `game-engine.ts`, `game-engine.service.ts` y la terminal. El copy cubre los ítems de texto del contrato: onboarding, objetivo, errores, combate, leyenda, Café/Total, cooldowns, ayuda por capas, autosave, vida, placeholder mobile y `reiniciar`.

## Scope

### In scope

- Delta de `aspec/specs/cli-interface/spec.md`: la terminal sigue siendo única y toda acción se ejecuta solo al enviar un comando escrito.
- Objetivo persistente con pasos y progreso (`UX-01`).
- Sugerencias contextuales con `Tab`/flechas y hint (`UX-02`).
- Mensajes de error que reparan (`UX-03`).
- Copy deck en español con voseo para todos los textos visibles del contrato (`DOC-02`, `TXT-01`, `TXT-02`, `ECO-02`, `ECO-03`, `CBT-02`, `CBT-04`, `CBT-06`, `UX-04`, `UX-05`, `UX-06`, `A11Y-02`).
- Inventario de textos existentes que se mantienen, se ajustan o se reemplazan, para que Dev no improvise copy.

### Out of scope

- Lógica de juego, balance, daño, guardado o persistencia: los cambios de comportamiento los implementa Dev.
- Paneles laterales, botones que ejecutan acciones o una interfaz híbrida. La Opción B sigue rechazada por `CONTRACT.md` §2.
- Editar `commands.ts` o `terminal.component.ts` desde este PR: el copy deck es la fuente y Dev lo aplica.
- Actualizar `README.md` (`DOC-03`): se hace cuando la UX esté implementada y validada.
- Tests: Dev actualiza los literales que hoy afirman textos viejos.

## Risks

- **Ruido visual en mobile (390×844):** el objetivo completo no entra en una línea. Se define una variante compacta de una sola línea para `<640px`; la barra puede ocupar dos líneas, nunca scroll horizontal.
- **Duplicación de anuncios:** la región `aria-live` debe anunciar cada mensaje una sola vez; el objetivo persistente no debe anunciarse en cada tick.
- **Tests con literales:** hay specs que comparan mensajes exactos (`commands.spec.ts`, `game-engine.service.spec.ts`). Dev debe actualizarlos junto con el copy.
- **Descubrimiento vs. ruido:** las sugerencias aparecen solo al escribir, no al enfocar vacío; los comandos bloqueados no se ofrecen como disponibles.
- **Identidad CLI:** el objetivo y las sugerencias son información y autocompletado, no acciones. El clic, si existe, solo rellena el input.

## Acceptance

- `CONTRACT.md` §2.1 reglas 1–3 y §3.1 `UX-01/02/03` se cumplen y se pueden verificar en el juego real.
- El delta de `cli-interface` deja explícito que no hay ejecución por botones.
- `copy.md` cubre todos los textos pedidos, sin `tú`, sin `reset confirm` visible y sin comandos visibles solo en inglés.
- En 390×844 el objetivo y el placeholder se leen completos.
- Un mensaje se anuncia una sola vez en `aria-live`.
- Lead cierra el change; Dev aplica el copy y los tests; Design valida en el sitio real.
