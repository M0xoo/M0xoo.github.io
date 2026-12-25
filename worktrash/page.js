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

// ---- First screen: what was thrown out, in a pile. It's at rest when the page opens; tiles can be dragged ----
(function hero() {
  if (!window.Matter) return;
  const { Engine, Bodies, Body, Composite, Constraint, Sleeping } = Matter;
  const root = $('stage'), yard = $('yard'), say = root.querySelector('.say');
  const STEP = 1000 / 60;
  let W, H, box, tiles, engine, raf = 0, held = null, shown = true, last = 0, late = 0, since = 0;

  function build() {
    cancelAnimationFrame(raf); raf = 0; held = null;
    W = root.clientWidth; H = root.clientHeight;
    const tall = W <= 860, pad = GAP / 2;
    const go = DISK.filter(f => f.days >= 30), keep = DISK.filter(f => f.days < 30);
    const cut = tall ? H * .85 : W * .63;
    const a = tall ? squarify(go, pad, pad, W - GAP, cut - pad, .008) : squarify(go, pad, pad, cut - pad, H - GAP, .006);
    const b = tall ? squarify(keep.filter(f => f.mb > 3000), pad, cut, W - GAP, H - cut - pad) : squarify(keep, cut, pad, W - cut - pad, H - GAP);
    yard.replaceChildren();
    for (const r of b) { const el = tile(r.f, ago(r.f.days)); el.classList.add('pale'); place(el, r); yard.append(el); }
    // The pile fits the room under the words, whatever the screen.
    box = tall ? { r: W, b: cut } : { r: cut, b: H };
    const room = Math.max(40, box.b - say.offsetHeight - 14) * box.r;
    const k = Math.min(.46, Math.sqrt(.36 * room / a.reduce((n, r) => n + r.w * r.h, 0)));
    engine = Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.5;
    const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: .6 });
    Composite.add(engine.world, [wall(box.r / 2, box.b + 200, box.r + 800, 400), wall(-200, H / 2, 400, H * 6), wall(box.r + 200, H / 2, 400, H * 6)]);
    let seed = 7;
    const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647; // the same pile on every visit
    tiles = a.map(r => {
      const w = (r.w - GAP) * k, h = (r.h - GAP) * k, el = tile(r.f);
      const body = Bodies.rectangle(r.x + r.w / 2, r.y + r.h / 2, w, h, { friction: .5, restitution: .18, density: .001, sleepThreshold: 40, angle: (chance() - .5) * .5 });
      Body.setAngularVelocity(body, (chance() - .5) * .05);
      Composite.add(engine.world, body);
      el.classList.add('loose');
      el.style.width = w + 'px'; el.style.height = h + 'px';
      const t = { el, body, w, h };
      el.addEventListener('pointerdown', e => grab(t, e));
      yard.append(el);
      return t;
    });
    for (let i = 0; i < 500 && !tiles.every(t => t.body.isSleeping); i++) step();
    draw();
  }

  function step() {
    Engine.update(engine, STEP);
    for (const { body } of tiles) {
      const p = body.position;
      if (p.y > box.b + 60 || p.x < -60 || p.x > box.r + 60 || p.y < -H * 2) {
        Body.setPosition(body, { x: box.r / 2, y: -60 }); Body.setVelocity(body, { x: 0, y: 0 });
      }
    }
  }
  function draw() {
    for (const t of tiles) t.el.style.transform = `translate(${t.body.position.x - t.w / 2}px,${t.body.position.y - t.h / 2}px) rotate(${t.body.angle}rad)`;
  }
  // Only runs after someone drags a tile, until all is at rest, or 7 seconds after they let go.
  function loop(now) {
    raf = 0;
    if (!shown) return;
    // Equal steps, what's left waits for the next frame: uneven ones make the pile explode.
    late = Math.min(50, late + now - last); last = now;
    for (; late >= STEP; late -= STEP) step();
    draw();
    if (held || (now - since < 7000 && !tiles.every(t => t.body.isSleeping))) raf = requestAnimationFrame(loop);
  }
  function wake() { since = performance.now(); if (!raf && shown) { last = since; raf = requestAnimationFrame(loop); } }

  function grab(t, e) {
    e.preventDefault();
    const at = ev => { const b = root.getBoundingClientRect(); return { x: ev.clientX - b.left, y: ev.clientY - b.top }; };
    const p = at(e), world = engine.world;
    tiles.forEach(o => Sleeping.set(o.body, false));
    const mine = held = Constraint.create({ pointA: p, bodyB: t.body, pointB: { x: p.x - t.body.position.x, y: p.y - t.body.position.y }, length: 0, stiffness: .12, damping: .1 });
    Composite.add(world, mine); t.el.classList.add('held'); t.el.setPointerCapture(e.pointerId);
    const move = ev => { mine.pointA = at(ev); Sleeping.set(t.body, false); wake(); };
    const end = () => {
      Composite.remove(world, mine); if (held === mine) held = null; t.el.classList.remove('held');
      t.el.removeEventListener('pointermove', move); t.el.removeEventListener('pointerup', end); t.el.removeEventListener('pointercancel', end);
      wake();
    };
    t.el.addEventListener('pointermove', move); t.el.addEventListener('pointerup', end); t.el.addEventListener('pointercancel', end);
    wake();
  }

  new IntersectionObserver(([e]) => { shown = e.isIntersecting; if (shown && raf === 0 && last) wake(); }).observe(root);
  addEventListener('resize', () => { if (tiles && (root.clientWidth !== W || Math.abs(root.clientHeight - H) >= 90)) build(); });
  // The fonts are inside the page, so this is before anything is seen: the pile is laid out once.
  Promise.all(['800 20px Sign', '500 20px Barlow'].map(f => document.fonts.load(f))).catch(() => {}).then(build);
})();

