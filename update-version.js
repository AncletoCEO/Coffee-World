import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// package.json declara "type": "module", así que este script es ESM (antes usaba require y fallaba).
const here = path.dirname(fileURLToPath(import.meta.url));

// Leer package.json de la raíz para obtener la versión ya actualizada por `npm version`.
const packageJson = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8'));
const version = packageJson.version;

// Sincronizar la versión en la app Angular (UI canónica).
const angularPackagePath = path.join(here, 'angular-app', 'package.json');
const angularPackage = JSON.parse(fs.readFileSync(angularPackagePath, 'utf8'));
angularPackage.version = version;
fs.writeFileSync(angularPackagePath, JSON.stringify(angularPackage, null, 2) + '\n', 'utf8');

console.log(`Versión actualizada a v${version} en angular-app/package.json`);
