// Coordinador de las dos regiones `aria-live="polite"` de la terminal.
//
// - `main` anuncia la salida del juego y el objetivo. Reanuncia aunque el texto
//   se repita (M1) alternando un marcador invisible que cambia el DOM sin
//   agregar contenido audible.
// - `hud` anuncia solo cambios significativos del Jueves/Finde (B2) y
//   deduplica para no repetir el mismo estado en cada tick.
// - Si ambas regiones cambian en el mismo tick se difiere la segunda (B4) para
//   que los lectores de pantalla no se pisen.
import { Signal, signal } from '@angular/core';

export type AnnouncementChannel = 'main' | 'hud';

// Zero-width space / non-joiner: cambian el nodo de texto pero no se leen.
const INVISIBLE_MARKERS = ['\u200B', '\u200C'] as const;

export class LiveAnnouncer {
  private readonly mainState = signal('');
  private readonly hudState = signal('');
  readonly main: Signal<string> = this.mainState.asReadonly();
  readonly hud: Signal<string> = this.hudState.asReadonly();

  private lastMain = '';
  private mainMarker = 0;
  private lastHud = '';
  private taskOpen = false;
  private taskChannel: AnnouncementChannel | null = null;
  private pending: { channel: AnnouncementChannel; text: string } | null = null;
  private pendingScheduled = false;

  announceMain(text: string): void {
    this.announce('main', text);
  }

  announceHud(text: string): void {
    this.announce('hud', text);
  }

  clearHud(): void {
    if (this.lastHud === '') return;
    this.lastHud = '';
    this.hudState.set('');
  }

  private announce(channel: AnnouncementChannel, text: string): void {
    const clean = text.trim();
    if (!clean) return;
    // B2: el HUD deduplica antes de abrir un turno; así un estado sin cambios
    // no bloquea el siguiente anuncio de la salida del juego.
    if (channel === 'hud' && clean === this.lastHud) return;
    if (!this.taskOpen) {
      this.openTask(channel);
      this.write(channel, clean);
      return;
    }
    if (this.taskChannel === channel) {
      this.write(channel, clean);
      return;
    }
    // B4: otra región en el mismo tick. Se aplica en el próximo macrotask,
    // cuando la primera ya terminó de anunciarse.
    this.pending = { channel, text: clean };
    if (this.pendingScheduled) return;
    this.pendingScheduled = true;
    setTimeout(() => {
      this.pendingScheduled = false;
      this.taskOpen = false;
      this.taskChannel = null;
      const pending = this.pending;
      this.pending = null;
      if (pending) this.announce(pending.channel, pending.text);
    }, 0);
  }

  private openTask(channel: AnnouncementChannel): void {
    this.taskOpen = true;
    this.taskChannel = channel;
    queueMicrotask(() => {
      if (this.pendingScheduled) return;
      this.taskOpen = false;
      this.taskChannel = null;
    });
  }

  private write(channel: AnnouncementChannel, clean: string): void {
    if (channel === 'main') {
      if (clean === this.lastMain) {
        this.mainMarker = (this.mainMarker + 1) % INVISIBLE_MARKERS.length;
        this.mainState.set(clean + INVISIBLE_MARKERS[this.mainMarker]);
      } else {
        this.lastMain = clean;
        this.mainState.set(clean);
      }
      return;
    }
    if (clean === this.lastHud) return;
    this.lastHud = clean;
    this.hudState.set(clean);
  }
}
