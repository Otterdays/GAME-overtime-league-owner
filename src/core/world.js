// World builder / team randomizer. Given a seed, produce a player-owned team plus
// a fixed set of PERMANENT NPC franchises, then seed a league pyramid.
import { makeRng } from './rng.js';
import { generateTeamName, generateTag, CITY_NAMES } from './names.js';
import { createTeam, createNpcTeam, TEAM_KIND, generateColors } from './team.js';
import { createRoster } from './player.js';
import { createLeague, startSeason } from './league.js';

export const MATCH_SIZE = 6;
export const ROSTER_SIZE = 8;

// Re-rollable randomization knobs for creating a fresh world.
export const WORLD_DEFAULTS = {
  tierCount: 3,
  teamsPerTier: 6,
  rosterSize: ROSTER_SIZE,
  matchSize: MATCH_SIZE,
  promoteCount: 1,
  relegateCount: 1,
};

// Generate just the player's team (used by the "randomize my team" button).
export function randomizeMyTeam(seed, opts = {}) {
  const rng = makeRng(seed).fork('my-team');
  const takenNames = opts.takenNames ?? new Set();
  const name = opts.name ?? generateTeamName(rng, takenNames);
  const members = createRoster(rng, opts.rosterSize ?? ROSTER_SIZE, { quality: opts.quality ?? 62 });
  return createTeam(rng, {
    name,
    tag: generateTag(name, opts.takenTags ?? new Set()),
    kind: TEAM_KIND.PLAYER,
    colors: generateColors(rng),
    members,
    city: rng.pick(CITY_NAMES),
  });
}

// Build the whole world deterministically from `seed`.
export function buildWorld(seed, opts = {}) {
  const cfg = { ...WORLD_DEFAULTS, ...opts };
  const rng = makeRng(seed);
  const takenNames = new Set();
  const takenTags = new Set();

  // 1) player-owned team
  const myName = opts.myTeamName ?? generateTeamName(rng.fork('my-name'), takenNames);
  takenNames.add(myName.toLowerCase());
  const myTeam = randomizeMyTeam(seed, { name: myName, rosterSize: cfg.rosterSize });
  myTeam.tag = generateTag(myTeam.name, takenTags);
  takenTags.add(myTeam.tag);
  myTeam.kind = TEAM_KIND.PLAYER;
  myTeam.id = 'tm_me';

  // 2) permanent NPC franchises
  const npcs = [];
  const totalNpcs = cfg.tierCount * cfg.teamsPerTier - 1; // my team fills one slot
  const npcRng = rng.fork('npc-teams');
  for (let i = 0; i < totalNpcs; i++) {
    const name = generateTeamName(npcRng, takenNames);
    takenNames.add(name.toLowerCase());
    const tag = generateTag(name, takenTags);
    takenTags.add(tag);
    // quality rises with tier placement; spread NPCs across tiers below.
    const tierGuess = Math.floor(i / cfg.teamsPerTier);
    const quality = 52 + tierGuess * 7 + npcRng.range(-4, 4);
    const team = createNpcTeam(npcRng, {
      id: `tm_npc_${i.toString(36).padStart(3, '0')}`,
      name, tag,
      rosterSize: cfg.rosterSize,
      quality,
      foundedSeason: 1,
      city: npcRng.pick(CITY_NAMES),
    });
    npcs.push(team);
  }

  // 3) league pyramid. Stronger teams start higher. My team starts at the bottom.
  const league = createLeague({
    tierCount: cfg.tierCount,
    promoteCount: cfg.promoteCount,
    relegateCount: cfg.relegateCount,
    myTeamId: myTeam.id,
  });

  // rank all teams by rating; distribute top teams to top tiers.
  const ranked = [...npcs].sort((a, b) => b.members.reduce((s, p) => s + p.rating, 0) - a.members.reduce((s, p) => s + p.rating, 0));
  const slots = [];
  for (let t = 0; t < cfg.tierCount; t++) {
    for (let s = 0; s < cfg.teamsPerTier; s++) slots.push(t);
  }
  // my team occupies a bottom-tier slot
  const mySlotIndex = slots.findIndex((t) => t === 0);
  // assign NPCs to remaining slots strongest-last (top tiers get stronger teams)
  const npcSlots = slots.slice();
  npcSlots.splice(mySlotIndex, 1);
  npcSlots.sort((a, b) => b - a); // fill top tiers first
  const assigned = ranked.slice(); // strongest first
  // strongest NPCs go to highest tiers
  assigned.sort((a, b) => teamPower(b) - teamPower(a));
  for (let i = 0; i < assigned.length; i++) {
    league.tiers[npcSlots[i]].teamIds.push(assigned[i].id);
  }
  league.tiers[0].teamIds.push(myTeam.id);

  // shuffle within tiers for variety
  const shuffleRng = rng.fork('tier-shuffle');
  for (const tier of league.tiers) tier.teamIds = shuffleRng.shuffle(tier.teamIds);

  startSeason(league, rng.fork('schedule'));

  const teams = { [myTeam.id]: myTeam };
  for (const t of npcs) teams[t.id] = t;

  return { teams, myTeamId: myTeam.id, league, matchSize: cfg.matchSize, seed };
}

function teamPower(team) {
  const m = team.members ?? [];
  return m.reduce((s, p) => s + p.rating, 0) / (m.length || 1);
}
