(() => {
'use strict';
const API = window.CONTROL_API || '', KEY = 'cartel-control';
const $ = (id) => document.getElementById(id);
const L = {}, C = {}, D = {}, after = [], params = {day: 'today'};
let tables = null, busy = false, readAt = 0;
const store = (v) => { try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); if (v) (v.stay ? localStorage : sessionStorage).setItem(KEY, v.token); } catch (e) {} token = v ? v.token : ''; };
let token = ''; try { token = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''; } catch (e) {}

const dash = {
  loader: (id, o) => { L[id] = o; }, calc: (id, o) => { C[id] = o; }, draw: (n, f) => { D[n] = f; }, onData: (f) => { after.push(f); },
  params: () => params, setParams: (p) => { Object.assign(params, p); draw(); },
  data: (id) => {
    if (L[id]) {
      if (!tables) return {status: 'loading', data: null};
      try { return {status: 'ok', data: L[id].fn({answer: {values: tables[id]}}).rows}; } catch (e) { return {status: 'error', data: null}; }
    }
    const ins = C[id].inputs.map(dash.data), bad = ins.find((x) => x.status !== 'ok');
    if (bad) return {status: bad.status, data: null};
    try { return {status: 'ok', data: C[id].fn(...ins.map((x) => x.data))}; } catch (e) { console.error(id, e); return {status: 'error', data: null}; }
  },
};
function draw() {
  after.forEach((f) => f());
  document.querySelectorAll('[data-draw]').forEach((el) => { try { D[el.dataset.draw](el); } catch (e) { console.error(el.dataset.draw, e); el.textContent = '—'; } });
}
async function call(fn, ...args) {
  let j;
  try {
    const r = await fetch(API, {method: 'POST', body: JSON.stringify({fn, args}), headers: {'Content-Type': 'text/plain;charset=utf-8'}, credentials: 'omit', redirect: 'follow', referrerPolicy: 'no-referrer'});
    j = await r.json();
  } catch (e) { throw new Error('OFFLINE'); }
  if (!j.ok) throw new Error(j.error);
  return j.data;
}
const say = (t) => { $('msg').textContent = t; };
const why = (m) => {
  const n = Number(m.split(' ')[1]);
  if (m.startsWith('WRONG')) return `That password is not right. ${n === 1 ? 'One more wrong try locks the page.' : n + ' tries left.'}`;
  if (m.startsWith('LOCKED')) return `Too many wrong passwords. The page is locked for ${n} minute${n === 1 ? '' : 's'}.`;
  return {SIGN_IN: 'Please sign in again.', NOT_SET_UP: 'No password has been set yet.', OFFLINE: 'No connection. Check your internet and try again.'}[m] || 'Something went wrong. Please try again in a minute.';
};
function show(inside) {
  $('door').hidden = inside; $('inside').hidden = !inside;
  if (!inside) { tables = null; draw(); }
}
function got(t) {
  tables = t; readAt = Date.now();
  $('when').textContent = 'Read at ' + new Date().toLocaleTimeString('en-US', {hour: 'numeric', minute: '2-digit'});
  draw();
}
async function refresh() {
  if (busy || !token) return;
  busy = true; $('again').disabled = true; $('when').textContent = 'Reading the figures…';
  const mine = token;
  try { const d = await call('read', mine); if (token === mine) got(d.tables); }
  catch (e) {
    if (token !== mine) ;
    else if (e.message === 'SIGN_IN') { store(null); show(false); say(why('SIGN_IN')); }
    else $('when').textContent = why(e.message);
  }
  busy = false; $('again').disabled = false;
}
$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (busy || !$('pw').value.trim()) return;
  busy = true; $('go').disabled = true; $('go').textContent = 'Checking…'; say('');
  try {
    const stay = $('stay').checked, d = await call('signIn', $('pw').value, stay);
    store({token: d.token, stay}); $('pw').value = ''; show(true); got(d.tables); scrollTo(0, 0);
  } catch (e) { say(why(e.message)); $('pw').select(); }
  busy = false; $('go').disabled = false; $('go').textContent = 'Open the dashboard';
});
$('eye').addEventListener('click', () => { const s = $('pw').type === 'password'; $('pw').type = s ? 'text' : 'password'; $('eye').textContent = s ? 'Hide' : 'Show'; });
$('again').addEventListener('click', refresh);
$('out').addEventListener('click', () => { const t = token; store(null); show(false); say('You are signed out.'); call('signOut', t).catch(() => {}); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && token && Date.now() - readAt > 6e5) refresh(); });
let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide && tables) { wide = innerWidth; draw(); } });

