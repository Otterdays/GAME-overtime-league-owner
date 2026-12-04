// Name pools for the team randomizer. Deterministic picks come from a seeded RNG.

export const TEAM_PREFIXES = [
  'Apex', 'Nova', 'Ion', 'Vortex', 'Pulse', 'Zenith', 'Orbit', 'Quantum', 'Titan',
  'Crimson', 'Azure', 'Golden', 'Shadow', 'Silent', 'Rapid', 'Solar', 'Lunar',
  'Cyber', 'Neon', 'Chrome', 'Atomic', 'Frost', 'Ember', 'Storm', 'Thunder',
  'Iron', 'Steel', 'Cosmic', 'Stellar', 'Royal', 'Phantom', 'Velvet', 'Midnight',
  'Velocity', 'Momentum', 'Kinetic', 'Eclipse', 'Aurora', 'Comet', 'Meteor',
];

export const TEAM_NOUNS = [
  'Raptors', 'Comets', 'Titans', 'Knights', 'Bolts', 'Fury', 'Strikers', 'Rockets',
  'Rovers', 'Marauders', 'Syndicate', 'Legends', 'Pulse', 'Vortex', 'Crushers',
  'Wolves', 'Falcons', 'Sharks', 'Vipers', 'Panthers', 'Jaguars', 'Lynx', 'Hawks',
  'Eagles', 'Dragons', 'Phoenix', 'Griffins', 'Spartans', 'Gladiators', 'Warriors',
  'Raiders', 'Outlaws', 'Pirates', 'Renegades', 'Rebels', 'Mavericks', 'Pioneers',
  'Trailblazers', 'Rocketeers', 'Drifters', 'Nomads', 'Vandals', 'Hotshots',
];

export const PLAYER_FIRST = [
  'Ace', 'Blaze', 'Cruz', 'Dash', 'Echo', 'Flux', 'Ghost', 'Hex', 'Ion', 'Jax',
  'Knox', 'Lux', 'Max', 'Neo', 'Onyx', 'Pike', 'Quill', 'Rex', 'Sage', 'Talon',
  'Vex', 'Wren', 'Xander', 'York', 'Zed', 'Rook', 'Nova', 'Cypher', 'Drift', 'Sable',
  'Ember', 'Frost', 'Glint', 'Halo', 'Jett', 'Kara', 'Lynx', 'Mica', 'Nyx', 'Orion',
  'Piper', 'Quinn', 'Raven', 'Scout', 'Tycho', 'Vega', 'Wilder', 'Xena', 'Yara', 'Zion',
];

export const PLAYER_LAST = [
  'Hart', 'Vance', 'Cole', 'Reed', 'Steele', 'Blaze', 'Frost', 'Storm', 'Shaw',
  'Knox', 'Marsh', 'Vale', 'Cross', 'Dune', 'Hale', 'Voss', 'Kade', 'Moss', 'Rhodes',
  'Crane', 'Fox', 'Ward', 'Lane', 'Drake', 'Mercer', 'Sloane', 'Bishop', 'Holt',
  'Sawyer', 'Wells', 'Grant', 'Pierce', 'Calder', 'West', 'Rowan', 'Ellis', 'Cypher',
];

export const CITY_NAMES = [
  'Apex', 'Newport', 'Vega', 'Kestrel', 'Orbit', 'Helix', 'Nova', 'Cinder', 'Talon',
  'Aurora', 'Rigel', 'Solace', 'Cobalt', 'Ember', 'Zephyr', 'Onyx', 'Lyra', 'Crescent',
];

// Generate a team name like "Apex Raptors". Avoids duplicates against `taken`.
export function generateTeamName(rng, taken = new Set()) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const name = `${rng.pick(TEAM_PREFIXES)} ${rng.pick(TEAM_NOUNS)}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  return `${rng.pick(TEAM_PREFIXES)} ${rng.pick(TEAM_NOUNS)} ${rng.int(2, 99)}`;
}

// 3-4 letter tag derived from a name, e.g. "Apex Raptors" -> "APXR"/"APX".
export function generateTag(name, taken = new Set()) {
  const letters = name.replace(/[^a-zA-Z ]/g, '').split(/\s+/).filter(Boolean);
  const base = letters.length >= 2
    ? (letters[0][0] + letters[1].slice(0, 2)).toUpperCase()
    : letters[0].slice(0, 3).toUpperCase();
  let tag = base.padEnd(3, 'X').slice(0, 4);
  let i = 1;
  while (taken.has(tag)) { tag = (base.slice(0, 3) + i).toUpperCase().slice(0, 4); i++; }
  return tag;
}

export function generatePlayerName(rng) {
  return `${rng.pick(PLAYER_FIRST)} ${rng.pick(PLAYER_LAST)}`;
}
