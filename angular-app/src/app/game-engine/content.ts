// Contenido y constantes de Coffee World.
// Fuente única de verdad de datos: actos, bosses, dungeons, diálogos y eventos.

export interface Upgrade {
  name: string;
  owned: number;
  cost: number;
  cpsIncrease?: number;
  charismaIncrease?: number;
  coffeeStrengthIncrease?: number;
}

export interface Boss {
  name: string;
  // Nombre visible; `name` sigue siendo el ID interno para saves y comparaciones.
  displayName?: string;
  health: number;
  maxHealth: number;
  reward: number;
  spawnAt: number;
  dungeon: string;
  act: number;
}

export interface ActDef {
  act: number;
  name: string;
  start: number;
  end: number;
  bossName: string;
}

export interface DungeonMonster {
  name: string;
  health: number;
  reward: number;
}

export interface DungeonDef {
  key: string;
  displayName: string;
  bossName: string;
  story: string;
  map: string[][];
  monsters: Record<string, DungeonMonster>;
  boss: { x: number; y: number };
  exit: { x: number; y: number };
  start: { x: number; y: number };
}

export interface Dialogue {
  act: number;
  title: string;
  message: string;
  narrator: string;
  threshold: number; // café total absoluto para mostrarlo
  // Gate opcional por jefes derrotados (design §5.1): el epílogo del acto 6 usa 6.
  requiresBosses?: number;
}

// ── Actos ─────────────────────────────────────────────────────────────
// La progresión de acto está bloqueada por bosses: el acto actual es
// (bosses derrotados + 1). Los cortes de café definen el rango del acto
// usado por el progreso relativo y la disponibilidad del boss.
export const ACTS: ActDef[] = [
  { act: 1, name: 'Fundación de la Cultura Cafetera', start: 0, end: 4000, bossName: 'Damián Rebelde' },
  { act: 2, name: 'Crisis', start: 4000, end: 8500, bossName: 'Crisis de Arganaraz' },
  { act: 3, name: 'Confrontación', start: 8500, end: 17500, bossName: 'Minion de Lucía' },
  { act: 4, name: 'Ascenso', start: 17500, end: 27500, bossName: 'Sonrisa Inquebrantable' },
  { act: 5, name: 'Viajes', start: 27500, end: 47500, bossName: 'Niebla Azul' },
  { act: 6, name: 'Maestría', start: 47500, end: 100000, bossName: 'Lucía Final' }
];

export function actByNumber(act: number): ActDef {
  return ACTS.find(a => a.act === act) ?? ACTS[0];
}

// ── Upgrades ──────────────────────────────────────────────────────────
export const INITIAL_UPGRADES: Record<string, Upgrade> = {
  upgrade1: { name: 'Máquina Verde', owned: 0, cost: 10, cpsIncrease: 1, charismaIncrease: 1 },
  upgrade2: { name: 'Charlas Motivacionales', owned: 0, cost: 100, cpsIncrease: 5, charismaIncrease: 2 },
  upgrade3: { name: 'Tamper de Acero', owned: 0, cost: 500, cpsIncrease: 20, coffeeStrengthIncrease: 5 },
  upgrade4: { name: 'Café Colombiano', owned: 0, cost: 200, charismaIncrease: 2 },
  upgrade5: { name: 'Perros Guardianes', owned: 0, cost: 1000, coffeeStrengthIncrease: 10 },
  upgrade6: { name: 'Lista de Vergüenza', owned: 0, cost: 5000, cpsIncrease: 50 },
  upgrade7: { name: 'Viernes de Cupping', owned: 0, cost: 10000, cpsIncrease: 100 },
  upgrade8: { name: 'Sifón Japonés', owned: 0, cost: 20000, charismaIncrease: 5 },
  upgrade9: { name: 'Filtros SQL', owned: 0, cost: 50000, coffeeStrengthIncrease: 20 },
  upgrade10: { name: 'Comunicaciones Corporativas', owned: 0, cost: 100000, cpsIncrease: 200 }
};

export const UPGRADE_ALIASES: Record<string, string> = {
  machine: 'upgrade1', maquina: 'upgrade1', 'máquina verde': 'upgrade1', 'maquina verde': 'upgrade1',
  charlas: 'upgrade2', 'charlas motivacionales': 'upgrade2',
  tamper: 'upgrade3', 'tamper de acero': 'upgrade3',
  colombiano: 'upgrade4', 'café colombiano': 'upgrade4', 'cafe colombiano': 'upgrade4',
  guardianes: 'upgrade5', 'perros guardianes': 'upgrade5',
  vergüenza: 'upgrade6', 'verguenza': 'upgrade6', 'lista de vergüenza': 'upgrade6',
  cupping: 'upgrade7', 'viernes de cupping': 'upgrade7',
  sifón: 'upgrade8', 'sifon': 'upgrade8', 'sifón japonés': 'upgrade8',
  filtros: 'upgrade9', 'filtros sql': 'upgrade9',
  corporativos: 'upgrade10', 'comunicaciones corporativas': 'upgrade10'
};

