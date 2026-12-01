# ☕ Ancleto's Coffee World

Juego incremental basado en la idea de [Candy Box 2](https://github.com/candybox2/candybox), con estética y mecánica de **terminal CLI**: todo el juego se juega escribiendo comandos.

🎮 **Juega online**: [https://ancletoceo.github.io/Coffee-World/](https://ancletoceo.github.io/Coffee-World/)

## Empezar

Escribí `trabajar` (o `work`) dos veces, comprá tu primera máquina con `comprar maquina` (o `buy machine`) y mirá el estado con `estado` (o `status`). `ayuda` (o `help`) muestra el onboarding y el catálogo completo; `ayuda comprar` explica un comando puntual.

El primer jefe aparece a los **3.600 de café total**. La historia se imprime sola al cruzar cada umbral; `story` (o `story N`) permite releer los diálogos desbloqueados.

## Comandos (ES / EN)

Los comandos aceptan **alias en español e inglés**, con o sin tildes. La forma recomendada es la española; `story` es la única excepción (se usa igual en ambos idiomas).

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
| Historia | `story`, `story N` | `story`, `story N` |

También funcionan `lista`/`listar` para listar y `mejoras`/`logros` solos. El modo desarrollo está oculto: escribí `ancletomejorceodelmundotestcafetero` y después `devhelp`.

## Sistemas

### Actos, jefes y mazmorras

La historia está bloqueada por jefes: el acto actual es **jefes derrotados + 1**. Cada jefe aparece en su mazmorra al alcanzar su umbral de café: los actos 1–5 lo hacen 400 antes del cierre del acto y Lucía abre el acto 6.

| Acto | Café total | Jefe | Mazmorra |
|---|---|---|---|
| 1 | 0 – 4.000 | Damián Rebelde | Sala de Reuniones |
| 2 | 4.000 – 8.500 | Crisis de Arganaraz | Cafetería Oscura |
| 3 | 8.500 – 17.500 | Minion de Lucía | Casa de Damián |
| 4 | 17.500 – 27.500 | Sonrisa Inquebrantable | Bodega Secreta |
| 5 | 27.500 – 47.500 | Niebla Azul | Posada de los Perros |
| 6 | 47.500 – 100.000 | Lucía Final | Oficina Central |

Los umbrales de aparición son **3.600 / 8.100 / 17.100 / 27.100 / 47.100 / 47.500**. Al superar el rango de café de un acto sin haber derrotado a su jefe, solo se pueden comprar mejoras de combate (carisma o fuerza) hasta cerrarlo.

### Combate

- Vida del jugador: `100 + 5 × (Carisma + Fuerza Cafetera)`.
- Daño a un jefe: `max(14, floor((Carisma + Fuerza) × 0,6))`.
- Daño a un monstruo: `max(10, floor((Carisma + Fuerza) × 0,4))`.
- Contrataque del jefe: `6 + 3 × acto`; del monstruo: `2 + 2 × acto`. El enemigo solo contrataquea si sobrevive al golpe.
- Cooldowns: **2 s** contra jefes, **1 s** contra monstruos.
- Si el jugador llega a 0 de vida, es **expulsado de la mazmorra** sin perder café, progreso ni logros. La vida se restaura y el jefe (y el monstruo, por tile) conservan el daño recibido: se puede volver a intentar.

### Economía y mejoras

- `trabajar` / `work`: +20 café base cada 5 s, más la mitad del carisma.
- `correo` / `mail`: `50 + floor(CPS × 30)` café cada 120 s.
- `donar` / `donate`: cuesta 100 café y da +25% de CPS durante 90 s.
- Hay **10 mejoras** de CPS, carisma y fuerza. `lista mejoras` muestra efecto, cantidad, costo y **café por punto**, con ★ en la mejor relación.

### Progreso offline

Al volver, el juego acredita hasta **8 horas** de producción con el **CPS base + el bonus permanente** del roguelike. No se aplican buffs temporales (donación, Finde, eventos del Jueves) y el reloj del Feliz Jueves queda en pausa. Si pasaron menos de 60 s, no se acredita nada.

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

La partida se guarda en `localStorage`: autoguardado cada 15 s y guardado explícito con `save`/`guardar`. `load`/`cargar` restaura la última partida y `reset confirm`/`reiniciar confirmar` borra todo. El esquema está versionado (`SAVE_VERSION`) y migra saves anteriores.

## Arquitectura

- **UI canónica**: Angular (`angular-app/`), una terminal con scrollback, prompt, autocompletado, historial y HUD en vivo.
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
npm test              # motor: 156 tests (Vitest, sin Angular)
npm run test:angular  # Angular: 61 tests
npm run test:e2e      # E2E: 22 tests (harness headless)
npm run coverage      # cobertura del motor
```

Total: **239 tests** (156 + 61 + 22).

### Build

```bash
cd angular-app
npm run build
# salida: angular-app/dist/angular-app/browser
```

El `baseHref` relativo (`./`) está configurado en `angular.json` para el subpath `/Coffee-World/`. El bundle inicial ronda los **241 kB**.

Para servir el build como en producción:

```bash
npx http-server angular-app/dist/angular-app/browser -p 8080
```

### Deploy en GitHub Pages

El deploy es automático desde `main` con `.github/workflows/deploy-pages.yml`:

1. Corre los tests del motor, los de Angular y los E2E (si algo falla, no publica).
2. Construye `angular-app/dist/angular-app/browser`.
3. Publica en GitHub Pages y espera el estado `built`.
4. Corre el smoke test de la URL pública y del bundle.

Requisitos de Pages: **Source = GitHub Actions** (no legacy). Para verificar un deploy ya publicado:

```bash
npm run verify:deploy -- --base-url https://ancletoceo.github.io/Coffee-World/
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