for (const id of ['sales', 'months', 'attendance', 'waitrows', 'lastread', 'questionrows', 'billrows', 'checklog', 'pricerows', 'creditrows']) {
  dash.loader(id, {fn: ({answer}) => {
    if (!answer || !Array.isArray(answer.values)) throw new Error('The sheet gave no table');
    const day = (v) => /^\d{5}(\.\d+)?$/.test(v) ? new Date(Math.round((Number(v) - 25569) * 86400) * 1000).toISOString().slice(0, 16).replace('T', ' ') : v;
    const nums = ['sales', 'cash', 'start_total', 'target', 'total', 'days', 'average', 'projected', 'photos', 'qty', 'price', 'credit_expected_aed'];
    const head = answer.values[0].map((h) => String(h).replace(/[^A-Za-z0-9_]+/g, ' ').trim().replace(/ /g, '_').toLowerCase());
    const rows = answer.values.slice(1).map((r) => Object.fromEntries(head.map((h, i) => {
      const v = String(r[i] ?? '').trim();
      if (nums.includes(h)) return [h, v === '' || isNaN(Number(v.replace(/,/g, ''))) ? null : Number(v.replace(/,/g, ''))];
      return [h, /^(date|bill_date|opened|month|through|start_through|since|sent|last_answer|time_dubai)$/.test(h) ? day(v) : v];
    }))).filter((r) => r[head[0]] && !(head.includes('list_id') && !r.list_id));
    return {columns: head, rows};
  }});
}

dash.calc('month', {inputs: ['months'], title: 'This month so far', fn: (months) => {
  const m = months.filter((r) => r.total != null && r.through).sort((a, b) => a.month < b.month ? 1 : -1)[0];
  if (!m) return [];
  const d = new Date(m.month + 'T00:00:00Z');
  const inMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return [{name: d.toLocaleDateString('en-GB', {month: 'long', timeZone: 'UTC'}), total: Math.round(m.total), target: m.target, percent: Math.round(m.total / m.target * 100), estimate: m.projected, through: m.through, missing_days: Number(m.through.slice(8, 10)) - m.days, needed_per_day: Math.round(m.target / inMonth), month: m.month}];
}});

dash.calc('lastday', {inputs: ['sales'], title: 'Latest day', fn: (sales) => {
  const s = sales.filter((r) => r.sales != null).sort((a, b) => a.date < b.date ? 1 : -1), a = s[0];
  if (!a) return [];
  const w = new Date(Date.parse(a.date + 'T00:00:00Z') - 7 * 864e5).toISOString().slice(0, 10), b = s.find((r) => r.date === w);
  return [{date: a.date, sales: Math.round(a.sales), cash: a.cash == null ? null : Math.round(a.cash), week_before: b ? Math.round(b.sales) : null, change: b ? Math.round((a.sales / b.sales - 1) * 100) : null}];
}});

dash.calc('waiting', {inputs: ['waitrows'], title: 'Waiting for you', fn: (waitrows) => waitrows.filter((r) => r.status === 'open').sort((a, b) => a.since < b.since ? -1 : a.since > b.since ? 1 : 0)});
dash.calc('waitcount', {inputs: ['waiting'], title: 'How many wait for you', fn: (waiting) => waiting.length});

dash.calc('checks', {inputs: ['checklog'], title: 'Daily checks', fn: (checklog) => {
  const START = '2026-12-30', n = new Date(Date.now() + 4 * 36e5), late = n.getUTCHours() < 5;
  const back = dash.params().day === 'yesterday' ? 1 : 0;
  const day = new Date(n.getTime() - ((late ? 1 : 0) + back) * 864e5).toISOString().slice(0, 10);
  if (day < START) return [];
  const h = back ? 99 : n.getUTCHours() + n.getUTCMinutes() / 60 + (late ? 24 : 0);
  const E = [];
  for (const [k, a] of [['kitchen', 'Kitchen'], ['bar', 'Bar'], ['service', 'Service'], ['lounge', 'Lounge']]) E.push([`chk-${k}-open`, a, 'Opening list', '', 9], [`chk-${k}-close`, a, 'Closing list', '', 26]);
  E.push(['chk-manager-close', 'Manager', 'Closing list', '', 26]);
  for (const [k, a] of [['kitchen', 'Kitchen'], ['bar', 'Bar']]) E.push([`temp-${k}`, a, 'Fridges', '9 AM', 9], [`temp-${k}`, a, 'Fridges', '5 PM', 17], [`temp-${k}`, a, 'Fridges', 'Closing', 26]);
  E.push(['temp-kitchen-hot', 'Kitchen', 'Hot food', '1 PM', 13], ['temp-kitchen-hot', 'Kitchen', 'Hot food', '8 PM', 20], ['temp-kitchen-cook', 'Kitchen', 'Cooked food', 'Lunch', 15], ['temp-kitchen-cook', 'Kitchen', 'Cooked food', 'Dinner', 23]);
  const rec = checklog.map((r) => { const L = String(r.what_was_sent || '').split('\n'), m = L[0].match(/^Day (\d{4}-\d{2}-\d{2})(?: · (.*))?$/); return {...r, day: m ? m[1] : '', slot: m && m[2] || '', lines: L.slice(1)}; });
  const order = ['Kitchen', 'Bar', 'Service', 'Lounge', 'Manager'];
  return E.map(([id, area, check, slot, due]) => {
    const r = rec.filter((x) => x.list_id === id && x.day === day && (!slot || x.slot === slot)).pop();
    const ticks = r ? r.lines.filter((l) => /^\[[x ]\]/.test(l)) : [], done = ticks.filter((l) => l.startsWith('[x]')).length;
    const why = r ? (r.lines.find((l) => l.startsWith('Not done because:')) || '') : '';
    const cash = r ? (r.what_was_sent.match(/\(cash: ([^)]*)\)/) || [])[1] || '' : '';
    const status = r ? (ticks.length && done < ticks.length ? 'Sent, not all done' : 'Sent') : h > due + 1 ? 'Not sent' : 'Not due yet';
    return {key: (id + ' ' + slot).trim(), day, area, check: check + (slot ? ', ' + slot : ''), status, by: r ? r.name : '', at: r ? String(r.time_dubai).slice(11, 16) : '', done: ticks.length ? `${done} of ${ticks.length} done` : '', note: [why, cash && 'Cash counted: ' + cash].filter(Boolean).join('. ')};
  }).sort((a, b) => order.indexOf(a.area) - order.indexOf(b.area));
}});
dash.calc('checkcount', {inputs: ['checks'], title: 'Checks sent', fn: (checks) => [{sent: checks.filter((c) => c.status.startsWith('Sent')).length, expected: checks.length, missing: checks.filter((c) => c.status === 'Not sent').length}]});