// ── Bosses ────────────────────────────────────────────────────────────
export const INITIAL_BOSSES: Boss[] = [
  { name: 'Damián Rebelde', health: 200, maxHealth: 200, reward: 100, spawnAt: 3000, dungeon: 'salaReuniones', act: 1 },
  { name: 'Crisis de Arganaraz', health: 400, maxHealth: 400, reward: 200, spawnAt: 8100, dungeon: 'cafeteriaOscura', act: 2 },
  { name: 'Minion de Lucía', displayName: 'Esbirro de Lucía', health: 600, maxHealth: 600, reward: 400, spawnAt: 17100, dungeon: 'casaDamian', act: 3 },
  { name: 'Sonrisa Inquebrantable', health: 1000, maxHealth: 1000, reward: 800, spawnAt: 27100, dungeon: 'bodegaSecreta', act: 4 },
  { name: 'Niebla Azul', health: 1500, maxHealth: 1500, reward: 1200, spawnAt: 42000, dungeon: 'posadaPerros', act: 5 },
  { name: 'Lucía Final', health: 3000, maxHealth: 3000, reward: 2000, spawnAt: 60000, dungeon: 'oficinaCentral', act: 6 }
];

// O26: umbrales de jefe que cambiaron de balance. Un save que ya había llegado
// al umbral viejo conserva el jefe disponible tras re-derivar `spawnAt`.
export const LEGACY_BOSS_SPAWN_AT: Readonly<Record<string, number>> = {
  'Damián Rebelde': 2400
};

export function bossDisplayName(boss: Boss): string {
  if (boss.displayName) return boss.displayName;
  return INITIAL_BOSSES.find(candidate => candidate.name === boss.name)?.displayName ?? boss.name;
}

export function actBossDisplayName(act: number): string {
  const boss = INITIAL_BOSSES.find(candidate => candidate.name === actByNumber(act).bossName);
  return boss ? bossDisplayName(boss) : actByNumber(act).bossName;
}

// ── Dungeons ──────────────────────────────────────────────────────────
function cloneMap(map: string[][]): string[][] {
  return map.map(row => [...row]);
}

const DUNGEON_SOURCES: DungeonDef[] = [
  {
    key: 'salaReuniones',
    displayName: 'Sala de Reuniones',
    bossName: 'Damián Rebelde',
    story: 'La sala donde todo comenzó. Damián se rebela contra las donaciones y la cultura cafetera.',
    map: [
      ['#', '#', '#', '#', '#'],
      ['#', '.', 'B', '.', '#'],
      ['#', 'M', 'P', '.', 'E'],
      ['#', '#', '#', '#', '#']
    ],
    monsters: { M: { name: 'Actitud Tóxica', health: 100, reward: 20 } },
    boss: { x: 2, y: 1 },
    exit: { x: 4, y: 2 },
    start: { x: 2, y: 2 }
  },
  {
    key: 'cafeteriaOscura',
    displayName: 'Cafetería Oscura',
    bossName: 'Crisis de Arganaraz',
    story: 'La cafetería donde Arganaraz tuvo su crisis existencial y envió su dramática renuncia operística.',
    map: [
      ['#', '#', '#', '#', '#', '#'],
      ['#', '.', 'M', '.', 'B', '#'],
      ['#', '.', '.', '.', '#', '#'],
      ['#', 'M', 'P', '.', 'E', '#'],
      ['#', '#', '#', '#', '#', '#']
    ],
    monsters: { M: { name: 'Delirio Administrativo', health: 200, reward: 40 } },
    boss: { x: 4, y: 1 },
    exit: { x: 4, y: 3 },
    start: { x: 2, y: 3 }
  },
  {
    key: 'casaDamian',
    displayName: 'Casa de Damián',
    bossName: 'Minion de Lucía',
    story: 'La casa de Damián en Posadas, custodiada por 19 perros guardianes. Lucía estableció su primera base.',
    map: [
      ['#', '#', '#', '#', '#', '#', '#'],
      ['#', '.', 'M', '.', 'M', '.', '#'],
      ['#', '.', '.', '.', '.', 'B', '#'],
      ['#', 'M', 'P', '.', 'M', '.', '#'],
      ['#', '.', '.', '.', '.', 'E', '#'],
      ['#', '#', '#', '#', '#', '#', '#']
    ],
    monsters: { M: { name: 'Perro Hipnotizado', health: 300, reward: 60 } },
    boss: { x: 5, y: 2 },
    exit: { x: 5, y: 4 },
    start: { x: 2, y: 3 }
  },
  {
    key: 'bodegaSecreta',
    displayName: 'Bodega Secreta',
    bossName: 'Sonrisa Inquebrantable',
    story: 'En las profundidades donde Ancleto se escondió, la sonrisa de Lucía persiste entre las sombras.',
    map: [
      ['#', '#', '#', '#', '#', '#', '#'],
      ['#', '.', 'M', '.', 'M', '.', '#'],
      ['#', '.', '.', '.', '.', 'B', '#'],
      ['#', 'M', 'P', '.', 'M', '.', '#'],
      ['#', '.', '.', '.', '.', 'E', '#'],
      ['#', '#', '#', '#', '#', '#', '#']
    ],
    monsters: { M: { name: 'Recuerdo Doloroso', health: 400, reward: 80 } },
    boss: { x: 5, y: 2 },
    exit: { x: 5, y: 4 },
    start: { x: 2, y: 3 }
  },
  {
    key: 'posadaPerros',
    displayName: 'Posada de los Perros',
    bossName: 'Niebla Azul',
    story: 'Las afueras de Posadas donde la misteriosa niebla azul se alza sobre los posos de café.',
    map: [
      ['#', '#', '#', '#', '#', '#', '#', '#'],
      ['#', '.', 'M', '.', '.', 'M', '.', '#'],
      ['#', '.', '.', '.', '.', '.', '.', '#'],
      ['#', 'M', '.', '.', '.', '.', '.', '#'],
      ['#', '.', '.', '.', 'B', '.', '.', '#'],
      ['#', 'M', '.', 'P', '.', 'M', 'E', '#'],
      ['#', '#', '#', '#', '#', '#', '#', '#']
    ],
    monsters: { M: { name: 'Niebla Tóxica', health: 500, reward: 100 } },
    boss: { x: 4, y: 4 },
    exit: { x: 6, y: 5 },
    start: { x: 3, y: 5 }
  },
  {
    key: 'oficinaCentral',
    displayName: 'Oficina Central',
    bossName: 'Lucía Final',
    story: 'La oficina central, último bastión donde Lucía hace su resistencia final antes de ser neutralizada.',
    map: [
      ['#', '#', '#', '#', '#', '#', '#', '#', '#'],
      ['#', '.', 'M', '.', '.', 'M', '.', 'M', '#'],
      ['#', '.', '.', '.', '.', '.', '.', '.', '#'],
      ['#', 'M', '.', '.', '.', '.', '.', '.', '#'],
      ['#', '.', '.', '.', '.', 'B', '.', '.', '#'],
      ['#', 'M', '.', '.', '.', '.', '.', '.', '#'],
      ['#', '.', '.', '.', 'P', '.', 'M', 'E', '#'],
      ['#', '#', '#', '#', '#', '#', '#', '#', '#']
    ],
    monsters: { M: { name: 'Sonrisa Hipnótica', health: 600, reward: 120 } },
    boss: { x: 5, y: 4 },
    exit: { x: 7, y: 6 },
    start: { x: 4, y: 6 }
  }
];

