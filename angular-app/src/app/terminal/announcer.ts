// Coordinador de las dos regiones `aria-live="polite"` de la terminal.
//
// - `main` anuncia la salida del juego y el objetivo. Reanuncia aunque el texto
//   se repita (M1) alternando un marcador invisible que cambia el DOM sin
//   agregar contenido audible.
// - `hud` anuncia solo cambios significativos del Jueves/Finde (B2) y
//   deduplica para no repetir el mismo estado en cada tick.
// - Los anuncios de un mismo tick se encolan y se entregan uno por macrotask,
//   en orden, para que ninguno pise al anterior ni se solapen las regiones (B4).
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
  private readonly queue: Array<{ channel: AnnouncementChannel; text: string }> = [];
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  announceMain(text: string): void {
    this.announce('main', text);
  }

  announceHud(text: string): void {
    this.announce('hud', text);
  }

  clearHud(): void {
    // Si había un HUD esperando turno, se descarta junto con el estado visible.
    for (let index = this.queue.length - 1; index >= 0; index -= 1) {
      if (this.queue[index].channel === 'hud') this.queue.splice(index, 1);
    }
    if (this.lastHud === '' && this.hudState() === '') return;
    this.lastHud = '';
    this.hudState.set('');
  }

  private announce(channel: AnnouncementChannel, text: string): void {
    const clean = text.trim();
    if (!clean) return;
    // B2: el HUD deduplica antes de abrir un turno; así un estado sin cambios
    // no bloquea el siguiente anuncio de la salida del juego.
    if (channel === 'hud' && clean === this.lastHud && this.queue.length === 0 && !this.taskOpen) {
      return;
    }
    // Primer anuncio del tick: se aplica de inmediato para no romper la lectura
    // sincrónica. Todo lo que llegue después entra a la cola.
    if (!this.taskOpen && this.queue.length === 0 && this.flushTimer === null) {
      this.taskOpen = true;
      this.write(channel, clean);
      this.closeTaskAfterCurrentTick();
      return;
    }
    this.queue.push({ channel, text: clean });
    this.scheduleFlush();
  }

  private closeTaskAfterCurrentTick(): void {
    queueMicrotask(() => {
      this.taskOpen = false;
      if (this.queue.length) this.scheduleFlush();
    });
  }

  private scheduleFlush(): void {
    if (this.flushTimer !== null) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      const next = this.queue.shift();
      if (!next) return;
      this.taskOpen = true;
      this.write(next.channel, next.text);
      this.closeTaskAfterCurrentTick();
    }, 0);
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