dash.calc('warm', {inputs: ['checklog'], title: 'Temperatures outside the limit', fn: (checklog) => {
  const from = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), out = [], again = [];
  checklog.forEach((r, i) => {
    const L = String(r.what_was_sent || '').split('\n'), day = (L[0].match(/^Day (\S+)/) || [])[1] || '';
    if (day < from || !String(r.list_id).startsWith('temp-')) return;
    L.slice(1).forEach((l, j) => {
      const p = l.split(' | ');
      if (String(r.list_id).startsWith('temp-again-')) { again.push({area: r.list_id.slice(11), name: p[1], ok: !/TOO (WARM|COLD)/.test(l), at: r.time_dubai}); return; }
      if (!/TOO (WARM|COLD)/.test(l)) return;
      const did = (l.match(/did: ([^|]*)/) || [])[1] || '', a = (l.match(/again: ([^|]*)/) || [])[1] || '';
      out.push({key: i + '-' + j, day, at: r.time_dubai, area: r.area, id: r.list_id, name: p[1] || '', reading: (p[2] || '') + '°C', limit: /TOO WARM/.test(l) ? 'Too warm' : 'Too cold', did: did.trim(), again: a.trim(), fixed: / OK/.test(a) || /thrown away/i.test(did)});
    });
  });
  for (const o of out) { const f = again.find((g) => o.id.startsWith('temp-' + g.area) && g.name === o.name && g.at > o.at && g.ok); if (f) { o.fixed = true; o.again = 'OK at ' + String(f.at).slice(11, 16); } }
  return out.reverse();
}});

dash.calc('stock', {inputs: ['checklog'], title: 'Stock counts', fn: (checklog) => {
  const today = new Date(Date.now() + 4 * 36e5).toISOString().slice(0, 10), base = today < '2027-01-03' ? '2027-01-03' : today;
  const d = new Date(base + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + (7 - d.getUTCDay()) % 7);
  const last = checklog.filter((r) => String(r.list_id).startsWith('stock-')).pop();
  return [{next_weekly: d.toISOString().slice(0, 10), last_sent: last ? String(last.time_dubai).slice(0, 10) : '', last_list: last ? last.list : ''}];
}});

dash.calc('questions', {inputs: ['questionrows'], title: 'Open questions', fn: (questionrows) => {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], now = Date.now() + 4 * 36e5;
  const R = {chef: 'Chef', manager: 'Manager', bar: 'Bar', accountant: 'Accountant'};
  return questionrows.filter((q) => q.title).map((q) => {
    const all = [...String(q.note).matchAll(/\(Claude (\d{1,2}) ([A-Z][a-z]{2})(?: (\d{1,2}):(\d{2}))?\)/g)], m = all[all.length - 1];
    let asked = '', cut = '';
    if (m && M.includes(m[2])) {
      const mk = (y) => new Date(Date.UTC(y, M.indexOf(m[2]), Number(m[1]), m[3] ? Number(m[3]) : 23, m[4] ? Number(m[4]) : 59));
      let t = mk(new Date(now).getUTCFullYear()); if (t.getTime() > now + 2 * 864e5) t = mk(new Date(now).getUTCFullYear() - 1);
      cut = t.toISOString().slice(0, 16).replace('T', ' '); asked = cut.slice(0, 10);
    }
    const answered = !!q.last_answer && (q.status === 'open' || !cut || q.last_answer > cut);
    return {id: q.id, role: R[q.role] || q.role, title: q.title, asked, days: asked ? Math.max(0, Math.floor((Date.parse(new Date(now).toISOString().slice(0, 10)) - Date.parse(asked)) / 864e5)) : null, state: answered ? 'Answered' : 'Waiting for the team'};
  }).sort((a, b) => (b.days ?? 0) - (a.days ?? 0));
}});
dash.calc('roles', {inputs: ['questions'], title: 'Open questions by person', fn: (questions) => [...new Set(questions.map((q) => q.role))].map((role) => {
  const q = questions.filter((x) => x.role === role), w = q.filter((x) => x.state !== 'Answered');
  return {role, waiting: w.length, answered: q.length - w.length, oldest_days: w.length ? Math.max(...w.map((x) => x.days ?? 0)) : 0};
}).sort((a, b) => b.waiting - a.waiting)});
dash.calc('questioncount', {inputs: ['questions'], title: 'Open questions in total', fn: (questions) => questions.length});

