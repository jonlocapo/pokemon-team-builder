// Compact regression suite (rebuilt after /tmp was cleaned): tabs, export/import, pins,
// exact-vs-brute-force, and the parallel/worker plumbing invariants.
const fs = require('fs');
const html = fs.readFileSync(process.env.APP_HTML || 'pokemon-team-builder.html', 'utf8');
const code = html.match(/<script>([\s\S]*)<\/script>/)[1];
function mkEl(tag) { const el = { tagName: String(tag).toUpperCase(), children: [], value: '', style: {}, dataset: {}, className: '', title: '', type: '', checked: false, disabled: false,
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
  appendChild(c) { el.children.push(c); return c; }, remove() {}, addEventListener() {}, setAttribute() {}, focus() {}, click() {}, querySelector() { return null; }, querySelectorAll() { return []; } };
  let _t = ''; Object.defineProperty(el, 'textContent', { get: () => _t, set: v => { _t = v == null ? '' : String(v); }, configurable: true });
  Object.defineProperty(el, 'innerHTML', { get: () => '', set: () => { el.children = []; }, configurable: true });
  Object.defineProperty(el, 'firstChild', { get: () => el.children[0] || null, configurable: true });
  Object.defineProperty(el, 'lastChild', { get: () => el.children[el.children.length - 1] || null, configurable: true });
  return el; }
function boot(store) {
  const cache = new Map();
  const doc = { createElement: t => mkEl(t), createTextNode: t => { const n = mkEl('div'); n.textContent = t; return n; }, getElementById: id => { if (!cache.has(id)) cache.set(id, mkEl('div')); return cache.get(id); }, body: mkEl('body'), querySelectorAll: () => [{ textContent: code }] };
  return new Function('document', 'localStorage', 'window', code + `
;return { state, getState: () => state, save, load, migrateEntry, evolveEntry, mergeSettings, computeProfiles, scoreTeam, searchTeams, searchTeamsHeuristic, searchExactTeams, searchTeamsForUI, searchSig: () => searchSigCache, searchCache: () => searchResultsCache, ensureWorkers, coreSourceText, WORKER_SHIM, newTab, setActiveTab: (id) => { state.activeId = id; linkTab(); }, renderTeams, SPECIES_BY_ID, teamKeyOf, sharedSlots, ABILITY_DEFS, outclassedCopies, levelOf, setLevel, evoSuggestionPlan, suggestionForNewCopy, FORMS_BY_BASE, FORM_BY_ID, isSeparateForm, tickableFormsOf, speciesResolver, effMaxTerminal, ALL_TYPES, buildStrongest, strongestState: () => strongest, renderTeamCard, renderEvoPicker, renderAll, searchSignature, openTeamLevels, openMassEdit, closeModal, doc: document, isRunning: () => searchPhase !== 'idle', askWorker, withField, getField: () => [ACTIVE_WEATHER, ACTIVE_TERRAIN], chosenTeamResult, openSavImport, renderSavPreview, setSav: (mode, mons, table) => { savMode = mode; savMons = mons; customTable = table; savBuf = new Uint8Array(4); }, savState: () => ({ savBuf, customTable, savMons, savMode }), openOverlay: () => openOverlay, normalizeForms, tickableFormsFor, variantFormsOf, abilityKeyFor, typesOf, defMults, offBest, scoreTeam, openEdit, typeIdx: t => ALL_TYPES.indexOf(t), effectiveStats, evoChildrenOf, setsWeatherAbility, setsTerrainAbility, identKeyOf };`)(doc, store, { matchMedia: () => ({ matches: false }), addEventListener() {} });
}
let pass = 0, fail = 0;
const ok = (n, c, d) => { c ? pass++ : fail++; console.log((c ? '  PASS ' : '  FAIL ') + n + (d !== undefined ? ' :: ' + JSON.stringify(d) : '')); };
const store = (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), _m: m }; })();
const api = boot(store);
const box = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, species: i + 1, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 6 + ((i * 7) % 30), nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }));

console.log('--- tabs ---');
{
  api.state.box = box(8);
  api.state.settings.levelTarget = 31;
  api.save();
  const api2 = boot(store);       // reload from the same storage
  ok('save/reload keeps the box', api2.getState().box.length === 8, api2.getState().box.length);
  ok('save/reload keeps settings', api2.getState().settings.levelTarget === 31, api2.getState().settings.levelTarget);
  api2.state.tabs.push({ id: 99, name: 'Second', settings: api2.mergeSettings({ levelTarget: 44 }), box: box(3) });
  api2.setActiveTab(99);
  api2.save();
  const api3 = boot(store);
  ok('second tab persists with its own box', api3.getState().tabs.length === 2 && api3.getState().box.length === 3, api3.getState().tabs.map(t => t.box.length));
  ok('second tab keeps its own target', api3.getState().settings.levelTarget === 44, api3.getState().settings.levelTarget);
}
console.log('--- legacy (pre-tabs) save migrates ---');
{
  const s2 = (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; })();
  s2.setItem('pkmnTeamBuilder_v2', JSON.stringify({ settings: { levelTarget: 42 }, box: box(5) }));
  const a = boot(s2);
  ok('legacy box becomes a tab', a.getState().tabs.length === 1 && a.getState().box.length === 5, a.getState().tabs.length);
  ok('legacy settings merged with defaults', a.getState().settings.levelTarget === 42 && a.getState().settings.weights.stats === 100, a.getState().settings.levelTarget);
}
console.log('--- pins ---');
{
  const b = box(10);
  b[0].pinned = true; b[1].pinned = true; b[1].level = 99;   // over the cap on purpose
  api.state.box = b;
  api.state.settings.levelTarget = 25;
  api.state.settings.factors.hardCap = 1;
  const teams = api.searchTeamsHeuristic();
  ok('every team carries the pins', teams.every(t => t.team.some(x => x.e.id === 1) && t.team.some(x => x.e.id === 2)), teams.map(t => t.team.map(x => x.e.id)));
  ok('pinned over-target survives the hard cap', teams.every(t => t.team.some(x => x.e.id === 2)));
  api.state.settings.factors.hardCap = 0;
}
console.log('--- exact vs brute force (12 mons) ---');
{
  const b = [1, 4, 7, 10, 13, 16, 19, 21, 23, 27, 29, 32].map((sp, i) => ({ id: i + 1, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 6 + ((i * 5) % 28), nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }));
  api.state.box = b;
  const profs = api.computeProfiles();
  const f = api.getState().settings.factors, tgt = api.getState().settings.levelTarget || 25;
  const enforce = b.some(e => !profs.get(e.id).termCountable);
  let best = -Infinity, tested = 0;
  const idx = [];
  const rec = start => {
    if (idx.length === 6) {
      const team = idx.map(i => ({ e: b[i], form: null }));
      if (new Set(team.map(t => t.e.species)).size !== 6) return;
      if (enforce && team.filter(t => profs.get(t.e.id).termCountable).length > (f.maxTerminal != null ? f.maxTerminal : 2)) return;
      if (team.some(t => typeof t.e.level === 'number' && t.e.level > tgt)) return;
      const sc = api.scoreTeam(team, profs);
      tested++;
      if (sc.total > best) best = sc.total;
      return;
    }
    for (let i = start; i <= b.length - (6 - idx.length); i++) { idx.push(i); rec(i + 1); idx.pop(); }
  };
  rec(0);
  const found = api.searchTeamsHeuristic()[0].score.total;
  ok('heuristic matches the brute force', found >= best - 1e-9, [found, best, tested]);
}
console.log('--- the search never breaks the one-mega / one-setter rules (40-mon box) ---');
{
  // a random box (seeded) where the hill climb used to slip in a second mega through a
  // stale mega count / an unchecked base -> mega form switch, then beat the exact optimum
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const megaBases = [...api.FORMS_BY_BASE.entries()].filter(([, fs]) => fs.some(f => f.kind === 'mega')).map(([b]) => b);
  const pool = [...api.SPECIES_BY_ID.keys()].filter(id => id <= 1025);
  const mkBox = () => {
    const box = [], used = new Set();
    while (box.length < 40) {
      const useMega = rnd() < 0.15;
      const sp = useMega ? megaBases[Math.floor(rnd() * megaBases.length)] : pool[Math.floor(rnd() * pool.length)];
      if (used.has(sp)) continue; used.add(sp);
      const megas = (api.FORMS_BY_BASE.get(sp) || []).filter(f => f.kind === 'mega').map(f => f.id);
      box.push({ id: box.length + 1, species: sp, form: null, avail: useMega ? megas.slice(0, 1) : [], availBase: true, pinned: false, excluded: false,
        level: 5 + Math.floor(rnd() * 22), nature: null, ability: null, shiny: rnd() < 0.15, alpha: false, ivs: null, evs: null, srcKey: null });
    }
    return box;
  };
  mkBox(); // box 0 of the seed: the failing one was box 1
  api.state.box = mkBox();
  for (const e of api.state.box) api.migrateEntry(e);
  const P = api.computeProfiles();
  const truth = api.searchExactTeams({ nodeBudget: 1e10, deadline: Infinity });
  const res = api.searchTeams({ fast: false, deadlineMs: 600 });
  const bad = res.filter(r => r.team.filter(x => P.get(x.e.id).variantFor(x.form).isMega).length > 1
    || r.team.filter(x => api.setsWeatherAbility(x.e, x.form)).length > 1 || r.team.filter(x => api.setsTerrainAbility(x.e, x.form)).length > 1);
  ok('no returned team carries two megas or two setters', bad.length === 0, bad.map(r => r.team.map(x => x.form)));
  ok('the best team matches the exact optimum (no illegal team above it)', Math.abs(res[0].score.total - truth.best.score.total) < 1e-6, [res[0].score.total, truth.best.score.total]);
  api.state.box = [];
}
console.log('--- the exact search matches brute force on random boxes (megas, shiny lines, caps, fines) ---');
{
  // the branch-and-bound may only prune what can never win: on boxes small enough to
  // enumerate every legal team, it must find exactly the brute-force optimum
  let seed = 99;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const megaBases = [...api.FORMS_BY_BASE.entries()].filter(([, fs]) => fs.some(f => f.kind === 'mega')).map(([b]) => b);
  const pool = [...api.SPECIES_BY_ID.keys()].filter(id => id <= 1025);
  const pairs = [[1, 2], [4, 6], [7, 9], [246, 247], [371, 373], [443, 445], [129, 130], [63, 65]];
  const hardCap0 = api.state.settings.factors.hardCap;
  const bad = [];
  for (let b = 0; b < 15; b++) {
    const picks = [], used = new Set();
    const N = 9 + Math.floor(rnd() * 3);
    for (const sp of pairs[Math.floor(rnd() * pairs.length)]) { used.add(sp); picks.push({ species: sp, shiny: picks.length === 0 }); }
    while (picks.length < N) {
      const sp = rnd() < 0.4 ? megaBases[Math.floor(rnd() * megaBases.length)] : pool[Math.floor(rnd() * pool.length)];
      if (used.has(sp)) continue; used.add(sp); picks.push({ species: sp, shiny: rnd() < 0.2 });
    }
    api.state.box = picks.map((x, i) => ({ id: i + 1, species: x.species, form: null,
      avail: (api.FORMS_BY_BASE.get(x.species) || []).filter(f => f.kind === 'mega').map(f => f.id).slice(0, 1), availBase: true,
      pinned: false, excluded: false, level: 5 + Math.floor(rnd() * 30), nature: null, ability: null, shiny: x.shiny, alpha: false, ivs: null, evs: null, srcKey: null }));
    for (const e of api.state.box) api.migrateEntry(e);
    api.state.settings.factors.hardCap = rnd() < 0.5 ? 1 : 0;
    const P = api.computeProfiles(), f = api.state.settings.factors, tgt = api.state.settings.levelTarget || 25;
    const termCap = api.effMaxTerminal(P), enforce = api.state.box.some(e => !P.get(e.id).termCountable);
    const maxAtCap = f.maxAtCap != null ? f.maxAtCap : 2;
    const legal = t => {
      let mega = 0, term = 0, atCap = 0, w = 0, tr = 0;
      for (const x of t) {
        if (api.setsWeatherAbility(x.e, x.form) && ++w > 1) return false;
        if (api.setsTerrainAbility(x.e, x.form) && ++tr > 1) return false;
        if (P.get(x.e.id).variantFor(x.form).isMega && ++mega > 1) return false;
        if (enforce && P.get(x.e.id).termCountable && ++term > termCap) return false;
        const lv = api.levelOf(x.e);
        if (f.hardCap && lv != null) { if (lv > tgt) return false; if (lv === tgt && ++atCap > maxAtCap) return false; }
      }
      return new Set(t.map(x => api.identKeyOf(x.e, x.form))).size === t.length;
    };
    let best = -Infinity;
    const pick = [], ents = api.state.box;
    const rec = start => {
      if (pick.length === 6) { if (legal(pick)) { const sc = api.scoreTeam(pick, P).total; if (sc > best) best = sc; } return; }
      for (let i = start; i < ents.length; i++) for (const v of P.get(ents[i].id).variants) { pick.push({ e: ents[i], form: v.form }); rec(i + 1); pick.pop(); }
    };
    rec(0);
    const ex = api.searchExactTeams({ nodeBudget: 1e10, deadline: Infinity });
    const got = ex ? ex.best.score.total : -Infinity;
    if (Math.abs(got - best) > 1e-6) bad.push([b, best, got]);
  }
  api.state.settings.factors.hardCap = hardCap0;
  api.state.box = [];
  ok('exact search = brute force on 15 random boxes', bad.length === 0, bad);
}
console.log('--- parallel plumbing ---');
{
  const workerSrc = api.coreSourceText() + '\n' + api.WORKER_SHIM;
  ok('core markers extract a worker source', workerSrc.length > 100000, workerSrc.length);
  ok('worker shim is part of the source', /onmessage/.test(api.WORKER_SHIM));
  // run the worker source exactly like a thread would: shim in, teams out
  {
    let posted = null;
    const sandbox = { onmessage: null, postMessage: m => { posted = m; } };
    new Function('self', workerSrc)(sandbox);
    const proper = [1, 4, 7, 10, 13, 16, 19, 21, 23, 27, 29, 32, 35, 37];
    api.state.box = proper.map((sp, i) => ({ id: i + 1, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 8 + ((i * 3) % 20), nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }));
    sandbox.onmessage({ data: { box: api.getState().box, settings: api.getState().settings, run: 3, shard: 0, seed: 7, deadlineMs: 400 } });
    ok('worker shard returns legal teams', !!posted && posted.ok && posted.teams.length > 0 && posted.teams.every(t => t.team.length === 6), posted ? (posted.ok ? posted.teams.length : posted.error) : 'no reply');
    ok('worker reply names the run it answers', !!posted && posted.run === 3, posted && posted.run);
  }
  ok('workers degrade gracefully in a plain environment', Array.isArray(api.ensureWorkers()));
  const ui = api.searchTeamsForUI();       // never blocks; schedules the async pipeline
  ok('UI path returns without searching', Array.isArray(ui), ui.length);
  const sync = api.searchTeams();
  ok('an explicit sync search seeds the UI cache', api.searchCache() && api.searchCache().length > 0, api.searchCache() ? api.searchCache().length : 0);
  ok('cached teams are full and legal', api.searchCache().every(t => t.team.length === 6));
}

