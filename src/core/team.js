// Team (franchise). Persistent NPCs and the player-owned team share this shape.
import { makeId } from './ids.js';
import { createRoster, rosterRating } from './player.js';

export const TEAM_KIND = { PLAYER: 'player', NPC: 'npc' };

// Curated palette + procedural fallback. Returns {primary, secondary, accent}.
const PALETTE = [
  { primary: '#31c8ed', secondary: '#0e3a52', accent: '#a8f1ff' },
  { primary: '#f27b37', secondary: '#5a2c2b', accent: '#ffd1a0' },
  { primary: '#7c5cff', secondary: '#2a2150', accent: '#c9b8ff' },
  { primary: '#3ddc84', secondary: '#123a2a', accent: '#b6ffd6' },
  { primary: '#ff4d6d', secondary: '#4a1622', accent: '#ffc2cd' },
  { primary: '#ffd166', secondary: '#4a3a10', accent: '#fff0c2' },
  { primary: '#4cc9f0', secondary: '#123247', accent: '#c4f1ff' },
  { primary: '#f72585', secondary: '#4a1030', accent: '#ffc0e0' },
  { primary: '#b5e48c', secondary: '#2c3f1a', accent: '#e8f7d6' },
  { primary: '#e0e0e0', secondary: '#333333', accent: '#ffffff' },
  { primary: '#ff9f1c', secondary: '#4a2c05', accent: '#ffe0b3' },
  { primary: '#2ec4b6', secondary: '#0f3b36', accent: '#bff3ee' },
];

export function generateColors(rng) { return { ...rng.pick(PALETTE) }; }

export function createTeam(rng, opts = {}) {
  const name = opts.name ?? 'New Team';
  return {
    id: opts.id ?? makeId('tm', rng.next),
    name,
    tag: opts.tag ?? name.slice(0, 3).toUpperCase(),
    kind: opts.kind ?? TEAM_KIND.NPC,
    colors: opts.colors ?? generateColors(rng),
    foundedSeason: opts.foundedSeason ?? 1,
    city: opts.city ?? null,
    // morale/reputation feed into simulation; kept 0..100
    reputation: opts.reputation ?? rng.int(35, 75),
    morale: opts.morale ?? 70,
    members: opts.members ?? [],
    // permanent record
    record: { seasons: 0, wins: 0, losses: 0, draws: 0, goalsFor: 0, goalsAgainst: 0, titles: 0, promotions: 0, relegations: 0 },
  };
}

// Create an NPC franchise with a randomized roster.
export function createNpcTeam(rng, opts = {}) {
  const members = createRoster(rng, opts.rosterSize ?? 8, { quality: opts.quality });
  const team = createTeam(rng, { ...opts, kind: TEAM_KIND.NPC, members });
  return team;
}

export function teamRating(team) { return rosterRating(team.members ?? []); }

// The `matchSize` players who'd take the field. Best-rated by default.
export function getLineup(team, matchSize = 6) {
  const members = (team.members ?? []).slice();
  members.sort((a, b) => b.rating - a.rating);
  return members.slice(0, matchSize);
}

export function teamSummary(team) {
  return { id: team.id, name: team.name, tag: team.tag, colors: team.colors, rating: teamRating(team), kind: team.kind };
}