dash.calc('bills', {inputs: ['billrows'], title: 'Latest uploads', fn: (billrows) => billrows.map((b, i) => ({key: String(i), sent: b.sent, name: b.name, photos: b.photos, status: !b.entered ? 'To enter' : /^yes/.test(b.entered) ? 'Entered' : /^part/.test(b.entered) ? 'Entered in part' : /duplicate/.test(b.entered) ? 'Duplicate' : 'Not a bill'})).reverse()});
dash.calc('billcount', {inputs: ['bills'], title: 'Uploads still to enter', fn: (bills) => bills.filter((b) => b.status === 'To enter').length});
dash.calc('priceup', {inputs: ['pricerows'], title: 'Prices that went up', fn: (pricerows) => {
  const from = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10), groups = {}, out = [];
  for (const r of pricerows) if (r.price > 0) (groups[r.item + '~' + r.supplier] ??= []).push(r);
  for (const [key, g] of Object.entries(groups)) {
    g.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const now = g[g.length - 1], i = g.findLastIndex((r) => Math.abs(r.price / now.price - 1) > .005);
    if (i < 0) continue;
    const old = g[i], first = g[i + 1];
    if (now.price < old.price * 1.03 || first.date < from) continue;
    out.push({key, item: now.item, supplier: now.supplier, unit: now.unit, before: old.price, now: now.price, change: Math.round((now.price / old.price - 1) * 100), since: first.date, brand: now.brand !== old.brand ? now.brand : ''});
  }
  return out.sort((a, b) => a.since < b.since ? 1 : a.since > b.since ? -1 : b.change - a.change);
}});
dash.calc('cheaper', {inputs: ['pricerows'], title: 'Cheaper at another supplier', fn: (pricerows) => {
  const ago = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10), items = {}, out = [];
  for (const r of pricerows) if (r.price > 0) (items[r.item] ??= []).push(r);
  for (const [item, g] of Object.entries(items)) {
    const last = {};
    for (const r of [...g].sort((a, b) => a.date < b.date ? -1 : 1)) last[r.supplier] = r;
    const best = Object.values(last).filter((r) => r.date >= ago(150)).sort((a, b) => a.price - b.price)[0];
    if (!best) continue;
    const dear = g.filter((r) => r.date >= ago(45) && r.supplier !== best.supplier && r.price >= best.price * 1.05);
    if (!dear.length) continue;
    const top = [...dear].sort((a, b) => a.date < b.date ? 1 : -1)[0];
    out.push({item, unit: top.unit, paid: top.price, supplier: top.supplier, brand: top.brand, best: best.price, best_supplier: best.supplier, best_brand: best.brand, best_date: best.date, extra: Math.round(dear.reduce((s, r) => s + (r.qty || 0) * (r.price - best.price), 0))});
  }
  return out.filter((r) => r.extra >= 1).sort((a, b) => b.extra - a.extra);
}});
dash.calc('pricecount', {inputs: ['pricerows', 'cheaper'], title: 'Prices followed', fn: (pricerows, cheaper) => [{items: new Set(pricerows.map((r) => r.item)).size, last: pricerows.reduce((a, r) => r.date > a ? r.date : a, ''), extra: cheaper.reduce((s, r) => s + r.extra, 0)}]});
dash.calc('credits', {inputs: ['creditrows'], title: 'Supplier credits to collect', fn: (creditrows) => creditrows.filter((r) => /^open/i.test(r.status)).map((r) => ({bill: r.bill_no, supplier: (r.supplier.match(/\(([^)]+)\)/) || [])[1] || r.supplier, date: r.bill_date, amount: r.credit_expected_aed, next: r.status.replace(/^open[\s:-]*/i, '').replace(/^./, (c) => c.toUpperCase())})).sort((a, b) => b.amount - a.amount)});
dash.calc('credittotal', {inputs: ['credits'], title: 'Credits to collect in total', fn: (credits) => Math.round(credits.reduce((s, r) => s + (r.amount || 0), 0) * 100) / 100});

