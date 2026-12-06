const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const mon = (id, species, extra) => Object.assign({ id, species, form: null, avail: [], availBase: true, pinned: false, excluded: false, level: 30, nature: null, ability: null, shiny: false, alpha: false }, extra || {});
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

module.exports = async ({ boot, ok }) => {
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

};
