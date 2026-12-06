import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class SaveLoadService {
  readonly storageKey = 'coffee-world-state';
  readonly checkpointKey = 'coffee-world-checkpoint';
  readonly corruptKeyPrefix = 'coffee-world-state.corrupt.';

  save(state: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.storageKey, state);
    }
  }

  saveCheckpoint(state: string): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.checkpointKey, state);
    }
  }

  load(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage.getItem(this.storageKey);
  }

  loadCheckpoint(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage.getItem(this.checkpointKey);
  }

  hasAny(): boolean {
    return this.load() !== null || this.loadCheckpoint() !== null;
  }

  // O3: antes de descartar un save corrupto se conserva una copia cruda.
  // Robusteza #6: se conserva una sola copia (se rota la anterior) para no
  // llenar localStorage en cada recarga con un autosave dañado.
  saveCorrupt(raw: string, timestamp = Date.now()): string {
    const key = `${this.corruptKeyPrefix}${timestamp}`;
    if (typeof localStorage !== 'undefined') {
      this.clearCorrupt(key);
      localStorage.setItem(key, raw);
    }
    return key;
  }

  clearCorrupt(keepKey?: string): void {
    if (typeof localStorage === 'undefined') return;
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(this.corruptKeyPrefix) && key !== keepKey) stale.push(key);
    }
    for (const key of stale) localStorage.removeItem(key);
  }

  clearAuto(): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(this.storageKey);
  }

  clearCheckpoint(): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(this.checkpointKey);
  }

  clear(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem(this.storageKey);
    localStorage.removeItem(this.checkpointKey);
  }
}
