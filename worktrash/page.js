'use strict';
// The same made-up disk the app uses for its pictures: kind, name, folder, MB, days unused.
const DISK = [
  ['build','engine','target',13400,41],['build','orbit','target',8200,12],['build','shop-ios','DerivedData',6100,95],
  ['build','harbor','target',4300,0],['build','ledger','target',2400,36],['build','shop/web','.next',1260,64],
  ['build','courier','build',1120,48],['build','atlas','.next',820,2],['build','tides','build',610,210],
  ['build','notes','dist',143,280],['build','billing','obj',96,130],
  ['deps','voices','.venv',5300,73],['deps','ranker','venv',3100,9],['deps','atlas','node_modules',2300,2],
  ['deps','shop','node_modules',1870,64],['deps','shop-ios','Pods',940,95],['deps','harbor/ui','node_modules',880,0],
  ['deps','infra','.terraform',690,47],['deps','notes','node_modules',551,280],['deps','blog','node_modules',522,190],
  ['deps','desk/web','node_modules',448,33],['deps','desk/admin','node_modules',352,33],['deps','api','vendor',268,150],
  ['deps','chat','deps',120,88],
  ['worktree','engine-fix-shadows','merged',6800,15],['worktree','engine-hot-reload','merged',5900,34],
  ['worktree','shop-checkout-v2','merged',1900,51],['worktree','shop-search','merged',1700,8],['worktree','atlas-tiles','merged',746,38],
  ['cache','drift','.godot',1240,120],['cache','courier','.gradle',480,48],['cache','atlas','.turbo',390,2],['cache','voices','.mypy_cache',84,73],
].map(([kind, name, dir, mb, days]) => ({ kind, name, dir, mb, days }));

const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion:reduce)');
const size = mb => mb >= 9950 ? Math.round(mb / 1000) + ' GB' : mb >= 1000 ? (mb / 1000).toFixed(1) + ' GB' : mb + ' MB';
const sum = list => list.reduce((n, f) => n + f.mb, 0);
const ago = d => d === 0 ? 'in use today' : `used ${d} days ago`;

// Squarified treemap: rows of tiles kept as close to square as their sizes allow.
function squarify(list, x, y, w, h, floor = 0) {
  const total = sum(list), out = [];
  const items = list.map(f => ({ f, a: Math.max(f.mb, total * floor) })).sort((p, q) => q.a - p.a);
  const k = w * h / items.reduce((n, i) => n + i.a, 0);
  items.forEach(i => i.a *= k);
  while (items.length) {
    const side = Math.min(w, h);
    let row = [], area = 0, worst = Infinity;
    while (items.length) {
      const a = area + items[0].a, t = a / side;
      const bad = Math.max(...[...row, items[0]].map(i => Math.max(t * t / i.a, i.a / (t * t))));
      if (bad > worst) break;
      worst = bad; area = a; row.push(items.shift());
    }
    const t = area / side;
    let at = 0;
    for (const i of row) {
      const len = i.a / t;
      out.push(w >= h ? { f: i.f, x, y: y + at, w: t, h: len } : { f: i.f, x: x + at, y, w: len, h: t });
      at += len;
    }
    if (w >= h) { x += t; w -= t; } else { y += t; h -= t; }
  }
  return out;
}

function tile(f, note) {
  const el = document.createElement('div'), box = document.createElement('span');
  el.className = 'tile ' + f.kind;
  for (const [tag, text, cls] of [['b', f.name], ['small', note || f.dir], ['div', size(f.mb), 'sign']]) {
    const e = document.createElement(tag);
    e.textContent = text; if (cls) e.className = cls;
    box.append(e);
  }
  el.append(box);
  return el;
}
const GAP = 6;
function place(el, r) {
  el.style.width = Math.max(4, r.w - GAP) + 'px';
  el.style.height = Math.max(4, r.h - GAP) + 'px';
  el.style.transform = `translate(${r.x + GAP / 2}px,${r.y + GAP / 2}px)`;
}

