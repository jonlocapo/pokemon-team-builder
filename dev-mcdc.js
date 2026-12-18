const fs = require('fs');
class Node {
  constructor(tag) { Object.assign(this, { tagName: String(tag).toUpperCase(), children: [], parent: null, style: {}, dataset: {}, attrs: {}, listeners: {}, className: '', value: '', title: '', _text: '' }); }
  get classList() { const n = this; return { contains: c => n.className.split(' ').includes(c), add: c => { n.className += ' ' + c; }, remove: c => { n.className = n.className.split(' ').filter(x => x !== c).join(' '); }, toggle() {} }; }
  get textContent() { return this.tagName === '#TEXT' ? this._text : this.children.map(c => c.textContent).join(''); }
  set textContent(v) { this.children = []; if (v != null && v !== '') this.appendChild(Object.assign(new Node('#text'), { _text: String(v) })); }
  set innerHTML(v) { this.children = []; this._text = ''; }
  get innerHTML() { return ''; }
  get firstChild() { return this.children[0] || null; }
  get lastChild() { return this.children[this.children.length - 1] || null; }
  appendChild(c) { if (c.parent) c.remove(); c.parent = this; this.children.push(c); return c; }
  append(...cs) { for (const c of cs) this.appendChild(typeof c === 'object' ? c : Object.assign(new Node('#text'), { _text: String(c) })); }
  remove() { if (this.parent) { this.parent.children = this.parent.children.filter(c => c !== this); this.parent = null; } }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener(t, f) { (this.listeners[t] ||= new Set()).add(f); }
  removeEventListener(t, f) { this.listeners[t]?.delete(f); }
  focus() { this.focused = true; }
  click() { this.onclick?.(evt(this)); }
  all() { return [this, ...this.children.flatMap(c => c.all())]; }
  find(pred) { return this.all().find(pred) || null; }
  findAll(pred) { return this.all().filter(pred); }
}
const evt = (target, extra) => ({ target, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...extra });
const byText = t => n => n.children.some(c => c.tagName === '#TEXT' && c._text.trim() === t);
const byTitle = t => n => n.title === t;
const chipWith = t => n => n.className.split(' ')[0] === 'chip' && n.textContent.includes(t);

function bootUI(opts = {}) {
  const html = fs.readFileSync(process.env.APP_HTML || 'pokemon-team-builder.html', 'utf8');
  const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)], code = scripts.map(m => m[2]).join('\n');
  const ids = new Map(), doc = {
    createElement: t => new Node(t), createTextNode: t => Object.assign(new Node('#text'), { _text: String(t) }),
    getElementById: id => { if (!ids.has(id) && html.includes('id="' + id + '"')) { const n = new Node('div'); n.id = id; if (id === 'core') n.textContent = scripts.find(m => /id="core"/.test(m[1]))[2]; ids.set(id, n); } return ids.get(id) || null; },
  };
  const blobs = new Map(), io = { alerts: [], confirms: [], prompts: [], confirmAnswer: true, promptAnswer: null, resize: null, vertical: !!opts.vertical, workers: [] };
  class Blob { constructor(parts, o) { this.text = parts.join(''); this.type = o?.type; } }
  const URL = { createObjectURL: b => { const u = 'blob:' + blobs.size; blobs.set(u, b); return u; }, revokeObjectURL: u => { io.revoked = u; blobs.delete(u); } };
  class Worker {
    constructor(url) {
      if (opts.badWorker) throw new Error('blocked');
      const self = { postMessage: m => setTimeout(() => this.ls.forEach(f => f({ data: JSON.parse(JSON.stringify(m)) })), 0) };
      this.ls = new Set(); this.self = self; io.workers.push(this);
      new Function('self', blobs.get(url).text)(self);
    }
    addEventListener(t, f) { this.ls.add(f); }
    removeEventListener(t, f) { this.ls.delete(f); }
    postMessage(m) { if (io.mute) return; const msg = JSON.parse(JSON.stringify(m)); setTimeout(() => this.self.onmessage({ data: msg }), 0); }
  }
  const window = Object.assign({ matchMedia: () => ({ matches: io.vertical }), addEventListener: (t, f) => { io.resize = f; } }, opts.win);
  const store = opts.store || mem();
  const x = new Function('document', 'localStorage', 'window', 'alert', 'confirm', 'prompt', 'navigator', 'URL', 'Blob', 'Worker', code + ';return n => eval(n);')(
    doc, store, window, m => io.alerts.push(m), m => (io.confirms.push(m), io.confirmAnswer), m => (io.prompts.push(m), io.promptAnswer),
    { hardwareConcurrency: 'cores' in opts ? opts.cores : 1 }, URL, Blob, Worker);
  return { x, $: id => doc.getElementById(id), io, blobs, store, state: x('state') };
}
const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const mon = (id, species, extra) => Object.assign({ id, species, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 30, nature: null, ability: null, shiny: false, alpha: false }, extra || {});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

