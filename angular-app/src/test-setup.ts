// Node 25+ define `localStorage` en globalThis pero lo deja en `undefined` si no se
// pasa --localstorage-file (aviso "localStorage is not available"). Vitest/jsdom no lo
// sobrescribe porque la propiedad ya existe, así que garantizamos un storage real para
// los tests de persistencia (65/65 igual en Node 26 que en CI).

class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();

  get length(): number {
    return this.items.size;
  }

  clear(): void {
    this.items.clear();
  }

  getItem(key: string): string | null {
    return this.items.has(key) ? (this.items.get(key) as string) : null;
  }

  key(index: number): string | null {
    return Array.from(this.items.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }

  setItem(key: string, value: string): void {
    this.items.set(String(key), String(value));
  }
}

function resolveStorage(): Storage {
  const jsdomWindow = (globalThis as unknown as { window?: Window }).window;
  try {
    const jsdomStorage = jsdomWindow?.localStorage;
    if (jsdomStorage) {
      return jsdomStorage;
    }
  } catch {
    // jsdom sin origen válido: caemos al storage en memoria.
  }
  return new MemoryStorage();
}

if (!globalThis.localStorage) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: resolveStorage(),
    configurable: true,
    writable: true,
  });
}
