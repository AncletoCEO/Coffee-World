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
  saveCorrupt(raw: string, timestamp = Date.now()): string {
    const key = `${this.corruptKeyPrefix}${timestamp}`;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, raw);
    }
    return key;
  }

  clear(): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.removeItem(this.storageKey);
    localStorage.removeItem(this.checkpointKey);
  }
}
