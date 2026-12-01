/**
 * Transcripción reproducible de los pasos del protocolo manual (e2e/README.md).
 * Imprime los mensajes reales del motor y deja una aserción por bloque, para que
 * el "resultado observado" del README no sea una suposición.
 *
 * Uso: npx.cmd vitest run --config e2e/vitest.config.ts e2e/transcript.spec.ts
 */
import { describe, expect, it } from 'vitest';
import { CoffeeWorldSim } from './sim';
import { DIALOGUES, INITIAL_BOSSES } from '../angular-app/src/app/game-engine/content';

function show(title: string, lines: string[]): void {
  console.log(`\n### ${title}`);
  console.log(lines.map((line) => `    ${line}`).join('\n'));
}

describe('Transcripción del protocolo manual', () => {
  it('primer arranque: help, primer work y primera compra', () => {
    const sim = new CoffeeWorldSim(1);
    try {
      // La bienvenida la emite GameEngineService.narrateOpening(); en el motor puro
      // se replica el mismo texto para la transcripción.
      show('Arranque (servicio, no motor)', [
        "Bienvenido a Ancleto's Coffee World.",
        'Escribe "help" para ver los comandos.',
        '🥅 Objetivo: producí café, comprá mejoras y derrotá al primer boss.',
      ]);
      const help = sim.cmd('help');
      show('help', help);
      const status = sim.cmd('status');
      show('status (inicial)', status);
      const charisma = sim.state.charisma;
      const coffeeBeforeWork = sim.state.coffee;
      const work1 = sim.cmd('work');
      show('work #1', work1);
      const earnedByWork = sim.state.coffee - coffeeBeforeWork;
      const coffeeAfterWork = sim.state.coffee;
      const work2 = sim.cmd('work');
      show('work #2 (mismo segundo)', work2);
      const earnedBySecondWork = sim.state.coffee - coffeeAfterWork;
      sim.tick(5);
      show('work #3 (5 s después)', sim.cmd('work'));
      const buy = sim.cmd('buy machine');
      show('buy machine', buy);
      show('buy charlas (sin café)', sim.cmd('buy charlas'));
      show('status (tras compra)', sim.cmd('status'));

      // Aserciones de estado, no de copy.
      expect(help.length).toBeGreaterThan(5);
      expect(earnedByWork).toBe(20 + Math.floor(charisma / 2));
      expect(earnedBySecondWork).toBe(0); // cooldown: no acredita café
      expect(sim.state.upgrades['upgrade1'].owned).toBe(1);
      expect(sim.state.cps).toBeGreaterThan(0);
    } finally {
      sim.dispose();
    }
  });

  it('acto 1: aviso de boss, entrada a dungeon, pelea y victoria', () => {
    const sim = new CoffeeWorldSim(1);
    try {
      sim.state.totalCoffee = INITIAL_BOSSES[0].spawnAt;
      sim.state.coffee = 900;
      show('tick con boss disponible (narración del servicio)', sim.tick(1));
      show('boss', sim.cmd('boss'));
      show('dungeons', sim.cmd('dungeons'));
      show('explore sala reuniones', sim.cmd('explore sala reuniones'));
      const found = sim.cmd('go north');
      show('go north (casilla B)', found);
      const bossEngaged = sim.state.currentBoss?.name === INITIAL_BOSSES[0].name;
      show('fight #1', sim.cmd('fight'));
      sim.state.charisma = 200;
      sim.tick(2);
      show('fight #2 (carisma 200, pasó el cooldown)', sim.cmd('fight'));
      sim.tick(2);
      const victory = sim.cmd('fight');
      show('fight #3 (victoria)', victory);
      show('status tras boss 1', sim.cmd('status'));

      // Aserciones de estado, no de copy.
      expect(bossEngaged).toBe(true);
      expect(sim.state.defeatedBosses).toContain(INITIAL_BOSSES[0].name);
    } finally {
      sim.dispose();
    }
  });

  it('persistencia: save, load, reset confirm', () => {
    const sim = new CoffeeWorldSim(1);
    try {
      sim.cmd('work');
      const save = sim.cmdResult('save');
      show('save', save.messages);
      const load = sim.cmdResult('load');
      show('load (con partida)', load.messages);
      const empty = new CoffeeWorldSim(2);
      const loadEmpty = empty.cmdResult('load');
      show('load (sin partida)', loadEmpty.messages);
      empty.dispose();
      const resetAsk = sim.cmdResult('reset');
      show('reset (sin confirm)', resetAsk.messages);
      const resetConfirm = sim.cmdResult('reset confirm');
      show('reset confirm', resetConfirm.messages);

      expect(save.save).toBe(true);
      expect(load.load).toBe(true);
      expect(loadEmpty.load).toBeFalsy();
      expect(resetAsk.reset).toBeFalsy();
      expect(resetConfirm.reset).toBe(true);
    } finally {
      sim.dispose();
    }
  });

  it('Feliz Jueves: activación, panel y cierre de la historia', () => {
    const sim = new CoffeeWorldSim(1);
    try {
      sim.state.defeatedBosses = sim.state.bosses.map((b) => b.name);
      sim.state.totalCoffee = 100000;
      sim.state.coffee = 100000;
      sim.tick(1);
      const activate = sim.cmdResult('jueves');
      const activatedAt = sim.state.thursdayTime;
      show('jueves (activación)', activate.messages);
      const status = sim.cmd('status');
      show('status (panel del jueves)', status);
      sim.tick(300);
      show('status tras 5 min simulados', sim.cmd('status'));
      show('credits', sim.cmd('credits'));
      const rogue = sim.cmd('rogue');
      show('rogue sin post-game', rogue);

      // Aserciones de estado, no de copy.
      expect(activate.save).toBe(true);
      expect(sim.state.thursdayModeUnlocked).toBe(true);
      expect(activatedAt).toBe(32400);
      expect(sim.state.roguelikeModeActive).toBe(false);
    } finally {
      sim.dispose();
    }
  });

  it('diálogos: el título se narra y el mensaje completo depende de G-P0-4', () => {
    const sim = new CoffeeWorldSim(1);
    try {
      sim.state.totalCoffee = 50;
      const narrated = sim.tick(1);
      show('narración del tick al cruzar 50 café', narrated);
      const dialogue = DIALOGUES[1];
      const messageShown = narrated.some((m) => m.includes(dialogue.message));
      console.log(`\nTexto completo de DIALOGUES[1].message: ${dialogue.message}`);
      console.log(`¿Se imprime el mensaje completo? ${messageShown}`);

      // Estable antes y después del fix: la historia se anuncia por título.
      expect(narrated.join(' ')).toContain(dialogue.title);
      // G-P0-4 (mergeado en #26): el mensaje completo también se imprime.
      expect(messageShown).toBe(true);
    } finally {
      sim.dispose();
    }
  });
});