// ---- First screen: the full disk, and what falls out of it ----
(function hero() {
  if (!window.Matter) return;
  const { Engine, Bodies, Body, Composite, Constraint, Sleeping } = Matter;
  const root = $('hero'), yard = $('yard'), say = root.querySelector('.say'), again = $('again');
  let W, H, tiles, engine, raf = 0, out = false, held = null, timers = [], shown = true, last = 0, late = 0, since = 0;
  const STEP = 1000 / 60;

  function build() {
    cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers = []; held = null;
    W = root.clientWidth; H = root.clientHeight;
    const tall = W <= 860;
    const go = DISK.filter(f => f.days >= 30), keep = DISK.filter(f => f.days < 30);
    const cut = tall ? H * .85 : W * .63;
    const pad = GAP / 2;
    const a = tall ? squarify(go, pad, pad, W - GAP, cut - pad, .008) : squarify(go, pad, pad, cut - pad, H - GAP, .006);
    const b = tall ? squarify(keep.filter(f => f.mb > 3000), pad, cut, W - GAP, H - cut - pad) : squarify(keep, cut, pad, W - cut - pad, H - GAP);
    yard.replaceChildren(); root.classList.add('packed'); root.classList.remove('up', 'home');
    for (const r of b) { const el = tile(r.f, ago(r.f.days)); el.classList.add('pale'); place(el, r); yard.append(el); }
    engine = Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.5;
    // The pile fits the room under the words, whatever the screen.
    const box = tall ? { r: W, b: cut } : { r: cut, b: H };
    const top = say.getBoundingClientRect().bottom - root.getBoundingClientRect().top + 14;
    const room = Math.max(40, box.b - top) * box.r;
    const k = Math.min(.46, Math.sqrt(.43 * room / a.reduce((n, r) => n + r.w * r.h, 0)));
    const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: .6, collisionFilter: { category: 2 } });
    Composite.add(engine.world, [wall(box.r / 2, box.b + 200, box.r + 800, 400), wall(-200, H / 2, 400, H * 6), wall(box.r + 200, H / 2, 400, H * 6)]);
    tiles = a.map(r => {
      const el = tile(r.f); place(el, r); yard.append(el);
      const t = { el, r, k, s: 1, body: null, w: 0, h: 0, box };
      el.addEventListener('pointerdown', e => grab(t, e));
      return t;
    });
  }

  function loosen(t) {
    if (t.body) return;
    const w = t.r.w - GAP, h = t.r.h - GAP;
    t.s = 1; t.w = w; t.h = h;
    t.body = Bodies.rectangle(t.r.x + t.r.w / 2, t.r.y + t.r.h / 2, w, h, { friction: .5, restitution: .18, density: .001, sleepThreshold: 40, collisionFilter: { category: 1, mask: 2 } });
    Body.setAngularVelocity(t.body, (Math.random() - .5) * .05);
    Composite.add(engine.world, t.body);
    t.el.classList.add('loose');
  }

  function step(dt) {
    for (const t of tiles) if (t.body && t.s > t.k) {
      const to = Math.max(t.k, t.s - dt / 340 * (1 - t.k));
      Body.scale(t.body, to / t.s, to / t.s);
      t.s = to;
      if (to === t.k) t.body.collisionFilter.mask = -1; // small enough to land on the others
    }
    Engine.update(engine, dt);
    for (const t of tiles) if (t.body) {
      const p = t.body.position;
      if (p.y > t.box.b + 60 || p.x < -60 || p.x > t.box.r + 60 || p.y < -H * 2) {
        Body.setPosition(t.body, { x: t.box.r * (.15 + .7 * Math.random()), y: -60 - 300 * Math.random() }); Body.setVelocity(t.body, { x: 0, y: 0 });
      }
    }
  }
  function draw() {
    for (const t of tiles) if (t.body) {
      const w = t.w * t.s, h = t.h * t.s, p = t.body.position;
      if (t.drawn !== t.s) { t.el.style.width = w + 'px'; t.el.style.height = h + 'px'; t.drawn = t.s; }
      t.el.style.transform = `translate(${p.x - w / 2}px,${p.y - h / 2}px) rotate(${t.body.angle}rad)`;
    }
  }
  // At rest, or still trembling 7 seconds after the last touch: stop either way.
  const calm = () => !held && !timers.length && tiles.every(t => t.body && t.s === t.k && (t.body.isSleeping || last - since > 7000));
  function loop(now) {
    raf = 0;
    if (!shown || !out) return;
    // Fixed steps, so a 120 Hz screen doesn't fall twice as fast.
    // What's left of a step waits for the next frame: uneven steps make the pile explode.
    late = Math.min(50, late + now - last); last = now;
    for (; late >= STEP; late -= STEP) step(STEP);
    draw();
    // Once everything has dropped below the words, they come to the front, so the links work.
    if (!timers.length && tiles.every(t => t.s === t.k)) root.classList.add('up');
    if (!calm()) raf = requestAnimationFrame(loop); else root.dataset.calm = 1;
  }
  function wake() { since = performance.now(); if (!raf && shown && out) { last = performance.now(); raf = requestAnimationFrame(loop); } }

  function drop(now) {
    out = true; delete root.dataset.calm; root.classList.remove('packed', 'home'); again.textContent = 'Put it all back';
    const order = [...tiles].sort((p, q) => (q.r.y + q.r.h) - (p.r.y + p.r.h));
    if (now) {
      order.forEach(loosen);
      for (let i = 0; i < 500; i++) step(STEP);
      draw(); root.classList.add('up'); return;
    }
    order.forEach((t, i) => {
      const id = setTimeout(() => { timers = timers.filter(x => x !== id); loosen(t); wake(); }, 40 + i * 38);
      timers.push(id);
    });
  }
  function putBack() {
    out = false; again.textContent = 'Throw it out again';
    root.classList.remove('up'); root.classList.add('packed', 'home');
    timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); raf = 0; held = null;
    tiles.forEach((t, i) => {
      if (!t.body) return;
      const p = t.body.position, w = t.w * t.s, h = t.h * t.s;
      const turn = Math.atan2(Math.sin(t.body.angle), Math.cos(t.body.angle));
      Composite.remove(engine.world, t.body); t.body = null; t.drawn = 0;
      t.el.classList.remove('loose', 'held');
      const from = { width: w + 'px', height: h + 'px', transform: `translate(${p.x - w / 2}px,${p.y - h / 2}px) rotate(${turn}rad)` };
      place(t.el, t.r);
      const to = { width: t.el.style.width, height: t.el.style.height, transform: t.el.style.transform + ' rotate(0rad)' };
      if (!still.matches) t.el.animate([from, to], { duration: 620, delay: i * 14, easing: 'cubic-bezier(.2,.85,.25,1)', fill: 'backwards' });
    });
  }

  function grab(t, e) {
    if (!t.body || t.s !== t.k) return;
    e.preventDefault();
    const at = ev => { const b = root.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
    const p = at(e);
    tiles.forEach(o => o.body && Sleeping.set(o.body, false));
    held = Constraint.create({ pointA: p, bodyB: t.body, pointB: { x: p.x - t.body.position.x, y: p.y - t.body.position.y }, length: 0, stiffness: .12, damping: .1 });
    const mine = held;
    Composite.add(engine.world, held); t.el.classList.add('held'); t.el.setPointerCapture(e.pointerId);
    const move = ev => { mine.pointA = at(ev); Sleeping.set(t.body || mine.bodyB, false); wake(); };
    const end = () => {
      Composite.remove(engine.world, mine); if (held === mine) held = null; t.el.classList.remove('held');
      t.el.removeEventListener('pointermove', move); t.el.removeEventListener('pointerup', end); t.el.removeEventListener('pointercancel', end);
      wake();
    };
    t.el.addEventListener('pointermove', move); t.el.addEventListener('pointerup', end); t.el.addEventListener('pointercancel', end);
    wake();
  }

  again.addEventListener('click', () => {
    if (out) putBack(); else drop(still.matches);
  });
  new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown) wake(); }).observe(root);
  addEventListener('resize', () => {
    if (root.clientWidth === W && Math.abs(root.clientHeight - H) < 90) return;
    const was = out; build(); if (was) drop(true);
  });

  const start = () => { build(); if (still.matches || scrollY > innerHeight * .5) drop(true); else timers.push(setTimeout(() => { timers = []; drop(false); }, 1000)); };
  Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]).then(start);
})();

