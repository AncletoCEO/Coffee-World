/**
 * Transcripción reproducible de los pasos del protocolo manual (e2e/README.md).
 * Imprime los mensajes reales del motor para cada comando del checklist, para
 * que el "resultado observado" del README no sea una suposición.
 *
 * Uso: npx.cmd vitest run --config e2e/vitest.config.ts e2e/transcript.spec.ts
 */
import { describe, it } from 'vitest';
import { CoffeeWorldSim } from './sim';
import { DIALOGUES } from '../angular-app/src/app/game-engine/content';

function show(sim: CoffeeWorldSim, title: string, lines: string[]): void {
  console.log(`\n### ${title}`);
  console.log(lines.map((line) => `    ${line}`).join('\n'));
}

describe('Transcripción del protocolo manual', () => {
  it('primer arranque: bienvenida, help, primer work y primera compra', () => {
    const sim = new CoffeeWorldSim(1);
    // La bienvenida la emite GameEngineService.narrateOpening(); en el motor puro
    // se replica el mismo texto para la transcripción.
    show(sim, 'Arranque (servicio, no motor)', [
      "Bienvenido a Ancleto's Coffee World.",
      'Escribe "help" para ver los comandos.',
      '🥅 Objetivo: producí café, comprá mejoras y derrotá al primer boss.',
    ]);
    show(sim, 'help', sim.cmd('help'));
    show(sim, 'status (inicial)', sim.cmd('status'));
    show(sim, 'work #1', sim.cmd('work'));
    show(sim, 'work #2 (mismo segundo)', sim.cmd('work'));
    sim.tick(5);
    show(sim, 'work #3 (5 s después)', sim.cmd('work'));
    show(sim, 'buy machine', sim.cmd('buy machine'));
    show(sim, 'buy charlas (sin café)', sim.cmd('buy charlas'));
    show(sim, 'status (tras compra)', sim.cmd('status'));
    show(sim, 'list upgrades', sim.cmd('list upgrades'));
  });

  it('acto 1: aviso de boss, entrada a dungeon, pelea y desbloqueo del acto 2', () => {
    const sim = new CoffeeWorldSim(1);
    sim.state.totalCoffee = 750;
    sim.state.coffee = 900;
    show(sim, 'tick con boss disponible (narración del servicio)', sim.tick(1));
    show(sim, 'boss', sim.cmd('boss'));
    show(sim, 'dungeons', sim.cmd('dungeons'));
    show(sim, 'explore sala reuniones', sim.cmd('explore sala reuniones'));
    show(sim, 'go north (casilla B)', sim.cmd('go north'));
    show(sim, 'fight #1', sim.cmd('fight'));
    sim.state.charisma = 200;
    sim.tick(2);
    show(sim, 'fight #2 (carisma 200, pasó el cooldown)', sim.cmd('fight'));
    sim.tick(2);
    show(sim, 'fight #3 (victoria)', sim.cmd('fight'));
    show(sim, 'status tras boss 1', sim.cmd('status'));
  });

  it('persistencia: save, load, reset confirm', () => {
    const sim = new CoffeeWorldSim(1);
    sim.cmd('work');
    show(sim, 'save', sim.cmd('save'));
    show(sim, 'load (con partida)', sim.cmd('load'));
    show(sim, 'reset (sin confirm)', sim.cmd('reset'));
    show(sim, 'reset confirm', sim.cmd('reset confirm'));
  });

  it('Feliz Jueves: activación, estado y cierre', () => {
    const sim = new CoffeeWorldSim(1);
    sim.state.defeatedBosses = sim.state.bosses.map((b) => b.name);
    sim.state.totalCoffee = 100000;
    sim.state.coffee = 100000;
    sim.tick(1);
    show(sim, 'jueves (activación)', sim.cmd('jueves'));
    show(sim, 'status (panel del jueves)', sim.cmd('status'));
    sim.tick(300);
    show(sim, 'status tras 5 min simulados', sim.cmd('status'));
    show(sim, 'credits', sim.cmd('credits'));
    show(sim, 'rogue sin post-game', sim.cmd('rogue'));
  });

  it('diálogos: lo que muestra el tick vs. lo que dice content.ts (G-P0-4)', () => {
    const sim = new CoffeeWorldSim(1);
    sim.state.totalCoffee = 50;
    const narrated = sim.tick(1);
    show(sim, 'narración del tick al cruzar 50 café', narrated);
    const dialogue = DIALOGUES[1];
    console.log(`\nTexto que NUNCA se imprime (DIALOGUES[1].message): ${dialogue.message}`);
    console.log(`¿Aparece en la narración? ${narrated.some((m) => m.includes(dialogue.message))}`);
  });
});