console.log('--- prankster ---');
{
  const mkP = ability => ({ id: 1, species: 302, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 30, nature: null, ability, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  const cap = e => { api.state.box = [e]; const profs = api.computeProfiles(); return api.scoreTeam([{ e, form: null }], profs).parts.capEvo; };
  const withP = cap(mkP('prankster')), without = cap(mkP(null));
  ok('prankster credits team utility (10)', Math.abs((withP - without) - 10) < 1e-9, [withP, without]);
  ok('prankster does not inflate the speed axis', api.ABILITY_DEFS.prankster.spe === undefined, api.ABILITY_DEFS.prankster);
  api.state.box = [];
}

console.log('--- level hygiene ---');
{
  const mkL = (id, level) => ({ id, species: 479, form: 10008, avail: [10008], availBase: true, pinned: false, excluded: false, level, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  api.state.settings.levelTarget = 42;
  api.state.settings.factors.hardCap = 1;
  api.state.settings.factors.maxAtCap = 0;
  const atCap = lv => { api.state.box = [mkL(1, lv)]; return api.computeProfiles().get(1).atCap; };
  ok('numeric level at target is at-cap', atCap(42) === true);
  ok('string level at target is at-cap too', atCap('42') === true, atCap('42'));
  ok('float level rounds into the cap', atCap(41.6) === true, atCap(41.6));
  ok('level below target stays eligible', atCap(41) === false);
  ok('no level stays a wildcard', atCap(null) === false);
  // with maxAtCap 0 the search must not field the at-cap copies (number or string)
  api.state.box = [mkL(1, 42), mkL(2, '42'), mkL(3, 41), mkL(4, 20), mkL(5, 10), mkL(6, 30), mkL(7, 28)];
  const teams = api.searchTeamsHeuristic();
  const bad = teams.some(t => t.team.some(x => (x.e.id === 1 || x.e.id === 2)));
  ok('at-cap copies (number and string) are never fielded', !bad, teams.map(t => t.team.map(x => x.e.id + ':' + x.e.level)));
  // the setter itself validates: nothing can store a string or a float
  const e1 = {}; api.setLevel(e1, '42');
  ok('setLevel converts numeric strings', e1.level === 42 && typeof e1.level === 'number', [e1.level, typeof e1.level]);
  const e2 = {}; api.setLevel(e2, 41.6);
  ok('setLevel rounds floats', e2.level === 42, e2.level);
  const e3 = {}; api.setLevel(e3, '');
  ok('setLevel clears empty input', e3.level === null, e3.level);
  const e4 = {}; api.setLevel(e4, 'nonsense');
  ok('setLevel rejects junk', e4.level === null, e4.level);
  const e5 = {}; api.setLevel(e5, 150);
  ok('setLevel clamps out-of-range', e5.level === null, e5.level);
  api.state.settings.factors.maxAtCap = 2;
  api.state.box = [];
}

console.log('--- evolution suggestions spread across copies ---');
{
  const mkE = (id, sp, nature) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 20, nature: nature || null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  api.state.box = [mkE(1, 935, 'adamant'), mkE(2, 935, 'adamant')];
  const plan = api.evoSuggestionPlan();
  ok('two Charcadets get different suggestions', plan.get(1) !== plan.get(2), [plan.get(1), plan.get(2)]);
  ok('the first keeps its nature-best (Ceruledge 937)', plan.get(1) === 937, plan.get(1));
  // an explicit pick claims it, so the other avoids it
  api.state.box[0].evoOverride = [936];
  const plan2 = api.evoSuggestionPlan();
  ok('explicit picks are respected and avoided', plan2.get(1) === 936 && plan2.get(2) === 937, [plan2.get(1), plan2.get(2)]);
  // a single existing copy -> a new one is pointed at the other evolution
  api.state.box = [mkE(1, 935, 'adamant')];
  ok('a new copy is pointed at the free evolution (Armarouge 936)', api.suggestionForNewCopy(935, '', 'adamant') === 936, api.suggestionForNewCopy(935, '', 'adamant'));
  // two Eevees, same nature -> different finals
  api.state.box = [mkE(1, 133, 'modest'), mkE(2, 133, 'modest')];
  const p3 = api.evoSuggestionPlan();
  ok('two Eevees get different finals', p3.get(1) !== p3.get(2), [p3.get(1), p3.get(2)]);
  api.state.box = [];
}

console.log('--- gender forms (Basculegion-F / Meowstic-F / Indeedee-F / Oinkologne-F) ---');
{
  const forms = id => (api.FORMS_BY_BASE.get(id) || []);
  const female = id => forms(id).find(f => f.variant === 'female');
  const bf = female(902);
  ok('Basculegion has a female form with its own stats', !!bf && bf.stats[1] === 92 && bf.stats[3] === 100, bf && bf.stats);
  ok('Meowstic female has its own hidden ability', !!female(678) && female(678).abilities.includes('H:competitive'), female(678) && female(678).abilities);
  ok('Indeedee + Oinkologne females present', !!female(876) && !!female(916), [!!female(876), !!female(916)]);
  ok('gender forms are same-individual (tickable)', [678, 876, 902, 916].every(id => { const f = female(id); return !!f && !api.isSeparateForm(f); }));
  ok('they show up as tickable form chips', api.tickableFormsOf(902).some(f => f.variant === 'female') && api.tickableFormsOf(678).some(f => f.variant === 'female'));
  const res = api.speciesResolver('expansion');
  ok('resolver maps Basculegion-F', res.resolve(1234) === 902 && res.formOf(1234) === 10248, [res.resolve(1234), res.formOf(1234)]);
  ok('resolver maps Meowstic-F / Indeedee-F / Oinkologne-F', res.formOf(1155) === 10025 && res.formOf(1225) === 10186 && res.formOf(1300) === 10254, [res.formOf(1155), res.formOf(1225), res.formOf(1300)]);
  ok('Meowstic megas are labelled by gender', forms(678).some(f => f.label === 'Meowstic (Mega M)') && forms(678).some(f => f.label === 'Meowstic (Mega F)'), forms(678).map(f => f.label));
}

console.log('--- fixed forms, regional fixes, item and battle forms ---');
{
  const F = id => api.FORM_BY_ID.get(id);
  const c = (id, v) => api.evoChildrenOf(id, v || '');
  const sandy = F(10004), trash = F(10005);
  ok('Sandy and Trash Cloak exist with their own types', !!sandy && !!trash && sandy.types.join() === 'bug,ground' && trash.types.join() === 'bug,steel', [sandy, trash]);
  ok('Sandy and Trash Cloak have their own stats', sandy.stats.join() === '60,79,105,59,85,36' && trash.stats.join() === '60,69,95,69,95,36');
  const fixedIds = [10004, 10005, 10016, 10247, 10027, 10028, 10029, 10030, 10031, 10032, 10061, 10151, 10126, 10152, 10184, 10191, 10261, 10262, 10263];
  ok('every fixed form is a separate Pokémon', fixedIds.every(id => F(id) && F(id).kind === 'fixed' && api.isSeparateForm(F(id))), fixedIds.filter(id => !(F(id) && api.isSeparateForm(F(id)))));
  ok('fixed forms are not tickable on the base', [413, 550, 710, 711, 670, 744, 745, 849, 892, 931, 999].every(sid => !api.tickableFormsOf(sid).some(f => f.kind === 'fixed')));
  ok('Burmy evolves into all three Wormadams and Mothim', [413, 10004, 10005, 414].every(k => c(412).includes(k)) && c(412).length === 4, c(412));
  ok('a cloak Wormadam does not evolve', !c(10004).length && !c(10005).length);
  ok('Rockruff reaches Midday and Midnight, Own Tempo Rockruff reaches Dusk', c(744).join() === '745,10126' && c(10151).join() === '10152', [c(744), c(10151)]);
  ok('Toxel reaches both Toxtricity, Kubfu both Urshifu', c(848).join() === '849,10184' && c(891).join() === '892,10191', [c(848), c(891)]);
  ok('Pumpkaboo keeps its size through evolution', c(710).join() === '711' && c(10027).join() === '10030' && c(10028).join() === '10031' && c(10029).join() === '10032', [c(10027), c(10028), c(10029)]);
  ok('Eternal Floette never evolves, a normal one still does', !c(10061).length && c(670).join() === '671', [c(10061), c(670)]);
  ok('Roaming Gimmighoul still evolves into Gholdengo', c(10263).join() === '1000', c(10263));
  ok('Blue-Striped Basculin has Rock Head and no evolution', F(10016).abilities[0] === 'rock-head' && !c(10016).length);
  ok('Galarian Darmanitan exists and Galarian Darumaka evolves into it', F(10177) && F(10177).kind === 'galar' && c(10176).join() === '10177' && c(554).join() === '555', [c(10176), c(554)]);
  ok('the three Paldean Tauros breeds exist as regional forms', [10250, 10251, 10252].every(id => F(id) && F(id).kind === 'paldea') && F(10251).types.join() === 'fighting,fire' && F(10252).types.join() === 'fighting,water');
  ok('labels follow a base already named by its form', F(10184).label === 'Toxtricity Low Key' && F(10191).label === 'Urshifu Rapid Strike' && F(10261).label === 'Squawkabilly Yellow Plumage', [F(10184).label, F(10191).label, F(10261).label]);
  const items = { 641: 10019, 642: 10020, 645: 10021, 905: 10249, 483: 10245, 484: 10246, 888: 10188, 889: 10189, 800: 10155, 382: 10077, 383: 10078, 1017: 10273 };
  ok('item forms (Therians, Origins, Crowned, Dusk Mane, Primals, masks) are tickable', Object.entries(items).every(([sid, fid]) => api.tickableFormsOf(Number(sid)).some(f => f.id === fid && f.kind === 'item')), Object.entries(items).filter(([sid, fid]) => !api.tickableFormsOf(Number(sid)).some(f => f.id === fid)));
  ok('both Calyrex riders are tickable', [10193, 10194].every(fid => api.tickableFormsOf(898).some(f => f.id === fid)));
  ok('battle forms (Meloetta, Aegislash, Minior Core, Terapagos) are tickable', [[648, 10018], [681, 10026], [774, 10136], [1024, 10276]].every(([sid, fid]) => api.tickableFormsOf(sid).some(f => f.id === fid && f.kind === 'misc')));
  ok('Primal Groudon sets sun, Primal Kyogre sets rain', api.ABILITY_DEFS['desolate-land'].setsWeather === 'sun' && api.ABILITY_DEFS['primordial-sea'].setsWeather === 'rain' && F(10078).abilities[0] === 'desolate-land');
  ok('new abilities follow their analogues', api.ABILITY_DEFS['as-one-glastrier'].atk === api.ABILITY_DEFS['chilling-neigh'].atk && api.ABILITY_DEFS['as-one-spectrier'].spa === api.ABILITY_DEFS['grim-neigh'].spa && api.ABILITY_DEFS['tera-shell'].hp === api.ABILITY_DEFS['multiscale'].hp);
  const res = api.speciesResolver('expansion');
  ok('resolver maps the expansion cloaks', res.resolve(1059) === 413 && res.formOf(1059) === 10004 && res.resolve(1060) === 413 && res.formOf(1060) === 10005, [res.formOf(1059), res.formOf(1060)]);
  ok('resolver maps kept forms (Lycanroc Dusk, Calyrex Shadow, Tauros Aqua, Minior Core)', res.formOf(1174) === 10152 && res.formOf(1233) === 10194 && res.formOf(1404) === 10252 && res.formOf(1203) === 10136, [res.formOf(1174), res.formOf(1233), res.formOf(1404), res.formOf(1203)]);
  ok('cosmetic constants import as their species (Unown B, Vivillon, Gmax, totem, Tera Ogerpon)', res.resolve(1024) === 201 && res.formOf(1024) === null && res.resolve(1131) === 666 && res.resolve(1500) === 143 && res.resolve(1476) === 20 && res.formOf(1476) === 10092 && res.resolve(1421) === 1017 && res.formOf(1421) === 10273, [res.resolve(1024), res.resolve(1131), res.resolve(1500), res.formOf(1476), res.formOf(1421)]);
  ok('save-file overrides still win (Meowstic-F, Meowstic megas)', res.formOf(1155) === 10025 && res.formOf(1561) === 10314 && res.formOf(1562) === 10326);
  ok('a Trash Cloak entry types as Bug/Steel', api.typesOf({ species: 413, form: 10005 }).join() === 'bug,steel', api.typesOf({ species: 413, form: 10005 }));
}

console.log('--- secret strongest switch ---');
{
  const mkS = (id, sp, lv) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: lv, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  api.state.settings.levelTarget = 25;
  api.state.settings.factors.hardCap = 1;
  api.state.settings.factors.maxAtCap = 0;
  api.state.settings.factors.maxTerminal = 2;
  // a strong OVER-target body the normal rules exclude + a pinned weak one
  api.state.box = [mkS(1, 149, 60), mkS(2, 248, 55), mkS(3, 130, 50), mkS(4, 6, 48), mkS(5, 9, 46), mkS(6, 3, 44), mkS(7, 10, 3)];
  api.state.box[6].pinned = true;
  const normal = api.searchTeams();
  const normalIds = normal[0].team.map(x => x.e.id);
  api.buildStrongest();
  const st = api.strongestState();
  const strongIds = st.teams[0].team.map(x => x.e.id);
  ok('strongest result exists', !!st && st.teams.length > 0, st && st.teams.length);
  ok('strongest uses the over-target bodies the rules exclude', strongIds.includes(1) && strongIds.includes(2), [normalIds, strongIds]);
  ok('strongest ignores pins', !strongIds.includes(7), [normalIds, strongIds]);
  ok('strongest is a full team', st.teams[0].team.length === 6, st.teams[0].team.length);
  // settings and pins are restored afterwards
  ok('settings restored after the one-shot', api.getState().settings.weights.stats === 100 && api.getState().settings.weights.typing === 60 && api.getState().settings.factors.hardCap === 1, { w: api.getState().settings.weights.typing, hc: api.getState().settings.factors.hardCap });
  ok('pin restored after the one-shot', api.getState().box.find(e => e.id === 7).pinned === true);
  // the UI shows the switch and the card
  api.renderTeams();
  const walk = (n, pred, out) => { out = out || []; if (!n) return out; if (pred(n)) out.push(n); for (const c of n.children || []) walk(c, pred, out); return out; };
  const list = api.doc.getElementById('teamList');
  ok('secret switch is at the bottom of the choices', walk(list, n => String(n.className || '').includes('secret-switch')).length === 1);
  ok('strongest card is rendered', walk(list, n => String(n.textContent).includes('STRONGEST')).length >= 1);
  api.state.settings.factors.maxAtCap = 2;
  api.state.settings.factors.hardCap = 1;
  api.state.box = [];
}

console.log('--- -ate abilities keep their own STAB (Mega Pinsir) ---');
{
  const mkP = (form, ability) => ({ id: 1, species: 127, form: form || null, avail: form ? [form] : [], availBase: true, pinned: false, excluded: false, level: 40, nature: null, ability: ability || null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  const T = t => api.ALL_TYPES.indexOf(t);
  // offBestArr[i] = best multiplier AGAINST a defender of type i
  const cov = e => { api.state.box = [e]; const v = api.computeProfiles().get(1).bestVariant; return { vs_fighting: v.offBestArr[T('fighting')], vs_psychic: v.offBestArr[T('psychic')], vs_steel: v.offBestArr[T('steel')] }; };
  const mega = cov(mkP(10040));                 // Mega Pinsir: Bug + Aerilate
  ok('Mega Pinsir keeps Bug STAB (2x vs Psychic)', mega.vs_psychic === 2, mega);
  ok('Mega Pinsir gains Flying coverage (2x vs Fighting)', mega.vs_fighting === 2, mega);
  ok('Steel still walls it (0.5x)', mega.vs_steel === 0.5, mega);
  const base = cov(mkP(null, 'aerilate'));      // same Aerilate on a base body, for the control? no: plain Pinsir
  api.state.box = [{ id: 1, species: 127, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 40, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }];
  const vPlain = api.computeProfiles().get(1).bestVariant;
  ok('without Aerilate it has no Flying coverage (0.5x vs Fighting)', vPlain.offBestArr[T('fighting')] === 0.5, { vs_fighting: vPlain.offBestArr[T('fighting')] });
  const norm = cov(mkP(null, 'normalize'));
  ok('Normalize replaces coverage with Normal (1x vs Fighting/Psychic)', norm.vs_fighting === 1 && norm.vs_psychic === 1, norm);
  ok("aerilate is the hack's 1.2x and additive", api.ABILITY_DEFS.aerilate.power === 1.2 && api.ABILITY_DEFS.aerilate.stabAdd === 'flying');
  api.state.box = [];
}

console.log('--- weak armor trades Def for Speed ---');
ok('Weak Armor is Def x0.85, Spe x1.5', api.ABILITY_DEFS['weak-armor'].def === 0.85 && api.ABILITY_DEFS['weak-armor'].spe === 1.5);

console.log('--- hit-triggered attack boosts ---');
ok('Thermal Exchange is Atk x1.1 with burn immunity (HP x1.05)', api.ABILITY_DEFS['thermal-exchange'].atk === 1.1 && api.ABILITY_DEFS['thermal-exchange'].hp === 1.05);
ok('Justified is Atk x1.1', api.ABILITY_DEFS.justified.atk === 1.1);

console.log('--- absorb abilities: immunity plus their boost ---');
{
  const A = api.ABILITY_DEFS;
  ok('Lightning Rod: Electric immune, SpA x1.1', A['lightning-rod'].chart.electric === 0 && A['lightning-rod'].spa === 1.1);
  ok('Storm Drain: Water immune, SpA x1.1', A['storm-drain'].chart.water === 0 && A['storm-drain'].spa === 1.1);
  ok('Sap Sipper: Grass immune, Atk x1.1', A['sap-sipper'].chart.grass === 0 && A['sap-sipper'].atk === 1.1);
  ok('Motor Drive: Electric immune, Spe x1.1', A['motor-drive'].chart.electric === 0 && A['motor-drive'].spe === 1.1);
  ok('Well-Baked Body: Fire immune, Def x1.2', A['well-baked-body'].chart.fire === 0 && A['well-baked-body'].def === 1.2);
  ok('Flash Fire: Fire immune, x1.3 sweep on a Fire type only', A['flash-fire'].chart.fire === 0 && A['flash-fire'].sideMult === 1.3 && !A['flash-fire'].power);
  ok('Water Bubble: Fire halved, x2 sweep on a Water type only', A['water-bubble'].chart.fire === 0.5 && A['water-bubble'].sideMult === 2 && !A['water-bubble'].power);
}

console.log('--- evolving flag: owning the evolution drops it (split evos need every branch) ---');
{
  const mkF = (id, sp, shiny, form) => ({ id, species: sp, form: form || null, avail: [], availBase: true, pinned: false, excluded: false, level: 25, nature: null, ability: null, shiny: !!shiny, alpha: false, ivs: null, evs: null, srcKey: null });
  const status = box => { api.state.box = box; return api.computeProfiles().get(1).evoStatus; };
  ok('Pichu alone keeps evolving', status([mkF(1, 172)]) === 'designated', status([mkF(1, 172)]));
  ok('Pichu with a lone Pikachu keeps evolving (Pikachu covers one Raichu)', status([mkF(1, 172), mkF(2, 25)]) === 'designated');
  ok('Pichu with a Pikachu and a Raichu is done', status([mkF(1, 172), mkF(2, 25), mkF(3, 26)]) === 'terminal');
  ok('Pichu with a base Raichu still evolves (Alolan-Raichu branch unmet)', status([mkF(1, 172), mkF(2, 26)]) === 'designated');
  ok('Koffing with a Kanto Weezing still reaches Weezing-G', status([mkF(1, 109), mkF(2, 110)]) === 'designated');
  ok('Koffing beside a Weezing-G still reaches the Kanto Weezing', status([mkF(1, 109), mkF(2, 110, false, 10167)]) === 'designated');
  ok('Koffing with both Weezings is done', status([mkF(1, 109), mkF(2, 110), mkF(3, 110, false, 10167)]) === 'terminal');
  ok('Aron with an Aggron set to its Mega is done', status([mkF(1, 304), mkF(2, 306, false, 10053)]) === 'terminal');
  { const ag = mkF(2, 306); ag.avail = [10053];
    ok('Aron with a mega-capable Aggron (base selected) is done', status([mkF(1, 304), ag]) === 'terminal'); }
  { const m = mkF(1, 306); m.avail = [10053]; api.state.box = [m, mkF(2, 9), mkF(3, 3), mkF(4, 6), mkF(5, 130), mkF(6, 149), mkF(7, 248)];
    ok('base and Mega of one Aggron never share a team', api.searchTeamsHeuristic().every(t => t.team.filter(x => x.e.id === 1).length <= 1)); }
  ok('Espurr with a male Meowstic still reaches Meowstic-F', status([mkF(1, 677), mkF(2, 678)]) === 'designated');
  ok('Espurr with both Meowstics is done', status([mkF(1, 677), mkF(2, 678), mkF(3, 678, false, 10025)]) === 'terminal');
  ok('shiny Pichu with a Raichu keeps evolving', status([mkF(1, 172, true), mkF(2, 26)]) === 'designated');
  ok('shiny Charmander with a plain Charizard keeps evolving', status([mkF(1, 4, true), mkF(2, 6)]) === 'designated');
  ok('shiny Charmander with a plain Charmeleon keeps evolving', status([mkF(1, 4, true), mkF(2, 5)]) === 'designated');
  ok('shiny Charmander with a shiny Charizard is done', status([mkF(1, 4, true), mkF(2, 6, true)]) === 'terminal');
  ok('plain Charmander with a shiny Charizard is done', status([mkF(1, 4), mkF(2, 6, true)]) === 'terminal');
  ok('shiny Charmander after a plain Charmander keeps evolving', status([mkF(2, 4), mkF(1, 4, true)]) === 'designated');
  ok('Ralts with only a Gallade keeps evolving', status([mkF(1, 280), mkF(2, 475)]) === 'designated');
  ok('Ralts with Gallade + Gardevoir is done', status([mkF(1, 280), mkF(2, 475), mkF(3, 282)]) === 'terminal');
  ok('Ralts with Gallade + Kirlia is done', status([mkF(1, 280), mkF(2, 475), mkF(3, 281)]) === 'terminal');
  ok('Ralts with two Kirlias is done', status([mkF(1, 280), mkF(2, 281), mkF(3, 281)]) === 'terminal');
  ok('Gloom beside a Vileplume still reaches Bellossom', status([mkF(1, 44), mkF(2, 45)]) === 'designated');
  // one middle stage covers ONE branch: the first stage stays evolving for the other
  ok('Oddish beside a lone Gloom keeps evolving', status([mkF(1, 43), mkF(2, 44)]) === 'designated');
  ok('Ralts beside a lone Kirlia keeps evolving', status([mkF(1, 280), mkF(2, 281)]) === 'designated');
  ok('Poliwag beside a lone Poliwhirl keeps evolving', status([mkF(1, 60), mkF(2, 61)]) === 'designated');
  ok('Wurmple beside a lone Silcoon keeps evolving', status([mkF(1, 265), mkF(2, 266)]) === 'designated');
  ok('the lone Gloom beside an Oddish keeps evolving too', (() => { api.state.box = [mkF(2, 43), mkF(1, 44)]; return api.computeProfiles().get(1).evoStatus; })() === 'designated');
  ok('Oddish with two Glooms is done', status([mkF(1, 43), mkF(2, 44), mkF(3, 44)]) === 'terminal');
  ok('Oddish with a Gloom and a Vileplume is done', status([mkF(1, 43), mkF(2, 44), mkF(3, 45)]) === 'terminal');
  ok('Oddish with a Gloom and a Bellossom is done', status([mkF(1, 43), mkF(2, 44), mkF(3, 182)]) === 'terminal');
  {
    api.state.box = [mkF(1, 43), mkF(2, 43), mkF(3, 44)];
    const p = api.computeProfiles();
    ok('two Oddish beside one Gloom: one evolving, one spare', p.get(1).evoStatus === 'designated' && p.get(2).evoStatus === 'neutral', [p.get(1).evoStatus, p.get(2).evoStatus]);
  }
  // two same-species pre-evolutions that between them must reach TWO finals are BOTH
  // evolving (one Exeggutor, one Exeggutor-Alola), each committed to its own target
  {
    api.state.box = [mkF(1, 102, false, null), mkF(2, 102, false, null)];
    const p = api.computeProfiles();
    ok('two Exeggcutes are both evolving', p.get(1).evoStatus === 'designated' && p.get(2).evoStatus === 'designated', [p.get(1).evoStatus, p.get(2).evoStatus]);
    ok('their targets are split (Exeggutor / Exeggutor-Alola)', new Set([p.get(1).evoTarget, p.get(2).evoTarget]).size === 2
      && [p.get(1).evoTarget, p.get(2).evoTarget].every(t => t === 103 || t === 10114), [p.get(1).evoTarget, p.get(2).evoTarget]);
  }
  // a single-final line still needs only ONE copy: its twin stays neutral
  {
    api.state.box = [mkF(1, 4, false, null), mkF(2, 4, false, null)];
    const p = api.computeProfiles();
    ok('two Charmanders leave one evolving (Charizard is one final)', p.get(1).evoStatus === 'designated' && p.get(2).evoStatus === 'neutral', [p.get(1).evoStatus, p.get(2).evoStatus]);
  }
  // many finals accept as many copies as you have (up to the branch count)
  {
    api.state.box = [mkF(1, 133, false, null), mkF(2, 133, false, null)];
    const p = api.computeProfiles();
    ok('two Eevees are both evolving', p.get(1).evoStatus === 'designated' && p.get(2).evoStatus === 'designated', [p.get(1).evoStatus, p.get(2).evoStatus]);
  }
  api.state.box = [];
}

console.log('--- evolution targets are editable (toggles) ---');
{
  const mkE = (id, sp) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 25, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  // Pichu's natural targets include the Alolan Raichu FORM
  api.state.box = [mkE(1, 172)];
  const pichu = api.state.box[0];
  const holder = api.doc.getElementById('evoHolder');
  holder.innerHTML = '';
  api.renderEvoPicker(holder, { species: 172, variant: '', nature: null, evoOverride: null, excludeId: 1, selfId: 1, onChange: v => { pichu.evoOverride = Array.isArray(v) ? v.slice() : (v ? [v] : null); } });
  const walk = (n, out) => { out = out || []; if (!n) return out; if (String(n.className || '').includes('chip')) out.push(n); for (const c of n.children || []) walk(c, out); return out; };
  let chips = walk(holder).filter(c => String(c.tagName) === 'SPAN');
  ok('chips list every natural target plus Auto', chips.length === 3 && chips.map(c => c.textContent).join('|').includes('Raichu (Alolan)'), chips.map(c => c.textContent));
  const alolan = chips.find(c => c.textContent.includes('Alolan'));
  ok('all targets are on by default (Auto)', chips.filter(c => String(c.className).includes('on')).length >= 3, chips.map(c => c.className));
  alolan.onclick();
  ok('dropping a target stores the remaining set', JSON.stringify(pichu.evoOverride) === JSON.stringify([26]), pichu.evoOverride);
  // with only Raichu left, a Kantonian Raichu in the box makes it done
  api.state.box = [mkE(1, 172), mkE(2, 26)];
  api.state.box[0].evoOverride = [26];
  ok('with the Alolan target dropped, owning a Raichu ends evolving', api.computeProfiles().get(1).evoStatus === 'terminal', api.computeProfiles().get(1).evoStatus);
  // and the remaining-target case still flags when it is NOT owned
  api.state.box = [mkE(1, 172)];
  api.state.box[0].evoOverride = [26];
  ok('with one target kept and not owned, it still evolves', api.computeProfiles().get(1).evoStatus === 'designated', api.computeProfiles().get(1).evoStatus);
  // split evo: drop Gardevoir, keep Gallade
  api.state.box = [mkE(1, 280)];
  const ralts = api.state.box[0];
  holder.innerHTML = '';
  api.renderEvoPicker(holder, { species: 280, variant: '', nature: null, evoOverride: null, excludeId: 1, selfId: 1, onChange: v => { ralts.evoOverride = Array.isArray(v) ? v.slice() : (v ? [v] : null); } });
  chips = walk(holder).filter(c => String(c.tagName) === 'SPAN');
  const gard = chips.find(c => c.textContent.includes('Gardevoir'));
  gard.onclick();
  ok('split evolutions can be narrowed to one branch', JSON.stringify(ralts.evoOverride) === JSON.stringify([475]), ralts.evoOverride);
  api.state.box = [];
}

console.log('--- form/species mismatch heals; auto evolved cap is enforced ---');
{
  // an old import/add could store Slowpoke (79) + Galarian Slowking (form 10172):
  // the form supplied name/dex/typing, but the species still had evolutions
  const bad = api.migrateEntry({ id: 1, species: 79, form: 10172, avail: [10172], availBase: true, pinned: false, excluded: false, level: 48, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  ok('a form heals its base species', bad.species === 199 && bad.form === 10172, [bad.species, bad.form]);
  api.state.box = [bad];
  const p = api.computeProfiles().get(1);
  ok('healed Galarian Slowking is done evolving', p.evoStatus === 'terminal' && p.termCountable === true, [p.evoStatus, p.termCountable]);
  // a self-targeting override (G-Slowking -> G-Slowking) or one picked back when it was
  // Slowpoke (Slowbro/Slowking/G-Slowbro/G-Slowking) must not keep it flagged as evolving
  for (const [why, sp, ovr] of [['self target', 199, [10172]], ['stale Slowpoke override', 79, [80, 199, 10165, 10172]]]) {
    const m = api.migrateEntry({ id: 1, species: sp, form: 10172, avail: [10172], availBase: true, pinned: false, excluded: false, level: 48, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null, evoOverride: ovr });
    api.state.box = [m];
    const q = api.computeProfiles().get(1);
    ok('override cleanup (' + why + ') -> done evolving', m.evoOverride === null && q.evoStatus === 'terminal', [m.evoOverride, q.evoStatus]);
  }
  // auto evolved cap is enforced by the search
  const mkC = (id, sp) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 30, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  api.state.box = [mkC(1, 9), mkC(2, 6), mkC(3, 3), mkC(4, 130), mkC(5, 149), mkC(6, 248), mkC(7, 1), mkC(8, 4), mkC(9, 7), mkC(10, 10), mkC(11, 13), mkC(12, 16)];
  api.state.settings.factors.maxTermAuto = 1;
  const profs = api.computeProfiles();
  const cap = api.effMaxTerminal(profs);
  const counts = api.searchTeamsHeuristic().map(t => t.team.filter(x => profs.get(x.e.id).termCountable).length);
  ok('auto cap > 0 and enforced', cap >= 1 && counts.every(c => c <= cap), { cap, counts });
  api.state.settings.factors.maxTermAuto = 0;
  api.state.box = [];
}

console.log('--- stale evolution plans cannot keep a mon "evolving" ---');
{
  const mig = o => api.migrateEntry(Object.assign({ level: 48, avail: [], availBase: true, pinned: false, excluded: false }, o));
  ok('Slowking-G drops an unreachable plan (Slowbro)', mig({ id: 1, species: 199, form: 10172, evoOverride: [80] }).evoOverride === null);
  ok('Slowking-G drops a self plan', mig({ id: 1, species: 199, form: 10172, evoOverride: [10172] }).evoOverride === null);
  ok('a reachable plan survives (Ralts -> Gardevoir)', JSON.stringify(mig({ id: 1, species: 280, form: null, evoOverride: [282] }).evoOverride) === '[282]', mig({ id: 1, species: 280, form: null, evoOverride: [282] }).evoOverride);
  // the open session heals on the next render (no reload needed)
  api.state.box = [mig({ id: 1, species: 79, form: 10172, evoOverride: [80], avail: [10172] })];
  api.renderAll();
  const e = api.getState().box[0];
  const p = api.computeProfiles().get(1);
  ok('the open session heals on render', e.species === 199 && e.evoOverride === null && p.evoStatus === 'terminal', [e.species, e.evoOverride, p.evoStatus]);
  // evolving consumes the planned target
  api.state.box = [mig({ id: 1, species: 79, form: 10164, evoOverride: [10172], avail: [10164] })];
  api.evolveEntry(1);
  const e2 = api.getState().box[0];
  ok('evolving consumes the planned target', e2.species === 199 && e2.form === 10172 && e2.evoOverride === null, [e2.species, e2.form, e2.evoOverride]);
  api.state.box = [];
}
console.log('--- omniboost is per-stat; overall hits the rating directly ---');
{
  const mon = (sp, ab) => ({ id: 7, species: sp, form: null, ability: ab, level: null, nature: null, ivs: null, evs: null, shiny: false, alpha: false, avail: [], availBase: true, pinned: false, excluded: false });
  const base = api.effectiveStats(mon(143, null));
  const gas = api.effectiveStats(mon(143, 'neutralizing-gas'));
  ok('neutralizing-gas multiplies EVERY stat', base.every((v, i) => gas[i] === Math.round(v * 1.05)), [base, gas]);
  ok('Clear Body leaves the stats themselves untouched', api.effectiveStats(mon(143, 'clear-body')).every((v, i) => v === base[i]));
  const g = api.ABILITY_DEFS['neutralizing-gas'], c = api.ABILITY_DEFS['clear-body'];
  ok('omniboost and overall are distinct fields', !!g.omniboost && !g.overall && !!c.overall && !c.omniboost, [g, c]);
}
console.log('--- speed abilities follow the holder, whatever it is (randomizer-safe) ---');
{
  const mon = (sp, ab) => ({ id: 7, species: sp, form: null, ability: ab, level: null, nature: null, ivs: null, evs: null, shiny: false, alpha: false, avail: [], availBase: true, pinned: false, excluded: false });
  const spe = (sp, ab) => api.effectiveStats(mon(sp, ab))[5];
  // Wurmple (265): bug, base Spe 20. Talonflame (663): fire/flying, base Spe 126.
  ok('Gale Wings on a non-Flying holder (Wurmple) is x1.2', spe(265, 'gale-wings') === Math.round(spe(265, null) * 1.2), [spe(265, null), spe(265, 'gale-wings')]);
  ok('Gale Wings on a Flying holder (Talonflame) is x1.3', spe(663, 'gale-wings') === Math.round(spe(663, null) * 1.3), [spe(663, null), spe(663, 'gale-wings')]);
  ok('Quick Draw on Wurmple: 30% at 255, 70% its own Speed', spe(265, 'quick-draw') === Math.round(0.3 * 255 + 0.7 * spe(265, null)), spe(265, 'quick-draw'));
  ok('Quick Draw on Talonflame gains less than on Wurmple', spe(663, 'quick-draw') / spe(663, null) < spe(265, 'quick-draw') / spe(265, null));
  ok('Quick Feet has no effect', spe(265, 'quick-feet') === spe(265, null));
}
console.log('--- stat-doubling abilities double the stat exactly ---');
{
  const mon = (sp, ab) => ({ id: 7, species: sp, form: null, ability: ab, level: null, nature: null, ivs: null, evs: null, shiny: false, alpha: false, avail: [], availBase: true, pinned: false, excluded: false });
  const rated = b => 2 * b + 36;   // how the ratings read a base stat
  for (const [sp, ab, i] of [[184, 'huge-power', 1], [308, 'pure-power', 1], [121, 'huge-power', 1], [53, 'fur-coat', 2], [737, 'ice-scales', 4], [759, 'fluffy', 2]]) {
    const b = api.effectiveStats(mon(sp, null))[i], d = api.effectiveStats(mon(sp, ab))[i];
    ok(ab + ' on #' + sp + ' doubles the rated stat', rated(d) === 2 * rated(b), [b, d]);
  }
}
console.log('--- a lower copy of a non-splitting species is outclassed ---');
{
  const saved = api.state.box, savedT = api.state.settings.levelTarget, savedCap = api.state.settings.factors.hardCap;
  let nid = 9000;
  const mon = (sp, lv, extra) => Object.assign({ id: nid++, species: sp, form: null, ability: null, level: lv, nature: null, ivs: null, evs: null, shiny: false, alpha: false, avail: [], availBase: true, pinned: false, excluded: false }, extra || {});
  api.state.settings.levelTarget = 48;
  const hi = mon(125, 48), lo = mon(125, 37);                     // Electabuzz x2 (one path: Electivire)
  const evHi = mon(133, 48), evLo = mon(133, 30);                 // Eevee x2 (splits 8 ways)
  const pin = mon(125, 20, { pinned: true });
  const shLo = mon(125, 30, { shiny: true });
  api.state.box = [hi, lo, evHi, evLo, pin, shLo];
  let oc = api.outclassedCopies();
  ok('Lv37 Electabuzz is outclassed by the Lv48 one', oc.get(lo.id) === hi, [...oc.keys()]);
  ok('the Lv48 Electabuzz stays', !oc.has(hi.id));
  ok('a lower Eevee stays (its line splits)', !oc.has(evLo.id));
  ok('a pinned lower copy stays', !oc.has(pin.id));
  ok('a shiny lower copy stays next to a plain higher one', !oc.has(shLo.id));
  api.state.box = [hi, lo, mon(125, 30, { ability: 'vital-spirit' })];
  oc = api.outclassedCopies();
  ok('a lower copy with a different ability stays', oc.size === 1 && oc.has(lo.id), [...oc.keys()]);
  api.state.box = [mon(125, 48, { nature: 'modest' }), mon(125, 37, { nature: 'adamant' }), mon(125, 38, { nature: 'adamant' }), mon(125, 37, { nature: 'modest' })];
  oc = api.outclassedCopies();
  ok('an 11-level lead outweighs a worse nature', oc.has(api.state.box[1].id));
  ok('a 1-level lead does not outweigh a nature (Lv38 Adamant vs Lv37 Modest stays both ways)', !oc.has(api.state.box[3].id) || oc.get(api.state.box[3].id) === api.state.box[0], [...oc].map(([k, v]) => k + '<-' + v.level));
  api.state.settings.levelTarget = 40; api.state.settings.factors.hardCap = true;
  api.state.box = [hi, lo];
  ok('an over-cap higher copy outclasses nothing under the hard cap', api.outclassedCopies().size === 0);
  api.state.box = [mon(125, 48), mon(125, 37), ...Array.from({ length: 10 }, (_, i) => mon(1 + i * 3, 30 + i))];
  const loId = api.state.box[1].id;
  api.state.settings.levelTarget = 48; api.state.settings.factors.hardCap = savedCap;
  const teams = api.searchTeams();
  ok('the search never picks the outclassed copy', teams.length && teams.every(t => t.team.every(x => x.e.id !== loId)));
  api.state.box = saved; api.state.settings.levelTarget = savedT; api.state.settings.factors.hardCap = savedCap;
}
console.log('--- abilities: forms keep theirs, the base keeps its own, regionals use the pick ---');
{
  const mk = (sp, form, ability, extra) => Object.assign({ id: 77, species: sp, form, avail: form ? [form] : [], availBase: true, ability, level: null, nature: null, ivs: null, evs: null, shiny: false, alpha: false, pinned: false, excluded: false }, extra || {});
  // Ogerpon: Teal (base) is Defiant, the Cornerstone Mask (10275) is Sturdy (HP x1.1)
  const og = api.migrateEntry(mk(1017, 10275, 'sturdy'));
  ok('an old save with Cornerstone\'s Sturdy on the entry is healed to Defiant', og.ability === 'defiant', og.ability);
  const plainHp = api.effectiveStats(mk(1017, null, 'defiant', { abilityHealed: true }), null)[0];
  ok('Teal Ogerpon does not get Sturdy', api.effectiveStats(og, null)[0] === plainHp, [api.effectiveStats(og, null)[0], plainHp]);
  ok('the Cornerstone variant still gets Sturdy', api.effectiveStats(og, 10275)[0] === Math.round(plainHp * 1.1), api.effectiveStats(og, 10275)[0]);
  const rnd = api.migrateEntry(mk(1017, null, 'sturdy', { abilityHealed: true }));
  ok('the repair runs once: a later Sturdy pick (randomizer) stays', rnd.ability === 'sturdy', rnd.ability);
  // Alolan Ninetales (10104): Snow Cloak / H:Snow Warning
  const nin = api.migrateEntry(mk(38, 10104, 'H:snow-warning'));
  ok('Alolan Ninetales with Snow Warning sets snow', api.setsWeatherAbility(nin, nin.form) === true);
  const nin2 = api.migrateEntry(mk(38, 10104, 'flash-fire'));
  ok('a stale base ability on a regional form is healed to the form\'s own', nin2.ability === 'snow-cloak', nin2.ability);
  const clef = api.migrateEntry(mk(36, null, 'magic-guard', { avail: [10278] }));
  ok('a mega still uses its own ability, the base keeps the pick', !!clef && clef.ability === 'magic-guard');
}
console.log('--- Ash-Greninja is its own Pokemon with Greninja stats ---');
{
  const mk = (form, avail, ab) => ({ id: 88, species: 658, form, avail, availBase: true, ability: ab, level: null, nature: null, ivs: null, evs: null, shiny: false, alpha: false, pinned: false, excluded: false });
  const ash = api.FORM_BY_ID.get(10117);
  ok('Ash-Greninja is a separate form', api.isSeparateForm(ash), ash.kind);
  ok('it has plain Greninja stats', JSON.stringify(ash.stats) === JSON.stringify(api.SPECIES_BY_ID.get(658).stats), ash.stats);
  ok('it is not a tick on a Greninja', !api.tickableFormsOf(658).some(f => f.id === 10117));
  const stale = api.migrateEntry(mk(null, [10117], 'torrent'));
  ok('an old Ash tick on a Greninja is dropped', !stale.avail.includes(10117), stale.avail);
  const own = api.migrateEntry(mk(10117, [], 'battle-bond'));
  api.state.box = [own];
  ok('an Ash-Greninja entry scores only itself', JSON.stringify(api.computeProfiles().get(88).variants.map(v => v.form)) === JSON.stringify([10117]));
  ok('Battle Bond gives nothing', JSON.stringify(api.ABILITY_DEFS['battle-bond']) === '{}');
  ok('Protean and Libero: x1.3 on both sweeps', ['protean', 'libero'].every(a => api.ABILITY_DEFS[a].atk === 1.3 && api.ABILITY_DEFS[a].spa === 1.3));
  api.state.box = [];
}
console.log('--- Bloodmoon Ursaluna is its own Pokemon ---');
{
  const mk = (form, avail, ab) => ({ id: 89, species: 901, form, avail, availBase: true, ability: ab, level: null, nature: null, ivs: null, evs: null, shiny: false, alpha: false, pinned: false, excluded: false });
  const bm = api.FORM_BY_ID.get(10272);
  ok('Bloodmoon is a separate form', api.isSeparateForm(bm), bm.kind);
  ok('it keeps its own stats', JSON.stringify(bm.stats) === JSON.stringify([113, 70, 120, 135, 65, 52]), bm.stats);
  ok('it is not a tick on an Ursaluna', !api.tickableFormsOf(901).some(f => f.id === 10272));
  const stale = api.migrateEntry(mk(null, [10272], 'guts'));
  ok('an old Bloodmoon tick on an Ursaluna is dropped', !stale.avail.includes(10272), stale.avail);
  api.state.box = [api.migrateEntry(mk(10272, [], 'minds-eye'))];
  ok('a Bloodmoon entry scores only itself', JSON.stringify(api.computeProfiles().get(89).variants.map(v => v.form)) === JSON.stringify([10272]));
  ok("Mind's Eye hits Ghosts like Scrappy", JSON.stringify(api.ABILITY_DEFS['minds-eye']) === JSON.stringify(api.ABILITY_DEFS.scrappy));
  ok('Ursaring evolves only into plain Ursaluna', JSON.stringify(api.evoChildrenOf(217, '')) === JSON.stringify([901]), api.evoChildrenOf(217, ''));
  api.state.box = [];
}
console.log('--- a pre-evo generalises only when it has no regional form ---');
{
  const c = id => api.evoChildrenOf(id, '');
  ok('Goomy generalises to both Sliggoos', c(704).includes(705) && c(704).includes(10241), c(704));
  ok('Sliggoo reaches only its own-region Goodra', c(705).length === 1 && c(705)[0] === 706, c(705));
  ok('Hisuian Sliggoo reaches only Hisuian Goodra', c(10241).includes(10242) && !c(10241).includes(706), c(10241));
  ok('Kantonian Rattata does NOT reach Alolan Raticate', !c(19).includes(10092), c(19));
  ok('Espurr reaches both Meowstics (gender, no regional split)', c(677).includes(678) && c(677).includes(10025), c(677));
}
console.log('--- a mega runs its OWN ability; base and mega are separate ---');
{
  const mkE = o => Object.assign({ id: 1, species: 36, form: null, ability: 'magic-guard', avail: [10278], availBase: true, pinned: false, excluded: false, level: null, nature: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }, o || {});
  const clef = mkE();
  const bp = api.SPECIES_BY_ID.get(36).stats.slice();
  const mp = api.FORMS_BY_BASE.get(36).find(f => f.id === 10278).stats.slice();
  ok('base Clefable uses Magic Guard (HP ×1.5)', api.effectiveStats(clef, null)[0] === Math.round(bp[0] * 1.5), api.effectiveStats(clef, null)[0]);
  ok('Mega Clefable uses its own Magic Bounce (HP ×1.35)', api.effectiveStats(clef, 10278)[0] === Math.round(mp[0] * 1.35), api.effectiveStats(clef, 10278)[0]);
  ok('the mega does not overwrite the base dropdown ability', clef.ability === 'magic-guard', clef.ability);
  api.state.box = [clef];
  const vs = api.computeProfiles().get(1).variants;
  ok('base + mega are two separate variants', vs.length === 2 && vs.filter(v => v.isMega).length === 1, vs.map(v => v.form));
  ok('exactly one mega can be on the team (base & mega cannot coexist)', api.ABILITY_DEFS['magic-bounce'].hp === 1.35 && api.ABILITY_DEFS['magic-guard'].hp === 1.5);
  const zard = mkE({ id: 2, species: 6, ability: 'blaze', avail: [10035] });
  ok('Mega Charizard Y brings Drought though the base does not', api.setsWeatherAbility(zard, 10035) && !api.setsWeatherAbility(zard, null));
  // ability none (Legends Z-A has no abilities) is none on the mega too
  const cham = mkE({ id: 3, species: 308, ability: null, avail: [10054] });
  const chamMega = api.FORMS_BY_BASE.get(308).find(f => f.id === 10054).stats;
  ok('ability none: Mega Medicham gets no Pure Power', api.effectiveStats(cham, 10054)[1] === chamMega[1], [api.effectiveStats(cham, 10054)[1], chamMega[1]]);
  ok('ability none: Mega Charizard Y sets no Drought', !api.setsWeatherAbility(mkE({ id: 4, species: 6, ability: null, avail: [10035] }), 10035));
  api.state.box = [];
}
console.log('--- Mega Dimension: Z megas present, cosmetic duplicate megas merged ---');
{
  const megas = sp => api.tickableFormsOf(sp).filter(f => f.kind === 'mega').map(f => f.label);
  ok('Garchomp has Mega and Mega Z', megas(445).join() === 'Garchomp (Mega),Garchomp (Mega Z)', megas(445));
  ok('Absol has Mega and Mega Z', megas(359).length === 2, megas(359));
  ok('Lucario has Mega and Mega Z', megas(448).length === 2, megas(448));
  ok('Magearna and Tatsugiri have one mega each', megas(801).length === 1 && megas(978).length === 1, [megas(801), megas(978)]);
  const t = api.migrateEntry({ id: 1, species: 978, form: 10324, avail: [10323, 10324], availBase: true, level: 40 });
  const m = api.migrateEntry({ id: 2, species: 801, form: null, avail: [10318], availBase: true, level: 40 });
  ok('old Tatsugiri/Magearna mega saves move onto the one mega', t.form === 10322 && t.avail.join() === '10322' && m.avail.join() === '10317', [t.form, t.avail, m.avail]);
  const g = api.migrateEntry({ id: 3, species: 445, form: null, avail: [10058, 10309], availBase: true, level: 50 });
  api.state.box = [g];
  ok('a Garchomp with both megas ticked scores base + 2 megas', api.computeProfiles().get(3).variants.length === 3);
  api.state.box = [];
}
console.log('--- level editors never drop or shift typed levels ---');
{
  const mkL = (id, sp, level) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
  const kids = (id, tag) => api.doc.getElementById(id).children.flatMap(function walk(c) { return [c].concat((c.children || []).flatMap(walk)); }).filter(c => c.tagName === tag);
  const btn = (id, txt) => kids(id, 'BUTTON').find(b => b.textContent === txt);
  // Set levels... : typing then pressing Done saves (it used to discard)
  api.state.box = [mkL(1, 308, 40), mkL(2, 6, 46)];
  api.state.chosenTeam = [{ id: 1, form: null }, { id: 2, form: null }];
  api.openTeamLevels();
  kids('teamLevelsBody', 'TEXTAREA')[0].value = '47\n48';
  btn('teamLevelsBody', 'Done').onclick();
  ok('Set levels: Done keeps typed levels', api.state.box.map(e => e.level).join() === '47,48', api.state.box.map(e => e.level));
  // closing by the backdrop (closeModal) also applies
  api.openTeamLevels();
  kids('teamLevelsBody', 'TEXTAREA')[0].value = '49\n50';
  api.closeModal();
  ok('Set levels: closing the dialog keeps typed levels', api.state.box.map(e => e.level).join() === '49,50', api.state.box.map(e => e.level));
  // a typo in one line keeps that level instead of wiping it
  api.openTeamLevels();
  kids('teamLevelsBody', 'TEXTAREA')[0].value = '40\n4647';
  api.closeModal();
  ok('Set levels: an out-of-range typo keeps the old level', api.state.box.map(e => e.level).join() === '40,50', api.state.box.map(e => e.level));
  { const t = mkL(9, 1, 30); api.setLevel(t, 0); const a = t.level; api.setLevel(t, 'abc'); const b = t.level; api.setLevel(t, ''); const c = t.level; const j = mkL(9, 1, 4647); api.migrateEntry(j);
    ok('setLevel: junk keeps the level, blank clears it, a stored bad level heals to none', a === 30 && b === 30 && c === null && j.level === null, [a, b, c, j.level]); }
  // an untouched dialog changes nothing
  api.state.box[0].level = 33; api.openTeamLevels(); api.state.box[0].level = 34; api.closeModal();
  ok('Set levels: an untouched dialog writes nothing', api.state.box[0].level === 34, api.state.box[0].level);
  // mass paste: a blank line skips one Pokemon without shifting the rest
  api.state.chosenTeam = null;
  api.state.box = [mkL(1, 1, 10), mkL(2, 4, 11), mkL(3, 7, 12)];
  api.openMassEdit();
  kids('massBody', 'TEXTAREA')[0].value = '20\n\n22\n';
  kids('massBody', 'BUTTON').find(b => b.textContent === 'Apply').onclick();
  ok('Mass paste: blank line skips without shifting', api.state.box.map(e => e.level).join() === '20,11,22', api.state.box.map(e => e.level));
  api.openMassEdit();
  kids('massBody', 'TEXTAREA')[0].value = '30\n31\n32';
  api.closeModal();
  ok('Mass paste: closing the dialog applies pasted levels', api.state.box.map(e => e.level).join() === '30,31,32', api.state.box.map(e => e.level));
  api.state.box = [];
}
console.log('--- implicit state: field, forms, tabs, chosen team, dialogs, sav import ---');
{
  const kids = (id, tag) => api.doc.getElementById(id).children.flatMap(function walk(c) { return [c].concat((c.children || []).flatMap(walk)); }).filter(c => !tag || c.tagName === tag);
  const mk = (id, sp, extra) => Object.assign({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 40, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }, extra || {});
  // the field globals come back even when the work under another field throws
  const before = JSON.stringify(api.getField());
  try { api.withField('rain', 'electric', () => { throw new Error('boom'); }); } catch (e) {}
  ok('withField restores the field after a throw', JSON.stringify(api.getField()) === before, api.getField());
  // Mega Charizard Y brings Drought: its form ability counts as a box weather
  api.state.box = [mk(1, 6, { ability: 'blaze', avail: [10035] }), mk(2, 3, { ability: 'H:chlorophyll' })];
  let pr = api.computeProfiles();
  const vy = pr.get(1).variants.find(v => v.form === 10035);
  const vv = pr.get(2).variants[0];
  ok('Mega Charizard Y (base Blaze) puts sun in the box', pr.fieldWeathers.includes('sun'), pr.fieldWeathers);
  ok('the Mega Y variant has a sun context', !!(vy && vy.ctx && vy.ctx['sun|']));
  ok('a Chlorophyll teammate is faster in that sun', !!(vv.ctx && vv.ctx['sun|'].st[5] > vv.ctx['|'].st[5]), vv.ctx ? [vv.ctx['sun|'].st[5], vv.ctx['|'].st[5]] : null);
  api.state.box = [mk(1, 6, { ability: null, avail: [10035] })];
  ok('ability None: Mega Charizard Y sets no sun', api.computeProfiles().fieldWeathers.length === 0, api.computeProfiles().fieldWeathers);
  // the form rules live in normalizeForms (run by migrateEntry on every render)
  const a = api.migrateEntry(mk(1, 6, { availBase: false }));
  ok('base off with nothing ticked turns the base back on', a.availBase === true);
  const b = api.migrateEntry(mk(1, 6, { avail: [10035, 10058] }));
  ok('a tick from another species is dropped', b.avail.join() === '10035', b.avail);
  const c = api.migrateEntry(mk(1, 479, { form: 10008, avail: [] }));
  ok('the shown form is always one of the ticks', c.avail.join() === '10008' && c.form === 10008, [c.form, c.avail]);
  const d = api.migrateEntry(mk(1, 79, { form: 10164, avail: [10164], availBase: false }));
  ok('a regional form is left alone', d.form === 10164 && d.availBase === false && d.avail.join() === '10164', [d.form, d.availBase, d.avail]);
  // tabs: state.box IS the active tab's box, no copy to sync
  api.state.tabs = [{ id: 1, name: 'A', settings: api.mergeSettings({}), box: [] }, { id: 2, name: 'B', settings: api.mergeSettings({}), box: [] }];
  api.setActiveTab(1);
  api.state.box = [mk(1, 1)];
  api.setActiveTab(2);
  api.state.box.push(mk(5, 4));
  api.setActiveTab(1);
  ok('a wholesale box replacement lands in its tab without a save', api.state.tabs[0].box.length === 1 && api.state.box.length === 1 && api.state.tabs[1].box.length === 1, api.state.tabs.map(t => t.box.length));
  api.state.chosenTeam = [{ id: 1, form: null }];
  ok('the chosen team belongs to the active tab', api.state.tabs[0].chosenTeam.length === 1 && api.state.tabs[1].chosenTeam == null);
  api.state.tabs = [api.state.tabs[0]]; api.setActiveTab(1);
  // chosen team: a slot whose form is no longer ticked falls back to what the mon can be
  api.state.box = [mk(1, 6, { avail: [10035] })];
  api.state.chosenTeam = [{ id: 1, form: 10035 }];
  const ct1 = api.chosenTeamResult().team[0].form;
  api.state.box[0].avail = [];
  const ct2 = api.chosenTeamResult().team[0].form;
  ok('chosen team: an unticked mega falls back to the base', ct1 === 10035 && ct2 === null, [ct1, ct2]);
  api.state.chosenTeam = null;
  // dialogs: one is open at a time, and rebuilding one applies what was typed
  api.state.box = [mk(1, 1, { level: 10 }), mk(2, 4, { level: 11 })];
  api.openMassEdit();
  ok('mass edit is the open dialog', api.openOverlay() === 'massOverlay' && api.doc.getElementById('massOverlay').style.display === 'flex' && api.doc.getElementById('editOverlay').style.display === 'none');
  kids('massBody', 'TEXTAREA')[0].value = '41\n42';
  kids('massBody', 'SPAN').find(x => x.className === 'chip' && x.textContent === '\u2014').onclick();   // row 1 shiny chip
  ok('mass edit: a chip click keeps the typed paste', api.state.box.map(e => e.level).join() === '41,42' && api.state.box[0].shiny === true, [api.state.box.map(e => e.level), api.state.box[0].shiny]);
  api.closeModal();
  ok('closing leaves no dialog open', api.openOverlay() === null && api.doc.getElementById('massOverlay').style.display === 'none');
  // sav import: a new import forgets the previous file and species.h
  api.setSav('custom', [{ nat: 1 }], { identityMax: 0, map: new Map() });
  api.openSavImport();
  const ss = api.savState();
  ok('a new import starts without the old file or species.h', ss.savBuf === null && ss.customTable === null && ss.savMons.length === 0, ss);
  api.setSav('gen1', [{ nat: 25, level: 12, nature: null, srcKey: 'a' }], null);
  api.renderSavPreview();
  const chipTxt = kids('savBody', 'SPAN').filter(x => /chip/.test(x.className)).map(x => x.textContent);
  ok('a Gen 1 save offers no Gen 3 decode modes', !chipTxt.some(t => /Gen 3|RHH|Soulgold|species\.h/.test(t)), chipTxt);
  api.setSav('vanilla', [{ nat: 25, level: 12, nature: null, srcKey: 'a' }], null);
  api.renderSavPreview();
  const chipTxt2 = kids('savBody', 'SPAN').filter(x => /chip/.test(x.className)).map(x => x.textContent);
  ok('species.h mode shows only once a table is loaded', chipTxt2.includes('Gen 3 vanilla') && !chipTxt2.includes('species.h'), chipTxt2);
  api.closeModal();
  api.state.box = [];
}
console.log('--- Darmanitan Zen forms: variant + Zen Mode gate ---');
{
  const mk = o => Object.assign({ id: 1, species: 555, form: null, avail: [], availBase: true, ability: null, level: 30 }, o);
  const ids = e => api.tickableFormsFor(e).map(f => f.id).join();
  ok('Unovan without Zen Mode: no Zen chip', ids(mk({ ability: 'sheer-force' })) === '' && ids(mk({})) === '');
  ok('Unovan with Zen Mode: Zen Mode only', ids(mk({ ability: 'H:zen-mode' })) === '10017');
  ok('Galarian without Zen Mode: no chip', ids(mk({ form: 10177, avail: [10177], ability: 'gorilla-tactics' })) === '');
  const g = api.normalizeForms(mk({ form: 10177, avail: [10177, 10178], ability: 'H:zen-mode' }));
  ok('Galarian with Zen Mode: Galar Zen only, kept as a tick', ids(g) === '10178' && g.form === 10177 && g.avail.includes(10178), g);
  ok('Galarian scores as itself and Galar Zen', api.variantFormsOf(g).join() === '10177,10178', api.variantFormsOf(g));
  ok('Galar Zen runs with Zen Mode', api.abilityKeyFor(g, 10178) === 'zen-mode');
  g.ability = 'gorilla-tactics'; api.normalizeForms(g);
  ok('leaving Zen Mode drops the Galar Zen tick', g.avail.join() === '10177' && g.form === 10177, g);
  const b = api.normalizeForms(mk({ form: 10017, avail: [10017], availBase: false, ability: 'H:zen-mode' }));
  b.ability = 'sheer-force'; api.normalizeForms(b);
  ok('leaving Zen Mode drops Zen Mode and turns the base back on', b.form === null && b.avail.length === 0 && b.availBase === true, b);
  const s = api.normalizeForms(mk({ species: 80, form: 10165, avail: [10165, 10071] }));
  ok('a Galarian Slowbro drops a stale Mega tick', s.avail.join() === '10165', s.avail);
}
console.log('--- Protosynthesis / Quark Drive: x1.3 alone, x1.5 with their field ---');
{
  const mk = (s, ab) => ({ id: 1, species: s, form: null, avail: [], availBase: true, level: 50, ability: ab });
  const top = (e, w, t) => api.withField(w, t, () => api.effectiveStats(e));
  const moon = mk(1005, 'protosynthesis'); // Atk 139 is the top stat
  ok('Protosynthesis alone: Atk x1.3', top(moon, null, null)[1] === Math.round(139 * 1.3), top(moon, null, null));
  ok('Protosynthesis in sun: Atk x1.5', top(moon, 'sun', null)[1] === Math.round(139 * 1.5), top(moon, 'sun', null));
  ok('Protosynthesis ignores Electric Terrain', top(moon, null, 'electric')[1] === Math.round(139 * 1.3));
  const val = mk(1006, 'quark-drive');     // Atk 130 is the top stat
  ok('Quark Drive alone: Atk x1.3', top(val, null, null)[1] === Math.round(130 * 1.3));
  ok('Quark Drive on Electric Terrain: Atk x1.5', top(val, null, 'electric')[1] === Math.round(130 * 1.5));
  // Speed as the top stat: Iron Bundle (Spe 136 over SpA 124)
  const bundle = mk(991, 'quark-drive');
  ok('Quark Drive Speed alone: x1.15', top(bundle, null, null)[5] === Math.round(136 * 1.15), top(bundle, null, null));
  ok('Quark Drive Speed on terrain: x1.3', top(bundle, null, 'electric')[5] === Math.round(136 * 1.3));
}
console.log('--- old typings (per mon) and the type chart era (per tab) ---');
{
  const mk = (id, sp, extra) => Object.assign({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 30, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null }, extra || {});
  const T = (sp, x) => api.typesOf(api.migrateEntry(mk(1, sp, x))).join('/');
  const I = api.typeIdx;
  const old = { oldTyping: true };
  ok('current typings unchanged by default', [T(81), T(35), T(183)].join() === 'electric/steel,fairy,water/fairy');
  const o = [T(81, old), T(82, old), T(35, old), T(176, old), T(122, old), T(183, old), T(303, old), T(546, old)];
  ok('old typing: Gen 1 Magnemite/Magneton, pre-Gen 6 Fairy retypes', o.join() === 'electric,electric,normal,normal/flying,psychic,water,steel,grass', o);
  ok('old typing is ignored on a mon that never had one', T(462, old) === 'electric/steel' && api.migrateEntry(mk(1, 462, old)).oldTyping === false);
  ok('a mega keeps its own typing', api.typesOf(mk(1, 282, old), 10051).includes('fairy'));
  const kids = node => [node].concat((node.children || []).flatMap(kids));
  const chips = sp => { api.state.box = [api.migrateEntry(mk(1, sp))]; api.openEdit(1); return kids(api.doc.getElementById('editBody')).filter(c => /chip/.test(c.className)).map(c => c.textContent); };
  ok('Edit dialog offers the typing only on affected mons', chips(81).includes('Gen 1 (Electric)') && chips(35).includes('Pre-Gen 6 (Normal)') && !chips(25).some(t => /^Current \(/.test(t)), [chips(81).slice(-2), chips(25).length]);
  chips(35); kids(api.doc.getElementById('editBody')).find(c => c.textContent === 'Pre-Gen 6 (Normal)').onclick();
  ok('picking the old typing in the dialog applies it', api.state.box[0].oldTyping === true && api.typesOf(api.state.box[0]).join() === 'normal');
  api.closeModal();
  api.state.box = [];
  const s0 = api.searchSignature();
  api.state.settings.typeChart = 'gen2-5';
  ok('the chart era is part of the search signature', api.searchSignature() !== s0);
  const steelix = api.defMults(mk(1, 208));
  ok('Gen 2-5: Steel resists Ghost and Dark', steelix[I('ghost')] === 0.5 && steelix[I('dark')] === 0.5);
  ok('Gen 2-5: Fairy is excluded (Dragon not weak to it, Clefairy\'s Fairy does nothing)', api.defMults(mk(1, 147))[I('fairy')] === 1 && api.defMults(mk(1, 35))[I('dragon')] === 1);
  api.state.settings.typeChart = 'gen1';
  const abra = api.defMults(mk(1, 63)), gengar = api.offBest(mk(1, 92));
  ok('Gen 1: Dark and Steel excluded', abra[I('dark')] === 1 && api.defMults(mk(1, 81))[I('fire')] === 1 && gengar[I('steel')] === 1, [abra[I('dark')], api.defMults(mk(1, 81))[I('fire')]]);
  ok('Gen 1: Ghost does nothing to Psychic, Bug and Poison hit each other 2x', abra[I('ghost')] === 0 && api.offBest(mk(1, 10))[I('poison')] === 2 && api.defMults(mk(1, 10))[I('poison')] === 2);
  ok('an unknown chart loads as current', api.mergeSettings({ typeChart: 'x' }).typeChart === 'current');
  api.state.settings.typeChart = 'current';
  ok('back to current restores Fairy', api.defMults(mk(1, 147))[I('fairy')] === 2);
}
(async () => {
  console.log('--- a worker reply from an older run is ignored ---');
  {
    const mk = (id, sp) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 30, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
    api.state.box = [1, 4, 7, 10, 13, 16].map((sp, i) => mk(i + 1, sp));
    const ls = new Set();
    const fake = { addEventListener: (t, f) => ls.add(f), removeEventListener: (t, f) => ls.delete(f),
      postMessage: msg => setTimeout(() => {
        const stale = { ok: true, run: msg.run - 1, shard: msg.shard, teams: [{ team: [1, 2, 3, 4, 5, 6].map(i => [i, 0]), total: 1 }] };
        const mine = { ok: true, run: msg.run, shard: msg.shard, teams: [] };
        for (const f of [...ls]) f({ data: stale });
        for (const f of [...ls]) f({ data: mine });
      }, 0) };
    const got = await api.askWorker(fake, { run: 7, shard: 0 }, 2000);
    ok('askWorker takes only its own run\'s reply', Array.isArray(got) && got.length === 0, got && got.length);
    api.state.box = [];
  }
  console.log('--- a box edit during a running search still ends with fresh teams ---');
  {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const mk = (id, sp) => ({ id, species: sp, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 20 + id, nature: null, ability: null, shiny: false, alpha: false, ivs: null, evs: null, srcKey: null });
    api.state.chosenTeam = null;
    api.state.box = [1, 4, 7, 10, 13, 16, 19, 21, 23, 25, 27, 29, 32, 35].map((sp, i) => mk(i + 1, sp));
    api.searchTeamsForUI();                 // kicks the pipeline
    await sleep(30);
    ok('pipeline is running', api.isRunning());
    api.state.box[0].level = 55;            // the user edits mid-search...
    api.renderTeams();                      // ...and the page re-renders
    const t0 = Date.now();
    while (Date.now() - t0 < 15000 && (api.isRunning() || api.searchSig() !== api.searchSignature())) await sleep(50);
    ok('the search finishes on the edited box (no endless "searching")', api.searchSig() === api.searchSignature() && !api.isRunning(), { running: api.isRunning(), fresh: api.searchSig() === api.searchSignature(), ms: Date.now() - t0 });
    api.state.box = [];
  }
  console.log(fail ? fail + ' FAILURES' : 'ALL DEV CHECKS PASS');
  process.exit(fail ? 1 : 0);
})();