// ---- The ruler ----
(function age() {
  const steps = [[1,'a day','1d'],[3,'3 days','3d'],[7,'a week','1w'],[14,'2 weeks','2w'],[30,'a month','1m'],[60,'2 months','2m'],[90,'3 months','3m'],[180,'6 months','6m'],[365,'a year','1y']];
  const map = $('map'), tiles = new Map(DISK.map(f => { const el = tile(f); map.append(el); return [f, el]; }));
  // Each bar is all its stop picks, so they grow toward the recent end.
  const per = steps.map(([d]) => sum(DISK.filter(f => f.days >= d)));
  $('bars').append(...per.map(mb => { const i = document.createElement('i'); i.style.height = 100 * mb / Math.max(...per) + '%'; return i; }));
  $('ticks').append(...steps.map(([, name, short]) => { const s = document.createElement('span'); s.textContent = name; s.dataset.short = short; return s; }));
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

// ---- The old parts of a build: out, and back ----
$('oldpart').addEventListener('click', () => { $('split').classList.add('out'); $('refit').focus({ preventScroll: true }); });
$('refit').addEventListener('click', () => { $('split').classList.remove('out'); $('oldpart').focus({ preventScroll: true }); });

$('wall').addEventListener('click', e => {
  const b = e.target.closest('.no'); if (!b) return;
  b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
  b.querySelector('em').textContent = $('said').textContent = b.dataset.no;
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('cmd').textContent); $('copy').textContent = 'Copied'; }
  catch { getSelection().selectAllChildren($('cmd')); $('copy').textContent = 'Press ⌘C'; }
  setTimeout(() => { $('copy').textContent = 'Copy'; }, 1800);
});

// Counts download clicks in PostHog (events: worktrash download, worktrash releases opened). One request per click:
// no PostHog script, no cookie, nothing stored, a new random id each time. Only on the live site, so previews don't count.
function count(e) {
  const a = e.target.closest?.('a[data-count]');
  if (!a || e.button > 1 || location.hostname !== 'mokh.xyz') return;
  try {
    fetch('https://us.i.posthog.com/i/v0/e/', { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify({
      api_key: 'phc_wowwZkbP8e4zYuwT67JtX6oxdPwkMWL5kKnrUmYYXhcD', // public, write-only
      event: a.dataset.count, distinct_id: crypto.randomUUID(),
      properties: {
        where: a.dataset.where, what: a.href.split('/').pop(), $process_person_profile: false,
        $current_url: location.href, $host: location.hostname, $pathname: location.pathname,
        $referrer: document.referrer || '$direct', $raw_user_agent: navigator.userAgent,
      },
    }) }).catch(() => {});
  } catch {} // counting never gets in the way of the download
}
addEventListener('click', count);
addEventListener('auxclick', count); // middle click: a new tab