export function createDungeons(): Record<string, DungeonDef> {
  const result: Record<string, DungeonDef> = {};
  for (const d of DUNGEON_SOURCES) {
    result[d.key] = { ...d, map: cloneMap(d.map), monsters: { ...d.monsters } };
  }
  return result;
}

export function cloneDungeonMap(map: string[][]): string[][] {
  return cloneMap(map);
}

export const DUNGEON_ALIASES: Record<string, string> = {
  'sala reuniones': 'salaReuniones',
  'sala de reuniones': 'salaReuniones',
  'cafeteria oscura': 'cafeteriaOscura',
  'cafetería oscura': 'cafeteriaOscura',
  'casa damian': 'casaDamian',
  'casa de damian': 'casaDamian',
  'casa de damián': 'casaDamian',
  'bodega secreta': 'bodegaSecreta',
  'posada perros': 'posadaPerros',
  'posada de perros': 'posadaPerros',
  'posada de los perros': 'posadaPerros',
  'oficina central': 'oficinaCentral'
};

// ── Resolución de mazmorras (design §5.2) ─────────────────────────────
// Una sola normalización para clave interna, `displayName` y alias:
// minúsculas, sin tildes, espacios colapsados y `trim`.
export function normalizeText(value: string): string {
  return String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDungeonByKey(key: string): DungeonDef | undefined {
  return DUNGEON_SOURCES.find(dungeon => dungeon.key === key);
}

// Lista de mazmorras en orden de creación (sin clonar: solo lectura).
export function getDungeonList(): DungeonDef[] {
  return DUNGEON_SOURCES;
}

// Comando copiable de la tabla de §5.2: `explore` + `displayName` en minúsculas.
export function getDungeonAlias(dungeon: DungeonDef): string {
  return dungeon.displayName.toLowerCase();
}

export function findDungeonKey(query: string): string | undefined {
  const normalized = normalizeText(query);
  if (!normalized) return undefined;
  // Clave interna: `salaReuniones` → `salareuniones`.
  const byKey = DUNGEON_SOURCES.find(dungeon => normalizeText(dungeon.key) === normalized);
  if (byKey) return byKey.key;
  const byDisplayName = DUNGEON_SOURCES.find(dungeon => normalizeText(dungeon.displayName) === normalized);
  if (byDisplayName) return byDisplayName.key;
  const alias = Object.entries(DUNGEON_ALIASES).find(([name]) => normalizeText(name) === normalized);
  return alias ? alias[1] : undefined;
}

// ── Diálogos ──────────────────────────────────────────────────────────
// `threshold` es café total absoluto (no relativo) para eliminar la
// ambigüedad entre tablas de actos.
export const DIALOGUES: Dialogue[] = [
  { act: 1, threshold: 0, title: 'El Inicio del Imperio Cafetero', narrator: 'Ancleto', message: 'Soy Ancleto, el mejor CEO del mundo. Confía en mí: el café no es solo un break, sino un ritual diario. Comencemos recolectando granos automáticamente.' },
  { act: 1, threshold: 50, title: 'La Cultura del Café', narrator: 'Ancleto', message: 'En esta empresa, el café no es solo una infusión. Es un ritual, el momento en que las ideas se cruzan y los proyectos se gestan.' },
  { act: 1, threshold: 100, title: 'Solicitud de Colaboración Financiera', narrator: 'Ancleto', message: 'Estimado equipo, necesitamos invertir en cafeteras nuevas. Como el mejor CEO del mundo, sé exactamente cómo invertir cada peso.' },
  { act: 1, threshold: 200, title: 'Recordatorio de Donaciones', narrator: 'Ancleto', message: 'He notado que algunos aún no han concretado su donación. Tu participación es fundamental para un espacio más ameno.' },
  { act: 1, threshold: 400, title: 'Respuesta Desafiante', narrator: 'Ancleto', message: "Damián respondió 'yo hago lo que quiero'. Una actitud preocupante que requiere reflexión y, posiblemente, más café." },
  { act: 1, threshold: 600, title: 'Guerra al Diccionario', narrator: 'Ancleto', message: "Su nueva respuesta fue 'yo havlo como quiero'. Ahora declara la guerra a la colaboración y a la gramática básica." },
  { act: 1, threshold: 750, title: 'Llamado a la Responsabilidad', narrator: 'Ancleto', message: 'He decidido crear la Lista de la Vergüenza. No como castigo, sino como recordatorio de que todos remamos juntos.' },
  { act: 1, threshold: 1000, title: 'Cruzada Global por la Excelencia', narrator: 'Ancleto', message: 'He recorrido el mundo buscando la cafetera perfecta. En Estambul negocié con comerciantes, en Kioto probé sifones alquímicos.' },
  { act: 1, threshold: 3000, title: 'Boss del Acto 1: Damián Rebelde', narrator: 'Sistema', message: 'El jefe de este acto te espera: Sala de Reuniones. Escribí: explorar sala de reuniones' },

  { act: 2, threshold: 4000, title: 'Renuncia Operística', narrator: 'Ancleto', message: 'Recibí una renuncia de Arganaraz: quiere desvincularse pero seguir cobrando. Una ópera barroca de emociones.' },
  { act: 2, threshold: 4200, title: 'Tómate un Café y Respirá', narrator: 'Ancleto', message: "Le sugerí a Arganaraz: 'Tómate un café, preparalo bien, sentate tranquilo y respirá.'" },
  { act: 2, threshold: 4500, title: 'Delirio Administrativo Reconocido', narrator: 'Arganaraz', message: "Arganaraz respondió: 'Me dejé llevar por el drama y una pizca de delirio administrativo.'" },
  { act: 2, threshold: 4800, title: 'Café Colombiano de Altura', narrator: 'Ancleto', message: 'Mañana a las 10h espero a Arganaraz con café colombiano de altura y churros de Buenos Aires.' },
  { act: 2, threshold: 5200, title: 'El 200% de Generosidad', narrator: 'Ancleto', message: '¡Matías aportó el 200% del monto requerido! Su gesto merece reconocimiento: es nuestro nuevo CEO honorario.' },
  { act: 2, threshold: 5600, title: 'Ascenso de Matías', narrator: 'Ancleto', message: 'Matías ostenta el título de CEO Supremo del Café, con veto sobre café instantáneo.' },
  { act: 2, threshold: 6200, title: 'Historia del Café como Civilización', narrator: 'Ancleto', message: "Preparé una charla TED: 'Más que cafeína: el café como motor de civilización'. Todo comenzó con Kaldi y sus cabras." },
  { act: 2, threshold: 6800, title: 'Rituales Sufíes del Siglo XV', narrator: 'Ancleto', message: 'En Yemen, los sufíes usaban café para vigilia. El café como activo social.' },
  { act: 2, threshold: 7200, title: 'Escuelas de Sabios', narrator: 'Ancleto', message: "Siglo XVI: nacen las cafeterías en Constantinopla, centros de debate y poesía." },
  { act: 2, threshold: 7800, title: 'Integración Uruguaya', narrator: 'Ancleto', message: 'Ofrecí a Damián un equipo uruguayo de Salesforce: arquitectos, consultores y desarrolladores.' },
  { act: 2, threshold: 8100, title: 'Boss del Acto 2: Crisis de Arganaraz', narrator: 'Sistema', message: 'El jefe de este acto te espera: Cafetería Oscura. Escribí: explorar cafetería oscura' },
  { act: 2, threshold: 8200, title: 'Orden Tácita de Alejamiento', narrator: 'Arganaraz', message: "Arganaraz rechazó Salesforce: 'Me mudé a Posadas con 19 perros guardianes.'" },
  { act: 2, threshold: 8400, title: 'La Infiltración Silenciosa', narrator: 'Ancleto', message: 'Debo confesar algo terrible: Lucía lleva un año hospedándose en casa de Damián.' },

  { act: 3, threshold: 8500, title: 'La Sonrisa se Instala', narrator: 'Ancleto', message: 'Lucía no solo vive en casa de Damián: su sonrisa inquebrantable se ha instalado en hogares de todos los empleados.' },
  { act: 3, threshold: 10000, title: 'También Estoy Asustado', narrator: 'Ancleto', message: 'Debo confesarte algo: también estoy asustado. Lucía posa con su sonrisa indestructible.' },
  { act: 3, threshold: 12000, title: 'Pedido de Auxilio Cafetero', narrator: 'Ancleto', message: 'Prepárate un espresso triple, necesitamos fuerza. Tu experiencia con perros guardianes es nuestra esperanza.' },
  { act: 3, threshold: 14000, title: 'Lealtad en el Universo Cafetero', narrator: 'Arganaraz', message: "Arganaraz respondió: 'No voy a soltarte la mano. Nos queda la lealtad entre quienes distinguimos un ristretto de una sonrisa falsa.'" },
  { act: 3, threshold: 16000, title: 'Resistencia con Blend Propio', narrator: 'Arganaraz', message: "'Vamos a resistir con blend propio, temple y convicción.'" },
  { act: 3, threshold: 17100, title: 'Boss del Acto 3: Esbirro de Lucía', narrator: 'Sistema', message: 'El jefe de este acto te espera: Casa de Damián. Escribí: explorar casa de damián' },

  { act: 4, threshold: 17500, title: 'El 900% de Aportes', narrator: 'Ancleto', message: 'Buenos días Damián: tu generosísima transferencia del 900% llegó con retraso por coordinación bancaria.' },
  { act: 4, threshold: 19000, title: 'Ascenso de Damián', narrator: 'Ancleto', message: 'Serás Vicepresidente Junior de Cultura Cafetera. Validarás el primer espresso y supervisarás la Lista de Vergüenza.' },
  { act: 4, threshold: 21000, title: 'Aclaración de Identidad', narrator: 'Ancleto', message: "Soy 100% real, no fake. Mi nombre es Ancleto con 'n', legalmente distinto de cualquier Anacleto." },
  { act: 4, threshold: 24000, title: 'La Pérdida de Todo', narrator: 'Ancleto', message: 'Lucía hizo desaparecer a mi esposa, mis hijos... incluso mi hámster con ojitos de espuma.' },
  { act: 4, threshold: 26000, title: 'Cuídate, No Te Queda Mucho', narrator: 'Ancleto', message: 'Te lo digo con el corazón en la mano: cuídate. Ella avanza sin prisa con esa sonrisa inquebrantable.' },
  { act: 4, threshold: 27100, title: 'Boss del Acto 4: Sonrisa Inquebrantable', narrator: 'Sistema', message: 'El jefe de este acto te espera: Bodega Secreta. Escribí: explorar bodega secreta' },

  { act: 5, threshold: 27500, title: 'Respuesta Automática', narrator: 'Sistema', message: 'Ancleto no está disponible. Se encuentra en misión crítica: contener la infiltración de Lucía.' },
  { act: 5, threshold: 31000, title: 'Mensaje desde las Sombras', narrator: 'Ancleto', message: 'Me escondo en la bodega, aferrado a mi taza rota. Pero sepan que Ancleto está vivo.' },
  { act: 5, threshold: 36000, title: 'Volveré con Ristretto Doble', narrator: 'Ancleto', message: 'Volveré para vengar cada grano robado y honrar la memoria de mi hámster.' },
  { act: 5, threshold: 41900, title: 'Fondos para la Victoria', narrator: 'Ancleto', message: 'Con el 900% de Damián, reforzamos defensas: tamper de acero, café colombiano y 19 perros entrenados.' },
  { act: 5, threshold: 42000, title: 'Boss del Acto 5: Niebla Azul', narrator: 'Sistema', message: 'El jefe de este acto te espera: Posada de los Perros. Escribí: explorar posada de los perros' },

  { act: 6, threshold: 60000, title: 'Boss del Acto 6: Lucía Final', narrator: 'Sistema', message: 'El jefe de este acto te espera: Oficina Central. Escribí: explorar oficina central' },
  { act: 6, threshold: 55000, title: 'Defensas Baristas Exitosas', narrator: 'Ancleto', message: 'Con tamper de acero y vigilancia perruna, el último bastión de Lucía cayó esta madrugada.', requiresBosses: 6 },
  { act: 6, threshold: 62000, title: 'Lucía Ha Sido Neutralizada', narrator: 'Ancleto', message: '¡Misión cumplida! La amenaza de Lucía ha quedado hecha añicos. ¡Gracias Damián!', requiresBosses: 6 },
  { act: 6, threshold: 64000, title: 'Damián, Héroe Cafeteril', narrator: 'Ancleto', message: 'Damián, tu 900% fue la chispa de nuestra victoria. Disfruta cada sorbo como VP Junior.', requiresBosses: 6 },
  { act: 6, threshold: 70000, title: 'Renacimiento de la Cultura', narrator: 'Ancleto', message: 'Los Viernes de Cupping renacieron y la cultura del café está más viva que nunca.', requiresBosses: 6 },
  { act: 6, threshold: 80000, title: 'Dónde Están Ahora', narrator: 'Ancleto', message: "Recuperé mi despacho y dicto masterclasses de latte art. El hámster patrulla la Moka Express.", requiresBosses: 6 },
  { act: 6, threshold: 90000, title: 'La Niebla Azul Volvió', narrator: 'Ancleto', message: 'La niebla azul volvió a posarse sobre los posos. Esta vez no parece un jefe… parece una invitación.', requiresBosses: 6 },
  { act: 6, threshold: 100000, title: 'El Café es un Viaje Sin Fin', narrator: 'Ancleto', message: 'El café es un viaje sin fin. Y tal vez aquella niebla azul nos susurre que la verdadera aventura apenas comienza...', requiresBosses: 6 }
];

// ── Eventos del Feliz Jueves ──────────────────────────────────────────
// Serializables: el efecto se describe con `factor` (multiplicador de CPS)
// o `cooldownFactor`, nunca con funciones.
// duration en ticks del loop (1 tick = 1 s real): 240/180/120/120/180 (design §2.4).
// `points` se acredita al expirar, nunca al empezar.
export interface ThursdayEventDef {
  name: string;
  type: 'curse' | 'blessing';
  duration: number;
  factor?: number;
  cooldownFactor?: number;
  probability: number;
  points: number;
  onStart: string;
  onEnd: string;
}

// Copy final de §2.4 (cerrado en #41): `onStart`/`onEnd` definitivos de los 5 eventos.
export const THURSDAY_EVENTS: ThursdayEventDef[] = [
  { name: 'Reunión Improvisada', type: 'curse', duration: 240, factor: 0.5, probability: 0.3, points: 120, onStart: '⚠️ Reunión Improvisada: -50% CPS por 4 min.', onEnd: '✅ Sobreviviste Reunión Improvisada: +120 puntos.' },
  { name: 'Mail del Jefe', type: 'curse', duration: 180, cooldownFactor: 2, probability: 0.25, points: 90, onStart: '📧 Mail del Jefe: cooldown de correo ×2 por 3 min.', onEnd: '✅ Sobreviviste Mail del Jefe: +90 puntos.' },
  { name: 'Café Agotado', type: 'curse', duration: 120, factor: 0.3, probability: 0.2, points: 150, onStart: '☕ Café Agotado: -70% CPS por 2 min.', onEnd: '✅ Sobreviviste Café Agotado: +150 puntos.' },
  { name: 'Hora Feliz', type: 'blessing', duration: 120, factor: 2.0, probability: 0.15, points: 0, onStart: '🎉 Hora Feliz: +100% CPS por 2 min.', onEnd: '✅ Terminó Hora Feliz.' },
  { name: 'Home Office', type: 'blessing', duration: 180, factor: 1.5, probability: 0.1, points: 0, onStart: '🏠 Home Office: +50% CPS por 3 min.', onEnd: '✅ Terminó Home Office.' }
];

// ── Constantes de juego ───────────────────────────────────────────────
export const SAVE_VERSION = 8;   // v8: integridad (FO inicial, spawnAt legacy, lastSeen > 0)
export const MAIL_COOLDOWN_MS = 120000;
export const WORK_COOLDOWN_MS = 5000;
export const DONATE_COOLDOWN_MS = 300000;
export const DONATE_COST = 100;
export const DONATE_CPS_BONUS = 0.25;
export const DONATE_DURATION_MS = 90000;
export const FIGHT_COOLDOWN_MONSTER_MS = 1000;
export const FIGHT_COOLDOWN_BOSS_MS = 2000;
// Combate con riesgo (design §9.1): daño del jugador y contrataque del enemigo.
export const MONSTER_DAMAGE_FACTOR = 0.4;
export const BOSS_DAMAGE_FACTOR = 0.6;
export const MONSTER_DAMAGE_MIN = 10;
export const BOSS_DAMAGE_MIN = 14;
export const PLAYER_BASE_HEALTH = 100;
export const PLAYER_HEALTH_PER_STAT = 5;
export const MONSTER_COUNTER_BASE = 2;
export const MONSTER_COUNTER_PER_ACT = 2;
export const BOSS_COUNTER_BASE = 6;
export const BOSS_COUNTER_PER_ACT = 3;
// Progreso offline (design §9.2 + integridad O2):
// - la tasa offline es 50% del CPS (base + bonus permanente),
// - el crédito nunca supera lo que falta para el próximo jefe pendiente,
// - el tiempo se topea en 8 h y no se acredita por debajo de 60 s al cargar.
// Este objeto es la fuente única para que Design valide la compuerta.
export const OFFLINE_RATE = 0.5;
export const OFFLINE_MAX_MS = 8 * 60 * 60 * 1000;
export const OFFLINE_MIN_SECONDS = 60;
// O2 final: el offline es red de seguridad, no atajo.
// Horas máximas según jefes derrotados (índice = cantidad, se clampea al final).
export const OFFLINE_ACT_MAX_HOURS = [2, 2, 4, 4, 6, 6, 8] as const;
// Si el próximo jefe ya está disponible, el crédito se topa a 30 min.
export const OFFLINE_AVAILABLE_BOSS_MAX_MS = 30 * 60 * 1000;
export const OFFLINE_RULES = {
  rate: OFFLINE_RATE,
  maxHoursPostGame: 8,
  actMaxHours: OFFLINE_ACT_MAX_HOURS,
  availableBossMinutes: 30,
  bossCap: true,
  minSeconds: OFFLINE_MIN_SECONDS
} as const;
// Reloj del Feliz Jueves (design §2.1 / §6): segundos de juego que avanza el reloj
// por cada tick real de 1 s. 09:00→24:00 = 54.000 s / 30 = 1.800 ticks = 30 min reales.
export const THURSDAY_START = 32400;              // 09:00
export const THURSDAY_END = 86400;                // 24:00
export const THURSDAY_TICK_SECONDS = 30;
// Chequeo de eventos cada 60 ticks (60 s reales): 1.800 ticks / 60 = 30 chequeos por jueves.
export const THURSDAY_EVENT_CHECK_INTERVAL = 60;
export const THURSDAY_EVENT_PROBABILITY = 0.55;
// Puntaje del jueves (design §2.2): 250 por hora completada, 30 por mejora (tope 10).
export const THURSDAY_HOUR_POINTS = 250;
export const THURSDAY_UPGRADE_POINTS = 30;
export const THURSDAY_UPGRADE_POINTS_CAP = 10;
export const THURSDAY_POINT_RETENTION_RATIO = 0.3;
// Umbrales del Finde (design §2.3): índice = fridayLevel (0..4).
export const FRIDAY_THRESHOLDS = [1000, 1800, 2600, 3400, 4200];
export const FRIDAY_DURATION_MS = 600000;         // 10 min
export const POST_GAME_COMPLETION_FRIDAY_LEVEL = 5;
// POS-2: el roguelike se abre al nivel 3 de Finde, desacoplado de la completitud (nivel 5).
export const ROGUELIKE_UNLOCK_FRIDAY_LEVEL = 3;

// ── Favor de Oficina (design §2.5) ────────────────────────────────────
export const FO_MAX = 200;
// POS-3/POS-4: saldo inicial del primer Jueves (0→20), una sola vez.
export const INITIAL_FAVOR_OFICINA = 20;
export const FO_PER_CURSE = 10;
export const FO_PER_THURSDAY = 15;
export const FO_PER_FRIDAY = 25;
export const BLESSING_COST_FO = 30;
export const EMERGENCY_COST_FO = 20;
export const BLESSING_DURATION_S = 600;           // 600 ticks de 1 s real = 10 min
export const BLESSING_MAX_ACTIVE = 1;
export const EMERGENCY_COOLDOWN_MS = 300000;      // 5 min
// O19: la emergencia es un rescate, no un atajo. Base = 100 café + 1 min de CPS,
// pero nunca más que una fracción fija del umbral actual (10%). Como la
// emergencia suma a `coffee` y no a `totalCoffee`, no se topa con el faltante
// del jefe: cerca de un jefe dejaría una ayuda insignificante.
export const EMERGENCY_BASE_COFFEE = 100;
export const EMERGENCY_CPS_WINDOW_S = 60;
export const EMERGENCY_MAX_THRESHOLD_RATIO = 0.1;

// ── Roguelike (design §3 y §6) ────────────────────────────────────────
export const ROGUE_EVENTS = 5;
export const ROGUE_START_RESERVE = 80;
export const ROGUE_HIGH_SCORE = 70;
export const ROGUE_WIN_BONUS = 0.02;
export const ROGUE_HIGH_SCORE_BONUS = 0.02;
export const ROGUE_BONUS_CAP = 0.4;
export const ROGUE_RETIRE_COOLDOWN_MS = 600000;   // 10 min
export const ROGUE_DEFEAT_COOLDOWN_MS = 300000;   // 5 min

// Un resultado de evento: deltas de Reserva (RR) y puntuación (PTS) más el copy de §3.2.
export interface RogueOutcomeDef {
  reserve: number;
  points: number;
  message: string;
}

// Opción de un evento. `risk` trae `chance` + `good`/`bad`; `safe` trae `outcome` fijo.
export interface RogueOptionDef {
  label: string;
  chance?: number;
  good?: RogueOutcomeDef;
  bad?: RogueOutcomeDef;
  outcome?: RogueOutcomeDef;
}

export interface RogueEventDef {
  name: string;
  intro: string;
  risk: RogueOptionDef;
  safe: RogueOptionDef;
}

// Los 5 eventos fijos, en orden, con sus números y su copy exactos (§3.2).
export const ROGUE_EVENT_DEFS: RogueEventDef[] = [
  {
    name: 'Reunión Urgente',
    intro: 'Ancleto convoca una reunión que pudo ser un mail. La sala huele a café recalentado.',
    risk: {
      label: 'Colgar y seguir produciendo',
      chance: 0.55,
      good: { reserve: 0, points: 25, message: 'Colgaste. El café siguió saliendo: +25 puntos.' },
      bad: { reserve: -20, points: 0, message: 'Ancleto lo notó. −20 de Reserva.' }
    },
    safe: {
      label: 'Asistir y cubrirte',
      outcome: { reserve: -15, points: 10, message: 'Fuiste, asentiste y volviste. −15 de Reserva, +10 puntos.' }
    }
  },
  {
    name: 'Correo del Jefe',
    intro: "Un mail con 47 destinatarios y un 'urgente' en el asunto. Nadie sabe qué pide.",
    risk: {
      label: 'Responder con copia a todos',
      chance: 0.6,
      good: { reserve: 10, points: 20, message: 'Quedaste como el que resuelve: +10 de Reserva, +20 puntos.' },
      bad: { reserve: -25, points: 0, message: 'Respondiste a todos y a nadie: −25 de Reserva.' }
    },
    safe: {
      label: 'Archivar',
      outcome: { reserve: -10, points: 5, message: 'Archivado. −10 de Reserva, +5 puntos.' }
    }
  },
  {
    name: 'Falla de Maquinaria',
    intro: 'La Máquina Verde escupe vapor y un ruido que no está en el manual.',
    risk: {
      label: 'Arreglarla a mano',
      chance: 0.5,
      good: { reserve: 0, points: 30, message: 'La máquina ronronea otra vez: +30 puntos.' },
      bad: { reserve: -30, points: 0, message: 'Te llevaste un susto y una quemadura: −30 de Reserva.' }
    },
    safe: {
      label: 'Llamar al técnico',
      outcome: { reserve: -20, points: 15, message: 'El técnico vino, cobró y la dejó andando: −20 de Reserva, +15 puntos.' }
    }
  },
  {
    name: 'Oportunidad de Boost',
    intro: 'Matías ofrece duplicar el turno de la máquina. Suena a trampa y a café gratis.',
    risk: {
      label: 'Doble turno',
      chance: 0.65,
      good: { reserve: 20, points: 20, message: 'El turno rindió: +20 de Reserva, +20 puntos.' },
      bad: { reserve: -15, points: 0, message: 'La máquina pidió auxilio: −15 de Reserva.' }
    },
    safe: {
      label: 'Cobrar el favor',
      outcome: { reserve: 10, points: 0, message: 'Matías te debe una: +10 de Reserva.' }
    }
  },
  {
    name: 'Jefe Sorpresa',
    intro: 'La puerta se abre sin golpear. Es tu jefe, con una sonrisa que ya viste en el Acto 4.',
    risk: {
      label: 'Enfrentarlo',
      chance: 0.5,
      good: { reserve: 0, points: 50, message: 'Se fue sin decir nada: +50 puntos.' },
      bad: { reserve: -35, points: 0, message: 'Te dejó hablando solo: −35 de Reserva.' }
    },
    safe: {
      label: 'Negociar',
      outcome: { reserve: -25, points: 25, message: 'Negociaste un aplazamiento: −25 de Reserva, +25 puntos.' }
    }
  }
];

// Copy de §3.2 y §4.5. Los placeholders `{...}` los interpola el motor.
// `victory[1]`: `{bonus}` es el % realmente aplicado tras el tope (0 si ya está en +40%);
// `{total}` es el acumulado con tope 40%.
export const ROGUE_MESSAGES = {
  locked: '🎮 El roguelike se abre al llegar al nivel 3 de Finde (3 Jueves exitosos).',
  active: '🎮 Ya hay una partida en curso. Terminála o retirate con "endrun".',
  noRun: '🎮 No hay partida roguelike activa. Escribí "rogue" para empezar.',
  cooldown: '⏳ La próxima partida está disponible en {cooldown}.',
  opening: [
    '🎮 PARTIDA ROGUELIKE #{n} — 5 eventos, 80 de Reserva.',
    'Cada evento tiene dos opciones: arriesgar (puede salir mal) o cubrirte (gasta Reserva).',
    'Escribí "risk" para arriesgar o "safe" para cubrirte.',
    'Podés retirarte cuando quieras con "endrun" (sin recompensa y con espera de 10 min).'
  ],
  victory: [
    '🏁 PARTIDA GANADA: sobreviviste los 5 eventos con {rr} de Reserva y {pts} puntos.',
    'Bonus permanente: +{bonus}% CPS. Bonus acumulado: +{total}%.'
  ],
  capReached: 'Tope de +40% alcanzado: esta victoria ya no suma CPS.',
  defeat: [
    '💀 PARTIDA PERDIDA en "{evento}": se te acabó la Reserva.',
    'Sin bonus esta vez. Próximo intento en 5 minutos.'
  ],
  retire: [
    '🚪 Te retiraste. Sin recompensa.',
    'Próximo intento disponible en 10 minutos.'
  ]
};

export const DEV_SECRET = 'ancletomejorceodelmundotestcafetero';

// ── Logros ────────────────────────────────────────────────────────────
export interface AchievementDef {
  key: string;
  threshold: number;
  stat: 'totalCoffee' | 'cps' | 'charisma' | 'coffeeStrength' | 'defeatedBosses';
  icon: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { threshold: 100, key: 'Primeros 100 granos', stat: 'totalCoffee', icon: '🌱' },
  { threshold: 1000, key: 'Café Milenario', stat: 'totalCoffee', icon: '🏆' },
  { threshold: 10000, key: 'Imperio en Crecimiento', stat: 'totalCoffee', icon: '🏢' },
  { threshold: 50000, key: 'Magnate Cafetero', stat: 'totalCoffee', icon: '💰' },
  { threshold: 100000, key: 'Emperador del Café', stat: 'totalCoffee', icon: '👑' },
  { threshold: 10, key: 'Producción decente', stat: 'cps', icon: '⚡' },
  { threshold: 50, key: 'Máquina de café', stat: 'cps', icon: '☕' },
  { threshold: 200, key: 'Fábrica cafetera', stat: 'cps', icon: '🏭' },
  { threshold: 500, key: 'Industria global', stat: 'cps', icon: '🌍' },
  { threshold: 10, key: 'Carismático', stat: 'charisma', icon: '😊' },
  { threshold: 25, key: 'Líder Natural', stat: 'charisma', icon: '👨‍💼' },
  { threshold: 50, key: 'CEO Carismático', stat: 'charisma', icon: '🎩' },
  { threshold: 20, key: 'Fuerte Cafetero', stat: 'coffeeStrength', icon: '💪' },
  { threshold: 50, key: 'Guerrero del Café', stat: 'coffeeStrength', icon: '⚔️' },
  { threshold: 100, key: 'Leyenda de Batalla', stat: 'coffeeStrength', icon: '🛡️' },
  { threshold: 1, key: 'Primer Derrotado', stat: 'defeatedBosses', icon: '🥇' },
  { threshold: 2, key: 'Cazador de Jefes', stat: 'defeatedBosses', icon: '🎯' },
  { threshold: 3, key: 'Maestro Cafetero', stat: 'defeatedBosses', icon: '🏅' },
  { threshold: 4, key: 'Veterano de Jefes', stat: 'defeatedBosses', icon: '🥈' },
  { threshold: 5, key: 'Azote de Jefes', stat: 'defeatedBosses', icon: '🥉' },
  { threshold: 6, key: 'Leyenda Cafetera', stat: 'defeatedBosses', icon: '👑' }
];
