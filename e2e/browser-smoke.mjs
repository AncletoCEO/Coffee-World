#!/usr/bin/env node
/**
 * Smoke E2E en navegador real para Coffee World (sin Playwright).
 *
 * Por qué sin Playwright: la máquina ya tiene Microsoft Edge y Google Chrome,
 * y Node 26 trae `WebSocket` global. Este script habla Chrome DevTools Protocol
 * directo contra el navegador headless, así que no hace falta instalar nada
 * (ni paquetes npm ni descargar browsers). Si en el futuro se quiere Playwright,
 * la decisión y la instalación las coordina DevOps (package.json es suyo).
 *
 * Qué hace:
 *   1. Levanta el build de producción en local bajo el subpath /Coffee-World/
 *      (como GitHub Pages), sin dependencias externas.
 *   2. Abre la página en headless, escribe `help`, `status` y `work` como un
 *      usuario (teclado real vía CDP).
 *   3. Captura errores de consola, excepciones, respuestas HTTP >= 400 y
 *      verifica que el prompt responda y que el HUD se actualice.
 *   4. Repite la medición en viewport móvil 390x844 y verifica la causa raíz
 *      del bug de teclado (100vh / input 14px / sin scrollIntoView).
 *
 * Uso:
 *   node e2e/browser-smoke.mjs [ruta-al-dist] [--port 8123]
 * Por defecto usa ../angular-app/dist/angular-app/browser de este worktree.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const portFlag = argv.indexOf('--port');
const PORT = portFlag >= 0 ? Number(argv[portFlag + 1]) : 8123;
const SAVE_SCREENSHOTS = argv.includes('--screenshots');
const FULL = argv.includes('--full');
const repoRoot = path.join(__dirname, '..');
const distDir = path.resolve(
  argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--port') ??
    path.join(__dirname, '..', 'angular-app', 'dist', 'angular-app', 'browser'),
);
const BASE_PATH = '/Coffee-World/';
const ARTIFACTS = path.join(__dirname, 'artifacts');
const ORIGIN = `http://127.0.0.1:${PORT}`;
const URL_UNDER_TEST = `${ORIGIN}${BASE_PATH}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function findBrowser() {
  const candidates = [
    // Overrides explícitos (útiles en CI y en otras máquinas).
    process.env.BROWSER_PATH,
    process.env.CHROME_PATH,
    process.env.EDGE_PATH,
    // Windows
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe` : undefined,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    // Linux / macOS
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(
    'No se encontró Chrome/Edge. Definí BROWSER_PATH, CHROME_PATH o EDGE_PATH con la ruta al ejecutable.',
  );
}

// ── Servidor estático del build de producción ─────────────────────────
function startStaticServer() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`No existe ${path.join(distDir, 'index.html')}. Corré el build de producción primero.`);
  }
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', ORIGIN);
    if (!url.pathname.startsWith(BASE_PATH)) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('404 (fuera del subpath)');
      return;
    }
    const relative = decodeURIComponent(url.pathname.slice(BASE_PATH.length)) || 'index.html';
    const filePath = path.join(distDir, relative);
    if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      res.end('404');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(filePath)] ?? 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, '127.0.0.1', () => resolve(server));
  });
}

// ── Cliente CDP mínimo ────────────────────────────────────────────────
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
        else resolve(message.result);
        return;
      }
      for (const listener of this.listeners) listener(message);
    };
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  onEvent(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

async function fetchJson(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
    } catch {
      /* todavía no levantó */
    }
    await sleep(250);
  }
  throw new Error(`No respondió ${url}`);
}

async function launchBrowser(browserPath) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'cw-cdp-'));
  const child = spawn(
    browserPath,
    [
      '--headless=new',
      `--remote-debugging-port=${PORT + 1}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-gpu',
      '--window-size=1280,900',
      // En CI (contenedores) Chrome no arranca con sandbox.
      ...(process.env.CI ? ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'] : []),
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  const version = await fetchJson(`http://127.0.0.1:${PORT + 1}/json/version`);
  const targets = await fetchJson(`http://127.0.0.1:${PORT + 1}/json/list`);
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('El navegador no expuso ningún target de página.');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error('No se pudo abrir el WebSocket de CDP.'));
  });
  return { child, profile, cdp: new CDP(ws), browser: version.Browser };
}

// ── Helpers de página ─────────────────────────────────────────────────
async function evaluate(cdp, expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) {
    fs.mkdirSync(ARTIFACTS, { recursive: true });
    fs.writeFileSync(path.join(ARTIFACTS, 'last-expression.txt'), expression);
    throw new Error(
      `evaluate falló: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`,
    );
  }
  return result.value;
}

async function waitFor(cdp, expression, timeoutMs = 15_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await evaluate(cdp, expression)) return true;
    await sleep(100);
  }
  return false;
}