// ---- The ruler ----
(function age() {
  const steps = [[1,'a day'],[3,'3 days'],[7,'a week'],[14,'2 weeks'],[30,'a month'],[60,'2 months'],[90,'3 months'],[180,'6 months'],[365,'a year']];
  const map = $('map'), tiles = new Map(DISK.map(f => { const el = tile(f); map.append(el); return [f, el]; }));
  const per = steps.map(([d], i) => sum(DISK.filter(f => f.days >= d && f.days < (steps[i + 1] || [1e9])[0])));
  $('bars').append(...per.map(mb => { const i = document.createElement('i'); i.style.height = 100 * mb / Math.max(...per) + '%'; return i; }));
  $('ticks').append(...steps.map(([, name]) => { const s = document.createElement('span'); s.textContent = name; return s; }));
  // Like the app: only what the ruler picks is on the map, and it fills it.
  const picks = () => DISK.filter(f => f.days >= steps[+$('ruler').value][0]);
  function lay() {
    const on = squarify(picks(), -3, -3, map.clientWidth + 6, map.clientHeight + 6, .002);
    for (const [f, el] of tiles) {
      const r = on.find(r => r.f === f), was = !el.classList.contains('gone');
      if (r && !was) { el.style.transition = 'none'; place(el, r); void el.offsetWidth; el.style.transition = ''; }
      else if (r) place(el, r);
      el.classList.toggle('gone', !r);
    }
    map.classList.toggle('none', !on.length);
  }
  function pick() {
    const n = +$('ruler').value, name = steps[n][1], go = picks();
    lay();
    [...$('bars').children].forEach((b, i) => b.classList.toggle('on', i >= n));
    [...$('ticks').children].forEach((b, i) => b.classList.toggle('at', i === n));
    $('when').textContent = name; $('sum').textContent = go.length ? size(sum(go)) : 'Nothing'; $('count').textContent = `${go.length} of ${DISK.length}`;
    $('ruler').setAttribute('aria-valuetext', `${name}, ${size(sum(go))}`);
  }
  $('ruler').addEventListener('input', pick);
  new ResizeObserver(lay).observe(map);
  pick();
})();

$('wall').addEventListener('click', e => {
  const b = e.target.closest('.no'); if (!b) return;
  b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  $('said').textContent = b.dataset.no;
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('cmd').textContent); $('copy').textContent = 'Copied'; }
  catch { getSelection().selectAllChildren($('cmd')); $('copy').textContent = 'Press ⌘C'; }
  setTimeout(() => { $('copy').textContent = 'Copy'; }, 1800);
});
