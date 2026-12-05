#!/usr/bin/env node

'use strict';

const fs = require('fs');
const path = require('path');

const OUT_JSON = path.join(__dirname, 'team-builder-data.json');
const EXISTING = path.join(__dirname, 'pokedex-data.json');

const API = 'https://pokeapi.co/api/v2';
const CONCURRENCY = 12;
const RETRIES = 4;

async function getJSON(url, tries = RETRIES) {
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 30000);
      const res = await fetch(url, { signal: ctl.signal });
      clearTimeout(t);
      if (res.status === 404) throw new Error('HTTP 404');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (e.message === 'HTTP 404') throw e;
      if (i === tries - 1) throw e;
      await new Promise(r => setTimeout(r, 400 * (i + 1)));
    }
  }
}

async function getText(url, tries = RETRIES) {
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 40000);
      const res = await fetch(url, { signal: ctl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise(r => setTimeout(r, 500 * (i + 1)));
    }
  }
}

async function pool(items, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
  return out;
}

const existing = fs.existsSync(EXISTING) ? JSON.parse(fs.readFileSync(EXISTING, 'utf8')) : [];
const EX_NAME = new Map(); const EX_TYPES = new Map(); const EX_EVO = new Map();
for (const e of existing) {
  EX_NAME.set(e[0], e[1]); EX_TYPES.set(e[0], e[2]); EX_EVO.set(e[0], e[3]);
}

