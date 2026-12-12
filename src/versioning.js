'use strict';

const AOC_VERSION = '0.4.5';
const AOC_MOD_ID = 'astaria-occult-crafting';
const AOC_SCRIPT_NAME = '阿斯塔利亚 · 神秘学生产调剂台';
const AOC_STORAGE_KEY = 'aoc_prefs_v1';
const AOC_GRIMOIRE_STORAGE_KEY = 'aoc_grimoire_v1';
const AOC_DEFAULT_UPDATE_REPO = 'a398276230-debug/astaria-occult-crafting';
const AOC_SCRIPT_UUID = 'c9d4e7a1-5b82-4f39-9c10-6a2b8e4d7f31';

const AOC_BUILD_META = Object.freeze({
  version: AOC_VERSION,
  modId: AOC_MOD_ID,
  scriptName: AOC_SCRIPT_NAME,
  storageKey: AOC_STORAGE_KEY,
  grimoireStorageKey: AOC_GRIMOIRE_STORAGE_KEY,
  specVersion: 'v0.4'
});

function aocClamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function aocRound2(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function aocDeepFreeze(obj) {
  if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    aocDeepFreeze(obj[keys[i]]);
  }
  return obj;
}

function aocEscapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

module.exports = {
  AOC_VERSION,
  AOC_MOD_ID,
  AOC_SCRIPT_NAME,
  AOC_STORAGE_KEY,
  AOC_GRIMOIRE_STORAGE_KEY,
  AOC_DEFAULT_UPDATE_REPO,
  AOC_SCRIPT_UUID,
  AOC_BUILD_META,
  aocClamp,
  aocRound2,
  aocDeepFreeze,
  aocEscapeHtml
};
