# ☕ Ancleto's Coffee World

Juego incremental basado en la idea de [Candy Box 2](https://github.com/candybox2/candybox), con estética y mecánica de **terminal CLI**: todo el juego se juega escribiendo comandos.

🎮 **Juega online**: [https://ancletoceo.github.io/Coffee-World/](https://ancletoceo.github.io/Coffee-World/)

## Empezar

Escribí `trabajar` (o `work`) **una vez**, comprá tu primera máquina con `comprar maquina` (o `buy machine`) y mirá el estado con `estado` (o `status`). El **objetivo persistente** sobre el prompt te marca el paso siguiente y el progreso; `ayuda` (o `help`) abre la ayuda por capas y `ayuda comprar` explica un comando puntual. Mientras escribís, las sugerencias muestran comandos válidos y `Tab` completa.

El primer jefe aparece a los **3.000 de café total**. La historia se imprime sola al cruzar cada umbral; `historia` (o `story`) y `historia N` permiten releer los diálogos desbloqueados.

## Experiencia de terminal

- **Objetivo persistente:** sobre el prompt, con el paso actual, los completados y el progreso exacto (`21/3.000`), el próximo jefe y su mazmorra. Se actualiza solo y no inunda el scrollback.
- **Sugerencias contextuales:** al escribir aparecen solo los comandos válidos para el acto/estado, con una descripción. `Tab` completa, las flechas recorren y el clic **solo rellena el input**, nunca ejecuta. En mobile el hint dice `Tocá para completar`.
- **Ayuda por capas:** `ayuda` separa `Empezar acá`, `Disponible ahora`, `Próximamente` y un `Glosario` (CPS, Café disponible, Total juntado, carisma, fuerza, acto, café/punto y ★).
- **HUD en vivo:** café, CPS, vida y acto; en mobile ocupa dos líneas y el label del prompt se oculta visualmente (sigue disponible para lectores de pantalla).
- **Cooldowns junto al prompt:** `⏳ Trabajo en 4s` / `⏳ Pelea en 1s` mientras corren, y `✅ Trabajo listo` / `✅ Pelear listo` cuando la acción está disponible. En pelea, el indicador solo aparece con un enemigo activo.
- **Autosave:** guardado automático cada 15 s, al ocultar la pestaña y al cerrarla; `guardar` crea un checkpoint aparte y `cargar` carga ese checkpoint si existe (si no, el autoguardado); `cargar auto` o `cargar checkpoint` fuerzan un slot.
- **Combate legible:** cada golpe muestra `Vos {vida}/{máx} · {enemigo} {vida}/{máx}`; el contraataque se narra y la vida se ve también en el HUD.
- **Mobile 390×844:** objetivo compacto, placeholder completo, sugerencias tappables y sin scroll horizontal.
- **ES / EN:** los alias en inglés siguen funcionando; la interfaz y las instrucciones visibles usan español.

## Comandos (ES / EN)

Los comandos aceptan **alias en español e inglés**, con o sin tildes. La forma recomendada es la española.

| Para | Español | English |
|---|---|---|
| Ayuda | `ayuda`, `ayuda comprar` | `help`, `help buy` |
| Estado | `estado` | `status` |
| Comprar | `comprar maquina` | `buy machine` |
| Listar | `lista mejoras`, `lista logros` | `list upgrades`, `list achievements` |
| Café manual | `trabajar` | `work` |
| Correo | `correo` | `mail` |
| Donar | `donar` | `donate` |
| Mazmorras | `mazmorras`, `explorar sala de reuniones` | `dungeons`, `explore sala de reuniones` |
| Moverse | `ir norte/sur/este/oeste` | `go north/south/east/west` |
| Mapa / atacar / salir | `mapa`, `pelear`, `salir` | `map`, `fight`, `exit` |
| Jefe | `jefe` | `boss` |
| Feliz Jueves | `jueves`, `bendicion`, `emergencia` | `thursday`, `blessing`, `emergency` |
| Roguelike | `roguelike`, `arriesgar`, `cubrir`, `retirarse` | `rogue`, `risk`, `safe`, `endrun` |
| Persistencia | `guardar`, `cargar`, `reiniciar confirmar` | `save`, `load`, `reset confirm` |
| Terminal | `limpiar`, `historial`, `creditos`, `reparar` | `clear`, `history`, `credits`, `fixnan` |
| Historia | `historia`, `historia N` | `story`, `story N` |

También funcionan `lista`/`listar` para listar y `mejoras`/`logros` solos. El modo desarrollo está oculto: escribí `ancletomejorceodelmundotestcafetero` y después `devhelp`.

## Sistemas

### Actos, jefes y mazmorras

La historia está bloqueada por jefes: el acto actual es **jefes derrotados + 1**. Cada jefe aparece en su mazmorra al alcanzar su umbral de café: los actos 1–5 lo hacen 400 antes del cierre del acto y Lucía abre el acto 6.

| Acto | Café total | Jefe | Mazmorra |
|---|---|---|---|
| 1 | 0 – 4.000 | Damián Rebelde | Sala de Reuniones |
| 2 | 4.000 – 8.500 | Crisis de Arganaraz | Cafetería Oscura |
| 3 | 8.500 – 17.500 | Esbirro de Lucía | Casa de Damián |
| 4 | 17.500 – 27.500 | Sonrisa Inquebrantable | Bodega Secreta |
| 5 | 27.500 – 47.500 | Niebla Azul | Posada de los Perros |
| 6 | 47.500 – 100.000 | Lucía Final | Oficina Central |

Los umbrales de aparición son **3.000 / 8.100 / 17.100 / 27.100 / 42.000 / 60.000**. Al superar el rango de café de un acto sin haber derrotado a su jefe, solo se pueden comprar mejoras de combate (carisma o fuerza) hasta cerrarlo.

**Salida:** la `E` es la salida de la mazmorra. `salir` solo funciona ahí; si estás en otra casilla, la terminal te dice `No estás en la salida. La E está en el mapa; usá "mapa" para ubicarla.` Pisar la `E` no sale automáticamente: muestra `Estás en la salida. Escribí "salir" para irte.` Al salir o ser derrotado, **el combate se reinicia** (`Salir reinicia el combate: los enemigos vuelven a su vida máxima.`).

### Combate

- Vida del jugador: `100 + 5 × (Carisma + Fuerza Cafetera)`.
- Daño a un jefe: `max(14, floor((Carisma + Fuerza) × 0,6))`.
- Daño a un monstruo: `max(10, floor((Carisma + Fuerza) × 0,4))`.
- Contrataque del jefe: `6 + 3 × acto`; del monstruo: `2 + 2 × acto`. El enemigo solo contrataquea si sobrevive al golpe.
- Cooldowns: **2 s** contra jefes, **1 s** contra monstruos.
- Si el jugador llega a 0 de vida, es **expulsado de la mazmorra** sin perder café, progreso ni logros. La vida se restaura, pero **la mazmorra se reinicia**: el jefe y los monstruos vuelven a su vida máxima. No se conserva daño entre salidas ni derrotas.

### Economía y mejoras

- `trabajar` / `work`: +20 café base cada 5 s, más la mitad del carisma.
- `correo` / `mail`: `50 + floor(CPS × 30)` café cada 120 s.
- `donar` / `donate`: cuesta 100 café y da +25% de CPS durante 90 s.
- Hay **10 mejoras** de CPS, carisma y fuerza. `lista mejoras` muestra efecto, cantidad, costo y **café por punto**, con ★ en la mejor relación.
- **Hitos de CPS:** al juntar **100 / 400 / 750 / 1.000** de café total se acreditan **+1 / +1 / +2 / +2 CPS** (**+6** en total). Se aplican una sola vez; un toast visual de **3 s** con `aria-hidden` muestra `🎁 Hito 100: +1 CPS` (y el CPS del HUD pulsa) y el save cargado por encima los recibe al entrar.

### Progreso offline

Al volver, el juego acredita al **50% del CPS base + el bonus permanente** del roguelike, con topes de red de seguridad: si falta café para el próximo jefe, el crédito máximo es justo ese faltante; si el jefe ya está disponible, **30 min** de producción; y el máximo por acto es **2 h** (0–1 jefes derrotados), **4 h** (2–3), **6 h** (4–5) u **8 h** (6/post-game). El mensaje muestra la ausencia real y el tope que aplicó. No se aplican buffs temporales (donación, Finde, eventos del Jueves) y el reloj del Feliz Jueves queda en pausa. Si pasaron menos de 60 s, no se acredita nada.

### Feliz Jueves (post-game)

Se desbloquea al derrotar a los 6 jefes y llegar a **100.000 de café total**. El Jueves dura **30 minutos reales** (09:00 a 24:00, con el reloj acelerado: 1 s real = 30 s de juego).

- Cada **60 s** hay un 55% de evento: maldiciones que bajan el CPS (y dan puntos al expirar) y bendiciones que lo suben.
- Se ganan puntos de Buen Finde por **hora sobrevivida** (250), por **maldición superada** (120/90/150) y por **mejora comprada** (30, tope 10).
- **Favor de Oficina (FO)**: moneda aparte (tope 200). Se gana sobreviviendo maldiciones y cerrando jueves; se gasta en `bendicion` (30 FO: ×2 CPS por 10 min, 1 activa) y `emergencia` (20 FO: café inmediato, cooldown 5 min).
- Umbrales de Finde: **1.000 / 1.800 / 2.600 / 3.400 / 4.200** puntos. Al alcanzarlos se sube un nivel y se abre un **Buen Finde de 10 minutos con CPS ×3**. Al nivel 5 se completa el post-game y se desbloquea el roguelike.
- Si el Jueves termina sin alcanzar el umbral, se conserva el **30%** de los puntos para el intento siguiente.

### Roguelike (post-postgame)

Una run son **5 eventos fijos** con dos opciones: **arriesgar** o **cubrirte**. Se juega con una **Reserva inicial de 80** (recurso propio, no toca el café) y se pierde si llega a 0.

- **Victoria**: cerrar los 5 eventos con Reserva positiva. Bonus permanente de **+2% CPS**, o **+4%** si la run termina con 70 puntos o más; tope acumulado **+40%**.
- **Derrota o retiro**: sin bonus. El retiro tiene 10 min de cooldown y la derrota 5 min.
- Entrar y salir no paga nada: el bonus depende de las **victorias**, no de las entradas.

### Créditos y logros

`creditos` se desbloquea con los 6 jefes y 100.000 de café total; imprime los créditos y el logro **Leyenda Cafetera**. `lista logros` muestra los logros desbloqueados por café, CPS, carisma, fuerza y jefes derrotados.

### Persistencia

La partida se guarda en `localStorage`: autoguardado cada 15 s, al ocultar la pestaña y al cerrarla (también en `pagehide`). Hay dos slots: el autoguardado y un checkpoint dedicado que escribe `guardar`/`save`; `cargar`/`load` carga el checkpoint si existe y, si no, el autoguardado; `cargar auto` / `cargar checkpoint` permiten forzar un slot. `reiniciar confirmar` (o `reset confirm`) borra ambos. El esquema está versionado (`SAVE_VERSION`) y migra partidas anteriores; un guardado dañado se conserva en `coffee-world-state.corrupt.<ts>` antes de empezar de cero.

## Arquitectura

- **UI canónica**: Angular (`angular-app/`), una terminal con scrollback, objetivo persistente, sugerencias contextuales, prompt, historial y HUD en vivo.
- **Motor único (fuente de verdad)**: TypeScript puro en `angular-app/src/app/game-engine/`:
  - `content.ts` — actos, mejoras, jefes, mazmorras, diálogos, eventos del Jueves, roguelike, logros y constantes.
  - `game-engine.ts` — reglas puras (sin DOM): progresión, compras, producción, combate, offline, Feliz Jueves, roguelike, serialización y migraciones.
  - `commands.ts` — parser, alias ES/EN, ayuda y despacho de comandos.
  - `game-engine.service.ts` — servicio Angular: loop de 1 s, persistencia y narración.
- **Pruebas E2E**: `e2e/` (protocolo manual + harness headless) y `scripts/verify-deploy.mjs` para el smoke test de Pages.
- **Specs**: `aspec/specs/` y `aspec/design/postgame-y-roguelike.md`.
- **Archivo histórico**: la implementación vanilla original quedó en `archive/vanilla/` y **no se mantiene**.

## Desarrollo

Requisitos: **Node 24** (ver `.nvmrc`) y npm.

```bash
# Dependencias
npm ci
cd angular-app
npm ci
cd ..

# Servidor de desarrollo (http://localhost:4200)
npm start
```

### Tests

```bash
npm test              # motor (Vitest, sin Angular)
npm run test:angular  # Angular
npm run test:e2e      # E2E (harness headless, sin navegador real)
npm run coverage      # cobertura del motor
```

Los conteos exactos salen de la salida de cada suite. El CI corre los tres bloques antes de construir.

### Build

```bash
cd angular-app
npm run build
# salida: angular-app/dist/angular-app/browser
```

El `baseHref` relativo (`./`) está configurado en `angular.json` para el subpath `/Coffee-World/`. El bundle inicial ronda los **264 kB**.

Para servir el build como en producción:

```bash
npx http-server angular-app/dist/angular-app/browser -p 8080
```

### Deploy en GitHub Pages

El deploy es automático desde `main` con `.github/workflows/deploy-pages.yml`:

1. Corre `npm test`, `npm run test:angular` y `npm run test:e2e` (si algo falla, no publica).
2. Construye `angular-app/dist/angular-app/browser`, extrae el `main-*.js` y corre el browser-smoke completo (`node e2e/browser-smoke.mjs --full`).
3. Publica en GitHub Pages.
4. El gate real es `npm run verify:deploy` sobre la URL pública y el bundle; ya no se consulta `pages/builds/latest`.

Requisitos de Pages: **Source = GitHub Actions** (no legacy). Para verificar un deploy ya publicado:

```bash
npm run verify:deploy -- --base-url https://ancletoceo.github.io/Coffee-World/ --bundle main-<HASH>.js
```

`auto-version.yml` actualiza la versión del paquete en `main` después de cada release.

## Documentación

- [`aspec/design/postgame-y-roguelike.md`](aspec/design/postgame-y-roguelike.md) — spec cerrada de post-game, roguelike, combate, offline, alias y textos.
- [`CONTRACT.md`](CONTRACT.md) — arquitectura, propiedad de archivos, checklist y DoD.
- [`POSTGAME.md`](POSTGAME.md) — diseño del post-game Feliz Jueves.
- [`POSTGAME-PROPOSAL.md`](POSTGAME-PROPOSAL.md) — propuesta original del post-game.
- [`e2e/README.md`](e2e/README.md) — protocolo de prueba manual y harness E2E.
- [`aspec/specs/`](aspec/specs/) — specs por dominio (CLI, progresión, persistencia, Jueves, roguelike).

## Licencia

MIT. Ver [`LICENSE`](LICENSE).
