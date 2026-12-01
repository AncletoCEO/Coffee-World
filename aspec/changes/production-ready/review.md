# Revisión de código — iteración 1 · PRs de DevOps (#19, #20, #21)

- Fecha: 2026-12-01
- Revisor: Review-Coffee
- Base: `develop` (e0611e0)
- Alcance: #19 `chore/deploy-reliable`, #20 `chore/auto-version`, #21 `chore/test-env`
- Contrato de referencia: `CONTRACT.md` §2 (propiedad), §3 (Pages), §5.1 (pipeline), §6 (DoD)

## Veredictos

| PR | Rama | Veredicto |
|---|---|---|
| #19 | `chore/deploy-reliable` | **CAMBIOS PEDIDOS** — 1 importante, 2 menores |
| #20 | `chore/auto-version` | **APROBADO** — 3 menores |
| #21 | `chore/test-env` | **APROBADO** — 4 menores |

Orden de merge sugerido: **#19 (tras el fix) → #20 → #21**. No hay conflicto textual esperado
(`#19` y `#21` tocan objetos distintos de `angular.json`; `#19` y `#20` líneas distintas de
`package.json`), pero conviene rebasar cada rama después del merge anterior.

No mergeé nada. Rama de esta revisión: `review/iteracion-1-pipeline`.

---

## #19 — `ci(pages): deploys serializados, checks en PR y smoke test real`

**Veredicto: CAMBIOS PEDIDOS**

### Hallazgos

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| **importante** | `.github/workflows/deploy-pages.yml:12-14` | `concurrency.group: pages` está a nivel **workflow**, así que los runs de `pull_request` comparten grupo con los deploys. GitHub mantiene un solo run *pendiente* por grupo y descarta el pendiente anterior: un push a `develop` mientras hay un deploy en cola puede borrar ese deploy, y los PRs esperan hasta 20 min detrás de un deploy. Es el mismo síntoma que este PR viene a arreglar. | Mover `concurrency` al job `deploy` (`group: pages`, `cancel-in-progress: false`) o usar `group: pages-${{ github.ref }}`. Con el grupo a nivel del job la serialización de deploys se mantiene y los PRs no la afectan. |
| menor | `.github/workflows/deploy-pages.yml:20, 34, 68` | `NODE_VERSION: '24'` duplica la versión que #21 fija en `.nvmrc`. | `node-version-file: .nvmrc` (una sola fuente de verdad). |
| menor | `.github/workflows/deploy-pages.yml:133-137` | Si `pages/builds/latest` está `built` pero con otro commit, solo emite `::warning` y sigue como éxito. | Hoy el gate real es el hash del bundle en el smoke test, así que no es bloqueante; pero conviene que el mismatch sea `::error`, o eliminar la comparación y dejar solo el bundle. |
| menor | `scripts/verify-deploy.mjs:55` | Verifica index, `main-*.js` y `favicon.ico`, pero no el CSS que referencia el index (`styles-*.css`). Un 404 de CSS deja el juego sin estilos y el smoke test verde. | Sumar la hoja de estilos que aparezca en el index (mismo regex por `link rel="stylesheet"`) al conjunto de URLs que se validan. |

### Lo que está bien

- `pull_request` sobre `main` y `develop` y `deploy` gateado con `if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'`: el deploy no puede correr en PRs.
- Permisos mínimos: `contents: read` a nivel workflow y `pages: write` + `id-token: write` **solo** en el job `deploy`. `build` sube el artifact sin permisos de Pages.
- `baseHref: "./"` en `production` + `<base href="./">` en `index.html`: el build ya no depende de flags. Verificado con build limpio (abajo).
- Un solo build: `build` compila, publica el artifact y expone el nombre del bundle; `deploy` deploya ese artifact. Se elimina la doble instalación de `angular.json`/`npm ci` del workflow viejo.
- `cache-dependency-path` con los dos lockfiles.
- Smoke test que falla de verdad: verificado el camino OK y el de fallo (abajo).
- `verify-deploy.mjs` sin dependencias, con `--retries`/`--delay` y `exit 1` correcto.