async function pressEnter(cdp) {
  for (const type of ['keyDown', 'keyUp']) {
    await cdp.send('Input.dispatchKeyEvent', {
      type,
      key: 'Enter',
      code: 'Enter',
      windowsVirtualKeyCode: 13,
      nativeVirtualKeyCode: 13,
    });
  }
}

async function typeCommand(cdp, text) {
  await evaluate(cdp, `(() => { const i = document.querySelector('#cli-input'); i.focus(); return document.activeElement === i; })()`);
  await cdp.send('Input.insertText', { text });
  await pressEnter(cdp);
  await sleep(350);
  // Fallback por si el navegador headless no dispara submit con Enter.
  const stillThere = await evaluate(cdp, `document.querySelector('#cli-input').value`);
  if (stillThere) {
    await evaluate(
      cdp,
      `(() => {
        const input = document.querySelector('#cli-input');
        input.value = ${JSON.stringify(text)};
        input.dispatchEvent(new Event('input', { bubbles: true }));
        document.querySelector('form.prompt').requestSubmit();
        return true;
      })()`,
    );
    await sleep(350);
  }
}

const readLog = (cdp) =>
  evaluate(cdp, `Array.from(document.querySelectorAll('.scrollback pre')).map((el) => el.textContent).join('\\n')`);
const readHud = (cdp) => evaluate(cdp, `document.querySelector('.status-bar')?.textContent ?? ''`);

