#!/usr/bin/env node
// Verifica que un deploy de GitHub Pages (subpath /Coffee-World/) esté realmente publicado.
// Uso: node scripts/verify-deploy.mjs --base-url <url> [--bundle main-XXXX.js] [--retries 12] [--delay 5000]
// Sin dependencias: fetch nativo de Node 18+.

const args = process.argv.slice(2);
const opts = {
  baseUrl: 'https://ancletoceo.github.io/Coffee-World/',
  bundle: null,
  retries: 12,
  delay: 5000,
};

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  const value = args[i + 1];
  if (arg === '--base-url' && value) {
    opts.baseUrl = value;
    i++;
  } else if (arg === '--bundle' && value) {
    opts.bundle = value;
    i++;
  } else if (arg === '--retries' && value) {
    opts.retries = Number(value);
    i++;
  } else if (arg === '--delay' && value) {
    opts.delay = Number(value);
    i++;
  } else if (arg === '--help' || arg === '-h') {
    console.log('Uso: node scripts/verify-deploy.mjs --base-url <url> [--bundle main-XXXX.js] [--retries N] [--delay ms]');
    process.exit(0);
  }
}

const baseUrl = opts.baseUrl.endsWith('/') ? opts.baseUrl : `${opts.baseUrl}/`;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(path) {
  const response = await fetch(new URL(path, baseUrl), { redirect: 'follow' });
  return response;
}

async function check() {
  const indexResponse = await get('./');
  if (indexResponse.status !== 200) {
    return { ok: false, reason: `index devuelve ${indexResponse.status}` };
  }
  const html = await indexResponse.text();

  const baseHref = html.match(/<base\s+href="([^"]*)"/i)?.[1];
  if (baseHref !== './') {
    return { ok: false, reason: `base href es "${baseHref ?? '(ausente)'}", se esperaba "./"` };
  }

  const servedBundle = html.match(/(main-[A-Z0-9]+\.js)/)?.[1];
  if (!servedBundle) {
    return { ok: false, reason: 'el index no referencia ningún main-*.js' };
  }
  if (opts.bundle && servedBundle !== opts.bundle) {
    return { ok: false, reason: `el index sirve ${servedBundle} y se esperaba ${opts.bundle}` };
  }

  const bundleResponse = await get(servedBundle);
  if (bundleResponse.status !== 200) {
    return { ok: false, reason: `${servedBundle} devuelve ${bundleResponse.status}` };
  }

  const servedStyles = html.match(/(styles-[A-Z0-9]+\.css)/)?.[1];
  if (servedStyles) {
    const stylesResponse = await get(servedStyles);
    if (stylesResponse.status !== 200) {
      return { ok: false, reason: `${servedStyles} devuelve ${stylesResponse.status}` };
    }
  }

  const faviconResponse = await get('favicon.ico');
  if (faviconResponse.status !== 200) {
    return { ok: false, reason: `favicon.ico devuelve ${faviconResponse.status}` };
  }

  return { ok: true, baseHref, bundle: servedBundle, styles: servedStyles ?? '(sin css externo)', favicon: faviconResponse.status };
}

const attempts = Math.max(1, opts.retries);
for (let attempt = 1; attempt <= attempts; attempt++) {
  let result;
  try {
    result = await check();
  } catch (error) {
    result = { ok: false, reason: `error de red: ${error.message}` };
  }

  if (result.ok) {
    console.log(`OK ${baseUrl}`);
    console.log(`  index: 200 (base href ${result.baseHref})`);
    console.log(`  bundle: 200 ${result.bundle}`);
    console.log(`  styles: 200 ${result.styles}`);
    console.log(`  favicon: 200`);
    process.exit(0);
  }

  console.log(`Intento ${attempt}/${attempts}: ${result.reason}`);
  if (attempt < attempts) {
    await sleep(opts.delay);
  }
}

console.error(`FALLO: ${baseUrl} no quedó publicado correctamente.`);
process.exit(1);
