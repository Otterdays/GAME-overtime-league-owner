// Save/account persistence. Storage backend is injected (localStorage in browser,
// a Map in tests). Each save slot is a full serializable world.
import { makeId } from './ids.js';
import { randomSeed } from './rng.js';
import { buildWorld } from './world.js';

export const SAVE_VERSION = 1;
export const STORAGE_KEY = 'overtime.saves.v1';

// ---- storage backend ----
export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

export function defaultStorage() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch { /* ignore */ }
  return memoryStorage();
}

// ---- slot index ----
function readIndex(storage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { version: SAVE_VERSION, slots: [] };
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.slots)) return { version: SAVE_VERSION, slots: [] };
    return parsed;
  } catch {
    return { version: SAVE_VERSION, slots: [] };
  }
}

function writeIndex(storage, index) { storage.setItem(STORAGE_KEY, JSON.stringify(index)); }

function slotKey(id) { return `${STORAGE_KEY}.slot.${id}`; }

// ---- public API ----

export function listSaves(storage = defaultStorage()) {
  return readIndex(storage).slots.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function loadSave(storage, id) {
  const raw = storage.getItem(slotKey(id));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export function saveSave(storage, save) {
  save.updatedAt = Date.now();
  storage.setItem(slotKey(save.id), JSON.stringify(save));
  const index = readIndex(storage);
  const meta = { id: save.id, name: save.name, myTeamId: save.myTeamId, season: save.league?.season ?? 1, updatedAt: save.updatedAt };
  const i = index.slots.findIndex((s) => s.id === save.id);
  if (i >= 0) index.slots[i] = meta; else index.slots.push(meta);
  writeIndex(storage, index);
  return save;
}

export function deleteSave(storage, id) {
  storage.removeItem(slotKey(id));
  const index = readIndex(storage);
  index.slots = index.slots.filter((s) => s.id !== id);
  writeIndex(storage, index);
}

// Create a brand-new account/save. `seed` optional (randomizer per save/account).
export function createSave(storage, opts = {}) {
  const seed = opts.seed ?? randomSeed();
  const world = buildWorld(seed, opts.world ?? {});
  const myTeam = world.teams[world.myTeamId];
  const save = {
    version: SAVE_VERSION,
    id: makeId('sv'),
    name: opts.name ?? `Owner ${listSaves(storage).length + 1}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    seed,
    myTeamId: world.myTeamId,
    cash: opts.cash ?? 50000,
    teams: world.teams,
    league: world.league,
    matchSize: world.matchSize,
    settings: { myTeamName: myTeam.name },
    history: [], // season summaries + match results log
  };
  // name the save after the team by default
  if (!opts.name) save.name = myTeam.name;
  return saveSave(storage, save);
}

// Persist any mutations made in-memory.
export function persist(storage, save) { return saveSave(storage, save); }