// ── Main ──────────────────────────────────────────────────────────────
/** SHA de develop sobre el que se corre la evidencia. */
function readGitInfo() {
  try {
    const base = execSync('git merge-base HEAD origin/develop', {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return { baseCommit: base.slice(0, 7), baseBranch: 'develop' };
  } catch {
    return { baseCommit: null, baseBranch: 'develop' };
  }
}

const report = {
  ...readGitInfo(),
  url: URL_UNDER_TEST,
  distDir: path.relative(repoRoot, distDir),
  browser: null,
  checks: [],
  consoleErrors: [],
  exceptions: [],
  httpErrors: [],
  log: { help: false, status: false, work: false },
  hud: { before: '', after: '' },
  viewport: {},
  screenshots: [],
  verdict: 'RECHAZADO',
};

function check(name, pass, detail) {
  report.checks.push({ name, pass: Boolean(pass), detail });
  return pass;
}

let server;
let browserHandle;
try {
  server = await startStaticServer();
  const entry = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');
  check('index.html declara base href relativo', /<base[^>]+href="\.\/"/.test(entry), entry.match(/<base[^>]*>/)?.[0] ?? 'sin <base>');

  const browserPath = findBrowser();
  browserHandle = await launchBrowser(browserPath);
  const { cdp } = browserHandle;
  report.browser = browserHandle.browser;

  cdp.onEvent((message) => {
    if (message.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(message.params.type)) {
      report.consoleErrors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
    }
    if (message.method === 'Runtime.exceptionThrown') {
      report.exceptions.push(message.params.exceptionDetails.text + ' ' + (message.params.exceptionDetails.exception?.description ?? ''));
    }
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      report.consoleErrors.push(`[log:${message.params.entry.source}] ${message.params.entry.text}`);
    }
    if (message.method === 'Network.responseReceived') {
      const { status, url } = message.params.response;
      if (status >= 400) report.httpErrors.push({ status, url });
    }
  });

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');

  const loaded = new Promise((resolve) => {
    const off = cdp.onEvent((message) => {
      if (message.method === 'Page.loadEventFired') {
        off();
        resolve();
      }
    });
  });
  await cdp.send('Page.navigate', { url: URL_UNDER_TEST });
  await loaded;
  const ready = await waitFor(cdp, `!!document.querySelector('#cli-input')`);
  check('la app renderiza la terminal', ready, 'input#cli-input presente');

  await sleep(1200);
  const hudBefore = await readHud(cdp);
  report.hud.before = hudBefore;

  // 1) ayuda (alias ES de help)
  await typeCommand(cdp, 'ayuda');
  let logText = await readLog(cdp);
  report.log.help = logText.includes('=== EMPEZAR ACÁ ===');
  check('`ayuda` (help) responde en la terminal', report.log.help, logText.split('\n').slice(-16).join(' | '));

  // 2) estado (alias ES de status)
  await typeCommand(cdp, 'estado');
  logText = await readLog(cdp);
  report.log.status = /Café(?: disponible)?: \d+/.test(logText) && /Vida: \d+\/\d+/.test(logText);
  check('`estado` (status) responde con estadísticas y vida', report.log.status, (logText.match(/Café(?: disponible)?:[^\n]*/) ?? [''])[0]);

  // 3) trabajar (alias ES de work) y esperar al tick para ver el HUD
  await typeCommand(cdp, 'trabajar');
  await sleep(1300);
  logText = await readLog(cdp);
  report.log.work = logText.includes('Ganaste');
  check('`trabajar` (work) responde', report.log.work, (logText.match(/[^\n]*Ganaste[^\n]*/) ?? [''])[0] || 'sin respuesta de trabajar');

  const hudAfter = await readHud(cdp);
  report.hud.after = hudAfter;
  const coffeeBefore = Number((hudBefore.match(/Café: (\d+)/) ?? [])[1] ?? -1);
  const coffeeAfter = Number((hudAfter.match(/Café: (\d+)/) ?? [])[1] ?? -1);
  check('el HUD se actualiza tras `trabajar`', coffeeAfter > coffeeBefore, `${coffeeBefore} → ${coffeeAfter}`);

  check('sin errores de consola', report.consoleErrors.length === 0, report.consoleErrors.join(' ; ') || 'ninguno');
  check('sin excepciones JS', report.exceptions.length === 0, report.exceptions.join(' ; ') || 'ninguna');
  check('sin respuestas HTTP >= 400', report.httpErrors.length === 0, JSON.stringify(report.httpErrors));

  // ── Flujo E2E acelerado (--full) ────────────────────────────────────
  // Usa el modo desarrollo del producto para acelerar recursos; las reglas,
  // el parser y la UI son los reales. Cubre combate, 6 jefes, Feliz Jueves,
  // roguelike, créditos, logro, guardar/cargar y reiniciar.
  if (FULL) {
    const steps = [
      ['ancletomejorceodelmundotestcafetero', 'MODO DESARROLLO'],
      ['godmode', 'MODO DIOS'],
      ['setcharisma 999', 'Carisma = 999'],
      ['setstrength 999', 'Fuerza = 999'],
      ['explorar sala de reuniones', 'Entrando a'],
      ['ir norte', 'Encontraste a Damián'],
      ['pelear', 'Victoria'],
      ['defeatboss crisis', 'derrotado'],
      ['defeatboss minion', 'derrotado'],
      ['defeatboss sonrisa', 'derrotado'],
      ['defeatboss niebla', 'derrotado'],
      ['defeatboss final', 'derrotado'],
      ['estado', 'Jefes derrotados: 6/6'],
      ['jueves', 'FELIZ JUEVES'],
      ['setpostgame', 'Post-game activado'],
      ['roguelike', 'PARTIDA ROGUELIKE'],
      ['cubrir', 'Reserva'],
      ['cubrir', 'Reserva'],
      ['cubrir', 'Reserva'],
      ['cubrir', 'Reserva'],
      ['cubrir', 'PARTIDA GANADA'],
      ['creditos', "ANCLETO'S COFFEE WORLD"],
      ['lista logros', 'Leyenda Cafetera'],
      ['guardar', 'Guardado. El autoguardado'],
      ['cargar', 'Partida recargada'],
      ['historial', 'ayuda'],
      ['reiniciar', 'reiniciar confirmar'],
    ];
    for (const [command, marker] of steps) {
      await typeCommand(cdp, command);
      // Un tick extra para desbloqueos/eventos que dependen del loop de 1 s.
      await sleep(120);
    }
    await sleep(1300);
    const fullLog = await readLog(cdp);
    const missing = steps.filter(([, marker]) => !fullLog.includes(marker)).map(([command, marker]) => `${command} → ${marker}`);
    report.fullFlow = { ran: true, steps: steps.length, missing };
    check('flujo completo en navegador (--full)', missing.length === 0, missing.join(' ; ') || `${steps.length} pasos OK`);
    check('sin NaN en el log ni en el HUD', !/NaN|Infinity/.test(fullLog + ' ' + (await readHud(cdp))), 'sin NaN/Infinity');
  }

  // Screenshot desktop (opt-in: no se commitean binarios)
  if (SAVE_SCREENSHOTS) {
    fs.mkdirSync(ARTIFACTS, { recursive: true });
    const desktopShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const desktopPath = path.join(ARTIFACTS, 'desktop-1280x900.png');
    fs.writeFileSync(desktopPath, Buffer.from(desktopShot.data, 'base64'));
    report.screenshots.push(path.relative(repoRoot, desktopPath));
  }

  // ── Viewport móvil 390x844 ──────────────────────────────────────────
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    mobile: true,
  });
  await sleep(500);
  const mobile = await evaluate(
    cdp,
    `(() => {
      const prompt = document.querySelector('.prompt').getBoundingClientRect();
      const host = getComputedStyle(document.querySelector('app-terminal'));
      const input = getComputedStyle(document.querySelector('#cli-input'));

      // El height computado siempre resuelve a px, así que no sirve para saber
      // si la regla fuente usa dvh/svh. Se leen las declaraciones CSS reales:
      // Angular compila \`:host { height: ... }\` a \`[_nghost-xxx] { height: ... }\`.
      const hostEl = document.querySelector('app-terminal');
      const hostAttribute = Array.from(hostEl.attributes)
        .map((attribute) => attribute.name)
        .find((name) => name.startsWith('_nghost')) || null;
      const declaredHeights = [];
      const visit = (rules) => {
        for (const rule of rules) {
          if (rule.selectorText && rule.style) {
            const targetsHost = hostAttribute
              ? rule.selectorText.includes('[' + hostAttribute + ']')
              : /(_nghost|app-terminal|:host)/.test(rule.selectorText);
            if (targetsHost) {
              const value = rule.style.getPropertyValue('height');
              if (value) declaredHeights.push({ selector: rule.selectorText, height: value.trim() });
            }
            continue;
          }
          if (rule.cssRules) visit(rule.cssRules);
        }
      };
      for (const sheet of document.styleSheets) {
        try { visit(sheet.cssRules); } catch { /* hoja cross-origin */ }
      }

      // Fallback por si el navegador no expone cssRules: leer el texto de los
      // <style> que Angular inyecta para el host del terminal.
      const hostStyleText = hostAttribute
        ? Array.from(document.querySelectorAll('style'))
            .map((style) => style.textContent || '')
            .filter((text) => text.includes('[' + hostAttribute + ']'))
            .join('\\n')
        : '';
      const dvhInStyleText = hostStyleText.includes('dvh') || hostStyleText.includes('svh');

      return {
        innerHeight: window.innerHeight,
        visualViewportHeight: window.visualViewport ? window.visualViewport.height : null,
        promptTop: Math.round(prompt.top),
        promptBottom: Math.round(prompt.bottom),
        promptVisible: prompt.bottom <= window.innerHeight + 1 && prompt.top >= 0,
        hostHeight: host.height,
        declaredHeights,
        dvhInStyleText,
        hostAttribute,
        inputFontSize: input.fontSize,
        docScrollHeight: document.documentElement.scrollHeight,
      };
    })()`,
  );
  report.viewport = mobile;
  check('en 390x844 el prompt queda dentro del viewport', mobile.promptVisible, JSON.stringify(mobile));
  check(
    'input con font-size >= 16px (evita zoom iOS)',
    parseFloat(mobile.inputFontSize) >= 16,
    `font-size: ${mobile.inputFontSize}`,
  );
  const heightDeclarations = (mobile.declaredHeights ?? []).map((entry) => entry.height);
  const declaresDvh = heightDeclarations.some((value) => /(dvh|svh)/.test(value)) || mobile.dvhInStyleText === true;
  check(
    'alto del host declarado con dvh/svh (no 100vh fijo)',
    declaresDvh,
    heightDeclarations.length || mobile.dvhInStyleText
      ? `declaraciones cssRules: ${heightDeclarations.join(', ') || 'ninguna'} | style inline con dvh: ${mobile.dvhInStyleText}`
      : 'no se encontró una regla de height para app-terminal',
  );
  report.keyboardNote =
    'El teclado virtual real no se puede emular con CDP headless: al achicar el device metrics también achica el layout viewport, así que el prompt "seguiría visible". ' +
    'Por eso la verificación es por causa raíz (dvh y font-size) y queda pendiente la pasada manual en iOS/Android que pide G-P1-18.';

  if (SAVE_SCREENSHOTS) {
    const mobileShot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    const mobilePath = path.join(ARTIFACTS, 'mobile-390x844.png');
    fs.writeFileSync(mobilePath, Buffer.from(mobileShot.data, 'base64'));
    report.screenshots.push(path.relative(repoRoot, mobilePath));
  }

  check('assets del build servidos bajo /Coffee-World/ sin 404', report.httpErrors.length === 0, JSON.stringify(report.httpErrors));

  report.verdict = report.checks.every((c) => c.pass) ? 'APROBADO' : 'RECHAZADO';
} catch (error) {
  report.error = String(error?.stack ?? error);
  report.verdict = 'ERROR DE EJECUCIÓN';
} finally {
  try {
    browserHandle?.child.kill();
    browserHandle?.cdp?.ws?.close();
    if (browserHandle?.profile) {
      await sleep(500);
      fs.rmSync(browserHandle.profile, { recursive: true, force: true });
    }
  } catch {
    /* limpieza best-effort */
  }
  server?.close();
}

fs.mkdirSync(ARTIFACTS, { recursive: true });
fs.writeFileSync(path.join(ARTIFACTS, 'browser-smoke.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(report.verdict === 'APROBADO' ? 0 : 1);