### Verificación ejecutada (local, Node 26.13.0)

```
# build sin flags, con los archivos de la rama
cd angular-app && npm.cmd run build
  main-6NRYCOPQ.js  211.00 kB | styles-ZO5T7QBW.css | total 211.12 kB
  Output location: angular-app\dist\angular-app
  dist/angular-app/browser/index.html -> <base href="./">, script src="main-6NRYCOPQ.js" (relativo)

node scripts/verify-deploy.mjs --base-url https://ancletoceo.github.io/Coffee-World/ --bundle main-6NRYCOPQ.js --retries 2
  OK ... index 200 (base href ./), bundle 200, favicon 200        (exit 0)

node scripts/verify-deploy.mjs --base-url https://ancletoceo.github.io/Coffee-World/ --bundle main-NOPE.js --retries 1
  FALLO: el index sirve main-6NRYCOPQ.js y se esperaba main-NOPE.js   (exit 1)
```

No ejecuté el workflow: no hay runner local. La lógica YAML la revisé a mano.

---

## #20 — `chore(release): auto-version con update-version.js, locks sincronizados y anti-loop real`

**Veredicto: APROBADO**

### Hallazgos (todos menores, no bloquean)

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `.github/workflows/auto-version.yml:52-59` | No se valida que los cuatro campos de versión queden sincronizados. El bug original fue un desfase silencioso entre raíz y app; ahora el script está en el camino crítico y falla ruidoso, pero un lock desincronizado no se detecta. | Paso de 5 líneas antes del commit que compare las versiones de `package.json`, `package-lock.json`, `angular-app/package.json` y `angular-app/package-lock.json`. Opcional: test de `update-version.js` sobre un fixture. |
| menor | `.github/workflows/auto-version.yml:59` | `npm install --package-lock-only` en `angular-app` re-resuelve el árbol del lock, no solo el campo `version`. | `cd angular-app && npm version "$VERSION" --no-git-tag-version --allow-same-version` (npm actualiza app + lock), o `npm pkg set version=...` seguido de `npm install --package-lock-only`. |
| menor | `.github/workflows/auto-version.yml:71` | `git push` sin reintento: si `main` avanza mientras corre el job, el push se rechaza y queda un rojo en `main` sin bump. | 2–3 reintentos con `git pull --rebase` entre intentos. |

### Lo que está bien

- El anti-loop ahora es real: `[skip-version]` **en el propio commit** (`[skip ci]` además) y `github.actor != 'github-actions[bot]'`. Tres capas, ninguna depende del `GITHUB_TOKEN` como única defensa.
- `npm version ... --no-git-tag-version --allow-same-version` es la herramienta correcta: raíz + lock de la raíz en un paso, sin `sed` genérico que pisaba cualquier `"version"` del archivo.
- Se elimina el script `"version": "2.1.128"` de `package.json`, que `npm version` ejecutaba como lifecycle y rompía el bump. Correcto.
- `update-version.js` pasado a ESM (`node:fs`, `import.meta.url`): era un bug real que nadie veía porque el workflow no lo llamaba. Verificado que corre.
- `if git diff --cached --quiet` evita commits vacíos.
- `timeout-minutes` y `concurrency` del propio workflow presentes.

### Verificación ejecutada

```
git checkout origin/chore/auto-version -- update-version.js
node update-version.js
  Versión actualizada a v2.1.128 en angular-app/package.json   (exit 0)
```

Efecto colateral esperado: agrega el newline final a `angular-app/package.json` (una sola vez).

---

## #21 — `chore(test): entorno local determinista, Node 24 y storage garantizado`

**Veredicto: APROBADO**

### Hallazgos (todos menores)

