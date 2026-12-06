const fs = require('fs'), path = require('path'), acorn = require('acorn');
const APP = process.env.APP_HTML || 'pokemon-team-builder.html';
const html = fs.readFileSync(APP, 'utf8');
const sites = [], gaps = { statements: [], decisions: [], defaults: [], skipped: [] };

function instrument(src, base) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script' });
  const ins = [];
  const site = (kind, node, extra) => (sites.push({ kind, at: base + node.start, end: base + node.end, ...extra }), sites.length - 1);
  const wrap = (node, open, close, depth) => { ins.push({ pos: node.start, text: open, open: true, depth }); ins.push({ pos: node.end, text: close, open: false, depth }); };
  const isLogic = n => n.type === 'LogicalExpression' && n.operator !== '??';
  const leaves = (n, out = []) => (isLogic(n) ? (leaves(n.left, out), leaves(n.right, out)) : out.push(n), out);
  const constant = n => /^(Literal|ArrayExpression|ObjectExpression|TemplateLiteral|ArrowFunctionExpression|FunctionExpression|NewExpression)$/.test(n.type);
  const PRED = /^(includes|has|some|every|isArray|isInteger|isFinite|test|startsWith|endsWith|hasOwn|contains|matches)$/;
  const boolish = n => (n.type === 'BinaryExpression' && /^(===|!==|==|!=|<|>|<=|>=|in|instanceof)$/.test(n.operator)) || (n.type === 'UnaryExpression' && n.operator === '!')
    || (n.type === 'Literal' && typeof n.value === 'boolean') || (n.type === 'CallExpression' && PRED.test(n.callee.property?.name || n.callee.name || ''))
    || (n.type === 'ChainExpression' && boolish(n.expression));
  const decision = (node, depth, test) => {
    const ls = isLogic(node) ? leaves(node) : [node], last = ls[ls.length - 1];
    const sel = ls.length > 1 && (constant(last) || (!test && !boolish(last)));
    const conds = sel ? ls.slice(0, -1) : ls, id = site('decision', node, { n: conds.length, sel });
    wrap(node, `__mc.d(${id},(__mc.b(${id}),`, '))', depth);
    conds.forEach((l, k) => wrap(l, `__mc.c(${id},${k},`, ')', depth + 1));
    if (sel) wrap(ls[ls.length - 1], `(__mc.e(${id}),`, ')', depth + 1);
    return ls;
  };
  const stmt = (node, depth, bare) => {
    const id = site('statement', node);
    if (bare) wrap(node, `{__mc.s(${id});`, '}', depth);
    else ins.push({ pos: node.start, text: `__mc.s(${id});`, open: true, depth });
  };
  const fnStack = [];
  function walk(node, depth, parent, key) {
    if (!node || typeof node.type !== 'string') return;
    if (node.type === 'VariableDeclaration' && /DEX_DATA/.test(node.declarations[0]?.id?.name || '')) return;
    const isFn = /Function/.test(node.type);
    if (isFn) {
      const id = site('function', node);
      if (node.body.type === 'BlockStatement') ins.push({ pos: node.body.start + 1, text: `__mc.s(${id});`, open: true, depth });
      else wrap(node.body, `(__mc.s(${id}),`, ')', depth);
      fnStack.push(id);
    }
    for (const list of ['body', 'consequent']) if (Array.isArray(node[list])) for (const s of node[list]) stmt(s, depth + 1, false);
    for (const k of ['consequent', 'alternate', 'body']) if (node[k] && !Array.isArray(node[k]) && /Statement|Declaration/.test(node[k].type) && node[k].type !== 'BlockStatement' && !isFn && node.type !== 'SwitchCase') stmt(node[k], depth + 1, true);
    let skip = new Set();
    if (isLogic(node) && !(parent && isLogic(parent))) skip = new Set(decision(node, depth, parent && ((key === 'test' && /If|Conditional|While|For/.test(parent.type)) || (parent.type === 'UnaryExpression' && parent.operator === '!'))));
    else if (['IfStatement', 'ConditionalExpression', 'WhileStatement', 'DoWhileStatement', 'ForStatement'].includes(node.type) && node.test && !isLogic(node.test)) decision(node.test, depth, true);
    if (node.type === 'LogicalExpression' && node.operator === '??') {
      const id = site('nullish', node.left);
      wrap(node.left, `__mc.q(${id},`, ')', depth + 1);
    }
    if ((node.type === 'MemberExpression' || node.type === 'CallExpression') && node.optional) {
      const obj = node.type === 'MemberExpression' ? node.object : node.callee;
      if (node.type === 'CallExpression' && obj.type === 'MemberExpression') sites.push({ kind: 'skipped', at: base + node.start, end: base + node.end });
      else { const id = site('nullish', obj); wrap(obj, `__mc.q(${id},`, ')', depth + 1); }
    }
    if (node.type === 'AssignmentPattern') {
      const id = site('default', node, { fn: fnStack[fnStack.length - 1] });
      wrap(node.right, `(__mc.u(${id}),`, ')', depth + 1);
    }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach(c => walk(c, depth + 2, node, k));
      else if (v && typeof v.type === 'string') walk(v, depth + 2, node, k);
    }
    if (isFn) fnStack.pop();
  }
  walk(ast, 0, null, null);
  ins.sort((a, b) => a.pos - b.pos || (a.open === b.open ? (a.open ? a.depth - b.depth : b.depth - a.depth) : a.open ? 1 : -1));
  let out = '', at = 0;
  for (const i of ins) { out += src.slice(at, i.pos) + i.text; at = i.pos; }
  return out + src.slice(at);
}