dash.calc('waste', {inputs: ['checklog'], title: 'Thrown away and staff meals', fn: (checklog) => {
  const from = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10), by = {};
  for (const r of checklog) {
    const L = String(r.what_was_sent || '').split('\n'), day = (L[0].match(/^Day (\S+)/) || [])[1] || '';
    if (day < from || !String(r.list_id).startsWith('waste-')) continue;
    for (const l of L.slice(1)) {
      const [kind, , item, q, unit, why] = l.split(' | ');
      if (kind !== 'thrown' && kind !== 'staff') continue;
      const k = [kind, item.toLowerCase(), unit].join('~'), o = by[k] ??= {key: k, item, what: kind === 'staff' ? 'Staff meal' : 'Thrown away', unit: unit === 'pcs' ? 'pieces' : unit === 'l' ? 'liters' : unit, qty: 0, times: 0, reasons: [], last: ''};
      o.qty = Math.round((o.qty + Number(q)) * 1000) / 1000; o.times++; if (why && !o.reasons.includes(why)) o.reasons.push(why); if (day > o.last) o.last = day;
    }
  }
  return Object.values(by).map((o) => ({...o, reasons: o.reasons.join(', ')})).sort((a, b) => a.what === b.what ? b.qty - a.qty : a.what < b.what ? 1 : -1);
}});