| Severidad | Archivo:línea | Qué pasa | Qué debería pasar |
|---|---|---|---|
| menor | `package.json:7-9` | `engines.node: ">=22.12.0"` habilita Node 23, 25 y 26; Angular 21 soporta `^20.19 || ^22.12 || ^24`. Justo 26 es el entorno que rompía. | `"^22.12.0 || ^24.0.0"` (o `>=22.12 <25`). |
| menor | `angular-app/angular.json:68-74` | `tsConfig` explícito es el default del builder; y `src/test-setup.ts` no está en el `include` de `tsconfig.spec.json`, así que el typecheck del editor no cubre el archivo. | Agregar `"src/test-setup.ts"` (o `src/**/*.ts`) al `include`; si el `tsConfig` no aporta nada, quitarlo. |
| menor | `angular-app/src/app/game-engine.service.spec.ts:11` y `save-load.service.spec.ts:8` | `globalThis.localStorage?.clear()` convierte "no hay storage" en no-op silencioso: el mismo síntoma que se quiere detectar. | El `setupFile` ya garantiza storage: usar acceso directo o `expect(globalThis.localStorage).toBeDefined()` antes del `clear()`. |
| menor | `.nvmrc:1` | Ningún workflow lo consume (#19 fija 24 a mano). | `node-version-file: .nvmrc` en ambos workflows. |

### Lo que está bien

- La causa raíz está bien identificada y el fix la ataca: Node 25+ define `localStorage` en `globalThis` sin `--localstorage-file` y jsdom no lo sobrescribe.
- `test-setup.ts` resuelve en este orden: `window.localStorage` de jsdom (con `try/catch` por origen inválido) y si no, un `Storage` en memoria que implementa la interfaz completa. Sin mocks sobre el servicio.
- El bug **no queda tapado**: sin `setupFiles` la suite sigue fallando 13/65 (verificado), así que la guarda `?.` de los specs no convierte el fallo en verde.
- `setupFiles` y `tsConfig` son opciones válidas del builder `@angular/build:unit-test` (verificado contra `node_modules/@angular/build/.../unit-test/schema.json`).
- `.nvmrc` = 24, alineado con los runners (Angular 21 y Node 20 deprecado).

### Verificación ejecutada

```
# baseline con main, Node 26.13.0
cd angular-app && npm.cmd test -- --watch=false
  Test Files 2 failed | 4 passed (6)   Tests 13 failed | 52 passed (65)
  TypeError: Cannot read properties of undefined (reading 'clear')
  ❯ src/app/game-engine.service.spec.ts:11 ; ❯ src/app/save-load.service.spec.ts:8

# con los archivos de chore/test-env, mismo Node 26.13.0
cd angular-app && npm.cmd test -- --watch=false
  Test Files 6 passed (6)   Tests 65 passed (65)   EXIT=0
```

---

## Checklist transversal (contrato §2, §3, §5.1, §6)

- **Propiedad de archivos:** los tres PRs son de DevOps y solo tocan `.github/workflows/**`,
  `angular.json`, `package.json` (scripts/engines), `scripts/**` y los dos specs (guarda de
  storage, P0-01 está asignado a "DevOps + Dev"). Sin lógica de juego ni textos.
- **`angular-app/src/index.html`** no figura en la tabla de §2; el cambio es `<base href>`, que es
  configuración de deploy. Lo doy por válido y lo dejo asentado para que Lead actualice la tabla si quiere.
- Sin `any` nuevos, sin `console.log` de debug, sin código muerto, sin renombres ni refactors fuera de alcance.
- Los tres PRs traen descripción de qué se probó y comandos ejecutados, con evidencia reproducible.
- Los checks de #20 y #21 no corren por falta del trigger de PR: esperado, no cuenta como fallo.
- `baseHref` y rutas de assets verificados bajo `/Coffee-World/` en el sitio público (200 con base `./`).
- Motor puro intacto: ningún archivo de `game-engine/` ni de `terminal/` fue tocado.

## Observación para la próxima iteración

`verify-deploy.mjs` es la pieza más útil de este bloque: conviene que QA lo use como smoke test
de sus protocolos E2E y que `npm run verify:deploy` quede documentado en el `README` cuando Design
lo reescriba.