const SPECIAL_NAMES = {
  'nidoran-f': 'Nidoran♀', 'nidoran-m': 'Nidoran♂', 'farfetchd': "Farfetch'd",
  'mr-mime': 'Mr. Mime', 'mime-jr': 'Mime Jr.', 'type-null': 'Type: Null',
  'flabebe': 'Flabébé', 'ho-oh': 'Ho-Oh', 'porygon-z': 'Porygon-Z', 'jangmo-o': 'Jangmo-o',
  'hakamo-o': 'Hakamo-o', 'kommo-o': 'Kommo-o', 'sirfetchd': "Sirfetch'd", 'mr-rime': 'Mr. Rime',
  'tapu-koko': 'Tapu Koko', 'tapu-lele': 'Tapu Lele', 'tapu-bulu': 'Tapu Bulu', 'tapu-fini': 'Tapu Fini',
  'wo-chien': 'Wo-Chien', 'chien-pao': 'Chien-Pao', 'ting-lu': 'Ting-Lu', 'chi-yu': 'Chi-Yu',
  'porygon2': 'Porygon2', 'farfetchd-galar': "Farfetch'd", 'mr-mime-galar': 'Mr. Mime',
  'nidorina': 'Nidorina', 'nidoqueen': 'Nidoqueen', 'nidorino': 'Nidorino', 'nidoking': 'Nidoking',
  'smoochum': 'Smoochum', 'mime-jr': 'Mime Jr.',
};
const TYPE_NAMES = { normal: 'Normal', fire: 'Fire', water: 'Water', electric: 'Electric', grass: 'Grass', ice: 'Ice',
  fighting: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug',
  rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark', steel: 'Steel', fairy: 'Fairy' };

function prettyBase(name) {
  if (SPECIAL_NAMES[name]) return SPECIAL_NAMES[name];
  return name.split('-').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
}

const FORM_KIND = {

  'appliance': 'Rotom appliances',
  'item': 'Item/location forms (Deoxys, Giratina, Shaymin, Kyurem, Necrozma, Hoopa, Therians, Origins, Crowned, Calyrex riders, Ogerpon masks, Primals)',
  'misc': 'Misc forms (Wishiwashi, Minior, Palafin, Oricorio, Eiscue, Darmanitan, Zygarde, Castform, Silvally, Meloetta, Aegislash, Terapagos)',
  'fixed': 'Fixed forms (Wormadam, Basculin, Pumpkaboo, Gourgeist, Floette, Rockruff, Lycanroc, Toxtricity, Urshifu, Squawkabilly, Gimmighoul, Ash-Greninja, Ursaluna-Bloodmoon)',
};

const FIXED_FORMS = [
  'wormadam-sandy', 'wormadam-trash', 'basculin-white-striped', 'basculin-blue-striped',
  'pumpkaboo-small', 'pumpkaboo-large', 'pumpkaboo-super', 'gourgeist-small', 'gourgeist-large', 'gourgeist-super',
  'floette-eternal', 'rockruff-own-tempo', 'lycanroc-midnight', 'lycanroc-dusk', 'toxtricity-low-key',
  'urshifu-rapid-strike', 'squawkabilly-yellow-plumage', 'squawkabilly-white-plumage', 'gimmighoul-roaming',

  'greninja-ash',

  'ursaluna-bloodmoon',
];

const BASE_STAT_FORMS = new Set(['greninja-ash']);
const CURATED_FORM_NAMES = new Set([

  'rotom-wash', 'rotom-heat', 'rotom-frost', 'rotom-fan', 'rotom-mow',

  'deoxys-attack', 'deoxys-defense', 'deoxys-speed',
  'giratina-origin', 'shaymin-sky', 'kyurem-black', 'kyurem-white',
  'necrozma-dawn', 'necrozma-dusk', 'necrozma-ultra', 'hoopa-unbound',
  'tornadus-therian', 'thundurus-therian', 'landorus-therian', 'dialga-origin', 'palkia-origin',
  'zacian-crowned', 'zamazenta-crowned', 'calyrex-ice', 'calyrex-shadow', 'kyogre-primal', 'groudon-primal',

  'darmanitan-zen', 'darmanitan-galar-zen', 'zygarde-10', 'zygarde-complete',
  'wishiwashi-school', 'minior-red', 'oricorio-pom-pom', 'oricorio-sensu', 'oricorio-pau',
  'eiscue-noice', 'palafin-hero',
  'ogerpon-wellspring-mask', 'ogerpon-hearthflame-mask', 'ogerpon-cornerstone-mask',
  'enamorus-therian', 'tauros-paldea-combat-breed', 'tauros-paldea-blaze-breed', 'tauros-paldea-aqua-breed',
  'darmanitan-galar-standard', 'meloetta-pirouette', 'aegislash-blade', 'terapagos-terastal',
  'castform-sunny', 'castform-rainy', 'castform-snowy',
  'silvally-bug', 'silvally-dark', 'silvally-dragon', 'silvally-electric', 'silvally-fairy',
  'silvally-fighting', 'silvally-fire', 'silvally-flying', 'silvally-ghost', 'silvally-grass',
  'silvally-ground', 'silvally-ice', 'silvally-poison', 'silvally-psychic', 'silvally-rock',
  'silvally-steel', 'silvally-water',

  'pikachu-starter', 'eevee-starter',

  ...FIXED_FORMS,
]);

const COSMETIC_MEGA = { 'magearna-original-mega': 'magearna-mega',
  'tatsugiri-droopy-mega': 'tatsugiri-curly-mega', 'tatsugiri-stretchy-mega': 'tatsugiri-curly-mega' };

function formKindOf(name) {
  if (/-female$/.test(name)) return 'gender';
  if (name.endsWith('-mega') || /-mega-[xyz]$/.test(name)) return 'mega';
  if (name.endsWith('-alola')) return 'alola';
  if (name.endsWith('-galar') || name === 'darmanitan-galar-standard') return 'galar';
  if (name.endsWith('-hisui')) return 'hisui';
  if (name.endsWith('-paldea') || /^tauros-paldea-.+-breed$/.test(name)) return 'paldea';
  if (name.startsWith('rotom-')) return 'appliance';
  if (name === 'pikachu-starter' || name === 'eevee-starter') return 'starter';
  if (FIXED_FORMS.includes(name)) return 'fixed';
  const item = ['deoxys-attack', 'deoxys-defense', 'deoxys-speed', 'giratina-origin', 'shaymin-sky',
    'kyurem-black', 'kyurem-white', 'necrozma-dawn', 'necrozma-dusk', 'necrozma-ultra', 'hoopa-unbound',
    'tornadus-therian', 'thundurus-therian', 'landorus-therian', 'enamorus-therian', 'dialga-origin', 'palkia-origin',
    'zacian-crowned', 'zamazenta-crowned', 'calyrex-ice', 'calyrex-shadow', 'kyogre-primal', 'groudon-primal',
    'ogerpon-wellspring-mask', 'ogerpon-hearthflame-mask', 'ogerpon-cornerstone-mask'];
  if (item.includes(name)) return 'item';
  return 'misc';
}

const FORM_LABEL = {
  'rotom-wash': 'Wash', 'rotom-heat': 'Heat', 'rotom-frost': 'Frost', 'rotom-fan': 'Fan', 'rotom-mow': 'Mow',
  'deoxys-attack': 'Attack', 'deoxys-defense': 'Defense', 'deoxys-speed': 'Speed',
  'giratina-origin': 'Origin', 'shaymin-sky': 'Sky', 'kyurem-black': 'Black', 'kyurem-white': 'White',
  'necrozma-dawn': 'Dawn Wings', 'necrozma-dusk': 'Dusk Mane', 'necrozma-ultra': 'Ultra',
  'hoopa-unbound': 'Unbound', 'darmanitan-zen': 'Zen Mode', 'darmanitan-galar-zen': 'Galar Zen',
  'zygarde-10': '10%', 'zygarde-complete': 'Complete', 'wishiwashi-school': 'School',
  'minior-red': 'Core', 'oricorio-pom-pom': 'Pom-Pom', 'oricorio-sensu': 'Sensu', 'oricorio-pau': "Pa'u",
  'eiscue-noice': 'Noice', 'palafin-hero': 'Hero', 'basculin-white-striped': 'White-Striped', 'basculin-blue-striped': 'Blue-Striped',
  'ursaluna-bloodmoon': 'Bloodmoon', 'ogerpon-wellspring-mask': 'Wellspring Mask',
  'ogerpon-hearthflame-mask': 'Hearthflame Mask', 'ogerpon-cornerstone-mask': 'Cornerstone Mask',
  'enamorus-therian': 'Therian', 'tauros-paldea-combat-breed': 'Paldean Combat', 'tauros-paldea-blaze-breed': 'Paldean Blaze',
  'tauros-paldea-aqua-breed': 'Paldean Aqua', 'greninja-ash': 'Ash', 'castform-sunny': 'Sunny', 'castform-rainy': 'Rainy',
  'castform-snowy': 'Snowy', 'silvally-bug': 'Bug', 'silvally-dark': 'Dark', 'silvally-dragon': 'Dragon',
  'silvally-electric': 'Electric', 'silvally-fairy': 'Fairy', 'silvally-fighting': 'Fighting',
  'silvally-fire': 'Fire', 'silvally-flying': 'Flying', 'silvally-ghost': 'Ghost', 'silvally-grass': 'Grass',
  'silvally-ground': 'Ground', 'silvally-ice': 'Ice', 'silvally-poison': 'Poison', 'silvally-psychic': 'Psychic',
  'silvally-rock': 'Rock', 'silvally-steel': 'Steel', 'silvally-water': 'Water',
  'pikachu-starter': 'Partner', 'eevee-starter': 'Partner',
  'wormadam-sandy': 'Sandy Cloak', 'wormadam-trash': 'Trash Cloak',
  'tornadus-therian': 'Therian', 'thundurus-therian': 'Therian', 'landorus-therian': 'Therian',
  'dialga-origin': 'Origin', 'palkia-origin': 'Origin', 'zacian-crowned': 'Crowned', 'zamazenta-crowned': 'Crowned',
  'calyrex-ice': 'Ice Rider', 'calyrex-shadow': 'Shadow Rider', 'kyogre-primal': 'Primal', 'groudon-primal': 'Primal',
  'meloetta-pirouette': 'Pirouette', 'aegislash-blade': 'Blade', 'terapagos-terastal': 'Terastal',
  'pumpkaboo-small': 'Small', 'pumpkaboo-large': 'Large', 'pumpkaboo-super': 'Super',
  'gourgeist-small': 'Small', 'gourgeist-large': 'Large', 'gourgeist-super': 'Super',
  'floette-eternal': 'Eternal Flower', 'rockruff-own-tempo': 'Own Tempo', 'lycanroc-midnight': 'Midnight',
  'lycanroc-dusk': 'Dusk',
  'gimmighoul-roaming': 'Roaming',
};

function formVariant(name) {
  if (/-female$/.test(name)) return 'female';
  if (name.endsWith('-alola')) return 'alola';
  if (name.endsWith('-galar') || name === 'darmanitan-galar-standard') return 'galar';
  if (name.endsWith('-hisui')) return 'hisui';
  if (name.endsWith('-paldea') || /^tauros-paldea-.+-breed$/.test(name)) return 'paldea';
  if (name === 'basculin-white-striped') return 'white-striped';
  if (name === 'basculin-blue-striped') return 'blue-striped';
  if (/^(pumpkaboo|gourgeist)-(small|large|super)$/.test(name)) return name.split('-')[1];
  if (name === 'rockruff-own-tempo') return 'own-tempo';
  if (name === 'floette-eternal') return 'eternal';
  if (name === 'gimmighoul-roaming') return 'roaming';
  if (name === 'pikachu-starter' || name === 'eevee-starter') return 'starter';
  return '';
}

function formLabel(name, baseName) {
  if (FORM_LABEL[name]) return baseName + ' (' + FORM_LABEL[name] + ')';
  if (/^(.+)-mega-[xyz]$/.test(name)) {
    const m = /^(.+)-mega-([xyz])$/.exec(name);
    return prettyBase(m[1]) + ' (Mega ' + m[2].toUpperCase() + ')';
  }
  if (name.endsWith('-mega')) return baseName + ' (Mega)';
  const k = formKindOf(name);
  if (k === 'gender') return baseName + ' (Female)';
  if (k === 'alola') return baseName + ' (Alolan)';
  if (k === 'galar') return baseName + ' (Galarian)';
  if (k === 'hisui') return baseName + ' (Hisuian)';
  if (k === 'paldea') return baseName + ' (Paldean)';
  return baseName + ' (' + prettyBase(name.replace(/^[a-z0-9-]+-/, '')) + ')';
}

const EXP_ALIASES = {
  'necrozma-dusk-mane': 'necrozma-dusk', 'necrozma-dawn-wings': 'necrozma-dawn',
  'squawkabilly-yellow': 'squawkabilly-yellow-plumage', 'squawkabilly-white': 'squawkabilly-white-plumage',
  'zygarde-10-aura-break': 'zygarde-10', 'zygarde-10-power-construct': 'zygarde-10', 'zygarde-50-power-construct': 'zygarde',
};
function expansionFallback(norm, isKept) {
  let n = EXP_ALIASES[norm] || norm;
  n = n.replace(/-(gmax|totem-disguised|totem|tera)$/, '');
  n = n.replace(/^minior-core-[a-z]+$/, 'minior-red')
    .replace(/^tauros-paldea-(combat|blaze|aqua)$/, 'tauros-paldea-$1-breed')
    .replace(/^ogerpon-(wellspring|hearthflame|cornerstone)$/, 'ogerpon-$1-mask');
  for (const parts = n.split('-'); parts.length; parts.pop()) {
    const id = isKept(parts.join('-'));
    if (id) return id;
  }
  return null;
}

function stripFormSuffix(name) {
  let b = name;
  for (const suf of ['-mega-x', '-mega-y', '-mega-z', '-mega', '-alola', '-galar', '-hisui', '-paldea',
    '-white-striped', '-bloodmoon', '-therian', '-wellspring', '-hearthflame', '-cornerstone',
    '-pom-pom', '-sensu', '-pau', '-school', '-meteor', '-noice', '-hero', '-zen', '-origin', '-sky',
    '-unbound', '-attack', '-defense', '-speed', '-black', '-white', '-dawn', '-dusk-wings', '-ultra',
    '-sunny', '-rainy', '-snowy', '-combat', '-blaze', '-aqua', '-starter']) {
    if (b.endsWith(suf)) { b = b.slice(0, -suf.length); break; }
  }
  if (b.startsWith('rotom-')) b = 'rotom';
  if (b === 'silvally-bug' || b.startsWith('silvally-')) b = 'silvally';
  return b;
}

async function main() {
  console.log('1/6 fetching species list...');
  const speciesList = (await getJSON(`${API}/pokemon-species?limit=2000&offset=0`)).results;
  const baseById = new Map(speciesList.map((s, i) => [i + 1, s.name]));
  const baseNameById = new Map();
  for (let id = 1; id <= speciesList.length; id++) baseNameById.set(id, speciesList[id - 1].name);

  console.log('2/6 fetching pokemon list (all records incl. forms/megas)...');
  const pokeList = (await getJSON(`${API}/pokemon?limit=2000&offset=0`)).results;
  const pokeNameById = new Map();
  pokeList.forEach(r => pokeNameById.set(Number(r.url.split('/').filter(Boolean).pop()), r.name));

  const includedFormPoke = new Map();
  for (const [pokeId, name] of pokeNameById) {
    if (pokeId <= 1025) continue;
    if (name.includes('-totem')) continue;
    if (COSMETIC_MEGA[name]) continue;
    const kind = formKindOf(name);
    if (kind === 'mega' || kind === 'alola' || kind === 'galar' || kind === 'hisui' || kind === 'paldea' ||
        kind === 'gender' || CURATED_FORM_NAMES.has(name)) {
      includedFormPoke.set(pokeId, name);
    }
  }
  console.log(`   forms included: ${includedFormPoke.size} (pokemon records total: ${pokeList.length})`);

  const baseIds = [...baseNameById.keys()];
  const allPokeIds = baseIds.concat([...includedFormPoke.keys()]);
  console.log(`3/6 fetching ${allPokeIds.length} pokemon records...`);
  const pokes = [];
  const skipped = [];
  await pool(allPokeIds, async id => {
    try {
      const p = await getJSON(`${API}/pokemon/${id}`);
      const stats = {};
      for (const s of p.stats) stats[s.stat.name] = s.base_stat;
      const abilities = p.abilities
        .sort((a, b) => a.slot - b.slot)
        .map(a => (a.is_hidden ? 'H:' : '') + a.ability.name);
      pokes.push({
        id, name: p.name,
        types: p.types.sort((a, b) => a.slot - b.slot).map(t => t.type.name),
        stats: [stats.hp, stats.attack, stats.defense, stats['special-attack'], stats['special-defense'], stats.speed],
        abilities,
        speciesId: Number(p.species.url.split('/').filter(Boolean).pop()),
      });
    } catch (e) {
      skipped.push(id);
    }
  });
  const pokeById = new Map(pokes.map(p => [p.id, p]));
  if (skipped.length) console.log('   skipped (404):', skipped.length, 'ids, e.g.', skipped.slice(0, 10).join(','));

  console.log('4/6 fetching evolution chains...');
  const chainList = (await getJSON(`${API}/evolution-chain?limit=800&offset=0`)).results;
  const chains = await pool(chainList, async c => getJSON(c.url));
  const childrenMap = new Map();
  const speciesInChain = new Set();
  function walk(node) {
    const sid = Number(node.species.url.split('/').filter(Boolean).pop());
    speciesInChain.add(sid);
    const kids = (node.evolves_to || []).map(k => Number(k.species.url.split('/').filter(Boolean).pop()));
    if (kids.length) childrenMap.set(sid, kids);
    for (const k of node.evolves_to || []) walk(k);
  }
  for (const ch of chains) walk(ch.chain);

  console.log(`5/6 fetching growth rates (1–${baseIds.filter(id => id <= 1025).length})...`);
  const rates = await pool(baseIds.filter(id => id <= 1025), async id => {
    try {
      const s = await getJSON(`${API}/pokemon-species/${id}`);
      return { id, rate: s.growth_rate.name };
    } catch (e) {
      return { id, rate: 'medium' };
    }
  });
  const growthRateById = new Map(rates.map(r => [r.id, r.rate]));
  const growthCurves = {};
  for (const rate of ['fast', 'medium', 'medium-slow', 'slow', 'slow-then-very-fast', 'fast-then-very-slow']) {
    const g = await getJSON(`${API}/growth-rate/${rate}`);
    growthCurves[rate] = g.levels.map(l => l.experience);
  }

  const EXP_TAG = 'expansion/1.16.3';
  const expUrl = 'https://raw.githubusercontent.com/rh-hideout/pokeemerald-expansion/' + EXP_TAG + '/include/constants/species.h';
  console.log(`5b/6 fetching expansion species constants (${EXP_TAG})...`);
  const speciesHText = await getText(expUrl);
  let expansionTable = null;
  {
    const m = speciesHText.match(/enum[^{]+\{([\s\S]*?)\n\};/);
    const body = m ? m[1] : '';
    let cur = 0;
    const entries = [];
    for (const line of body.split('\n')) {
      const mm = line.match(/^\s*SPECIES_([A-Z0-9_]+)\s*(?:=\s*(\d+|SPECIES_[A-Z0-9_]+))?\s*,/);
      if (!mm) continue;
      const name = 'SPECIES_' + mm[1];
      if (mm[2] === undefined) { cur += 1; entries.push([name, cur]); }
      else if (/^\d+$/.test(mm[2])) { cur = Number(mm[2]); entries.push([name, cur]); }

    }
    const table = [];
    const usedIdx = new Set();

    const keptIdOf = n => {
      for (const [pid2, pname] of pokeNameById) if (pname === n && (pid2 <= 1025 || pokeById.get(pid2))) return pid2;
      for (const [sid, sname] of baseNameById) if (sname === n) return sid;
      return null;
    };
    for (const [name, idx] of entries) {
      if (usedIdx.has(idx)) continue;
      usedIdx.add(idx);
      let norm = name.slice('SPECIES_'.length).toLowerCase().replace(/_/g, '-');
      norm = COSMETIC_MEGA[norm] || norm;
      let pokeId = null;
      for (const [pid2, pname] of pokeNameById) { if (pname === norm) { pokeId = pid2; break; } }
      if (pokeId === null) {
        for (const t of [norm.replace(/-f$/, '-female'), norm.replace(/-m$/, '-male'), norm.replace(/-f$/, ''), norm.replace(/-m$/, '')]) {
          for (const [pid2, pname] of pokeNameById) { if (pname === t) { pokeId = pid2; break; } }
          if (pokeId !== null) break;
        }
      }
      if (pokeId !== null && pokeId > 1025 && !pokeById.get(pokeId)) pokeId = null;
      if (pokeId === null) pokeId = expansionFallback(norm, keptIdOf);
      if (pokeId !== null && pokeId <= 1025) {
        if (pokeId !== idx) table.push([idx, pokeId]);
      } else if (pokeId !== null) {
        table.push([idx, pokeById.get(pokeId).speciesId, pokeId]);
      } else {
        table.push([idx, 0, 0, name]);
      }
    }
    expansionTable = { source: 'rh-hideout/pokeemerald-expansion ' + EXP_TAG, identityMax: 905, table };
    console.log(`   expansion table: ${entries.length} constants, ${table.length} non-identity entries`);
  }

  console.log('6/6 assembling...');
  const species = [];
  const formMeta = [];
  const forms = [];

  for (const id of baseIds) {
    const p = pokeById.get(id);
    const name = p.name;

    const disp = (EX_NAME.get(id) || prettyBase(name)).replace(/ Male$/, '');
    const types = EX_TYPES.get(id) || p.types;
    const evoChildren = childrenMap.get(id) || [];
    species.push({ id, name, disp, types, stats: p.stats, abilities: p.abilities, evo: evoChildren });
  }

  for (const [pokeId, formName] of includedFormPoke) {
    const p = pokeById.get(pokeId);
    if (!p) continue;
    const baseId = p.speciesId <= 1025 ? p.speciesId : (() => {
      const b = stripFormSuffix(formName);
      for (let id = 1; id <= 1025; id++) if (baseNameById.get(id) === b) return id;
      return null;
    })();
    if (!baseId) { console.warn('   !! could not map form to base:', formName); continue; }
    const base = pokeById.get(baseId);
    const baseDisp = EX_NAME.get(baseId) || prettyBase(base.name);

    const FULL_LABEL = { 'tatsugiri-curly-mega': 'Tatsugiri (Mega)', 'toxtricity-low-key': 'Toxtricity Low Key', 'urshifu-rapid-strike': 'Urshifu Rapid Strike',
      'squawkabilly-yellow-plumage': 'Squawkabilly Yellow Plumage', 'squawkabilly-white-plumage': 'Squawkabilly White Plumage' };
    const label = FULL_LABEL[formName] || formLabel(formName, baseDisp);
    const kind = formKindOf(formName);
    const variant = formVariant(formName);
    formMeta.push({ id: pokeId, baseId, kind, variant, label, name: formName });
    forms.push({ id: pokeId, baseId, kind, variant, label, types: p.types, stats: BASE_STAT_FORMS.has(formName) ? base.stats : p.stats, abilities: p.abilities });
  }

  const evoMap = {};
  for (const s of species) {
    evoMap[s.id] = { '': s.evo || [] };
  }
  const formIdOf = (baseId, variant) => {
    const f = formMeta.find(fm => fm.baseId === baseId && fm.variant === variant);
    return f ? f.id : null;
  };

  for (const s of species) {
    const kids = s.evo || [];
    for (const v of ['alola', 'galar', 'hisui', 'paldea', 'small', 'large', 'super']) {
      const mapped = [];
      for (const c of kids) {
        const fid = formIdOf(c, v);
        mapped.push(fid !== null ? fid : c);
      }
      if (mapped.length && JSON.stringify(mapped) !== JSON.stringify(evoMap[s.id][''])) {
        evoMap[s.id][v] = mapped;
      }
    }
  }

  const EVO_FIXUPS = {
    52:   { '': [53], 'alola': [10108], 'galar': [863] },
    83:   { '': [], 'galar': [865] },
    122:  { '': [], 'galar': [866] },
    194:  { '': [195], 'paldea': [980] },
    211:  { '': [], 'hisui': [904] },
    222:  { '': [], 'galar': [864] },
    263:  { '': [264], 'galar': [10175] },
    264:  { '': [], 'galar': [862] },
    550:  { '': [], 'white-striped': [902] },
    215:  { '': [461], 'hisui': [903] },
    562:  { '': [563], 'galar': [867] },
    412:  { '': [413, 10004, 10005, 414] },
    744:  { '': [745, 10126], 'own-tempo': [10152] },
    848:  { '': [849, 10184] },
    891:  { '': [892, 10191] },
    670:  { '': [671], 'eternal': [] },
  };
  for (const [sid, map] of Object.entries(EVO_FIXUPS)) evoMap[Number(sid)] = map;

  for (const sid of [25, 133]) { if (evoMap[sid]) evoMap[sid]['starter'] = []; }

  const data = {
    generated: new Date().toISOString().slice(0, 10),
    species: species.map(s => [s.id, s.disp, s.types, s.stats, s.abilities, evoMap[s.id] || { '': [] }]),
    forms: forms.map(f => [f.id, f.baseId, f.kind, f.variant, f.label, f.types, f.stats, f.abilities]),
    formGroups: {
      mega: 'Mega Evolutions', alola: 'Alolan forms', galar: 'Galarian forms', hisui: 'Hisuian forms',
      paldea: 'Paldean forms', appliance: 'Rotom appliances', item: 'Item/location forms',
      misc: 'Misc forms', starter: 'Partner forms', fixed: 'Fixed forms',
    },
    growth: { rateById: Object.fromEntries(growthRateById), curves: growthCurves },
    expansion: expansionTable,
  };

  fs.writeFileSync(OUT_JSON, JSON.stringify(data));
  console.log(`\nWrote ${OUT_JSON}`);
  console.log(`species: ${data.species.length}, forms: ${data.forms.length}`);
  console.log('form kinds:', [...new Set(forms.map(f => f.kind))].join(', '));
  console.log('sample forms:', forms.slice(0, 12).map(f => `${f.label}[${f.kind}/${f.variant}]`).join(' | '));
  console.log('sample evo maps:', JSON.stringify(evoMap[52]), JSON.stringify(evoMap[194]), JSON.stringify(evoMap[550]));
}

main().catch(e => { console.error(e); process.exit(1); });