const E = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = (n) => Number(n).toLocaleString('en-US');
const day = (s, o) => new Date(String(s).slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', {...(o || {weekday: 'long', day: 'numeric', month: 'long'}), timeZone: 'UTC'});
const short = (s) => day(s, {weekday: 'short', day: 'numeric', month: 'short'});
const mark = (e, source, field, where) => { e.dataset.source = source; if (field) e.dataset.field = field; if (typeof where === 'number') e.dataset.row = where; else if (where) e.dataset.where = Object.entries(where).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&'); return e; };
const M = (source, field, text, where = 0, cls) => mark(E('span', cls, text), source, field, where);
const clock = (t) => { const [h, m] = String(t).split(':').map(Number); return isNaN(h) ? '' : `${h % 12 || 12}:${String(m || 0).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const toronto = (s) => { const t = new Date(String(s).replace(' ', 'T') + ':00+04:00'); return isNaN(t) ? s : t.toLocaleString('en-GB', {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'America/Toronto'}).replace(' at', ',').replace('am', 'AM').replace('pm', 'PM'); };
const failText = {error: "This part didn't load. Try the refresh button.", loading: 'Loading…'};
const one = (name, src, fn) => dash.draw(name, (el) => { const d = dash.data(src); const v = d.status === 'ok' ? fn(d.data) : null; el.replaceChildren(...(v == null ? ['—'] : [].concat(v))); });
const list = (name, src, fn, empty) => dash.draw(name, (el) => {
  const d = dash.data(src), li = (t) => E('li', 'cc-mut', t);
  if (d.status !== 'ok') return el.replaceChildren(li(failText[d.status] || '—'));
  const rows = fn(d.data);
  el.replaceChildren(...(rows.length ? rows : [li(empty)]));
});
const row = (left, right, sub) => { const li = E('li'), r = E('div', 'cc-row'); r.append(left, right || ''); li.append(r); if (sub) li.append(sub); return li; };

dash.draw('headline', (el) => {
  const m = dash.data('month'), c = dash.data('checkcount');
  if (m.status !== 'ok' || !m.data.length) return el.replaceChildren('—');
  const x = m.data[0], out = [`${x.name} is at `, M('month', 'total', num(x.total), 0, 'cc-b'), ' AED and heading for about ', M('month', 'estimate', num(x.estimate)), ', against a target of ', M('month', 'target', num(x.target)), '.'];
  if (c.status === 'ok' && c.data[0].missing) out.push(' ', M('checkcount', 'missing', c.data[0].missing), ` daily check${c.data[0].missing === 1 ? ' has' : 's have'} not been sent ${dash.params().day === 'yesterday' ? 'yesterday' : 'today'}.`);
  el.replaceChildren(...out);
});

one('wait-n', 'waitcount', (n) => mark(E('span', '', n), 'waitcount'));
list('wait-list', 'waiting', (rows) => rows.map((r) => { const w = {id: r.id}, li = E('li'); li.append(mark(E('div', 'cc-t', r.title), 'waiting', 'title', w), mark(E('div', 'cc-d', r.detail), 'waiting', 'detail', w)); return li; }), 'Nothing waits for you.');

one('s-day', 'lastday', (d) => d[0] ? M('lastday', 'date', day(d[0].date)) : null);
one('s-last', 'lastday', (d) => d[0] ? M('lastday', 'sales', num(d[0].sales)) : null);
one('s-cmp', 'lastday', (d) => {
  const x = d[0]; if (!x) return null; const out = [];
  if (x.change != null) out.push(M('lastday', 'change', (x.change > 0 ? '+' : x.change < 0 ? '−' : '') + Math.abs(x.change) + '%', 0, x.change < 0 ? 'cc-down' : 'cc-up'), ` against ${day(x.date, {weekday: 'long'})} the week before (`, M('lastday', 'week_before', num(x.week_before)), '). ');
  if (x.cash != null) out.push('Cash: ', M('lastday', 'cash', num(x.cash)), ' AED.');
  return out;
});
dash.draw('s-ring', (el) => {
  const d = dash.data('month'), x = d.status === 'ok' ? d.data[0] : null; if (!x) return el.replaceChildren('—');
  const R = 88, C = 2 * Math.PI * R, svg = d3.create('svg').attr('viewBox', '0 0 200 200').attr('role', 'img').attr('aria-label', `${x.percent}% of the ${x.name} target`);
  const ring = (stroke, w) => svg.append('circle').attr('cx', 100).attr('cy', 100).attr('r', R).style('fill', 'none').style('stroke', stroke).style('stroke-width', w);
  ring('var(--line)', 6); if (x.percent > 0) ring('var(--tint)', 6).attr('stroke-dasharray', `${C * Math.min(100, x.percent) / 100} ${C}`).attr('stroke-linecap', 'round').attr('transform', 'rotate(-90 100 100)');
  svg.append('text').attr('x', 100).attr('y', 108).attr('text-anchor', 'middle').style('fill', 'var(--tint)').style('font-size', '46px').style('font-weight', 600).text(x.percent + '%');
  svg.append('text').attr('x', 100).attr('y', 134).attr('text-anchor', 'middle').style('fill', 'var(--mut)').style('font-size', '20px').text('of target');
  el.replaceChildren(svg.node());
});
one('s-month', 'month', (d) => {
  const x = d[0]; if (!x) return null;
  const out = [x.name + ': ', M('month', 'total', num(x.total)), ' of ', M('month', 'target', num(x.target)), ' AED (', M('month', 'percent', x.percent + '%'), `), up to ${day(x.through, {day: 'numeric', month: 'long'})}. At this average the month ends at about `, M('month', 'estimate', num(x.estimate)), '.'];
  if (x.missing_days > 0) out.push(' ', M('month', 'missing_days', x.missing_days), ` day${x.missing_days > 1 ? 's' : ''} not read from Syrve yet.`);
  return out;
});

dash.draw('s-chart', (el) => {
  const d = dash.data('sales'), m = dash.data('month');
  if (d.status !== 'ok') return el.replaceChildren(E('p', 'cc-mut', failText[d.status] || ''));
  const all = d.data.filter((r) => r.sales != null).sort((a, b) => a.date < b.date ? -1 : 1), end = all.length ? all[all.length - 1].date : '';
  const from = end ? [end.slice(0, 8) + '01', new Date(Date.parse(end) - 20 * 864e5).toISOString().slice(0, 10)].sort()[0] : '', have = all.filter((r) => r.date >= from);
  if (!have.length) return el.replaceChildren(E('p', 'cc-mut', 'No sales read yet.'));
  const by = new Map(have.map((r) => [r.date, r])), W = Math.max(240, el.clientWidth), H = 230, P = {t: 12, r: 4, b: 24, l: 36};
  const last = Date.parse(have[have.length - 1].date), n = Math.round((last - Date.parse(have[0].date)) / 864e5) + 1;
  const days = d3.range(n).map((i) => new Date(last - (n - 1 - i) * 864e5).toISOString().slice(0, 10));
  const need = m.status === 'ok' && m.data[0] ? m.data[0].needed_per_day : null;
  const x = d3.scaleBand(days, [P.l, W - P.r]).padding(.42), y = d3.scaleLinear([0, Math.max(d3.max(have, (r) => r.sales), need || 0) * 1.05], [H - P.b, P.t]);
  const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', `Sales per day, ${short(days[0])} to ${short(days[n - 1])}. Highest ${num(Math.round(d3.max(have, (r) => r.sales)))}, lowest ${num(Math.round(d3.min(have, (r) => r.sales)))} AED.`);
  for (const t of y.ticks(4)) { svg.append('line').attr('x1', P.l).attr('x2', W - P.r).attr('y1', y(t)).attr('y2', y(t)).style('stroke', 'var(--line)'); svg.append('text').attr('x', P.l - 7).attr('y', y(t) + 4).attr('text-anchor', 'end').text(t ? t / 1000 + 'k' : '0'); }
  const tip = E('div', 'cc-tip'); tip.hidden = true;
  const show = (k) => { const r = by.get(k); tip.textContent = short(k) + ': ' + (r ? num(Math.round(r.sales)) + ' AED' : 'not read'); tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(k) + x.bandwidth() / 2 - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(0, y(r ? r.sales : 0) - 40) + 'px'; bars.style('opacity', (b) => b === k ? 1 : .55); };
  const bars = svg.append('g').selectAll('path').data(days.filter((k) => by.has(k))).join('path').style('fill', 'var(--blue)').attr('d', (k) => { const X = x(k), w = x.bandwidth(), Y = y(by.get(k).sales), r = Math.min(4, w / 2), B = y(0); return `M${X},${B}V${Y + r}Q${X},${Y} ${X + r},${Y}H${X + w - r}Q${X + w},${Y} ${X + w},${Y + r}V${B}Z`; });
  if (need) svg.append('line').attr('x1', P.l).attr('x2', W - P.r).attr('y1', y(need)).attr('y2', y(need)).style('stroke', 'var(--target)').style('stroke-width', 2).style('stroke-dasharray', '5 4');
  const every = Math.ceil(n / Math.max(2, Math.floor((W - P.l) / 58)));
  svg.append('g').selectAll('text').data(days.filter((k, i) => (n - 1 - i) % every === 0)).join('text').attr('x', (k) => Math.min(W - 20, x(k) + x.bandwidth() / 2)).attr('y', H - 6).attr('text-anchor', 'middle').text((k) => day(k, {day: 'numeric', month: 'short'}));
  svg.append('g').selectAll('rect').data(days).join('rect').attr('x', (k) => x(k) - x.step() * .21).attr('width', x.step()).attr('y', 0).attr('height', H).style('fill', 'transparent').on('pointerenter pointerdown', (ev, k) => show(k));
  svg.on('pointerleave', () => { tip.hidden = true; bars.style('opacity', 1); });
  el.replaceChildren(svg.node(), tip);
});

document.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => dash.setParams({day: b.dataset.day})));
dash.onData(() => document.querySelectorAll('[data-day]').forEach((b) => b.setAttribute('aria-pressed', String((dash.params().day || 'today') === b.dataset.day))));
one('c-n', 'checkcount', (d) => d[0].expected ? [M('checkcount', 'sent', d[0].sent), ' of ', M('checkcount', 'expected', d[0].expected), ' sent'] : 'not started yet');
dash.draw('c-list', (el) => {
  const d = dash.data('checks');
  if (d.status !== 'ok') return el.replaceChildren(E('p', 'cc-mut', failText[d.status] || '—'));
  if (!d.data.length) return el.replaceChildren(E('p', 'cc-mut', 'The team app checks started on 30 December.'));
  el.replaceChildren(...d.data.map((c) => {
    const w = {key: c.key}, box = E('div', 'cc-chk'), cls = {Sent: 'cc-ok', 'Not sent': 'cc-bad', 'Not due yet': 'cc-mut'}[c.status] || 'cc-warn';
    box.append(mark(E('div', 'cc-d', c.area), 'checks', 'area', w), mark(E('div', 'cc-t', c.check), 'checks', 'check', w), mark(E('span', cls, c.status), 'checks', 'status', w));
    if (c.by) box.append(E('div', 'cc-d', [c.by, clock(c.at) && clock(c.at) + ' Dubai', c.done].filter(Boolean).join(', ')));
    if (c.note) box.append(E('div', 'cc-d', c.note));
    return box;
  }));
});
list('c-temps', 'warm', (rows) => rows.slice(0, 12).map((r) => { const w = {key: r.key}; return row(mark(E('span', 'cc-t', r.name), 'warm', 'name', w), M('warm', 'reading', r.reading, w, r.fixed ? 'cc-warn' : 'cc-bad'), E('div', 'cc-d', [short(r.day), r.limit, r.did && 'did: ' + r.did, r.again && 'measured again: ' + r.again, r.fixed ? 'fixed' : 'not fixed yet'].filter(Boolean).join(', '))); }), 'No reading outside the limit has been sent.');
list('c-waste', 'waste', (rows) => rows.slice(0, 15).map((r) => { const w = {key: r.key}; return row(mark(E('span', 'cc-t', r.item), 'waste', 'item', w), M('waste', 'qty', num(r.qty) + ' ' + r.unit, w), E('div', 'cc-d', [r.what, r.times > 1 && r.times + ' times', r.reasons, 'last on ' + short(r.last)].filter(Boolean).join(', '))); }), 'Nothing written yet. The form is in the team app since 31 December.');
one('c-stock', 'stock', (d) => ['Next weekly stock count: ', M('stock', 'next_weekly', day(d[0].next_weekly)), '. ', d[0].last_sent ? `Last count sent: ${d[0].last_list}, ${short(d[0].last_sent)}.` : 'No count sent in the app yet.']);

const lastDay = (rows) => rows.reduce((a, r) => r.date > a ? r.date : a, '');
const issue = (r, withDay) => { const w = {date: r.date, name: r.name, issue: r.issue}, bad = {'No clock-in': 'cc-bad', 'All fine': 'cc-ok', Explained: 'cc-mut'}[r.issue] || 'cc-warn'; return row(mark(E('span', 'cc-t', r.name), 'attendance', 'name', w), M('attendance', 'issue', r.issue, w, bad), E('div', 'cc-d', [withDay && short(r.date), r.team, r.rota && 'rota ' + r.rota, r.clocked && 'clocked ' + r.clocked].filter(Boolean).join(', '))); };
const rank = ['No clock-in', 'Clock entry unclear', 'Different hours', 'Late'];
one('t-day', 'attendance', (d) => d.length ? day(lastDay(d)) : null);
list('t-list', 'attendance', (d) => { const k = lastDay(d); return d.filter((r) => r.date === k).sort((a, b) => rank.indexOf(a.issue) - rank.indexOf(b.issue)).map((r) => issue(r)); }, 'No attendance read yet.');
list('t-old', 'attendance', (d) => { const k = lastDay(d); return d.filter((r) => r.date < k).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : rank.indexOf(a.issue) - rank.indexOf(b.issue)).slice(0, 60).map((r) => issue(r, true)); }, 'No earlier days.');

const aed = (n) => Number(n).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const per = {kg: 'per kg', l: 'per liter', box: 'per box', pack: 'per pack', bottle: 'per bottle', pcs: 'each'};
one('p-n', 'pricecount', (d) => ['Without VAT, from the bills of ', M('pricecount', 'items', d[0].items), ' items we buy often. Last bill read: ', M('pricecount', 'last', day(d[0].last, {day: 'numeric', month: 'long'})), '.']);
list('p-up', 'priceup', (rows) => rows.slice(0, 8).map((r) => { const w = {key: r.key}; return row(mark(E('span', 'cc-t', r.item), 'priceup', 'item', w), M('priceup', 'change', '+' + r.change + '%', w, 'cc-warn'), E('div', 'cc-d', `${r.supplier}${r.brand ? ', now ' + r.brand : ''}: ${aed(r.before)} to ${aed(r.now)} ${per[r.unit] || ''}, since ${day(r.since, {day: 'numeric', month: 'short'})}`)); }), 'No supplier raised a price.');
one('p-extra', 'pricecount', (d) => ['We paid about ', M('pricecount', 'extra', num(d[0].extra), 0, 'cc-warn'), ' AED more than the cheapest price we know, in the last 45 days. Brands can differ, so check the quality first.']);
list('p-cheap', 'cheaper', (rows) => rows.slice(0, 12).map((r) => { const w = {item: r.item}, name = (s, b) => s + (b ? ' (' + b + ')' : ''); return row(mark(E('span', 'cc-t', r.item), 'cheaper', 'item', w), M('cheaper', 'extra', num(r.extra) + ' AED', w, 'cc-warn'), E('div', 'cc-d', `${name(r.supplier, r.brand)} ${aed(r.paid)}, ${name(r.best_supplier, r.best_brand)} ${aed(r.best)} ${per[r.unit] || ''} on ${day(r.best_date, {day: 'numeric', month: 'short'})}`)); }), 'Nothing found.');
one('p-credit', 'credittotal', (n) => [mark(E('span', '', aed(n)), 'credittotal'), ' AED']);
list('p-credits', 'credits', (rows) => rows.map((r) => { const w = {bill: r.bill}; return row(E('span', 'cc-t', r.supplier + ', bill ' + r.bill), M('credits', 'amount', aed(r.amount), w, 'cc-warn'), E('div', 'cc-d', [r.date && short(r.date), r.next].filter(Boolean).join('. '))); }), 'No open credits.');

one('q-n', 'questioncount', (n) => mark(E('span', '', n), 'questioncount'));
list('q-roles', 'roles', (rows) => rows.map((r) => {
  const w = {role: r.role}, right = E('span'), sub = E('div', 'cc-d');
  right.append(M('roles', 'waiting', r.waiting, w, r.waiting ? 'cc-warn' : 'cc-ok'), ' to answer');
  const parts = [];
  if (r.answered) parts.push(M('roles', 'answered', r.answered, w), ' answered, Claude is working on ' + (r.answered === 1 ? 'it' : 'them') + '. ');
  if (r.waiting && r.oldest_days > 0) parts.push('Longest wait: ', M('roles', 'oldest_days', r.oldest_days, w), r.oldest_days === 1 ? ' day.' : ' days.');
  sub.append(...parts);
  return row(mark(E('span', 'cc-t', r.role), 'roles', 'role', w), right, sub);
}), 'No open questions.');
list('q-list', 'questions', (rows) => rows.map((q) => { const w = {id: q.id}; return row(mark(E('span', 'cc-t', q.title), 'questions', 'title', w), M('questions', 'state', q.state, w, q.state === 'Answered' ? 'cc-ok' : 'cc-warn'), E('div', 'cc-d', [q.role, q.asked && 'last asked ' + short(q.asked)].filter(Boolean).join(', '))); }), 'No open questions.');

one('b-n', 'billcount', (n) => mark(E('span', '', n), 'billcount'));
list('b-list', 'bills', (rows) => rows.slice(0, 6).map((b) => { const w = {key: b.key}; return row(E('span', 'cc-t', `${b.name}, ${b.photos} photo${b.photos === 1 ? '' : 's'}`), M('bills', 'status', b.status, w, b.status === 'To enter' ? 'cc-bad' : b.status === 'Entered in part' ? 'cc-warn' : b.status === 'Entered' ? 'cc-ok' : 'cc-mut'), E('div', 'cc-d', toronto(String(b.sent).replace(/ (\d):/, ' 0$1:')) + ' Toronto')); }), 'No bills sent yet.');
list('fresh', 'lastread', (rows) => rows.map((r) => { const w = {source: r.source}; return row(mark(E('span', 'cc-t', r.source), 'lastread', 'source', w), E('span', '', r.last_read_dubai ? toronto(r.last_read_dubai) + ' Toronto' : 'not yet'), E('div', 'cc-d', [r.covers && 'Up to ' + r.covers, r.note].filter(Boolean).join('. '))); }), 'Nothing read yet.');


if (top !== self) document.body.textContent = '';
else if (token) { show(true); draw(); refresh(); } else show(false);
})();
