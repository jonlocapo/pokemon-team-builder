#!/usr/bin/env node
// Adds per-child evolution TYPES to team-builder-data.json (key "evoMethods").
// Codes: f = friendship, t = trade, s = stone item, i = other item.
// Everything else (level-up, location, beauty, shed…) defaults to neutral in the app.
// Run: node fetch-evo-methods.js   (then re-inject the data into the HTML)
'use strict';
const fs = require('fs');
const API = 'https://pokeapi.co/api/v2';
const OUT = __dirname + '/team-builder-data.json';

async function getJSON(url, tries = 4) {
  for (let i = 0; i < tries; i++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 30000);
      const res = await fetch(url, { signal: ctl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise(r => setTimeout(r, 400 * (i + 1)));
    }
  }
}
async function pool(items, fn, con = 12) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(con, items.length) }, worker));
  return out;
}
function codeFor(details) {
  // use FIRST applicable detail of the first stage
  const det = details && details[0];
  if (!det || !det.trigger) return null;
  const trig = det.trigger.name;
  if (det.min_happiness != null) return 'f';
  if (trig === 'trade') return 't';
  if (trig === 'use-item' && det.item) {
    return /stone$/i.test(det.item.name) ? 's' : 'i';
  }
  return null; // level-up, location, beauty, shed… neutral
}

async function main() {
  const data = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  const list = (await getJSON(`${API}/evolution-chain?limit=800&offset=0`)).results;
  console.log('chains:', list.length);
  const chains = await pool(list, c => getJSON(c.url));
  const evoMethods = {};
  const walk = node => {
    for (const child of node.evolves_to || []) {
      const cid = Number(child.species.url.split('/').filter(Boolean).pop());
      const code = codeFor(child.evolution_details);
      if (code) evoMethods[cid] = code;
      walk(child);
    }
  };
  for (const ch of chains) walk(ch.chain);
  console.log('method-coded children:', Object.keys(evoMethods).length,
    '| f:', Object.values(evoMethods).filter(c => c === 'f').length,
    '| t:', Object.values(evoMethods).filter(c => c === 't').length,
    '| s:', Object.values(evoMethods).filter(c => c === 's').length,
    '| i:', Object.values(evoMethods).filter(c => c === 'i').length);
  data.evoMethods = evoMethods;
  fs.writeFileSync(OUT, JSON.stringify(data));
  console.log('wrote', OUT);
  const samples = [25, 133, 68, 67, 44, 349, 132, 366, 79, 543, 75, 37, 108, 123];
  for (const id of samples) {
    const kids = [];
    for (const [k, v] of Object.entries(data.species)) if (k === String(id)) { /* species row */ }
    const sp = data.species.find(s => s[0] === id);
    const evo = sp && sp[5];
    for (const [variant, ids] of Object.entries(evo || {})) for (const cid of ids) kids.push(cid + (evoMethods[cid] ? '(' + evoMethods[cid] + ')' : ''));
    if (kids.length) console.log(sp[1], '->', kids.join(', '));
  }
}
main().catch(e => { console.error(e); process.exit(1); });