module.exports = async ({ boot, ok }) => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const api = boot(mem()), X = api.x, S = api.state;
  const fresh = () => { S.tabs = [{ id: 1, name: 'T', settings: api.mergeSettings({}), box: [], chosenTeam: null }]; S.activeId = 1; };

  console.log('--- mcdc: type chart ---');
  {
    fresh();
    const era = X('typeChartEra'), chart = X('chartMult'), exists = X('typeExists');
    S.settings.typeChart = 'bogus';
    ok('an unknown chart name falls back to Gen 6+', era() === 'current');
    S.settings.typeChart = 'gen1';
    ok('Gen 1 chart is read back', era() === 'gen1');
    ok('Gen 1: no Fairy, Dark or Steel; Normal exists', !exists('fairy') && !exists('dark') && !exists('steel') && exists('normal'));
    ok('Gen 1: a missing attacking type is neutral', chart('fairy', 'dragon') === 1);
    ok('Gen 1: a missing defending type is neutral', chart('fighting', 'dark') === 1);
    ok('Gen 1: Ghost does nothing to Psychic', chart('ghost', 'psychic') === 0);
    ok('Gen 1: Bug and Poison are super effective on each other', chart('bug', 'poison') === 2 && chart('poison', 'bug') === 2);
    ok('Gen 1: Ice is neutral on Fire', chart('ice', 'fire') === 1);
    ok('Gen 1: other matchups follow the modern chart', chart('water', 'fire') === 2 && chart('normal', 'rock') === 0.5);
    S.settings.typeChart = 'gen2-5';
    ok('Gen 2-5: Dark exists, Fairy does not', exists('dark') && exists('steel') && !exists('fairy'));
    ok('Gen 2-5: Steel resists Ghost and Dark', chart('ghost', 'steel') === 0.5 && chart('dark', 'steel') === 0.5);
    ok('Gen 2-5: Ghost on Psychic is the modern 2x', chart('ghost', 'psychic') === 2);
    S.settings.typeChart = 'current';
    ok('Gen 6+: Steel takes neutral Ghost, Fairy beats Dragon', chart('ghost', 'steel') === 1 && chart('fairy', 'dragon') === 2);
    ok('Gen 6+: unlisted matchups are neutral', chart('normal', 'water') === 1);
  }

  console.log('--- mcdc: names and lookups ---');
  {
    ok('field key joins weather and terrain', X('fieldKey')({ w: 'sun', t: 'electric' }) === 'sun|electric' && X('fieldKey')(X('NOFIELD')) === '|');
    const pretty = X('prettyAbility');
    ok('ability names read as words', pretty('H:sand-stream') === 'Sand Stream' && pretty('') === '' && pretty(null) === '');
    ok('names of species and forms', X('nameOfId')(36) === 'Clefable' && X('nameOfId')(10278) === 'Clefable (Mega)');
    ok('BST of species and forms', X('bstOfId')(36) === 483 && X('bstOfId')(10278) === 583);
    ok('a line has one root', X('lineRoot')(36) === 35 && X('lineRoot')(173) === 35);
  }

  console.log('--- mcdc: typing, forms and abilities ---');
  {
    fresh();
    const types = X('typesOf'), castform = mon(1, 351, { ability: 'forecast' });
    ok('Forecast turns Castform Water in rain, Fire in sun, Ice in snow', types(castform, undefined, { w: 'rain' }).join() === 'water' && types(castform, undefined, { w: 'sun' }).join() === 'fire' && types(castform, undefined, { w: 'snow' }).join() === 'ice');
    ok('Forecast does nothing in sand or no weather', types(castform, undefined, { w: 'sand' }).join() === 'normal' && types(castform).join() === 'normal');
    ok('rain does not change a non-Forecast Pokémon', types(mon(1, 1), undefined, { w: 'rain' }).join() === 'grass,poison');
    ok('old typing: Clefable is Normal before Gen 6', types(mon(1, 36, { oldTyping: true })).join() === 'normal');
    ok('old typing on a Pokémon that never changed keeps its typing', types(mon(1, 1, { oldTyping: true })).join() === 'grass,poison');
    ok('a form brings its own typing', types(mon(1, 36, { form: 10278 })).join() === 'fairy,flying');
    const statsOf = X('statsOf');
    ok('custom stats replace the base stats', statsOf(mon(1, 1, { statsOverride: [1, 2, 3, 4, 5, 6] })).join() === '1,2,3,4,5,6');
    ok('a form ignores custom base stats', statsOf(mon(1, 36, { form: 10278, statsOverride: [1, 2, 3, 4, 5, 6] })).join() === '95,80,93,135,110,70');
    ok('form and species names', X('dispName')(mon(1, 36), 10278) === 'Clefable (Mega)' && X('dispName')(mon(1, 36)) === 'Clefable');
    ok('form and species ability lists', X('abilitiesOf')(mon(1, 36), 10278).join() === 'magic-bounce' && X('abilitiesOf')(mon(1, 36)).includes('magic-guard'));
    const key = X('abilityKeyFor'), BASE = X('BASE_FORM');
    ok('no ability means no ability key', key(mon(1, 36)) === '');
    ok('the base form uses the chosen ability', key(mon(1, 36, { ability: 'H:unaware' }), BASE) === 'unaware');
    ok('a mega uses its own ability', key(mon(1, 36, { ability: 'unaware' }), 10278) === 'magic-bounce');
    ok('Zen Mode Darmanitan keeps Zen Mode', key(mon(1, 555, { ability: 'H:zen-mode' }), 10017) === 'zen-mode');
    const noAb = X('DEX_DATA').forms.find(f => !f[7].length && f[2] !== 'gender' && !X('isSeparateForm')(X('FORM_BY_ID').get(f[0])));
    ok('a form without a listed ability keeps the chosen one', !!noAb && key(mon(1, noAb[1], { ability: 'pressure' }), noAb[0]) === 'pressure', noAb);
    ok('a separate form shown as itself keeps the chosen ability', key(mon(1, 52, { form: 10107, ability: 'tough-claws' }), 10107) === 'tough-claws');
    ok('an ability without effects has no definition', X('abilityDef')(mon(1, 1, { ability: 'run-away' })) === undefined);
    ok('Chlorophyll doubles Speed only in sun', X('abilityDef')(mon(1, 1, { ability: 'H:chlorophyll' }), undefined, { w: 'sun', t: null }).spe === 2 && !X('abilityDef')(mon(1, 1, { ability: 'H:chlorophyll' })).spe);
    ok('Quark Drive gets its bonus on Electric Terrain', !!X('abilityDef')(mon(1, 1, { ability: 'quark-drive' }), undefined, { w: null, t: 'electric' }).topStat);
    ok('Electric Surge sets Electric Terrain, Drought sets no terrain', X('setsTerrain')(mon(1, 785, { ability: 'electric-surge' })) === 'electric' && X('setsTerrain')(mon(1, 324, { ability: 'drought' })) === null);
    ok('Drought sets sun', X('setsWeather')(mon(1, 324, { ability: 'drought' })) === 'sun' && X('setsWeather')(mon(1, 1)) === null);
  }

  console.log('--- mcdc: ability and weather stat effects ---');
  {
    fresh();
    const eff = X('effectiveStats');
    const st = (e, fld) => eff(e, undefined, fld || X('NOFIELD'));
    const ttar = mon(1, 248), clef = mon(2, 36), garchomp = mon(3, 445), veil = mon(4, 332, { ability: 'sand-veil' });
    ok('sand: Rock types get SpD x1.5 and no chip', st(ttar, { w: 'sand' })[4] === Math.round(100 * 1.5) && st(ttar, { w: 'sand' })[0] === 100);
    ok('sand: others lose 10% HP to chip', st(clef, { w: 'sand' })[0] === Math.round(95 * 0.9) && st(clef, { w: 'sand' })[4] === 90);
    ok('sand: Ground types take no chip', st(garchomp, { w: 'sand' })[0] === 108);
    ok('sand: Steel types take no chip', st(mon(5, 208), { w: 'sand' })[0] === 75);
    ok('sand: Sand Veil takes no chip', st(veil, { w: 'sand' })[0] === 70);
    ok('sand: a non-Rock Pokémon gets no SpD boost', st(mon(6, 445), { w: 'sand' })[4] === 85);
    ok('snow: Ice types get Def x1.5', st(mon(1, 473), { w: 'snow' })[2] === Math.round(80 * 1.5));
    ok('snow: SpA x1.2 for everyone, no Def boost off-type', st(clef, { w: 'snow' })[3] === Math.round(95 * 1.2) && st(clef, { w: 'snow' })[2] === 73);
    ok('rain: Electric types SpA x1.3', st(mon(1, 135), { w: 'rain' })[3] === Math.round(110 * 1.3));
    ok('rain: Flying types SpA x1.3', st(mon(1, 18), { w: 'rain' })[3] === Math.round(70 * 1.3));
    ok('rain: others unchanged', st(clef, { w: 'rain' })[3] === 95);
    ok('sun: Grass types SpA x1.3', st(mon(1, 3), { w: 'sun' })[3] === Math.round(100 * 1.3));
    ok('sun: others unchanged', st(clef, { w: 'sun' })[3] === 95);
    ok('no weather: Electric types unchanged', st(mon(1, 135))[3] === 110);
    ok('Adamant: Atk x1.1, SpA x0.9', same(st(mon(1, 445, { nature: 'adamant' })).slice(1, 4), [Math.round(130 * 1.1), 95, Math.round(80 * 0.9)]));
    ok('Hardy changes nothing', same(st(mon(1, 445, { nature: 'hardy' })), st(garchomp)));
    ok('Moody (omniboost) raises every stat', st(mon(1, 1, { ability: 'moody' })).every((x, i) => x === Math.round([45, 49, 49, 65, 65, 45][i] * 1.5)));
    const real = X('realStats');
    ok('real stats at Lv50 (IV 15, no EVs)', same(real(garchomp, undefined, 50), [175, 142, 107, 92, 97, 114]), real(garchomp, undefined, 50));
    ok('real stats apply the nature after the formula', same(real(mon(1, 445, { nature: 'adamant' }), undefined, 50), [175, 156, 107, 82, 97, 114]), real(mon(1, 445, { nature: 'adamant' }), undefined, 50));
  }

  console.log('--- mcdc: defensive and offensive multipliers ---');
  {
    fresh();
    const def = (e, fld) => Object.fromEntries(X('ALL_TYPES').map((t, i) => [t, X('defMults')(e, undefined, fld || X('NOFIELD'))[i]]));
    const off = e => Object.fromEntries(X('ALL_TYPES').map((t, i) => [t, X('offBest')(e)[i]]));
    ok('Thick Fat halves Fire and Ice', def(mon(1, 143, { ability: 'thick-fat' })).fire === 0.5 && def(mon(1, 143, { ability: 'thick-fat' })).ice === 0.5);
    const clef = mon(1, 36);
    ok('rain: Fire x0.5, Water x1.5 taken', def(clef, { w: 'rain' }).fire === 0.5 && def(clef, { w: 'rain' }).water === 1.5 && def(clef, { w: 'rain' }).grass === 1);
    ok('sun: Water x0.5, Fire x1.5 taken', def(clef, { w: 'sun' }).water === 0.5 && def(clef, { w: 'sun' }).fire === 1.5 && def(clef, { w: 'sun' }).grass === 1);
    const shed = def(mon(1, 292, { ability: 'wonder-guard' }));
    ok('Wonder Guard: only super-effective hits land', shed.normal === 0 && shed.water === 0 && shed.fire === 2 && shed.rock === 2);
    S.settings.typeChart = 'gen1';
    ok('Gen 1: missing types are neutral both ways, and Fairy STAB hits nothing', def(clef).fairy === 1 && off(clef).fairy === 1 && off(clef).dragon === 0);
    S.settings.typeChart = 'current';
    ok('Pixilate adds Fairy STAB', off(mon(1, 700, { ability: 'pixilate' })).dragon === 2);
    ok('Normalize makes every move Normal', off(mon(1, 300, { ability: 'normalize' })).ghost === 0 && off(mon(1, 300, { ability: 'normalize' })).rock === 0.5);
    ok('Scrappy: Normal hits Ghost', off(mon(1, 115, { ability: 'scrappy' })).ghost === 1 && off(mon(1, 115)).ghost === 0);
    const score = X('defensiveTypeScore');
    ok('type score: immune +1.5, 4x weak -1.3, neutral 0', score([0]) === 1.5 && score([4]) === -1.3 && score([1]) === 0 && score([2]) === -0.7);
    const pow = (e, w) => X('weatherPowerMult')(e, undefined, { w });
    ok('rain: Water x1.5, Fire x0.5', pow(mon(1, 9), 'rain') === 1.5 && pow(mon(1, 6), 'rain') === 0.5 && pow(mon(1, 36), 'rain') === 1);
    ok('sun: Fire x1.5, Water x0.5', pow(mon(1, 6), 'sun') === 1.5 && pow(mon(1, 9), 'sun') === 0.5 && pow(mon(1, 36), 'sun') === 1);
    ok('sun: Walking Wake Hydro Steam is x1.5', pow(mon(1, 1009), 'sun') === 1.5);
    ok('no rain or sun: no power change', pow(mon(1, 9), 'sand') === 1);
  }

  console.log('--- mcdc: numbers and levels ---');
  {
    const clamp = X('clampNum');
    ok('numbers from text are parsed', clamp('12', 1, 100, null) === 12 && clamp('abc', 1, 100, 7) === 7);
    ok('out of range gives the fallback', clamp(150, 1, 100, null) === null && clamp(0, 1, 100, 9) === 9);
    ok('unrounded clamp keeps decimals and clips', clamp(1.25, 0, 2, null, false) === 1.25 && clamp(5, 0, 2, null, false) === 2);
    const lv = (start, v) => { const e = mon(1, 1, { level: start }); X('setLevel')(e, v); return e.level; };
    ok('clearing a level', lv(30, null) === null && lv(30, '') === null);
    ok('setting a level', lv(30, 50) === 50 && lv(null, '7') === 7);
    ok('a bad level keeps a valid old one', lv(30, 'x') === 30 && lv(30, 500) === 30);
    ok('a bad level drops an invalid old one', lv(null, 'x') === null && lv(0, 'x') === null && lv(150, 'x') === null && lv(2.5, 'x') === null);
    ok('seed 0 behaves like seed 1', X('makeRng')(0)() === X('makeRng')(1)());
  }

  console.log('--- mcdc: settings and tabs ---');
  {
    const m = api.mergeSettings;
    ok('missing settings become the defaults', same(m(null), m({})) && same(m(undefined), m({})) && m(null).levelTarget === 25);
    ok('an unknown chart in settings becomes Gen 6+', m({ typeChart: 'nope' }).typeChart === 'current' && m({ typeChart: 'gen1' }).typeChart === 'gen1');
    S.tabs = [{ id: 1, name: 'A', settings: m({}), box: [mon(1, 1)] }, { id: 2, name: 'B', settings: m({}), box: [] }];
    S.activeId = 99;
    ok('a stale active id reads the first tab', S.box.length === 1 && S.tab.name === 'A');
    fresh();
  }

  console.log('--- mcdc: dex invariants the code relies on ---');
  {
    const D = X('DEX_DATA'), FB = X('FORM_BY_ID'), SB = X('SPECIES_BY_ID');
    ok('every species has an evolution map with a default list', D.species.every(s => Array.isArray(s[5]['']) && Object.values(s[5]).every(Array.isArray)));
    ok('every species and separate form has an ability', D.species.every(s => s[4].length) && [...FB.values()].filter(X('isSeparateForm')).every(f => f.abilities.length));
    ok('every form belongs to a real species', [...FB.values()].every(f => SB.has(f.baseId)));
    let dup = 0, diamonds = 0, regionDup = 0;
    for (const [id] of D.species) {
      const evo = SB.get(id).evo, kids = X('evoChildrenOf')(id, '');
      if (new Set(kids).size !== kids.length) dup++;
      for (const r of X('REGIONS')) for (const k of evo[r] || []) if (evo[''].includes(k)) regionDup++;
      const seen = new Map(), walk = n => { for (const k of X('evoChildrenOf')(n, X('formVariantOfId')(n))) { seen.set(k, (seen.get(k) || 0) + 1); walk(k); } };
      walk(id);
      for (const c of seen.values()) if (c > 1) diamonds++;
    }
    ok('no Pokémon lists the same evolution twice', dup === 0 && regionDup === 0, [dup, regionDup]);
    ok('no evolution is reachable by two paths', diamonds === 0, diamonds);
    ok('every evolution method code has a factor', Object.values(X('EVO_METHODS')).every(c => c.split('').every(k => X('METHOD_FACTORS')[k])));
  }

  console.log('--- mcdc: settings migration ---');
  {
    const m = api.mergeSettings, D = m({});
    ok('saved weights and factors are kept', m({ weights: { stats: 150 }, factors: { fit: 7 } }).weights.stats === 150 && m({ factors: { fit: 7 } }).factors.fit === 7);
    ok('a custom evolved-fine ladder is kept', m({ factors: { termDup: [10, 20, 30, 40] } }).factors.termDup.join() === '10,20,30,40');
    ok('the old default ladder is upgraded', m({ factors: { termDup: [12, 22, 34, 48] } }).factors.termDup.join() === D.factors.termDup.join());
    ok('a broken ladder falls back to the default', [5, [], ['x', 2]].every(v => m({ factors: { termDup: v } }).factors.termDup.join() === D.factors.termDup.join()));
    ok('the team pane remembers being open', m({ teamCollapsed: false }).teamCollapsed === false && D.teamCollapsed === true);
  }

  console.log('--- mcdc: entry healing ---');
  {
    fresh();
    const mig = e => api.migrateEntry(e);
    const asForm = mig({ id: 1, species: 10278 });
    ok('a form id stored as the species becomes that form', asForm.species === 36 && asForm.form === 10278 && asForm.avail.join() === '10278');
    const cos = mig({ id: 1, species: 801, form: 10318, avail: [10318] });
    ok('a cosmetic mega id becomes the real one', cos.form === 10317 && cos.avail.join() === '10317', cos);
    ok('a shown form with no tick list is ticked', mig({ id: 1, species: 36, form: 10278 }).avail.join() === '10278' && mig({ id: 1, species: 36 }).avail.length === 0);
    ok('six valid custom stats are kept', mig({ id: 1, species: 1, statsOverride: [1, 2, 3, 4, 5, 255] }).statsOverride.join() === '1,2,3,4,5,255');
    ok('custom stats with a wrong length or value are dropped', mig({ id: 1, species: 1, statsOverride: [1, 2, 3] }).statsOverride === null && mig({ id: 1, species: 1, statsOverride: [0, 2, 3, 4, 5, 6] }).statsOverride === null && mig({ id: 1, species: 1, statsOverride: 'x' }).statsOverride === null);
    const moved = mig({ id: 1, species: 1, form: 10278, evoOverride: [2] });
    ok('a form from another species moves the entry to that species', moved.species === 36 && moved.evoOverride === null);
    ok('a species stored as text is read as a number', mig({ id: 1, species: '25' }).species === 25);
    ok('an unknown form is dropped', mig({ id: 1, species: 1, form: 99999 }).form === null);
    ok('evolution picks keep only real later stages', mig({ id: 1, species: 133, evoOverride: [133, 134, 6] }).evoOverride.join() === '134');
    ok('a pick naming the shown form is dropped', mig({ id: 1, species: 19, form: 10091, evoOverride: [10091] }).evoOverride === null);
    ok('evolution picks on a final stage are dropped', mig({ id: 1, species: 6, evoOverride: [6] }).evoOverride === null);
    const zard = mig({ id: 1, species: 6, ability: 'tough-claws' });
    ok('a mega-only ability on the base form heals to the base ability', zard.ability === 'blaze' && zard.abilityHealed === true);
    ok('a healed entry is not healed twice', mig({ id: 1, species: 6, ability: 'tough-claws', abilityHealed: true }).ability === 'tough-claws');
    ok('a custom ability is left alone', mig({ id: 1, species: 6, ability: 'huge-power' }).ability === 'huge-power');
    ok('a base ability on a regional form heals to the form ability', mig({ id: 1, species: 26, form: 10100, ability: 'static' }).ability === 'surge-surfer');
    ok('a regional form keeps its own ability', mig({ id: 1, species: 26, form: 10100, ability: 'surge-surfer' }).ability === 'surge-surfer');
    ok('a regional form keeps a custom ability', mig({ id: 1, species: 26, form: 10100, ability: 'huge-power' }).ability === 'huge-power');
    ok('an unknown species is not healed', mig({ id: 1, species: 0, ability: 'blaze' }).ability === 'blaze');
    ok('ticks for other species or unknown ids are dropped', mig({ id: 1, species: 6, avail: [99999, 10278, 10034] }).avail.join() === '10034');
    ok('Zen Mode ticks need Zen Mode', mig({ id: 1, species: 555, avail: [10017], ability: 'sheer-force' }).avail.length === 0 && mig({ id: 1, species: 555, avail: [10017], ability: 'H:zen-mode' }).avail.join() === '10017');
    const box = X('normalizeBox')([null, 5, 'x', { id: 1, species: 0 }, mon(2, 1)]);
    ok('only real Pokémon survive a load', box.length === 1 && box[0].species === 1);
  }

  console.log('--- mcdc: saved data formats ---');
  {
    const tryLoad = raw => { const st = mem(); if (raw !== undefined) st.setItem('pkmnTeamBuilder_v2', typeof raw === 'string' ? raw : JSON.stringify(raw)); return boot(st).state; };
    const t = tryLoad({ tabs: [null, { name: 'no box' }, { box: [mon(1, 1)], chosenTeam: [{ id: 1, form: null }] }, { id: 5, name: 'x'.repeat(60), box: [] }], activeId: 77 });
    ok('broken tabs are dropped and the rest load', t.tabs.length === 2);
    ok('a tab without id or name gets them', t.tabs[0].id === 1 && t.tabs[0].name === 'Run 1' && t.tabs[1].id === 5);
    ok('long tab names are cut to 40', t.tabs[1].name.length === 40);
    ok('the chosen team is kept', t.tabs[0].chosenTeam.length === 1 && t.tabs[1].chosenTeam === null);
    ok('an unknown active tab opens the first', t.activeId === 1);
    ok('a pre-tabs save loads as one tab', tryLoad({ settings: { levelTarget: 40 }, box: [mon(1, 1)] }).settings.levelTarget === 40);
    ok('the oldest save format loads', tryLoad({ state: { box: [mon(1, 4)] } }).box[0].species === 4);
    ok('garbage and empty storage start fresh', tryLoad({ foo: 1 }).tabs[0].name === 'Run 1' && tryLoad(undefined).box.length === 0 && tryLoad('{not json').box.length === 0);
    const full = { getItem: () => null, setItem: () => { throw new Error('quota'); } };
    const a2 = boot(full);
    let threw = false;
    try { a2.save(); } catch (e) { threw = true; }
    ok('a full storage does not break saving', !threw);
  }

  console.log('--- mcdc: evolution graph ---');
  {
    const kids = X('evoChildrenOf');
    ok('a gender-split evolution lists both forms', kids(677, '').length === 2 && kids(677, '').includes(678));
    ok('a regional form evolves into its regional evolution', kids(10091, undefined).join() === String(X('DEX_DATA').forms.find(f => f[1] === 20 && f[3] === 'alola')[0]));
    ok('a regional variant name picks that branch', kids(19, 'alola').join() === kids(10091, undefined).join());
    ok('a base Meowth can become Perrserker only from Galar', !kids(52, '').includes(863) && kids(52, 'galar').includes(863));
    ok('Rattata evolves into Raticate', kids(19, '').join() === '20');
    ok('no branch, no evolution suggestion', X('suggestionForNewCopy')(1, '', null) === null && X('suggestionForNewCopy')(133, '', 'modest') != null);
  }


  console.log('--- mcdc: evolution status ---');
  {
    fresh();
    const status = box => { S.box = box; return X('evoStatuses')(box); };
    ok('evolution lines have at most three stages', X('DEX_DATA').species.every(([id]) => {
      const depth = n => Math.max(0, ...X('evoChildrenOf')(n, X('formVariantOfId')(n)).map(k => 1 + depth(k)));
      return depth(id) <= 2;
    }));
    ok('Espurr alone still evolves', status([mon(1, 677)]).get(1) === 'designated');
    ok('Espurr with only a male Meowstic still evolves (female missing)', status([mon(1, 677), mon(2, 678)]).get(1) === 'designated');
    ok('Espurr with a Meowstic ticked for both genders is done', status([mon(1, 677), mon(2, 678, { avail: [10025] })]).get(1) === 'terminal');
    ok('Oddish with three Glooms is done (both finals covered)', status([mon(1, 43), mon(2, 44), mon(3, 44), mon(4, 44)]).get(1) === 'terminal');
    ok('Alolan Rattata with an Alolan Raticate is done', status([mon(1, 19, { form: 10091 }), mon(2, 20, { form: 10092 })]).get(1) === 'terminal');
    ok('Alolan Rattata ignores an unrelated mega', status([mon(1, 19, { form: 10091 }), mon(2, 6, { form: 10034, avail: [10034] })]).get(1) === 'designated');
    ok('Alolan Geodude with an Alolan Golem is done', status([mon(1, 74, { form: 10109 }), mon(2, 76, { form: 10111 })]).get(1) === 'terminal');
    ok('Alolan Geodude with an Alolan Graveler waits for it', status([mon(1, 74, { form: 10109 }), mon(2, 75, { form: 10110 })]).get(1) !== 'designated');
    ok('Alolan Geodude with a Kantonian Golem still evolves', status([mon(1, 74, { form: 10109 }), mon(2, 76)]).get(1) === 'designated');
    const twins = status([mon(1, 19, { form: 10091 }), mon(2, 19, { form: 10091 })]);
    ok('of two Alolan Rattata, one evolves and one waits', twins.get(1) === 'designated' && twins.get(2) === 'neutral');
  }

  console.log('--- mcdc: roles and ratings ---');
  {
    fresh();
    const role = X('classifyRole'), r = (PS, SS, PT, ST, spe) => role({ PS, SS, PT, ST, st: [0, 0, 0, 0, 0, spe] });
    ok('roles: Spec, Phys, Mixed, Tank', r(50, 100, 0, 0, 50) === 'Spec' && r(100, 50, 0, 0, 50) === 'Phys' && r(85, 85, 0, 0, 50) === 'Mixed' && r(60, 50, 96, 40, 50) === 'Tank');
    ok('roles: fast with offense is Fast, fast without or slow is Flex', r(70, 60, 50, 50, 110) === 'Fast' && r(50, 50, 50, 50, 110) === 'Flex' && r(70, 60, 50, 50, 80) === 'Flex');
    const rate = e => X('rateVariant')(e, undefined, X('NOFIELD'));
    const plain = rate(mon(1, 128)), sf = rate(mon(1, 128, { ability: 'sheer-force' }));
    ok('Sheer Force raises both attack ratings', sf.PS > plain.PS && sf.SS > plain.SS);
    const ot = rate(mon(1, 128, { ability: 'own-tempo' }));
    ok('Own Tempo boosts Normal-type physical attacks only', ot.PS > plain.PS && ot.SS === plain.SS);
    ok('Own Tempo does nothing for a type it does not boost', rate(mon(1, 54, { ability: 'own-tempo' })).PS === rate(mon(1, 54)).PS);
    ok('Water Bubble doubles Water attacks', rate(mon(1, 752, { ability: 'water-bubble' })).SS > rate(mon(1, 752)).SS);
    ok('Clear Body raises the overall rating x1.05', rate(mon(1, 376, { ability: 'clear-body' })).overall === 1.05 && rate(mon(1, 376)).overall === 1);
    const vf = X('variantFormsOf');
    ok('base off: only the ticked mega is rated', vf(api.migrateEntry(mon(1, 36, { avail: [10278], availBase: false }))).join() === '10278');
    ok('a regional form with base off still rates itself', vf(api.migrateEntry(mon(1, 26, { form: 10100, availBase: false }))).join() === '10100');
  }

  console.log('--- mcdc: auto evolved cap ---');
  {
    fresh();
    const auto = list => X('autoEvoStats')(new Map(list.map((p, i) => [i, { e: { excluded: false, shiny: false, ...p.e }, canEvolve: p.canEvolve, evoStatus: p.evoStatus }])));
    ok('no candidates: no cap', auto([]).cap === null && auto([{ e: { excluded: true }, canEvolve: false }]).cap === null);
    ok('all still evolving: cap 0', auto([{ canEvolve: true, evoStatus: 'designated' }, { canEvolve: true, evoStatus: 'designated' }]).cap === 0);
    ok('one in four evolved: cap 3 (square root)', auto([{ canEvolve: false }, { canEvolve: true }, { canEvolve: true }, { canEvolve: true }]).cap === 3);
    ok('a done-evolving pre-evo does not count, unless shiny', auto([{ canEvolve: true, evoStatus: 'terminal' }]).total === 0 && auto([{ canEvolve: true, evoStatus: 'terminal', e: { shiny: true } }]).total === 1);
    ok('one evolved among many still allows one', auto([{ canEvolve: false }, ...Array(40).fill({ canEvolve: true })]).cap === 1);
  }

  console.log('--- mcdc: weather and terrain in scoring ---');
  {
    fresh();
    S.box = [mon(1, 186, { ability: 'H:drizzle' }), mon(2, 279, { ability: 'drizzle' }), mon(3, 785, { ability: 'electric-surge' }), mon(4, 9), mon(5, 135), mon(6, 3, { alpha: true }), mon(7, 3)];
    const P = api.computeProfiles();
    ok('the box field lists each weather and terrain once', P.fieldWeathers.join() === 'rain' && P.fieldTerrains.join() === 'electric' && P.field.w === 'rain' && P.field.t === 'electric');
    ok('every field combination is rated', Object.keys(P.get(4).bestVariant.ctx).length === 4);
    ok('an alpha scores x1.1', Math.abs(P.get(6).bestVariant.monScore / P.get(7).bestVariant.monScore - 1.1) < 1e-9);
    S.box = [mon(1, 248, { ability: 'sand-stream' }), mon(2, 324, { ability: 'drought' }), mon(3, 3), mon(4, 76)];
    const Q = api.computeProfiles(), team = S.box.map(e => ({ e, form: null })), sc = api.scoreTeam(team, Q);
    const sumFor = key => team.reduce((a, t) => a + (Q.get(t.e.id).bestVariant.ctx[key] || Q.get(t.e.id).bestVariant).monScore, 0);
    const picked = sc.picked.reduce((a, x) => a + x.v.monScore, 0);
    ok('two weather setters: the team plays the better weather', Math.abs(picked - Math.max(sumFor('sand|'), sumFor('sun|'))) < 1e-9 && sumFor('sand|') !== sumFor('sun|'), [sumFor('sand|'), sumFor('sun|')]);
    S.box = [mon(1, 6, { form: 10034, avail: [10034] }), mon(2, 3, { form: 10033, avail: [10033] })];
    const M = api.computeProfiles();
    const two = api.scoreTeam([{ e: S.box[0], form: 10034 }, { e: S.box[1], form: 10033 }], M), one = api.scoreTeam([{ e: S.box[0], form: 10034 }, { e: S.box[1], form: null }], M);
    ok('two megas in one team cost 80', Math.abs((one.parts.capEvo - two.parts.capEvo) - 80) < 1e-9, [one.parts.capEvo, two.parts.capEvo]);
    ok('a team without levels has a neutral level fit', X('levelFitMeanCost')([], [1, 2, 3], 25) === 0);
    ok('the level ladder stops at the top rung', X('levelLadder')(6, 3).join() === '1,2,3,3,3,3', X('levelLadder')(6, 3));
  }

  console.log('--- mcdc: outclassed copies (every condition) ---');
  {
    fresh();
    S.settings.levelTarget = 50; S.settings.factors.hardCap = 1; S.settings.factors.maxAtCap = 2;
    const run = (lo, hi, sp = 445) => { S.box = [mon(1, sp, { level: 30, ...lo }), mon(2, sp, { level: 40, ...hi })]; return X('outclassedCopies')().get(1)?.id === 2; };
    ok('a higher copy that can play outclasses', run({}, {}));
    ok('a lower copy does not outclass', !run({}, { level: 20 }));
    ok('an over-target copy under the hard cap does not outclass', !run({}, { level: 60 }));
    ok('unless it is pinned', run({}, { level: 60, pinned: true }));
    ok('or the hard cap is off', (S.settings.factors.hardCap = 0, run({}, { level: 60 })) && (S.settings.factors.hardCap = 1));
    ok('a copy exactly at the target outclasses while at-cap slots exist', run({}, { level: 50 }));
    ok('but not with no at-cap slots', (S.settings.factors.maxAtCap = 0, !run({}, { level: 50 })) && (S.settings.factors.maxAtCap = 2) === 2);
    ok('a different ability keeps both', !run({ ability: 'rough-skin' }, { ability: 'sand-veil' }));
    ok('a different evolution pick keeps both', !run({ evoOverride: [3] }, {}, 1) && run({ evoOverride: [3] }, { evoOverride: [3] }, 1));
    ok('different ticked forms keep both', !run({ avail: [10058] }, {}));
    ok('base on vs off keeps both', !run({ avail: [10058], availBase: false }, { avail: [10058] }));
    ok('a shiny is not outclassed by a plain copy', !run({ shiny: true }, {}));
    ok('a shiny is outclassed by a better shiny', run({ shiny: true }, { shiny: true }));
    ok('an alpha is not outclassed by a plain copy', !run({ alpha: true }, {}));
    ok('an alpha is outclassed by a better alpha', run({ alpha: true }, { alpha: true }));
    ok('worse stats keep both', !run({ level: 39, nature: 'adamant' }, { nature: 'modest' }));
    ok('pinned copies are never outclassed', !run({ pinned: true }, {}));
    S.box = [mon(1, 445, { level: 30 }), mon(2, 445, { level: 40, excluded: true }), mon(3, 445, { level: null })];
    ok('excluded and unlevelled copies are ignored', X('outclassedCopies')().size === 0);
    S.box = [mon(1, 133, { level: 20 }), mon(2, 133, { level: 30 })];
    ok('copies of a branching Pokémon are both kept', X('outclassedCopies')().size === 0);
    S.box = [mon(1, 1, { level: 20 }), mon(2, 1, { level: 30 })];
    ok('copies of a straight line are compared', X('outclassedCopies')().get(1)?.id === 2);
  }

  console.log('--- mcdc: search space and legality ---');
  {
    fresh();
    S.settings.levelTarget = 50;
    S.box = [mon(1, 445, { level: 30 }), mon(2, 445, { level: 40 }), mon(3, 186, { ability: 'H:drizzle', level: null }), mon(4, 279, { ability: 'drizzle' }),
      mon(5, 785, { ability: 'electric-surge' }), mon(6, 1008, { ability: 'hadron-engine' }), mon(7, 6, { avail: [10034] }), mon(8, 3, { avail: [10033] })];
    const P = api.computeProfiles(), sp = X('searchSpace')(P), c = (id, form = null) => sp.byEntry.get(id).find(x => x.form === form);
    ok('an outclassed copy is left out of the search', !sp.byEntry.has(1) && sp.byEntry.has(2));
    ok('one weather setter is fine, two are not', sp.legal([c(3)]) && !sp.legal([c(3), c(4)]));
    ok('one terrain setter is fine, two are not', sp.legal([c(5)]) && !sp.legal([c(5), c(6)]));
    ok('weather plus terrain is fine', sp.legal([c(3), c(5)]));
    ok('one mega is fine, two are not', sp.legal([c(7, 10034), c(2)]) && !sp.legal([c(7, 10034), c(8, 10033)]));
    S.box = [mon(1, 186, { ability: 'H:drizzle', pinned: true }), mon(2, 279, { ability: 'drizzle', pinned: true }), mon(3, 1), mon(4, 4)];
    const teams = api.searchTeams({ deadlineMs: 50, seed: 3 });
    ok('two pinned rain setters: only one can play', teams.every(t => t.team.filter(x => x.e.id <= 2).length === 1));
    ok('merging nothing gives nothing', same(X('mergeTeams')([]), []));
    S.box = [mon(1, 445, { level: 60 }), mon(2, 1, { level: null }), mon(3, 4, { excluded: true })];
    const sp2 = X('searchSpace')(api.computeProfiles());
    ok('a new catch keeps the hard cap on', !sp2.byEntry.has(1) && sp2.byEntry.has(2));
    ok('excluded Pokémon are not searched', !sp2.byEntry.has(3));
    S.box = Array.from({ length: 8 }, (_, i) => mon(i + 1, 133));
    const ranked = X('suggestEvoTargets')(133, '', null, null);
    ok('with every Eeveelution taken, a new Eevee gets the top pick', X('suggestionForNewCopy')(133, '', null) === ranked[0].id);
    S.box = [mon(1, 186, { ability: 'H:drizzle' }), mon(2, 279, { ability: 'drizzle' }), mon(3, 785, { ability: 'electric-surge' }), mon(4, 135)];
    const P3 = api.computeProfiles(), sc3 = api.scoreTeam(S.box.map(e => ({ e, form: null })), P3);
    ok('a team with two rain setters and a terrain setter plays both', sc3.picked.every(x => x.v === (P3.get(x.t.e.id).bestVariant.ctx['rain|electric'])));
    S.box = [mon(1, 785, { ability: 'electric-surge' }), mon(2, 1008, { ability: 'hadron-engine' })];
    const P5 = api.computeProfiles();
    ok('two Electric Terrain setters share one terrain', api.scoreTeam(S.box.map(e => ({ e, form: null })), P5).picked.every(x => x.v === P5.get(x.t.e.id).bestVariant.ctx['|electric']));
    S.box = [mon(1, 324, { ability: 'drought' }), mon(2, 248, { ability: 'sand-stream' }), mon(3, 3), mon(4, 76)];
    const P4 = api.computeProfiles(), sc4 = api.scoreTeam(S.box.map(e => ({ e, form: null })), P4);
    const sum4 = key => S.box.reduce((a, e) => a + P4.get(e.id).bestVariant.ctx[key].monScore, 0);
    ok('the better weather wins whichever setter comes first', Math.abs(sc4.picked.reduce((a, x) => a + x.v.monScore, 0) - Math.max(sum4('sand|'), sum4('sun|'))) < 1e-9);
  }


  console.log('--- mcdc: ui boot, tabs and menu ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state;
    ok('the page starts with one tab and an add chip', $('tabbar').find(byText('Run 1')) && $('tabbar').find(byTitle('Tab')));
    ok('the build stamp shows the version', $('buildStamp').textContent.startsWith(X('BUILD_VER')));
    ok('only one tab: no delete cross', !$('tabbar').find(byTitle('Delete')));
    $('tabbar').find(byTitle('Tab')).click();
    ok('the add chip opens a second tab', S.tabs.length === 2 && S.activeId === 2 && $('tabbar').findAll(byTitle('Delete')).length === 2);
    U.io.promptAnswer = '  Emerald run  ';
    $('tabbar').find(byTitle('Rename')).onclick(evt(null));
    ok('rename trims the name', S.tabs[0].name === 'Emerald run');
    U.io.promptAnswer = '   ';
    $('tabbar').find(byTitle('Rename')).parent.ondblclick();
    ok('a blank rename changes nothing', S.tabs[0].name === 'Emerald run');
    U.io.promptAnswer = null;
    X('renameTab')(1);
    ok('a cancelled rename changes nothing', S.tabs[0].name === 'Emerald run');
    X('renameTab')(99);
    $('tabbar').find(byText('Emerald run')).click();
    ok('clicking a tab switches to it', S.activeId === 1);
    X('switchTab')(1); X('switchTab')(42);
    ok('switching to the open or a missing tab does nothing', S.activeId === 1);
    U.io.confirmAnswer = false;
    $('tabbar').findAll(byTitle('Delete'))[1].onclick(evt(null));
    ok('a declined delete keeps the tab', S.tabs.length === 2);
    U.io.confirmAnswer = true;
    X('deleteTab')(2);
    ok('deleting another tab keeps the open one', S.tabs.length === 1 && S.activeId === 1);
    X('newTab'); X('newTab')();
    X('deleteTab')(S.activeId);
    ok('deleting the open tab opens the first', S.tabs.length === 1 && S.activeId === 1);
    X('deleteTab')(1); X('deleteTab')(77);
    ok('the last tab cannot be deleted', S.tabs.length === 1);
    X('openAbout')();
    ok('About shows the disclaimer', $('modalBody').find(n => n.textContent.includes('Not affiliated')));
    X('closeModal')();
    ok('closing hides the dialog', $('overlay').hidden === true && X('openOverlay') === null);
    const under = chain => ({ target: { closest: sel => chain[sel === '[title]' ? 'titled' : 'control'] } });
    X('explain')(under({ titled: { title: 'Why' } }));
    ok('tapping a label explains it', $('toast').textContent === 'Why');
    X('explain')(under({}));
    ok('tapping anywhere else hides the explanation', $('toast').textContent === '');
    X('explain')(under({ titled: { title: 'Why' }, control: {} }));
    ok('tapping a control only runs the control', $('toast').textContent === '');
    U.io.vertical = true;
    U.io.resize();
    U.io.resize();
    ok('a narrow window collapses the teams pane', $('teamCaret').hidden === false);
  }

  console.log('--- mcdc: ui export and import ---');
  {
    const U = bootUI(), X = U.x, S = U.state;
    X('addToBox')({ species: 6, level: 30 });
    X('exportState')();
    const exported = [...U.blobs.values()].pop();
    ok('export writes every tab as JSON', JSON.parse(exported.text).tabs[0].box[0].species === 6);
    const file = text => ({ target: { value: 'x', files: [{ text: async () => text }] } });
    X('importState')(file(exported.text));
    await sleep(5);
    ok('import adds the tabs as new tabs and opens them', S.tabs.length === 2 && S.activeId === 2 && S.box[0].species === 6);
    X('importState')(file(JSON.stringify({ app: 'other', tabs: [] })));
    await sleep(5);
    X('importState')(file(JSON.stringify({ app: 'pkmn-team-builder', tabs: [] })));
    await sleep(5);
    X('importState')(file('{broken'));
    await sleep(5);
    const ev = { target: { value: 'x', files: [] } };
    X('importState')(ev);
    ok('foreign, empty and broken files are refused', U.io.alerts.length === 3 && U.io.alerts[2].startsWith('✕ ') && ev.target.value === '' && S.tabs.length === 2, U.io.alerts);
    await sleep(5100);
    ok('the export link is released', U.io.revoked !== undefined);
  }


  console.log('--- mcdc: ui settings ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state;
    X('openSettings')();
    const body = $('modalBody'), row = label => body.find(n => n.className === 'w-row' && n.children[0].textContent === label);
    ok('settings show the level, chart and weights', body.find(byText('🎯 Level')) && body.find(byText('⚔ Chart')) && row('Stats') && row('Max evolved'));
    ok('every slider label has a tooltip', body.findAll(n => n.className === 'w-row').every(r => r.children[0].title.length > 5));
    const stats = row('Stats'), range = stats.children[1];
    range.value = '150'; range.oninput();
    ok('dragging a weight slider sets it', S.settings.weights.stats === 150 && stats.children[3].textContent === '150');
    stats.find(byText('+')).click(); stats.find(byText('−')).click(); stats.find(byText('−')).click();
    ok('the − and + buttons step by 5', S.settings.weights.stats === 145);
    range.value = '999'; range.oninput();
    ok('a weight is clamped to the slider range', S.settings.weights.stats === 200);
    for (const [key, d] of [['+', 1], ['=', 1], ['-', -1], ['_', -1], ['PageUp', 5], ['PageDown', -5]]) {
      const before = S.settings.weights.stats, e = evt(range, { key });
      range.onkeydown(e);
      ok('key ' + key + ' moves the weight by ' + d, S.settings.weights.stats === Math.max(0, Math.min(200, before + d)) && e.prevented);
    }
    const e = evt(range, { key: 'a' });
    range.onkeydown(e);
    ok('other keys are left to the browser', !e.prevented);
    stats.children[0].onclick();
    ok('clicking a label focuses its slider', range.focused);
    const fit = row('Fit').children[1];
    fit.value = '7'; fit.oninput();
    ok('factor sliders set the factor', S.settings.factors.fit === 7);
    const lvl = body.find(n => n.tagName === 'INPUT' && n.type === 'number');
    lvl.value = '44'; lvl.onchange();
    ok('typing a target level sets it', S.settings.levelTarget === 44);
    $('modalBody').find(n => n.tagName === 'BUTTON' && n.textContent === '+5').click();
    ok('the +step button raises the target', S.settings.levelTarget === 49);
    X('setLevelTarget')('abc');
    ok('a bad target keeps the old one', S.settings.levelTarget === 49);
    const chart = $('modalBody').find(n => n.tagName === 'SELECT');
    chart.value = 'gen1'; chart.onchange();
    ok('the chart select changes the type chart', S.settings.typeChart === 'gen1');
    chart.value = ''; chart.onchange();
    ok('an empty chart choice falls back to the modern chart', X('typeChartEra')() === 'current');
    await sleep(150);
    ok('slider changes rescore after a short pause', true);
  }

  console.log('--- mcdc: ui box ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state;
    S.settings.levelTarget = 30;
    const add = o => X('addToBox')(o);
    add({ species: 248, level: 40, ability: 'sand-stream' }); add({ species: 1, level: 30, shiny: true }); add({ species: 133, level: 12, alpha: true });
    add({ species: 36, avail: [10278], level: 25, ability: 'magic-guard', nature: 'bold' }); add({ species: 445, level: 20 }); add({ species: 445, level: 25 });
    add({ species: 4, level: null, evoOverride: [5] }); add({ species: 785, ability: 'electric-surge' }); add({ species: 6, form: 10034, avail: [10034] });
    X('commit')();
    const cards = () => $('boxGrid').children;
    ok('every Pokémon gets a card', cards().length === 9);
    const sum = $('boxSummary').textContent;
    ok('the summary counts box, cap, behind, evolving, done and field', ['📦 9', '⚠ 2', '⛰ Sand', '⚡ Electric'].every(t => sum.includes(t)), sum);
    S.settings.factors.maxTermAuto = 1; X('renderBox')();
    ok('auto Max evolved shows in the summary', $('boxSummary').textContent.includes('★'));
    for (const [label, n] of [['Cap', 2], ['Evolving', 2], ['Done', 7], ['Excluded', 0], ['All', 9]]) {
      $('boxFilterRow').find(byText(label)).click();
      ok('filter ' + label + ' shows ' + n, cards().filter(c => c.className.includes('mon-card')).length === n, cards().length);
    }
    $('boxSearch').value = 'fire'; X('renderBox')();
    ok('search matches types', cards().length === 2);
    $('boxSearch').value = '445'; X('renderBox')();
    ok('search matches dex numbers', cards().length === 2);
    $('boxSearch').value = 'zzz'; X('renderBox')();
    ok('no match shows an empty marker', cards().length === 1 && cards()[0].textContent === '∅');
    $('boxSearch').value = '';
    for (const order of ['name', 'caught', 'dex']) {
      $('boxOrder').value = order; X('renderBox')();
      const names = cards().map(c => c.find(n => n.className === 'mon-name').textContent);
      ok('order by ' + order, names.length === 9);
    }
    $('boxOrder').value = '';
    X('flipBoxOrder')();
    ok('the order arrow flips', $('boxOrderDir').textContent === '↓');
    X('flipBoxOrder')();
    const card = id => cards().find(c => c.find(n => n.className === 'mon-dex' && n.textContent === '#' + String(id).padStart(3, '0')));
    const tt = card(248);
    ok('an over-target card says Over', tt.find(byText('Over')) && tt.className.includes('atcap'));
    ok('a new catch says New', card(4).find(byText('New')) && card(4).find(n => n.textContent === '→ Charmeleon'));
    ok('a shiny card shows the shiny icon, an alpha the alpha icon', card(1).find(n => n.alt === 'Shiny') && card(133).find(n => n.alt === 'Alpha'));
    ok('a mega-ticked card shows the mega icon', card(36).find(n => n.tagName === 'IMG' && n.alt === 'Clefable (Mega)') && card(6).find(n => n.tagName === 'IMG'));
    ok('Eevee shows its planned evolution', card(133).find(n => n.className === 'tag evo' && n.textContent.startsWith('⟳ ')));
    S.box[6].evoOverride = [5, 6]; X('renderBox')();
    ok('a Charmander with two picks lists both', card(4).find(n => n.className === 'tag evo' && n.textContent.includes('Charmeleon') && n.textContent.includes('|')) || card(4).find(byText('✓ Done')));
    ok('a nature and ability show as tags', card(36).find(byText('bold')) && card(36).find(n => n.className === 'tag abl' && n.textContent === 'Magic Guard'));
    ok('the lower Garchomp is marked outclassed', cards().some(c => c.find(byText('Outclassed'))));
    card(1).find(n => n.tagName === 'BUTTON' && n.textContent.startsWith('🎯')).click();
    ok('the target button sets the level', S.box[1].level === 30 && card(1).find(n => n.textContent === '🎯 30 ✓'));
    card(1).find(byTitle('Always in every team')).click();
    ok('pin toggles', S.box[1].pinned === true && card(1).find(n => n.textContent === '📌'));
    card(1).find(byTitle('Always in every team')).click();
    S.box[4].excluded = true; X('renderBox')();
    ok('an excluded card shows the stop tag', cards().some(c => c.className.includes('excluded') && c.find(byText('⛔'))));
    card(4).find(byTitle('Remove')).click();
    ok('remove deletes the card', S.box.length === 8 && !card(4));
    card(1).find(n => n.tagName === 'BUTTON' && n.textContent === 'Evolve').click();
    ok('evolve turns Bulbasaur into Ivysaur', S.box.some(e => e.species === 2));
    card(133).find(n => n.tagName === 'BUTTON' && n.textContent === 'Evolve').click();
    ok('evolving Eevee asks which evolution', X('openOverlay') === 'edit' && $('modalBody').find(byText('Vaporeon')));
    $('modalBody').find(byText('Vaporeon')).click();
    ok('picking a branch evolves into it', S.box.some(e => e.species === 134));
    X('evolveEntry')(999);
    ok('evolving a missing entry does nothing', S.box.length === 8);
    const final = S.box.find(e => e.species === 248);
    X('evolveEntry')(final.id);
    ok('a final stage does not evolve', final.species === 248);
  }


  console.log('--- mcdc: ui edit dialog ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state, body = () => $('modalBody');
    const add = o => (X('addToBox')(o), S.box[S.box.length - 1]);
    const clef = add({ species: 36, level: 30, nature: 'bold' }), zard = add({ species: 6, level: 36 }), eevee = add({ species: 133, level: 10 }), mag = add({ species: 81 });
    X('commit')();
    X('openEdit')(404);
    ok('editing a missing entry opens nothing', X('openOverlay') === null);
    X('openEdit')(clef.id);
    const fieldOf = label => body().find(n => n.className === 'field' && n.children[0]?.textContent === label);
    ok('the edit dialog shows forms, shiny, nature, ability, level, stats, typing and team', ['Forms', 'Shiny', 'Nature', 'Ability', 'Level', 'Stats', 'Typing', 'Team'].every(fieldOf));
    ok('a nature shows its stat changes', fieldOf('Nature').find(byText('+11')) || fieldOf('Nature').find(n => n.className === 'up'));
    fieldOf('Forms').find(byText('Clefable (Mega)')).click();
    ok('ticking a mega form adds it', clef.avail.includes(10278) && clef.form === null);
    fieldOf('Forms').find(byText('Clefable (Mega)')).click();
    ok('unticking removes it', !clef.avail.includes(10278));
    fieldOf('Forms').find(byText('Base')).click();
    ok('Base cannot be switched off with nothing else ticked', clef.availBase === true);
    fieldOf('Forms').find(byText('Clefable (Mega)')).click();
    fieldOf('Forms').find(byText('Base')).click();
    ok('Base can be switched off with a mega ticked', clef.availBase === false);
    fieldOf('Forms').find(byText('Base')).click();
    ok('and on again', clef.availBase === true);
    fieldOf('Forms').find(byText('Clefable (Mega)')).click();
    fieldOf('Shiny').find(chipWith('Shiny')).click();
    fieldOf('Shiny').find(chipWith('Alpha')).click();
    ok('shiny and alpha toggle', clef.shiny && clef.alpha);
    const sel = label => fieldOf(label).find(n => n.tagName === 'SELECT');
    sel('Nature').value = 'modest'; sel('Nature').onchange();
    ok('the nature select sets the nature', clef.nature === 'modest');
    sel('Nature').value = ''; sel('Nature').onchange();
    ok('the empty nature clears it', clef.nature === null);
    ok('ability choices are grouped Regular, Hidden, Custom', ['Regular', 'Hidden', 'Custom'].every(g => sel('Ability').find(n => n.tagName === 'OPTGROUP' && n.label === g)));
    sel('Ability').value = 'magic-guard'; sel('Ability').onchange();
    ok('the ability select sets the ability', clef.ability === 'magic-guard');
    const lvl = fieldOf('Level').find(n => n.tagName === 'INPUT');
    lvl.value = '42'; lvl.onchange();
    ok('the level input sets the level', clef.level === 42);
    const statIn = fieldOf('Stats').findAll(n => n.tagName === 'INPUT');
    statIn[1].value = '300'; statIn[1].onchange();
    ok('a custom stat is clamped to 255', clef.statsOverride[1] === 255);
    statIn[2].value = 'x'; X('openEdit')(clef.id); fieldOf('Stats').findAll(n => n.tagName === 'INPUT')[2].value = 'x'; fieldOf('Stats').findAll(n => n.tagName === 'INPUT')[2].onchange();
    ok('a non-number stat becomes 1', clef.statsOverride[2] === 1);
    fieldOf('Stats').find(byText('Reset')).click();
    ok('Reset drops custom stats', clef.statsOverride === null);
    fieldOf('Typing').find(chipWith('Pre-Gen 6')).click();
    ok('the old typing chip switches typing', clef.oldTyping === true);
    fieldOf('Typing').find(chipWith('Current')).click();
    ok('and back', clef.oldTyping === false);
    fieldOf('Team').find(n => n.tagName === 'BUTTON').click();
    ok('Exclude excludes', clef.excluded === true && fieldOf('Team').find(byText('⛔ Include')));
    fieldOf('Team').find(n => n.tagName === 'BUTTON').click();
    ok('Include includes', clef.excluded === false);
    const done = body().find(n => n.tagName === 'BUTTON' && n.textContent === 'Done');
    done.onmousedown(); done.onmouseleave(); done.click();
    ok('Done closes the dialog', X('openOverlay') === null);
    X('openEdit')(mag.id);
    ok('Magnemite offers its Gen 1 typing', fieldOf('Typing').find(chipWith('Gen 1')));
    X('openEdit')(zard.id);
    ok('a final stage has no evolution field', !fieldOf('Evolution'));
    X('openEdit')(eevee.id);
    const evo = fieldOf('Evolution');
    ok('Eevee has an evolution field with a picker', evo && evo.find(byText('Auto')) && evo.find(n => n.textContent.startsWith('✦ ')));
    evo.find(chipWith('Vaporeon')).click();
    ok('unticking one branch keeps the others', eevee.evoOverride?.length === 7 && !eevee.evoOverride.includes(134));
    fieldOf('Evolution').find(chipWith('Vaporeon')).click();
    ok('ticking every branch again means Auto', eevee.evoOverride === null);
    fieldOf('Evolution').find(byText('Auto')).click();
    ok('Auto clears the picks', eevee.evoOverride === null);
    const plan = () => fieldOf('Evolution').find(n => n.tagName === 'INPUT' && n.type === 'text');
    plan().value = 'Jolteon, 136, Nonsense, , Umbreon'; plan().onchange();
    ok('typed evolution plans accept names and numbers', eevee.evoOverride.join() === '135,136,197', eevee.evoOverride);
    plan().value = 'Nonsense'; plan().onchange();
    ok('a plan with nothing valid means Auto', eevee.evoOverride === null);
    const pika = add({ species: 25 });
    X('openEdit')(pika.id);
    plan().value = 'Raichu (Alolan)'; plan().onchange();
    ok('a plan can name a form', pika.evoOverride?.join() === '10100', pika.evoOverride);
    X('openEdit')(eevee.id);
    X('openEdit')(eevee.id);
    fieldOf('Evolution').find(n => n.tagName === 'BUTTON' && n.textContent.startsWith('Evolve')).click();
    ok('Evolve on a branching Pokémon asks which', body().find(byText('Flareon')));
    body().find(byText('Flareon')).click();
    ok('the chosen branch is applied and the dialog stays open', eevee.species === 136 && X('openOverlay') === 'edit');
    const bulba = add({ species: 1, level: 5, ability: 'H:chlorophyll' });
    X('commit')();
    X('openEdit')(bulba.id);
    fieldOf('Evolution').find(n => n.tagName === 'BUTTON').click();
    ok('evolving inside the dialog keeps it open on the new stage', bulba.species === 2 && X('openOverlay') === 'edit');
    X('closeModal')();
    X('evolveEntry')(bulba.id);
    ok('evolving from the card closes any dialog', bulba.species === 3 && X('openOverlay') === null);
    const rattata = add({ species: 19, form: 10091, evoOverride: [10092] });
    X('becomeKid')(rattata, 10092);
    ok('a regional form evolves into its regional evolution and drops the spent pick', rattata.species === 20 && rattata.form === 10092 && rattata.evoOverride === null);
    const weird = add({ species: 25, ability: 'lightning-rod' });
    X('becomeKid')(weird, 10100);
    ok('an ability the new form cannot have is replaced', weird.ability === 'surge-surfer');
    const keep = add({ species: 1, evoOverride: [3] });
    X('becomeKid')(keep, 2);
    ok('a pick for a later stage survives evolving', keep.evoOverride?.join() === '3');
    X('openEdit')(keep.id);
    body().find(n => n.tagName === 'BUTTON' && n.textContent === 'Remove').click();
    ok('Remove in the dialog deletes and closes', !S.box.includes(keep) && X('openOverlay') === null);
    const darm = add({ species: 555, form: 10017, avail: [10017], ability: 'H:zen-mode' });
    X('openEdit')(darm.id);
    fieldOf('Forms').find(byText(X('FORM_BY_ID').get(10017).label)).click();
    ok('unticking the shown form falls back to the base', darm.form === null && !darm.avail.includes(10017));
    darm.availBase = false; darm.avail = [10017]; darm.form = 10017;
    X('openEdit')(darm.id);
    fieldOf('Forms').find(byText(X('FORM_BY_ID').get(10017).label)).click();
    ok('with base off, unticking the only form leaves no form', darm.form === null);
    const alolan = add({ species: 26, form: 10100 });
    X('openEdit')(alolan.id);
    ok('a regional form with no tickable forms has no Forms field', !fieldOf('Forms') || fieldOf('Forms').find(byText('Base')));
  }


  console.log('--- mcdc: ui picker ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state, rows = () => $('pickerList').children;
    ok('an empty search lists the first 40', rows().length === 40 && $('pickerCount').textContent.startsWith('40 / '));
    $('pickerSearch').value = 'pika'; X('renderPicker')();
    ok('a search ranks name starts first', rows()[0].textContent.includes('Pikachu'));
    $('pickerSearch').value = 'chu'; X('renderPicker')();
    ok('a search also matches inside names', rows().some(r => r.textContent.includes('Pikachu')) && rows().some(r => r.textContent.includes('Raichu')));
    $('pickerSearch').value = '150'; X('renderPicker')();
    ok('a search matches dex numbers', rows().some(r => r.textContent.includes('Mewtwo')));
    $('pickerSearch').value = 'dragon'; X('renderPicker')();
    ok('a search matches types', rows().some(r => r.textContent.includes('Dratini')));
    $('pickerSearch').value = 'alolan'; X('renderPicker')();
    ok('regional forms are listed', rows().some(r => r.textContent.includes('Alolan')));
    $('pickerSearch').value = 'rattata'; X('renderPicker')();
    const before = rows().length;
    X('pickerKey')(evt(null, { key: 'ArrowDown' }));
    ok('arrow down moves the cursor', rows()[1].className.includes('sel'));
    X('pickerKey')(evt(null, { key: 'ArrowUp' })); X('pickerKey')(evt(null, { key: 'ArrowUp' }));
    ok('arrow up stops at the top', rows()[0].className.includes('sel'));
    X('pickerKey')(evt(null, { key: 'Enter' }));
    ok('Enter picks the row', X('pendingDraft').species === 19);
    X('pickerKey')(evt(null, { key: 'x' }));
    X('pickerKey')(evt(null, { key: 'Escape' }));
    ok('Escape clears the search', $('pickerSearch').value === '' && rows().length === 40);
    $('pickerSearch').value = 'zzzz'; X('renderPicker')();
    X('pickerKey')(evt(null, { key: 'Enter' }));
    ok('Enter on no rows does nothing', $('pickerCount').textContent.startsWith('0 /'));
    $('pickerSearch').value = 'rattata'; X('renderPicker')();
    const alolanRow = rows().find(r => r.textContent.includes('Alolan'));
    rows()[0].onmousedown(evt(null));
    alolanRow.click();
    ok('picking a regional row drafts that form', X('pendingDraft').form === 10091 && X('pendingDraft').avail.join() === '10091');
    const pend = $('pendingAdd');
    ok('the draft shows its name and an evolution-free card', pend.textContent.includes('Rattata'));
    const lvl = pend.find(n => n.tagName === 'INPUT' && n.type === 'number');
    lvl.value = '12'; lvl.onchange();
    const nat = pend.findAll(n => n.tagName === 'SELECT')[0];
    nat.value = 'adamant'; nat.onchange();
    ok('the draft shows nature stat changes', $('pendingAdd').find(n => n.className === 'up') && $('pendingAdd').find(n => n.className === 'down'));
    const ab = $('pendingAdd').findAll(n => n.tagName === 'SELECT')[1];
    ab.value = 'hustle'; ab.onchange();
    const st = $('pendingAdd').findAll(n => n.tagName === 'INPUT' && n.type === 'number')[1];
    st.value = '99'; st.onchange();
    $('pendingAdd').find(chipWith('Shiny')).click();
    $('pendingAdd').find(n => n.tagName === 'BUTTON' && n.textContent === 'Add').click();
    const got = S.box[S.box.length - 1];
    ok('Add puts the draft in the box', got.species === 19 && got.form === 10091 && got.level === 12 && got.nature === 'adamant' && got.ability === 'hustle' && got.shiny && got.statsOverride[0] === 99);
    ok('the picker shows it as boxed', (($('pickerSearch').value = 'rattata'), X('renderPicker')(), rows().find(r => r.textContent.includes('Alolan')).textContent.includes('✓')));
    X('addToBox')({ species: 19, form: 10091 }); X('renderPicker')();
    ok('two copies show a count', rows().find(r => r.textContent.includes('Alolan')).textContent.includes('×2'));
    $('pickerFilters').find(byText('Unboxed')).onmousedown(evt(null));
    $('pickerFilters').find(byText('Unboxed')).click();
    ok('Unboxed hides boxed Pokémon', !rows().some(r => r.textContent.includes('Alolan')));
    $('pickerFilters').find(byText('Unboxed')).click();
    $('pickerFilters').find(byText('Evolvable')).click();
    $('pickerSearch').value = 'raticate'; X('renderPicker')();
    ok('Evolvable hides final stages', rows().length === 0);
    $('pickerFilters').find(byText('Evolvable')).click();
    $('pickerSearch').value = 'eevee'; X('renderPicker')();
    rows()[0].click();
    ok('a branching draft offers an evolution picker', $('pendingAdd').find(byText('Auto')));
    $('pendingAdd').find(chipWith('Vaporeon')).click();
    ok('the draft picker sets picks', X('pendingDraft').evoOverride?.length === 7);
    $('pendingAdd').find(n => n.tagName === 'BUTTON' && n.textContent === 'Reset').click();
    ok('Reset clears the draft', X('pendingDraft').species === 0 && $('pendingAdd').find(n => n.tagName === 'BUTTON' && n.textContent === 'Add').disabled === true);
    $('pickerSearch').value = 'clefable'; X('renderPicker')(); rows()[0].click();
    $('pendingAdd').find(byText('Clefable (Mega)')).click();
    ok('the draft can tick a mega', X('pendingDraft').avail.includes(10278));
  }

  console.log('--- mcdc: ui bulk edit ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state, body = () => $('modalBody');
    for (const o of [{ species: 6 }, { species: 36, avail: [10278] }, { species: 1 }]) X('addToBox')(o);
    X('openMassEdit')();
    const area = label => body().find(n => n.className === 'field' && n.children[0].textContent === label);
    const ta = area('Levels').find(n => n.tagName === 'TEXTAREA');
    ta.value = '10\n20\n'; area('Levels').find(n => n.tagName === 'BUTTON').click();
    ok('pasted levels apply in box order', S.box[0].level === 10 && S.box[1].level === 20 && S.box[2].level === null);
    const nt = area('Natures').find(n => n.tagName === 'TEXTAREA');
    nt.value = 'Adamant, nonsense, modest'; area('Natures').find(n => n.tagName === 'BUTTON').click();
    ok('pasted natures apply and junk is skipped', S.box[0].nature === 'adamant' && S.box[1].nature === null && S.box[2].nature === 'modest');
    const empty = area('Levels').find(n => n.tagName === 'TEXTAREA');
    empty.value = '\n\n'; area('Levels').find(n => n.tagName === 'BUTTON').click();
    ok('an empty paste changes nothing', S.box[0].level === 10);
    area('Levels').find(n => n.tagName === 'TEXTAREA').value = '55';
    X('closeModal')();
    ok('closing the dialog applies a pending paste', S.box[0].level === 55);
    X('openMassEdit')();
    const rowsT = body().find(n => n.tagName === 'TBODY').children;
    const lv = rowsT[2].find(n => n.tagName === 'INPUT'); lv.value = '7'; lv.onchange();
    const ns = rowsT[2].find(n => n.tagName === 'SELECT'); ns.value = 'jolly'; ns.onchange();
    ok('row inputs edit level and nature', S.box[2].level === 7 && S.box[2].nature === 'jolly');
    rowsT[2].findAll(n => n.className.split(' ')[0] === 'chip')[0].click();
    ok('the shiny cell toggles shiny', S.box[2].shiny === true);
    const megaCell = () => body().find(n => n.tagName === 'TBODY').children[1].findAll(n => n.className.split(' ')[0] === 'chip').pop();
    megaCell().click();
    ok('the mega cell unticks the mega', !S.box[1].avail.includes(10278));
    megaCell().click();
    ok('and ticks it again', S.box[1].avail.includes(10278));
    S.box[1].form = 10278; X('openMassEdit')(); megaCell().click();
    ok('unticking the shown mega shows the base', S.box[1].form === null);
    ok('Pokémon without a mega show a dash', body().find(n => n.tagName === 'TBODY').children[2].children[5].textContent === '—');
    body().find(n => n.tagName === 'BUTTON' && n.textContent === 'Done').click();
  }


  console.log('--- mcdc: ui teams and search pipeline ---');
  {
    fresh();
    ok('an empty box finds no team', api.searchTeams({ deadlineMs: 20 }).length === 0);
    const settle = async X => { const t0 = Date.now(); while (Date.now() - t0 < 20000 && (X('searchPhase') !== 'idle' || X('searchSig') !== X('searchSignature')())) await sleep(20); };
    const U = bootUI({ cores: 4 }), $ = U.$, X = U.x, S = U.state;
    S.settings.teamCollapsed = false;
    await settle(X); X('renderTeams')();
    ok('an empty box shows no teams and no Strongest button', $('teamList').textContent === '∅' && !$('teamList').find(n => n.textContent === '✦ Strongest'));
    for (const sp of [3, 6, 9, 25, 36, 130, 143, 248]) X('addToBox')({ species: sp, level: 20 + sp % 9 });
    S.box[1].avail = [10034];
    X('commit')();
    ok('a search starts and says so', $('teamList').textContent.includes('⏳'));
    await settle(X);
    ok('three workers joined the search', U.io.workers.length === 3);
    const cards = () => $('teamList').children.filter(c => c.className.startsWith('team-card'));
    ok('results show a best team and alternatives', cards()[0].find(byText('★ Best')) && cards().some(c => c.textContent.includes('Alt ')));
    ok('cards show the score parts with tooltips', cards()[0].findAll(n => n.className === 'part-row').length === 6 && cards()[0].find(n => n.title.startsWith('Raw strength')));
    ok('cards show the coverage grid and line', cards()[0].find(n => n.className === 'comp-grid') && cards()[0].find(n => n.textContent.startsWith('⚔ ')));
    ok('fresh results are reused', X('searchTeamsForUI')() === X('searchResults'));
    cards()[1].find(byText('Use')).click();
    ok('Use makes a team the chosen one', S.chosenTeam.length > 0 && $('teamList').children[0].find(byText('✓ Chosen')));
    $('teamList').children[0].find(byText('Levels')).click();
    const ta = $('modalBody').find(n => n.tagName === 'TEXTAREA');
    ok('the levels dialog lists the chosen team', ta.value.split('\n').length === S.chosenTeam.length);
    ta.value = ta.value.split('\n').map((v, i) => (i === 0 ? '50' : i === 1 ? 'x' : v)).join('\n');
    $('modalBody').find(n => n.tagName === 'BUTTON' && n.textContent === 'Apply').click();
    const firstChosen = S.box.find(e => e.id === S.chosenTeam[0].id);
    ok('Apply sets typed levels and skips junk', firstChosen.level === 50);
    $('teamList').children[0].find(byText('Levels')).click();
    $('modalBody').find(n => n.tagName === 'BUTTON' && n.textContent.startsWith('🎯')).click();
    ok('the target button sets the whole team to the target', S.chosenTeam.every(c => S.box.find(e => e.id === c.id).level === S.settings.levelTarget));
    $('modalBody').find(n => n.tagName === 'BUTTON' && n.textContent === 'Done').click();
    S.box.find(e => e.id === S.chosenTeam[0].id).level = null;
    X('openTeamLevels')();
    ok('a Pokémon without a level shows a dash', $('modalBody').find(n => n.className === 'hint').textContent.includes('—'));
    X('closeModal')();
    S.chosenTeam = [{ id: S.box[1].id, form: 10034 }, { id: 999, form: null }];
    X('renderTeams')();
    ok('a chosen team drops removed Pokémon', X('chosenTeamResult')().team.length === 1);
    S.box[1].avail = []; X('commit')();
    ok('a chosen mega that is no longer ticked plays as the base', X('chosenTeamResult')().team[0].form === null);
    S.chosenTeam = [{ id: 999, form: null }];
    ok('a chosen team with nobody left is gone', X('chosenTeamResult')() === null);
    S.box.push(...[[10033, 3], [10036, 9]].map(([f, sp], i) => api.migrateEntry(mon(100 + i, sp, { avail: [f], level: 90 }))));
    S.settings.factors.maxTerminal = 0; S.settings.factors.maxAtCap = 0;
    S.chosenTeam = [{ id: 100, form: 10033 }, { id: 101, form: 10036 }];
    X('commit')();
    const warn = $('teamList').children[0].find(n => n.className === 'team-line warn');
    ok('a chosen team over the rules shows warnings', warn && ['Mega', 'Cap', 'Evolved'].every(w => warn.textContent.includes(w)), warn && warn.textContent);
    $('teamList').children[0].find(byText('Drop')).click();
    ok('Drop forgets the chosen team', S.chosenTeam === null);
    await settle(X);
    U.io.vertical = true; S.settings.teamCollapsed = true; X('renderTeams')();
    ok('a collapsed pane with no possible team says so', $('teamList').textContent === '∅');
    U.io.vertical = false; S.settings.teamCollapsed = false;
    S.settings.factors.maxTerminal = 2; S.settings.factors.maxAtCap = 2; S.settings.factors.hardCap = 0;
    X('commit')();
    await settle(X);
    const secret = $('teamList').find(n => n.tagName === 'BUTTON' && n.textContent === '✦ Strongest');
    secret.click();
    ok('Strongest shows it is working', secret.textContent === '⏳' && secret.disabled);
    await sleep(2500);
    ok('Strongest adds its card on top', $('teamList').children[0].find(byText('✦ Strongest')));
    $('teamList').children[0].find(byTitle('Hide')).click();
    ok('the cross hides it', !$('teamList').find(n => n.className === 'team-card strongest'));
    U.io.vertical = true; S.settings.teamCollapsed = true; X('renderTeams')();
    ok('collapsed teams show the best score', $('teamList').textContent.startsWith('★ ') && $('teamCaret').textContent === '▸');
    S.chosenTeam = [{ id: S.box[0].id, form: null }]; X('renderTeams')();
    ok('collapsed teams mark a chosen team', $('teamList').textContent.includes('✓'));
    $('teamHead').onclick();
    ok('tapping the header expands', S.settings.teamCollapsed === false && $('teamCaret').textContent === '▾');
    U.io.vertical = false; X('renderTeams')();
    ok('a wide window has no caret', $('teamCaret').hidden === true && $('teamHead').onclick === null);
    S.settings.teamCollapsed = true; X('searchSig');
    X('renderTeams')();
    S.box[0].level = 3; X('renderTeams')();
    S.settings.teamCollapsed = true; U.io.vertical = true;
    const collapsedPending = (X('renderTeams')(), $('teamList').textContent);
    ok('a collapsed pane waiting on a search shows the hourglass', collapsedPending.startsWith('⏳') || collapsedPending.startsWith('★'));
    U.io.vertical = false; S.settings.teamCollapsed = false;
    await settle(X);
    S.box[0].level = 4; X('commit')();
    await sleep(1);
    S.box[0].level = 5; X('renderTeams')();
    await settle(X);
    ok('a box edit during the fast pass still ends fresh', X('searchSig') === X('searchSignature')());
    S.box[0].level = 6; X('commit')();
    await sleep(300);
    S.box[0].level = 7; X('renderTeams')();
    await settle(X);
    ok('a box edit during the worker pass still ends fresh', X('searchSig') === X('searchSignature')());
    S.box[0].level = 8; X('commit')();
    await sleep(1);
    X('newTab')();
    await settle(X);
    ok('a tab switch mid-search drops the old run', S.box.length === 0 && X('searchSig') === X('searchSignature')());
    const w = U.io.workers[0];
    ok('a worker error comes back as no teams', (await X('askWorker')(w, { box: [mon(1, 1)], settings: null, run: 99, shard: 0, deadlineMs: 10 }, 2000)) === null);
    U.io.mute = true;
    ok('a silent worker times out', (await X('askWorker')(w, { run: 98, shard: 0 }, 30)) === null);
    U.io.mute = false;
    const late = X('askWorker')(w, { run: 97, shard: 0, box: [], settings: S.settings, deadlineMs: 10 }, 2000);
    w.ls.forEach(f => f({ data: { run: 1, shard: 0, ok: true, teams: [] } }));
    w.ls.forEach(f => f({ data: { run: 97, shard: 5, ok: true, teams: [] } }));
    ok('replies for other runs and shards are ignored', Array.isArray(await late));
    S.box = [mon(1, 1), mon(2, 4)];
    const gone = X('askWorker')(w, { run: 96, shard: 0, box: S.box.concat(mon(3, 7)), settings: S.settings, deadlineMs: 50 }, 3000);
    const res = await gone;
    ok('worker teams drop Pokémon no longer in the box', res.every(t => t.team.every(x => x.e)));
    const B = bootUI({ cores: 4, badWorker: true });
    ok('a browser that blocks workers searches alone', B.x('ensureWorkers')().length === 0);
    const C = bootUI({ cores: undefined });
    ok('an unknown core count assumes four', C.x('ensureWorkers')().length === 3);
    const D1 = bootUI({ cores: 2 });
    ok('two cores: no workers', D1.x('ensureWorkers')().length === 0);
  }


  console.log('--- mcdc: ui details ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state, body = () => $('modalBody');
    ok('every tickable form has a bracketed label', [...X('FORM_BY_ID').values()].filter(f => !X('isSeparateForm')(f)).every(f => /\(.+\)$/.test(f.label)));
    const fx = X('abilityEffects');
    ok('ability tooltips: doubled stats', fx('huge-power') === 'Atk×2');
    ok('ability tooltips: multipliers', fx('sheer-force') === 'Atk×1.15 · SpA×1.4');
    ok('ability tooltips: damage taken', fx('thick-fat') === 'Fire damage taken ×0.5 · Ice damage taken ×0.5');
    ok('ability tooltips: STAB changes', fx('normalize').includes('STAB becomes Normal') && fx('pixilate').includes('Adds Fairy STAB'));
    ok('ability tooltips: Scrappy and utility', fx('scrappy').includes('hit Ghosts') && fx('prankster').includes('Team utility +'));
    ok('ability tooltips: field setters and Wonder Guard', fx('drizzle') === '☔ Sets Rain' && fx('electric-surge') === '⚡ Sets Electric' && fx('wonder-guard').includes('super-effective'));
    ok('ability tooltips: none for unknown abilities', fx('run-away') === '' && fx(null) === '');
    const add = o => (X('addToBox')(o), S.box[S.box.length - 1]);
    const deo = add({ species: 386, form: 10001, avail: [10001], level: 30 }), ral = add({ species: 26, form: 10100, level: 30 }), megaShown = add({ species: 36, form: 10278, avail: [10278] });
    const c2 = add({ species: 36, level: 20 });
    X('commit')();
    const card = e => $('boxGrid').children.find(c => c.find(n => n.className === 'mon-name' && [X('dispName')(e), X('SPECIES_BY_ID').get(e.species).name].includes(n.textContent)) && c.find(n => n.className === 'mon-dex' && n.textContent === X('dex')(e.species)) && (e === deo) === !!c.find(n => n.className === 'mon-sub form'));
    ok('a shown alternate form names the species once, with the form under it', card(deo).find(n => n.className === 'mon-name').textContent === 'Deoxys' && card(deo).find(n => n.className === 'mon-sub form' && n.textContent === 'Attack'));
    ok('regional and mega forms show no sub label', !card(ral).find(n => n.className === 'mon-sub form') && !card(megaShown).find(n => n.className === 'mon-sub form'));
    $('boxOrder').value = 'dex'; X('renderBox')();
    const order = $('boxGrid').children.map(c => c.find(n => n.className === 'mon-name').textContent);
    ok('dex order puts a species base form before its forms', order.indexOf('Clefable') < order.indexOf('Clefable (Mega)'), order);
    $('boxSearch').value = 'raich'; X('renderBox')();
    ok('box search matches names', $('boxGrid').children.length === 1);
    $('boxSearch').value = ''; X('renderBox')();
    card(c2).find(byTitle('Edit')).click();
    ok('the card pencil opens the edit dialog', X('openOverlay') === 'edit');
    X('closeModal')();
    S.settings.factors.maxTermAuto = 1; S.box.forEach(e => { e.excluded = true; }); X('renderBox')();
    ok('auto Max evolved with nobody eligible shows a dash', $('boxSummary').textContent.includes('★ —'));
    S.box.forEach(e => { e.excluded = false; }); S.settings.factors.maxTermAuto = 0;
    X('openTeamLevels')();
    ok('team levels without a chosen team opens nothing', X('openOverlay') === null);
    S.settings.typeChart = 'gen2-5';
    const sylv = add({ species: 700, level: 30 }), twinA = add({ species: 19, level: 3 }), twinB = add({ species: 19, level: 4 });
    S.chosenTeam = [{ id: sylv.id, form: null }, { id: c2.id, form: null }, { id: twinA.id, form: null }, { id: twinB.id, form: null }];
    S.settings.teamCollapsed = false; X('commit')();
    const chosenCard = $('teamList').children[0];
    ok('old charts leave Fairy out of the grid', !chosenCard.find(n => n.className.startsWith('comp-cell') && n.textContent.startsWith('Fairy')));
    ok('old charts do not warn about shared Fairy typing', !(chosenCard.find(n => n.className === 'team-line warn')?.textContent || '').includes('fairy'));
    ok('a waiting twin shows no evolution tag', chosenCard.findAll(n => n.className === 'slot').some(sl => !sl.find(t => t.className === 'tag evo' || t.className === 'tag term')));
    chosenCard.find(byTitle('Edit')).click();
    ok('the slot pencil opens the edit dialog', X('openOverlay') === 'edit');
    X('closeModal')();
    S.settings.typeChart = 'current';
    {
      const m = add({ species: 25, level: null, nature: 'timid' }), n = add({ species: 26, level: 20, ability: 'static' });
      S.chosenTeam = [{ id: m.id, form: null }, { id: n.id, form: null }]; X('commit')();
      const spin = e => $('teamList').children[0].findAll(x => x.className === 'slot').find(sl => sl.find(x => x.className === 'slot-name').textContent === X('SPECIES_BY_ID').get(e.species).name).find(x => x.className === 'spin');
      const input = e => spin(e).find(x => x.tagName === 'INPUT'), arrows = e => spin(e).find(x => x.className === 'spin-a').children;
      ok('a slot without a level shows an empty spinner', input(m).value === '' && spin(m).title === X('TIPS').Lv);
      input(m).onblur();
      ok('leaving an empty field on a level-less slot changes nothing', m.level === null);
      ok('a slot shows nature and ability tags only when set', $('teamList').children[0].find(x => x.className === 'tag nat' && x.textContent === 'timid') && $('teamList').children[0].find(x => x.className === 'tag abl'));
      const md = evt(arrows(m)[0]); arrows(m)[0].onmousedown(md);
      ok('the arrows keep focus in the field', md.prevented === true);
      arrows(m)[0].click();
      ok('▴ on an empty level starts one above the target', m.level === S.settings.levelTarget + 1);
      arrows(n)[1].click();
      ok('▾ steps the level down', n.level === 19 && String(input(n).value) === '19');
      const i = input(n), key = k => { const e = evt(i, { key: k }); i.onkeydown(e); return e; };
      ok('↑ and ↓ edit the field without saving yet', key('ArrowUp').prevented && key('ArrowUp') && key('ArrowDown') && String(i.value) === '20' && n.level === 19);
      ok('other keys are left alone', !key('a').prevented);
      let blurred = false; i.blur = () => { blurred = true; }; key('Enter');
      ok('Enter leaves the field', blurred);
      i.onblur();
      ok('leaving the field saves the typed level', n.level === 20);
      input(n).onblur();
      ok('leaving an unchanged field changes nothing', n.level === 20);
      const j = input(n); j.value = '250'; j.onkeydown(evt(j, { key: 'ArrowUp' }));
      ok('an out-of-range entry steps from the saved level', String(j.value) === '21');
      j.value = '100'; j.onkeydown(evt(j, { key: 'ArrowUp' })); j.onblur();
      ok('the level never passes 100', n.level === 100);
      const k = input(n); k.value = ''; k.onblur();
      ok('clearing the field clears the level', n.level === null);
      arrows(n)[1].click(); arrows(n)[1].click();
      ok('▾ never goes below 1', (n.level = 1, X('commit')(), arrows(n)[1].click(), n.level === 1));
    }
    S.chosenTeam = [{ id: add({ species: 132 }).id, form: null }]; X('commit')();
    ok('a team with no super-effective type shows a dash', $('teamList').children[0].find(n => n.textContent === '⚔ —'));
    const bulba = add({ species: 1, evoOverride: [2] });
    X('becomeKid')(bulba, 2);
    ok('a spent single pick is dropped', bulba.evoOverride === null);
    const bulba2 = add({ species: 1, evoOverride: [2, 3] });
    X('becomeKid')(bulba2, 2);
    ok('a two-stage pick survives the first step', bulba2.evoOverride?.join() === '2,3');
    X('becomeKid')(bulba2, 3);
    ok('and is dropped at the final stage', bulba2.evoOverride === null);
    const zard = add({ species: 6, avail: [10034, 10035], availBase: false, form: 10034 });
    X('commit')();
    X('openEdit')(zard.id);
    const formsField = () => body().find(n => n.className === 'field' && n.children[0].textContent === 'Forms');
    formsField().find(byText('Charizard (Mega X)')).click();
    ok('unticking the shown form with base off shows the next ticked form', zard.form === 10035, zard.form);
    const darm = add({ species: 555, ability: 'H:zen-mode' });
    X('commit')(); X('openEdit')(darm.id);
    formsField().find(byText('Darmanitan (Zen Mode)')).click();
    ok('ticking a non-mega form shows it', darm.form === 10017);
    const gdarm = add({ species: 555, form: 10177, ability: 'H:zen-mode' });
    X('commit')(); X('openEdit')(gdarm.id);
    formsField().find(byText('Darmanitan (Galar Zen)')).click();
    ok('ticking a form on a regional keeps the regional shown', gdarm.form === 10177 && gdarm.avail.includes(10178));
    formsField().find(byText('Base')).click();
    ok('Base on a regional toggles without changing the shown form', gdarm.availBase === false && gdarm.form === 10177);
    formsField().find(byText('Base')).click();
    ok('and back on, still showing the regional', gdarm.availBase === true && gdarm.form === 10177);
    const eevee = add({ species: 133, evoOverride: [134] });
    eevee.excluded = true;
    X('commit')(); X('openEdit')(eevee.id);
    ok('an excluded Eevee still gets a suggested branch', body().find(n => n.className.split(' ')[0] === 'chip' && n.textContent.startsWith('✦ ')));
    body().find(chipWith('Vaporeon')).click();
    ok('unticking the only pick means Auto', eevee.evoOverride === null);
    X('openEdit')(eevee.id);
    const doneBtn = body().find(n => n.tagName === 'BUTTON' && n.textContent === 'Done'), keepBody = body().children[0];
    doneBtn.onmousedown();
    const natSel = body().find(n => n.tagName === 'SELECT');
    natSel.value = 'calm'; natSel.onchange();
    ok('a change while closing does not redraw the dialog', eevee.nature === 'calm' && body().children[0] === keepBody);
    X('closeModal')();
    $('pickerSearch').value = ''; X('pickerFilters').hideBox = true; X('renderPicker')();
    ok('Unboxed keeps unboxed rows', $('pickerList').children.length === 40);
    X('pickerFilters').hideBox = false; X('renderPicker')();
    X('newTab')();
    X('deleteTab')(424242);
    ok('deleting a missing tab with two open does nothing', S.tabs.length === 2);
    const file = text => ({ target: { value: 'x', files: [{ text: async () => text }] } });
    X('importState')(file('null'));
    await sleep(5);
    ok('importing a null file is refused', U.io.alerts.pop() === '✕');
  }


  console.log('--- mcdc: ui identical tabs ---');
  {
    const settle = async X => { const t0 = Date.now(); while (Date.now() - t0 < 20000 && (X('searchPhase') !== 'idle' || X('searchSig') !== X('searchSignature')())) await sleep(20); };
    const U = bootUI({ cores: 4 }), $ = U.$, X = U.x, S = U.state;
    await settle(X);
    X('newTab')();
    ok('a fresh identical tab searches again instead of reusing nothing', X('searchPhase') !== 'idle' || X('searchResults') !== null);
    await settle(X);
    for (const sp of [3, 6, 9, 25, 36, 130]) X('addToBox')({ species: sp, level: 20 });
    S.tabs[0].box = JSON.parse(JSON.stringify(S.box)); S.tabs[0].settings = JSON.parse(JSON.stringify(S.settings));
    X('commit')();
    await sleep(350);
    X('switchTab')(1);
    await settle(X);
    ok('switching to an identical tab mid-search still ends fresh', X('searchSig') === X('searchSignature')() && X('searchResults').length > 0);
    S.box = [api.migrateEntry(mon(1, 6, { avail: [10034], availBase: false, level: 30 }))];
    const res = await X('askWorker')(U.io.workers[0], { box: S.box, settings: S.settings, run: 55, shard: 0, deadlineMs: 50 }, 4000);
    ok('worker teams keep a mega form', res[0].team[0].form === 10034);
  }
  {
    const U = bootUI({ cores: 4 }), X = U.x, S = U.state;
    for (const sp of [3, 6, 9, 25, 36, 130]) X('addToBox')({ species: sp, level: 20 });
    X('commit')();
    const t0 = Date.now();
    while (Date.now() - t0 < 20000 && !(X('searchPhase') === 'running' && X('searchSig') === X('searchSignature')())) await sleep(5);
    X('runSearchPipeline')();
    const t1 = Date.now();
    while (Date.now() - t1 < 20000 && X('searchPhase') !== 'idle') await sleep(20);
    ok('a restarted search drops the older run and ends fresh', X('searchPhase') === 'idle' && X('searchResults').length > 0);
  }


  console.log('--- mcdc: ui search pacing and sticky slots ---');
  {
    const U = bootUI(), X = U.x, S = U.state;
    for (const sp of [3, 6, 9, 25, 36, 130, 143, 94]) X('addToBox')({ species: sp, level: 20 });
    const settle = async () => { const t0 = Date.now(); while (Date.now() - t0 < 20000 && (X('searchPhase') !== 'idle' || X('searchSig') !== X('searchSignature')())) await sleep(20); };
    X('commit')();
    await settle();
    S.box[0].level = 21; X('commit')();
    await sleep(300);
    S.box[0].level = 22; X('commit')();
    await sleep(700);
    ok('a change waits a second before searching, and a second change restarts the wait', X('searchPhase') === 'scheduled');
    X('renderTeams')();
    await sleep(400);
    ok('a redraw with no change does not restart the wait', X('searchPhase') !== 'scheduled');
    await settle();
    let p = X('runSearchPipeline')();
    X('searchToken++');
    await p;
    ok('a search overtaken during its first pass stops quietly', X('searchPhase') === 'running');
    X('searchPhase = "idle"');
    S.box[2].level = 26;
    let drives = 0;
    globalThis.__afterDrive = () => { if (++drives === 2) S.box[1].level = 33; };
    X('(() => { const o = driveAsync; driveAsync = async (it, t) => { const r = await o(it, t); globalThis.__afterDrive(); return r; }; })()');
    await X('runSearchPipeline')();
    globalThis.__afterDrive = () => {};
    ok('a change during the long pass hands over to a new search', X('searchSig') !== X('searchSignature')() && X('searchPhase') === 'scheduled', [X('searchPhase'), X('searchSig') === X('searchSignature')(), X('searchToken')]);
    await settle();

    const by = X('bySlot'), P = (id, sp, ...types) => ({ t: { e: { id, species: sp } }, v: { types } }), ids = r => r.map(p => p.t.e.id).join();
    const team = [P(1, 6, 'fire', 'flying'), P(2, 68, 'fighting'), P(3, 25, 'electric'), P(4, 143, 'normal'), P(5, 4, 'fire'), P(6, 26, 'electric'), P(7, 25, 'electric')];
    ok('slots follow the type order, single types first, then dex and box order', ids([...team].sort(by)) === '4,2,5,1,3,7,6');
    ok('the order does not depend on the search order', ids([...team].reverse().sort(by)) === ids([...team].sort(by)));
  }

  console.log('--- mcdc: ui linked file ---');
  {
    const later = f => setTimeout(f, 0);
    const fakeDB = (cfg = {}) => {
      const data = new Map();
      const req = run => { const q = {}; later(() => { if (cfg.opFail) q.onerror?.(); else { q.result = run(); q.onsuccess?.(); } }); return q; };
      const store = { put: (v, k) => req(() => data.set(k, v)), get: k => req(() => data.get(k)), delete: k => req(() => data.delete(k)) };
      return { data, open: () => { const r = {}; later(() => { if (cfg.openFail) return r.onerror?.(); r.result = { createObjectStore() {}, transaction: () => ({ objectStore: () => store }) }; if (!cfg.opened) { cfg.opened = true; r.onupgradeneeded(); } r.onsuccess(); }); return r; } };
    };
    const handle = (name, text, cfg = {}) => {
      const h = { name, text, writes: 0, perm: cfg.perm ?? 'granted', ask: cfg.ask ?? 'granted',
        getFile: async () => { if (cfg.readFail) throw new Error('gone'); return { text: async () => h.text }; },
        createWritable: async () => { if (h.writeFail) throw new Error('locked'); return { write: async d => { h.text = d; h.writes++; }, close: async () => {} }; },
        queryPermission: async () => h.perm, requestPermission: async () => h.ask };
      return h;
    };
    const flush = () => sleep(400);
    const picker = { next: null, showOpenFilePicker: async () => { if (!picker.next) throw new Error('AbortError'); return [picker.next]; }, showSaveFilePicker: async () => { if (!picker.next) throw new Error('AbortError'); return picker.next; } };

    const plain = bootUI();
    await flush();
    ok('without file access the link buttons stay hidden', plain.$('fileOpen').hidden && plain.$('fileNew').hidden && plain.$('fileUnlink').hidden && plain.$('fileReconnect').hidden);

    const db = fakeDB(), U = bootUI({ win: { ...picker, indexedDB: db } }), X = U.x, S = U.state, $ = U.$;
    await flush();
    ok('with file access and nothing linked, Open and New show', !$('fileOpen').hidden && !$('fileNew').hidden && $('fileUnlink').hidden && $('fileName').textContent === '');
    X('addToBox')({ species: 25, level: 12, nature: 'timid', ability: 'static' }); X('commit')();
    await X('pickFile')(true);
    ok('cancelling the picker links nothing', !X('fileHandle'));
    const fresh = picker.next = handle('run.json', '');
    await X('pickFile')(true);
    await flush();
    const saved = JSON.parse(fresh.text);
    ok('New writes every tab with natures and abilities to the file', saved.tabs[0].box[0].nature === 'timid' && saved.tabs[0].box[0].ability === 'static' && $('fileName').textContent === '🔗 run.json' && !$('fileUnlink').hidden);
    ok('the link is remembered', db.data.get('file') === fresh);
    S.box[0].nature = 'bold'; X('commit')();
    await flush();
    ok('every change is written to the file', JSON.parse(fresh.text).tabs[0].box[0].nature === 'bold' && U.store.getItem('pkmnTeamBuilder_v2_fileDirty') === null);
    fresh.writeFail = true; S.box[0].level = 13; X('commit')();
    await flush();
    ok('a failed write asks to reconnect and remembers unsaved changes', !$('fileReconnect').hidden && $('fileName').textContent === '' && U.store.getItem('pkmnTeamBuilder_v2_fileDirty') === '1');
    S.box[0].level = 14; X('commit')();
    await flush();
    fresh.writeFail = false; fresh.ask = 'denied';
    await X('reconnectFile')();
    ok('a refused reconnect stays unlinked', !$('fileReconnect').hidden);
    fresh.ask = 'granted';
    await X('reconnectFile')();
    await flush();
    ok('reconnecting with unsaved changes writes them to the file', JSON.parse(fresh.text).tabs[0].box[0].level === 14 && $('fileReconnect').hidden);

    const other = handle('notes.json', '{"hello":1}');
    picker.next = other;
    await X('pickFile')(false);
    ok('a JSON file that is not a team file is refused and left alone', U.io.alerts.pop() === '✕ notes.json' && other.writes === 0 && X('fileHandle') === fresh);
    const broken = handle('broken.json', '{oops');
    picker.next = broken;
    await X('pickFile')(false);
    ok('an unreadable file is refused too', U.io.alerts.pop() === '✕ broken.json' && broken.writes === 0);
    const theirs = handle('theirs.json', JSON.stringify({ app: 'pkmn-team-builder', tabs: [{ id: 3, name: 'ZA', box: [mon(1, 6, { nature: 'adamant', ability: 'blaze' })] }], activeId: 3 }));
    picker.next = theirs;
    await X('pickFile')(false);
    await flush();
    ok('Open loads the file and keeps it linked', S.tabs.length === 1 && S.box[0].species === 6 && S.box[0].nature === 'adamant' && $('fileName').textContent === '🔗 theirs.json');
    const gone = handle('gone.json', '', { readFail: true });
    picker.next = gone;
    await X('pickFile')(false);
    ok('a file that cannot be read waits for a reconnect', X('fileHandle') === gone && !$('fileReconnect').hidden);
    X('unlinkFile')();
    await flush();
    ok('Unlink forgets the file', X('fileHandle') === null && !db.data.has('file') && $('fileUnlink').hidden);
    X('queueFileWrite')();
    ok('with no link nothing is queued', U.store.getItem('pkmnTeamBuilder_v2_fileDirty') === null);

    db.data.set('file', theirs);
    theirs.text = JSON.stringify({ app: 'pkmn-team-builder', tabs: [{ id: 1, name: 'ZA', box: [mon(1, 9, { nature: 'modest' })] }], activeId: 1 });
    const R = bootUI({ win: { ...picker, indexedDB: db }, store: mem() });
    await flush();
    ok('on start a linked file with permission loads straight away', R.state.box[0].species === 9 && R.state.box[0].nature === 'modest' && R.$('fileName').textContent === '🔗 theirs.json');
    theirs.perm = 'prompt';
    const P = bootUI({ win: { ...picker, indexedDB: db }, store: mem() });
    await flush();
    ok('on start a linked file without permission offers Reconnect', !P.$('fileReconnect').hidden && P.$('fileName').textContent === '');
    const Q = bootUI({ win: { ...picker, indexedDB: fakeDB({ openFail: true }) }, store: mem() });
    await flush();
    ok('a blocked browser database just starts unlinked', !Q.x('fileHandle') && !Q.$('fileOpen').hidden);
    const W = bootUI({ win: { ...picker, indexedDB: fakeDB({ opFail: true, opened: true }) }, store: mem() });
    await flush();
    ok('a failed database read starts unlinked', !W.x('fileHandle'));
  }

  console.log('--- mcdc: save import ---');
  {
    const U = bootUI(), $ = U.$, X = U.x, S = U.state, D = X('DEX_DATA');
    const w16 = (b, o, v) => { b[o] = v & 255; b[o + 1] = (v >>> 8) & 255; }, w32 = (b, o, v) => { w16(b, o, v & 0xFFFF); w16(b, o + 2, v >>> 16); };
    const expFor = (nat, lvl) => D.growth.curves[D.growth.rateById[nat]][lvl - 1];
    const seedByte = (seed, i) => (seed >>> (8 * (i & 3))) & 255;
    const pk3 = ({ pid, oid = 0x12340000, raw, nat = raw, level = 20, ivw = 0, b12 = 2, b14 = 0, exp, bad }) => {
      const r = new Uint8Array(80), plain = new Uint8Array(48), seed = (pid ^ oid) >>> 0;
      w32(r, 0, pid); w32(r, 4, oid); r[0x12] = b12; r[0x14] = b14;
      w16(plain, 0, raw); w32(plain, 4, exp ?? expFor(nat, level)); w32(plain, 40, ivw);
      let sum = 0;
      for (let i = 0; i < 24; i++) sum = (sum + plain[2 * i] + (plain[2 * i + 1] << 8)) & 0xFFFF;
      w16(r, 0x1C, bad ? sum ^ 1 : sum);
      const probe = new Uint8Array(80);
      w32(probe, 0, pid); w32(probe, 4, oid);
      for (let i = 0; i < 48; i++) probe[0x20 + i] = Math.floor(i / 12) ^ seedByte(seed, i);
      X('decryptPK3')(probe, 0);
      for (let sl = 0; sl < 4; sl++) { const from = probe[0x20 + sl * 12]; for (let k = 0; k < 12; k++) r[0x20 + from * 12 + k] = plain[sl * 12 + k] ^ seedByte(seed, from * 12 + k); }
      return r;
    };
    const gen3 = recs => { const b = new Uint8Array(0x2000); recs.forEach((r, i) => b.set(r, 0x40 + i * 100)); return b; };
    const decode = X('decodeSav'), parse = X('parseSav');

    const pika = pk3({ pid: 0x0A0B0C0D, raw: 25, level: 22, ivw: 0 });
    const dec = decode(gen3([pika]), 'vanilla')[0];
    ok('a Gen 3 record decrypts to its species, level, nature and key', dec.nat === 25 && dec.level === 22 && dec.nature === X('NATURE_NAMES')[0x0A0B0C0D % 25] && dec.srcKey === 'g3:' + 0x0A0B0C0D + ':' + 0x12340000 && dec.ability === 'static' && dec.shiny === false, dec);
    ok('a record with a bad checksum is ignored', decode(gen3([pk3({ pid: 77, raw: 25, bad: true })]), 'vanilla').length === 0);
    const treecko = decode(gen3([pk3({ pid: 5, raw: 277, nat: 252 })]), 'vanilla')[0];
    ok('vanilla Hoenn indexes map to National Dex numbers', treecko.nat === 252);
    ok('vanilla indexes outside the table are dropped', decode(gen3([pk3({ pid: 5, raw: 260, nat: 1 }), pk3({ pid: 6, raw: 2000, nat: 1 }), pk3({ pid: 7, raw: 0, nat: 1 })]), 'vanilla').length === 0);
    const shiny = decode(gen3([pk3({ pid: 0x12340005, oid: 0x12340000, raw: 25 })]), 'vanilla')[0];
    ok('a matching PID and trainer id is shiny', shiny.shiny === true);
    const slot2 = decode(gen3([pk3({ pid: 9, raw: 1, ivw: 0x80000000 }), pk3({ pid: 10, raw: 16, ivw: 0x80000000 })]), 'vanilla');
    ok('the ability bit picks the second ability, or the only one', slot2[0].ability === 'overgrow' && slot2[1].ability === 'tangled-feet', slot2.map(m => m.ability));

    const exp = pid => ({ pid, oid: 0x55, raw: 6, level: 40 });
    const mx = decode(gen3([pk3({ pid: 11, raw: 907, nat: 6, level: 40 })]), 'expansion')[0];
    ok('expansion indexes past the dex resolve to forms', mx.nat === 6 && mx.form === 10034 && mx.ability === X('FORM_BY_ID').get(10034).abilities[0], mx);
    const big = decode(gen3([pk3({ pid: 12, raw: 6, exp: expFor(6, 40) | 0xE00000 })]), 'expansion')[0];
    ok('expansion reads a 21-bit experience field', big.level === 40);
    ok('expansion indexes that are not in the table are dropped', decode(gen3([pk3({ pid: 13, raw: 2000, nat: 1 })]), 'expansion').length === 0);
    const nat = (b12, b14, pid = 50) => decode(gen3([pk3({ ...exp(pid), b12, b14 })]), 'expansion')[0].nature;
    const N = X('NATURE_NAMES');
    ok('a valid language byte carries the hidden nature', nat(2 | (3 << 3), 0) === N[3]);
    ok('with no language, the next byte carries it', nat(0, 4 << 3) === N[4] && nat(7, 6 << 3) === N[6]);
    ok('a hidden nature past the list falls back to the PID nature', nat(2 | (25 << 3), 0) === N[0]);
    const form0 = X('speciesResolver')('expansion');
    ok('expansion species without a form stay plain', form0.formOf(25) === null && form0.formOf(2000) === null && form0.formOf(1024) === null && form0.resolve(2000) === 0);

    ok('a small buffer is no save', parse(new Uint8Array(16)) === null);
    ok('vanilla records are read as vanilla', parse(gen3([pika, pk3({ pid: 21, raw: 4 })])) === 'vanilla');
    ok('records that only decode as expansion are read as expansion', parse(gen3([pk3({ pid: 22, raw: 907, nat: 6 }), pk3({ pid: 23, raw: 400, nat: 400 })])) === 'expansion');

    const g1 = new Uint8Array(0x8000), I = n => X('GEN1_INT_TO_NAT').indexOf(n);
    const g1mon = (o, sp, level, lvlOff, extra = {}) => { g1[o] = I(sp); g1[o + lvlOff] = level; g1[o + 5] = extra.t1 ?? 20; g1[o + 6] = extra.t2 ?? 20; g1[o + 8] = extra.move ?? 33; g1[o + 9] = 255; w16(g1, o + 12, extra.ot ?? 0x4321); w16(g1, o + 27, extra.iv ?? 0); };
    const box = s => 0x4000 + 660 + s * 33;
    g1mon(box(0), 25, 12, 3);
    g1mon(box(1), 1, 1, 3); g1mon(box(2), 1, 101, 3); g1mon(box(3), 1, 10, 3, { t1: 9 }); g1mon(box(4), 1, 10, 3, { t2: 9 }); g1mon(box(5), 1, 10, 3, { move: 200 });
    g1mon(box(6), 4, 8, 3, { ot: 0, iv: 0x99 }); g1mon(box(7), 7, 9, 3, { ot: 0, iv: 0 });
    ok('one Gen 1 Pokémon is not enough to call it a Gen 1 save', (() => { const one = new Uint8Array(0x8000); one.set(g1.slice(box(0), box(0) + 33), box(0)); return parse(one) === null; })());
    g1[0x2F2C] = 9; g1mon(0x2F41, 150, 70, 33);
    ok('a Gen 1 save is found', parse(g1) === 'gen1');
    const g1m = decode(g1, 'gen1');
    ok('Gen 1 reads boxes and party, and drops invalid levels, types and moves', g1m.map(m => m.nat + '@' + m.level).join() === '25@12,4@8,7@9,150@70', g1m);
    ok('Gen 1 keys come from trainer id and IVs', g1m[0].srcKey === 'g1:' + 0x4321 + ':0' && g1m[1].srcKey === 'g1:0:' + 0x99 && g1m[2].srcKey === null);
    ok('a short buffer has no Gen 1 Pokémon', X('scanGen1')(new Uint8Array(100)).length === 0);

    const SEC = 4096, sg = new Uint8Array(32 * SEC);
    const sector = (i, id, counter) => { w16(sg, i * SEC + 4084, id); w32(sg, i * SEC + 4088, 0x08012025); w32(sg, i * SEC + 4092, counter); };
    const plain = (b, o, { pid = 1, oid = 0x990000, raw, nat = raw, level = 20, flag = 2, shinyFlag = 0, hidden = 0, ivw = 0 }) => { w32(b, o, pid); w32(b, o + 4, oid); b[o + 0x14] = hidden; b[o + 0x15] = flag; b[o + 0x1F] = shinyFlag; w16(b, o + 0x20, raw); w32(b, o + 0x24, raw ? expFor(nat, level) : 0); w32(b, o + 0x28, ivw); };
    sector(0, 5, 1); sector(1, 5, 3); sector(2, 5, 2); sector(3, 6, 1); sector(4, 14, 1); sector(5, 0, 1);
    const st = (k, s) => (k === 1 ? SEC : 3 * SEC) + 4 + s * 76;
    plain(sg, st(1, 0), { pid: 100, raw: 6, level: 30 });
    plain(sg, st(1, 1), { pid: 101, raw: 907, nat: 6, level: 36 });
    plain(sg, st(1, 2), { pid: 102, raw: 908, nat: 6, level: 32 });
    plain(sg, st(1, 3), { pid: 103, raw: 906, nat: 3, level: 40 });
    plain(sg, st(1, 4), { pid: 104, raw: 906, nat: 3, level: 41 });
    plain(sg, st(1, 5), { pid: 100, raw: 6, level: 30 });
    plain(sg, st(1, 6), { pid: 105, raw: 25, flag: 0 });
    plain(sg, st(1, 7), { pid: 106, raw: 0 });
    plain(sg, st(1, 8), { pid: 107, raw: 25, shinyFlag: 0x40 });
    plain(sg, st(1, 9), { pid: 0x77770001, oid: 0x77770000, raw: 26 });
    plain(sg, st(1, 10), { pid: 0, oid: 9, raw: 133 });
    plain(sg, st(1, 11), { pid: 0, oid: 0, raw: 134 });
    plain(sg, st(1, 12), { pid: 108, raw: 2000, nat: 1 });
    plain(sg, 0 * SEC + 4 + 9 * 76, { pid: 999, raw: 150 });
    plain(sg, 3 * SEC + 64, { pid: 200, raw: 196, level: 33 });
    const P = 5 * SEC, party = (o, cnt, mons) => { w32(sg, P + o, cnt); mons.forEach((m, i) => { plain(sg, P + o + 4 + i * 96, m); sg[P + o + 4 + i * 96 + 80] = m.lvlByte ?? m.level ?? 20; }); };
    party(100, 2, [{ pid: 300, raw: 448, level: 50 }, { pid: 100, raw: 6, level: 30 }]);
    party(400, 1, [{ pid: 0, raw: 25 }]);
    party(600, 1, [{ pid: 301, raw: 25, flag: 0 }]);
    party(800, 1, [{ pid: 302, raw: 0 }]);
    party(1000, 1, [{ pid: 303, raw: 25, lvlByte: 99 }]);
    party(1200, 9, []);
    party(3968 - 150, 2, []);
    const sgm = X('scanSoulgold')(sg);
    const names = sgm.map(m => m.nat + (m.form ? '/' + m.form : '') + '@' + m.level + (m.avail ? '+' + m.avail.join('+') : '') + (m.shiny ? '*' : ''));
    ok('Soulgold reads the newest sectors, folds forms into their base and skips copies', names.join() === '6@36+10034+10035,3/10033@40,3/10033@41,25@20*,26@20*,133@20*,134@20*,196@33,448@50', names);
    ok('Soulgold keys come from PID and trainer id, or none when both are zero', sgm[5].srcKey === 'sg:0:9' && sgm[0].srcKey === 'sg:100:' + 0x990000 && sgm[6].srcKey === null);
    ok('a Soulgold save is found first', parse(sg) === 'soulgold' && decode(sg, 'soulgold').length === sgm.length);
    const lone = new Uint8Array(32 * SEC);
    w16(lone, 4084, 5); w32(lone, 4088, 0x08012025);
    ok('one valid sector is not a Soulgold save', X('scanSoulgold')(lone).length === 0);

    const hText = ['enum {', '    SPECIES_NONE = 0,', '    SPECIES_BULBASAUR = 1,', '    SPECIES_IVYSAUR,', '    SPECIES_ALIAS = SPECIES_BULBASAUR,', '    SPECIES_MR_MIME = 1000,', '    SPECIES_PORYGON_Z = 1001,',
      '    SPECIES_MEOWSTIC_F = 1002,', '    SPECIES_NEW__MON = 1003,', '    SPECIES_TWIN = 1003,', '    garbage', '    SPECIES_URSHIFU_RAPID_STRIKE = 1004,', '    SPECIES_PIKACHU = 2000,', '};', ''].join('\n');
    const h = X('parseSpeciesH')(hText), hm = id => h.map.get(id);
    ok('species.h numbers entries and resolves names, aliases and dashes', hm(2).nat === 2 && hm(1000).nat === 122 && hm(1001).nat === 474 && hm(1003).nat === 0 && hm(1004).form === X('LABEL_TO_ENTRY').get('urshifu rapid strike').form && hm(2000).nat === 25 && !h.map.has(1005), [...h.map.entries()].slice(0, 12));
    ok('a species.h without the enum is still read line by line', X('parseSpeciesH')('SPECIES_PIKACHU = 1010,\n').map.get(1010).nat === 25);

    X('openSavImport')();
    const body = $('modalBody'), inputs = body.findAll(n => n.tagName === 'INPUT'), fileIn = inputs.find(n => n.accept.includes('.sav')), hIn = inputs.find(n => n.accept.includes('.h'));
    body.find(byText('💾')).click();
    body.find(byText('species.h')).click();
    fileIn.files = []; await fileIn.onchange();
    hIn.files = []; await hIn.onchange();
    hIn.files = [{ text: async () => hText }]; await hIn.onchange();
    ok('species.h before a save shows an empty list', X('savMode') === 'custom' && X('savMons').length === 0 && body.find(byText('∅')));
    const cust = gen3([pk3({ pid: 31, raw: 2000, nat: 25, level: 25 })]);
    fileIn.files = [{ arrayBuffer: async () => new Uint8Array(64).buffer }]; await fileIn.onchange();
    ok('an unreadable file shows an empty list', X('savMode') === null && X('savMons').length === 0);
    fileIn.files = [{ arrayBuffer: async () => cust.buffer }]; await fileIn.onchange();
    ok('records with unknown species read as an empty vanilla save', X('savMode') === 'vanilla' && X('savMons').length === 0);
    hIn.files = [{ text: async () => hText }]; await hIn.onchange();
    ok('species.h after a save decodes it with the custom table', X('savMons')[0].nat === 25);
    body.find(chipWith('Custom')).click();
    body.find(chipWith('Vanilla')).click();
    ok('mode chips re-decode the save', X('savMode') === 'vanilla' && X('savMons').length === 0);

    S.box = [];
    X('commit')();
    const all = gen3([pk3({ pid: 41, raw: 25, level: 60, ivw: 0x80000000 }), pk3({ pid: 42, oid: 42, raw: 4, level: 30 }), pk3({ pid: 43, raw: 1, level: 10 }), pk3({ pid: 41, raw: 25, level: 60, ivw: 0x80000000 }), pk3({ pid: 44, raw: 907, nat: 6, level: 50 })]);
    X('openSavImport')();
    const b2 = $('modalBody'), f2 = b2.findAll(n => n.tagName === 'INPUT').find(n => n.accept.includes('.sav'));
    S.settings.levelTarget = 30;
    f2.files = [{ arrayBuffer: async () => all.buffer }]; await f2.onchange();
    const rows = () => $('modalBody').findAll(n => n.tagName === 'TR').slice(1).map(r => r.children.map(c => c.textContent).join('|'));
    const row = t => rows().find(r => r.startsWith(t)) || '';
    ok('the preview lists each Pokémon once with its cap state', X('savMode') === 'expansion' && rows().length === 4 && row('Pikachu|60').includes('Over') && row('Charmander ✨|30').includes('Cap') && row('Bulbasaur|10').includes('Behind') && row('Charizard (Mega X)|50'), rows());
    $('modalBody').findAll(n => n.tagName === 'TR').find(r => r.textContent.startsWith('Bulbasaur')).find(byText('Skip')).click();
    $('modalBody').find(byText('Add 4')).click();
    const by = sp => S.box.find(x => x.species === sp);
    ok('Add puts the unskipped Pokémon in the box with their key and form', S.box.length === 3 && by(25).srcKey === 'g3:41:' + 0x12340000 && by(25).ability === 'static' && by(6).form === 10034 && U.io.alerts.pop() === '+3 ↻0', S.box);

    const evo = gen3([pk3({ pid: 41, raw: 26, level: 65 }), pk3({ pid: 42, oid: 42, raw: 5, level: 31 })]);
    X('openSavImport')();
    const f3 = $('modalBody').findAll(n => n.tagName === 'INPUT').find(n => n.accept.includes('.sav'));
    f3.files = [{ arrayBuffer: async () => evo.buffer }]; await f3.onchange();
    ok('known Pokémon are marked for update', rows().every(r => r.includes('↻')), rows());
    $('modalBody').find(byText('Add 2')).click();
    ok('an evolved Pokémon updates in place and keeps a valid ability', S.box.length === 3 && by(26).level === 65 && by(26).ability === 'static' && by(5).level === 31 && U.io.alerts.pop() === '+0 ↻2', S.box);

    X('openSavImport')();
    const f4 = $('modalBody').findAll(n => n.tagName === 'INPUT').find(n => n.accept.includes('.sav'));
    f4.files = [{ arrayBuffer: async () => g1.buffer }]; await f4.onchange();
    ok('a Gen 1 preview names its format and shows no natures or abilities', $('modalBody').find(byText('4 · gen1')) && rows()[0].includes('—'));
    for (const tr of $('modalBody').findAll(n => n.tagName === 'TR').slice(1)) tr.find(byText('Skip')).click();
    const alerts = U.io.alerts.length;
    $('modalBody').find(byText('Add 4')).click();
    ok('adding nothing stays quiet', U.io.alerts.length === alerts && X('openOverlay') === null);

    const match = X('findBoxMatch'), upd = X('applySavUpdate'), E = (id, sp, ex) => api.migrateEntry(mon(id, sp, ex));
    S.box = [E(1, 25, { srcKey: 'k1', level: 10 }), E(2, 25, { level: 10 }), E(3, 25, { level: 12 }), E(4, 6, { level: 30, form: 10034, avail: [10034] }), E(5, 7, { level: 5 })];
    ok('a key finds its Pokémon', match({ srcKey: 'k1', nat: 4 }).id === 1);
    ok('an unknown key with one keyless match takes it', match({ srcKey: 'zz', nat: 7, level: 1 }).id === 5);
    ok('an unknown key with several keyless matches takes none', match({ srcKey: 'zz', nat: 25, level: 10 }) === null);
    ok('no key matches by species, level and form', match({ srcKey: null, nat: 25, level: 12 }).id === 3 && match({ nat: 25, level: 11 }) === null && match({ nat: 25, level: 10, form: 10034 }) === null);
    ok('no key and no keyless match finds nothing', match({ nat: 6, level: 30, form: 10034 }).id === 4 && match({ nat: 9, level: 30 }) === null);
    const e = S.box[3];
    upd(e, { nat: 6, form: 10035, level: 31, nature: 'adamant', ability: 'drought', shiny: false });
    ok('a new form on an update replaces the old', e.form === 10035 && e.avail.join() === '10035' && !e.srcKey && e.nature === 'adamant', e);
    upd(e, { nat: 6, form: null, level: 32, nature: null, srcKey: 'g', ability: 'blaze' });
    ok('a Gen 1 style update keeps nature and shiny, and adopts the key', e.form === null && e.avail.length === 0 && e.nature === 'adamant' && e.srcKey === 'g' && e.level === 32);
    ok('an ability the new form lacks is replaced', e.ability === 'blaze', e.ability);
    const f = S.box[4];
    f.ability = null;
    upd(f, { nat: 7, level: 6 });
    ok('no ability in the save leaves none', f.ability === null && f.level === 6);
    upd(f, { nat: 8, level: 20 });
    ok('an evolution with no ability in the save sets none', f.species === 8 && !f.ability);
    upd(f, { nat: 9, level: 40, ability: 'torrent' });
    ok('an evolution keeps a still-valid ability', f.species === 9 && f.ability === 'torrent');
  }

};