let out = '', at = 0;
for (const m of html.matchAll(/(<script[^>]*>)([\s\S]*?)(<\/script>)/g)) {
  const start = m.index + m[1].length;
  out += html.slice(at, start) + instrument(m[2], start);
  at = start + m[2].length;
}
out += html.slice(at);
const tmp = path.join(require('os').tmpdir(), 'pkmn-cov-' + process.pid + '.html');
fs.writeFileSync(tmp, out);

const hits = new Int32Array(sites.length), evals = sites.map(() => new Set()), stacks = sites.map(() => []), nul = sites.map(() => [0, 0]);
globalThis.__mc = {
  s: id => { hits[id]++; },
  b: id => { stacks[id].push([]); },
  c: (id, k, v) => { const st = stacks[id]; st[st.length - 1][k] = !!v; return v; },
  e: id => { const st = stacks[id]; st[st.length - 1].used = true; },
  d: (id, v) => { const vec = stacks[id].pop(), o = sites[id].sel ? vec.used : v; evals[id].add(Array.from({ length: sites[id].n }, (_, k) => (vec[k] === undefined ? '-' : vec[k] ? 'T' : 'F')).join('') + (o ? '1' : '0')); return v; },
  q: (id, v) => { nul[id][v == null ? 1 : 0]++; return v; },
  u: id => { hits[id]++; },
};

const lineOf = pos => html.slice(0, pos).split('\n').length;
const snip = s => html.slice(s.at, Math.min(s.end, s.at + 90)).replace(/\s+/g, ' ');
function report() {
  fs.rmSync(tmp, { force: true });
  const shown = (vs, k) => vs.some(a => vs.some(b => a[k] !== '-' && b[k] !== '-' && a[k] !== b[k] && a.at(-1) !== b.at(-1)
    && [...a.slice(0, -1)].every((x, j) => j === k || x === b[j] || x === '-' || b[j] === '-')));
  const tally = {};
  const count = (kind, ok) => { tally[kind] = tally[kind] || [0, 0]; tally[kind][0]++; if (ok) tally[kind][1]++; };
  sites.forEach((s, id) => {
    if (s.kind === 'statement' || s.kind === 'function') { count(s.kind, hits[id] > 0); if (!hits[id]) gaps.statements.push(s); }
    else if (s.kind === 'decision') {
      const vs = [...evals[id]], miss = [];
      for (let k = 0; k < s.n; k++) if (!shown(vs, k)) miss.push(k);
      count('condition', true); tally.condition[0] += s.n - 1; tally.condition[1] += s.n - 1 - miss.length;
      count('decision', miss.length === 0 && vs.some(v => v.endsWith('1')) && vs.some(v => v.endsWith('0')));
      if (miss.length) gaps.decisions.push({ ...s, miss, seen: vs.slice(0, 6) });
    } else if (s.kind === 'nullish') { const ok = nul[id][0] && nul[id][1]; count('nullish', ok); if (!ok) gaps.decisions.push({ ...s, miss: [nul[id][1] ? 'never set' : nul[id][0] ? 'never null' : 'never run'] }); }
    else if (s.kind === 'default') { const used = hits[id], calls = s.fn != null ? hits[s.fn] : 0, ok = used > 0 && calls > used; count('default', ok); if (!ok) gaps.defaults.push({ ...s, miss: [used ? 'always defaulted' : 'never defaulted'] }); }
    else if (s.kind === 'skipped') { count('skipped', false); gaps.skipped.push(s); }
  });
  const lines = ['MC/DC report for ' + APP, ...Object.entries(tally).map(([k, [n, ok]]) => `  ${k.padEnd(10)} ${ok}/${n}  ${(100 * ok / n).toFixed(1)}%`)];
  for (const [k, list] of Object.entries(gaps)) if (list.length) {
    lines.push('', k.toUpperCase() + ' (' + list.length + ')');
    for (const s of list.sort((a, b) => a.at - b.at)) lines.push(`  L${lineOf(s.at)}  ${snip(s)}${s.miss ? '  ::  ' + s.miss.join(',') + (s.seen ? '  ' + s.seen.join(' ') : '') : ''}`);
  }
  fs.writeFileSync(process.env.COV_OUT || 'coverage-report.txt', lines.join('\n') + '\n');
  console.log(lines.slice(0, Object.keys(tally).length + 1).join('\n'));
}
process.on('exit', report);
process.env.APP_HTML = tmp;
require('./dev-checks.js');
