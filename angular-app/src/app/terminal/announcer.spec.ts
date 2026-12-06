import { LiveAnnouncer } from './announcer';

const MARKERS = /[\u200B\u200C]/g;

describe('LiveAnnouncer', () => {
  it('M1: reanuncia el mismo texto aunque no cambie', async () => {
    const announcer = new LiveAnnouncer();
    announcer.announceMain('Ganaste 20 café.');
    const first = announcer.main();
    await Promise.resolve();

    announcer.announceMain('Ganaste 20 café.');
    const second = announcer.main();

    expect(first).toBe('Ganaste 20 café.');
    expect(second).not.toBe(first);
    expect(second.replace(MARKERS, '')).toBe('Ganaste 20 café.');
  });

  it('deduplica el HUD del Jueves para no repetirlo en cada tick', async () => {
    const announcer = new LiveAnnouncer();
    announcer.announceHud('Jueves · Puntos: 0/1000');
    const first = announcer.hud();
    await Promise.resolve();

    announcer.announceHud('Jueves · Puntos: 0/1000');

    expect(announcer.hud()).toBe(first);
  });

  it('B4: no aplica las dos regiones en el mismo tick', async () => {
    const announcer = new LiveAnnouncer();
    announcer.announceMain('🎬 Acto 2: La Cultura del Café');
    announcer.announceHud('Jueves · Puntos: 250/1800');

    expect(announcer.main()).toContain('Acto 2');
    expect(announcer.hud()).toBe('');

    await new Promise(resolve => setTimeout(resolve, 0));

    expect(announcer.hud()).toContain('Jueves · Puntos: 250/1800');
  });

  it('encola dos anuncios del mismo canal en el mismo tick, en orden', async () => {
    const announcer = new LiveAnnouncer();
    announcer.announceMain('✅ Trabajo listo');
    announcer.announceMain('✅ Pelear listo');

    // El segundo no pisa al primero: queda encolado para el próximo turno.
    expect(announcer.main()).toBe('✅ Trabajo listo');

    await new Promise(resolve => setTimeout(resolve, 0));

    expect(announcer.main()).toBe('✅ Pelear listo');
  });

  it('clearHud deja la región del HUD vacía al bloquearse el Jueves', () => {
    const announcer = new LiveAnnouncer();
    announcer.announceHud('Jueves · Puntos: 0/1000');
    expect(announcer.hud()).not.toBe('');

    announcer.clearHud();

    expect(announcer.hud()).toBe('');
  });
});
