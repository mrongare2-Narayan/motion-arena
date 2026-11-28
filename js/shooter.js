// Motion Arena – "Robo Raid": an original side-scrolling run-and-gun on a cartoon alien planet.
// Point an arm = aim + fire your blaster · step/lean right = run · jump = jump · squat = duck.
// 1–2 players share one screen. Enemies are toy robots and slime blobs; they pop into bolts and sparks.
import { W, H, S, clamp, lerp, rand, pick, angle, drawAvatar, drawPoseInBox, txt, rrect, sfx, say } from './engine.js';

const GY = 640;              // ground line (feet)
const BOSS_X = 10400;         // camera locks here for the boss fight
const GRAV = 2500, JUMP_V = 1120, RUN = 270, SHOT_V = 1150;
const PLATS = [
  { x: 950, w: 280, y: 480 }, { x: 1650, w: 320, y: 470 }, { x: 2050, w: 240, y: 350 },
  { x: 2800, w: 300, y: 480 }, { x: 3350, w: 260, y: 470 }, { x: 3700, w: 260, y: 360 },
  { x: 4500, w: 340, y: 480 }, { x: 5200, w: 280, y: 470 }, { x: 5550, w: 240, y: 350 },
  { x: 6300, w: 320, y: 480 }, { x: 6800, w: 260, y: 470 }, { x: 7150, w: 240, y: 350 },
  { x: 7900, w: 300, y: 480 }, { x: 8500, w: 280, y: 470 }, { x: 8850, w: 240, y: 350 }, { x: 9500, w: 320, y: 480 },
];
// enemy line-up as the screen scrolls (world x where each one appears)
function makeWaves(n) {
  const out = [], pat = ['walker', 'slime', 'walker', 'drone', 'walker', 'slime', 'turret', 'drone', 'walker', 'slime', 'walker', 'turret'];
  let x = 700, k = 0;
  while (x < BOSS_X - 200) {
    const type = pat[k % pat.length];
    out.push({ x, type });
    if (n > 1 && k % 3 === 1) out.push({ x: x + 60, type: pick(['walker', 'slime', 'drone']) });
    x += 250 + (k % 3) * 80 - Math.min(90, k * 2); k++;
  }
  return out;
}
const PICKS = [[1250, 'S'], [2600, 'R'], [3900, 'H'], [4900, 'S'], [6000, 'R'], [6900, 'H'], [8000, 'S'], [9100, 'R'], [9900, 'H']];
const POW = { S: { c: '#ff9a3b', name: 'SPREAD GUN', hi: 'तीन गोली' }, R: { c: '#22e3ff', name: 'RAPID FIRE', hi: 'तेज़ गोली' }, H: { c: '#ff4d6d', name: '+2 HEALTH', hi: 'जान बढ़ी' } };
// Each arm held out straight (not hanging down) aims along shoulder→wrist. Returns [left, right].
export function armsOf(p) {
  const out = [null, null];
  if (!p.f || !p.present) return out;
  const f = p.f, T = f.T;
  [['ls', 'le', 'lw', 15], ['rs', 're', 'rw', 16]].forEach(([s, e, w, k], i) => {
    const a = f[s], b = f[e], c = f[w];
    if (p.lm[k].v < 0.35) return;
    const dx = c.x - a.x, dy = c.y - a.y, len = Math.hypot(dx, dy) || 1;
    const straight = angle(a, b, c) > 130, ext = len / T, down = dy / len;
    out[i] = { dx: dx / len, dy: dy / len, on: straight && ext > 0.75 && down < 0.72, x: c.x, y: c.y };
  });
  return out;
}
const KILL = { walker: 100, slime: 60, drone: 150, turret: 200 };

export function roboRaid(ctx) {
  const ps = ctx.players, n = ps.length, HH = n === 1 ? 210 : 190;
  ps.forEach(p => p.adapt = true);
  const heroes = ps.map((p, i) => ({
    p, i, x: 170 + i * 110, y: GY, vy: 0, ground: true, hp: 4, lives: 3, inv: 2.5, out: false, score: 0,
    cd: [0, 0], arms: [null, null], pow: null, powT: 0, prevJump: false, duck: false, run: 0, walk: 0, idle: 0,
  }));
  const shots = [], balls = [], foes = [], items = [], bolts = [];
  const waves = makeWaves(n);
  let wi = 0, cam = 0, t = 0, boss = null, bossIntro = 0, win = 0, endT = 0, hintT = 0, shake = 0;
  const G = { scores: heroes.map(() => 0), over: false };
  const alive = () => heroes.filter(h => !h.out);
  const platUnder = (x) => PLATS.find(pl => x > pl.x && x < pl.x + pl.w);

  // ---------- spawning ----------
  function spawn(type, x) {
    const e = { type, x, y: GY, vx: 0, vy: 0, hp: 1, t: rand(0, 1), fire: rand(1.2, 2.2), hit: 0, w: 60, h: 60 };
    if (type === 'walker') Object.assign(e, { hp: 2, w: 64, h: 96 });
    if (type === 'slime') Object.assign(e, { hp: 1, w: 62, h: 46, fire: rand(0.3, 0.9) });
    if (type === 'drone') Object.assign(e, { hp: 1, w: 90, h: 44, y: rand(190, 300), base: rand(190, 300) });
    if (type === 'turret') {
      Object.assign(e, { hp: 3, w: 76, h: 58 });
      const pl = PLATS.find(q => q.x > x - 250 && q.x < x + 350);
      if (pl) { e.x = pl.x + pl.w / 2; e.y = pl.y; }
    }
    foes.push(e);
  }
  function startBoss() {
    boss = { x: BOSS_X + W - 230, y: GY, hp: 90 + 50 * (n - 1), max: 90 + 50 * (n - 1), t: 0, atk: 2.5, k: 0, hit: 0, bob: 0 };
    bossIntro = 2.5; sfx('boom'); say('Warning! Mega robot!');
  }
  const nearest = (x, y) => { let b = null, bd = 1e9; for (const h of alive()) { const d = Math.hypot(h.x - x, h.y - 100 - y); if (d < bd) { bd = d; b = h; } } return b; };
  const enemyShot = (x, y, tx, ty, sp = 280, r = 16, extra = {}) => { const a = Math.atan2(ty - y, tx - x); balls.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r, ...extra }); };
  const scrap = (x, y, c, k = 10) => { for (let i = 0; i < (S.hiQ ? k : k / 2); i++) bolts.push({ x, y, vx: rand(-320, 320), vy: rand(-650, -200), r: rand(0, 6), c, life: rand(0.6, 1.1) }); };

  // ---------- body → controls ----------
  // Each arm that is held out straight (not hanging down) aims and fires along shoulder→wrist.
  const readArms = (h) => armsOf(h.p);
  // where the player's body points sit on screen (same mapping as the drawn avatar)
  function mapper(h) {
    const f = h.p.f, s = HH / (3.4 * f.T), base = h.p.base || { hipY: f.hm.y };
    const sq = clamp(f.hm.y - base.hipY, 0, 1.2 * f.T) * s;
    const hipY = h.y - 1.75 * f.T * s + sq;
    return { s, map: (q) => ({ x: h.x - cam + (q.x - f.hm.x) * s, y: hipY + (q.y - f.hm.y) * s }) };
  }
  function fire(h, i, dir) {
    const { map } = mapper(h), wr = map(h.p.lm[i ? 16 : 15]);
    let a = Math.atan2(dir.dy, dir.dx);
    // gentle aim assist: snap toward a target that is close to where the arm points
    let best = 0.22, tgt = null;
    const cands = foes.map(e => ({ x: e.x - cam, y: e.y - e.h / 2 }));
    if (boss && bossIntro <= 0) cands.push({ x: boss.x - cam, y: boss.y - 260 + boss.bob });
    for (const c of cands) { if (c.x < -40 || c.x > W + 40) continue; const d = Math.atan2(c.y - wr.y, c.x - wr.x) - a, dd = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (dd < best) { best = dd; tgt = c; } }
    if (tgt) a = lerp(a, Math.atan2(tgt.y - wr.y, tgt.x - wr.x), 0.7);
    const spread = h.pow === 'S' ? [-0.2, 0, 0.2] : [0];
    for (const o of spread) shots.push({ x: wr.x + cam + Math.cos(a) * 34, y: wr.y + Math.sin(a) * 34, vx: Math.cos(a + o) * SHOT_V, vy: Math.sin(a + o) * SHOT_V, owner: h, life: 0.9 });
    sfx('zap');
  }
  function hurt(h) {
    if (h.inv > 0 || h.out || !h.p.present || win) return;
    h.hp--; h.inv = 1.6; sfx('hit'); ctx.flash = 0.25; shake = 0.25;
    ctx.fx.burst(h.x - cam, h.y - 100, '#ff5555', 16);
    if (h.hp <= 0) {
      h.lives--; scrap(h.x, h.y - 100, h.p.color, 16); sfx('boom');
      if (h.lives > 0) { h.hp = 4; h.inv = 3; h.pow = null; ctx.fx.text('Try again! फिर से', h.x - cam, h.y - 260, '#ffe066', 34); }
      else { h.out = true; ctx.fx.text('OUT', h.x - cam, h.y - 240, '#ff5b5b', 50); }
    }
  }
  const award = (h, pts, x, y, c = '#ffe066') => { if (!h) return; h.score += pts; ctx.fx.text('+' + pts, x - cam, y, c, 30); };

  // ---------- update ----------
  G.update = (dt) => {
    t += dt; shake = Math.max(0, shake - dt);
    const live = alive();
    for (const h of heroes) {
      h.inv -= dt; h.cd[0] -= dt; h.cd[1] -= dt;
      if (h.powT > 0 && (h.powT -= dt) <= 0) h.pow = null;
      const f = h.p.f;
      if (h.out) continue;
      let mv = 0;
      if (f && h.p.present) {
        const sh = f.shift + f.tilt * 0.4;
        mv = sh > 0.3 ? 1 : sh < -0.3 ? -1 : 0;
        const j = f.jump > 0.14;
        if (j && !h.prevJump && h.ground) { h.vy = -JUMP_V; h.ground = false; sfx('jump'); }
        h.prevJump = j; h.duck = f.duck > 0.26 && h.ground;
        h.arms = readArms(h);
        h.arms.forEach((a, i) => { if (a && a.on && h.cd[i] <= 0) { fire(h, i, a); h.cd[i] = h.pow === 'R' ? 0.11 : 0.24; } });
      } else h.arms = [null, null];
      h.run = mv; h.idle = mv ? 0 : h.idle + dt;
      if (h.duck) mv = 0;
      h.x += mv * RUN * dt; h.walk += Math.abs(mv) * dt;
      // gravity + one-way platforms
      const py = h.y; h.vy += GRAV * dt; h.y += h.vy * dt;
      h.ground = false;
      if (h.vy >= 0) {
        const pl = platUnder(h.x);
        if (pl && py <= pl.y + 2 && h.y >= pl.y) { h.y = pl.y; h.vy = 0; h.ground = true; }
        else if (h.y >= GY) { h.y = GY; h.vy = 0; h.ground = true; }
      }
    }
    // camera: follow the leader, never leave anyone behind, lock at the boss arena
    if (live.length) {
      const lead = Math.max(...live.map(h => h.x)), rear = Math.min(...live.map(h => h.x));
      cam = Math.max(cam, Math.min(lead - W * 0.42, rear - 70));
      cam = Math.min(cam, BOSS_X);
    }
    for (const h of heroes) h.x = clamp(h.x, cam + 45, boss && !win ? boss.x - 330 : cam + W - 45);
    if (!boss && cam >= BOSS_X - 1) startBoss();
    while (wi < waves.length && waves[wi].x < cam + W + 80) spawn(waves[wi].type, waves[wi++].x + 60);
    for (const [px, k] of PICKS) if (!items.some(it => it.x0 === px) && px < cam + W + 60) items.push({ x0: px, x: px + 60, y: GY - 230, k, t: 0, got: false });

    // enemies
    for (const e of foes) {
      e.t += dt; e.hit -= dt; e.fire -= dt;
      const h = nearest(e.x, e.y - e.h / 2);
      if (!h) continue;
      const dx = h.x - e.x;
      if (e.type === 'walker') {
        e.vx = Math.abs(dx) > 360 ? Math.sign(dx) * 85 : 0; e.x += e.vx * dt;
        if (e.fire <= 0 && e.x < cam + W - 20) { e.fire = rand(2.0, 2.8); enemyShot(e.x + Math.sign(dx) * 30, e.y - 64, h.x, h.y - (h.duck ? 60 : 120)); }
      } else if (e.type === 'slime') {
        if (e.y >= GY && e.fire <= 0) { e.vy = -rand(620, 780); e.vx = Math.sign(dx) * rand(160, 240); e.fire = rand(0.6, 1.1); }
        e.vy += GRAV * 0.8 * dt; e.y += e.vy * dt; e.x += e.vx * dt;
        if (e.y >= GY) { e.y = GY; e.vy = 0; e.vx = 0; }
      } else if (e.type === 'drone') {
        e.x += clamp(dx + Math.sin(e.t * 0.8) * 220 - 60, -140, 140) * dt; e.y = e.base + Math.sin(e.t * 2.2) * 30;
        if (e.fire <= 0 && e.x < cam + W - 20) { e.fire = rand(2.4, 3.2); enemyShot(e.x, e.y + 20, h.x, h.y - 100, 240); }
      } else if (e.type === 'turret') {
        if (e.fire <= 0 && Math.abs(dx) < 820 && e.x < cam + W - 20) { e.fire = rand(1.8, 2.4); enemyShot(e.x, e.y - 50, h.x, h.y - (h.duck ? 60 : 120), 300); }
      }
      // touching a robot hurts
      for (const hh of alive()) if (Math.abs(hh.x - e.x) < (e.w / 2 + 26) && hh.y - (hh.duck ? 95 : 180) < e.y && hh.y > e.y - e.h) hurt(hh);
    }
    for (let i = foes.length - 1; i >= 0; i--) if (foes[i].x < cam - 260 || foes[i].dead) foes.splice(i, 1);

    // boss
    if (boss) {
      boss.t += dt; boss.hit -= dt; boss.bob = Math.sin(boss.t * 1.4) * 18;
      if (bossIntro > 0) bossIntro -= dt;
      else if (!win) {
        boss.atk -= dt;
        if (boss.atk <= 0) {
          const cyc = ['spread', 'low', 'high', 'minion', 'spread', 'high', 'low', 'rain'], m = cyc[boss.k++ % cyc.length];
          const mad = boss.hp < boss.max / 2;
          boss.atk = (mad ? 1.7 : 2.4);
          const gx = boss.x - 150, gy = GY - 250 + boss.bob;
          if (m === 'spread') for (let k = -2; k <= 2; k++) balls.push({ x: gx, y: gy, vx: -Math.cos(k * 0.22) * 290, vy: Math.sin(k * 0.22) * 290, r: 16 });
          if (m === 'low') balls.push({ x: boss.x - 120, y: GY - 28, vx: -400, vy: 0, r: 26, roll: true, tag: 'JUMP! कूदो' });
          if (m === 'high') balls.push({ x: boss.x - 140, y: GY - 150, vx: -420, vy: 0, r: 22, tag: 'DUCK! बैठो' });
          if (m === 'minion') { spawn('slime', boss.x - 160); if (n > 1 || mad) spawn('slime', boss.x - 220); }
          if (m === 'rain') for (let k = 0; k < 4; k++) balls.push({ x: cam + 140 + k * 260 + rand(-40, 40), y: -20 - k * 60, vx: 0, vy: 260, r: 14 });
          sfx('pop');
        }
      }
    }

    // hero shots
    for (const s of shots) {
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      for (const e of foes) {
        if (e.dead || Math.abs(s.x - e.x) > e.w / 2 + 8 || s.y < e.y - e.h - 8 || s.y > e.y + 6) continue;
        s.life = 0; e.hp--; e.hit = 0.12;
        if (e.hp <= 0) { e.dead = true; sfx('boom'); scrap(e.x, e.y - e.h / 2, e.type === 'slime' ? '#7dff7d' : '#ffd84a'); ctx.fx.burst(e.x - cam, e.y - e.h / 2, e.type === 'slime' ? '#7dff7d' : '#ffb347', 18); award(s.owner, KILL[e.type], e.x, e.y - e.h - 20); }
        else sfx('tick');
        break;
      }
      if (s.life > 0 && boss && bossIntro <= 0 && !win) {
        const bx = boss.x, by = GY + boss.bob;
        if (s.x > bx - 130 && s.x < bx + 130 && s.y > by - 400 && s.y < by - 40) {
          s.life = 0; boss.hp--; boss.hit = 0.1; sfx('tick'); s.owner.score += 10;
          if (s.y > by - 300 && s.y < by - 200) { boss.hp--; ctx.fx.text('CORE!', s.x - cam, s.y - 30, '#7dff7d', 24); }
          if (boss.hp <= 0) {
            win = 1; sfx('win'); say('Mega robot defeated!'); shake = 1;
            heroes.forEach(h => { if (!h.out) award(h, 1500 + h.hp * 100, h.x, h.y - 260, '#7dff7d'); });
            for (let k = 0; k < 6; k++) scrap(boss.x + rand(-100, 100), GY - rand(80, 380), pick(['#ffd84a', '#ff9a3b', '#22e3ff']), 14);
            ctx.fx.confetti(120);
          }
        }
      }
      if (s.life > 0) for (const b of balls) if (Math.hypot(b.x - s.x, b.y - s.y) < b.r + 8) { b.dead = true; s.life = 0; award(s.owner, 5, b.x, b.y - 20, '#9fe8ff'); break; }
      if (s.life > 0) for (const it of items) if (!it.got && Math.hypot(it.x - s.x, it.y - s.y) < 46) { s.life = 0; grab(s.owner, it); break; }
    }
    for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; if (s.life <= 0 || s.y < -40 || s.y > H + 40 || s.x < cam - 40 || s.x > cam + W + 40) shots.splice(i, 1); }

    // enemy shots
    for (const b of balls) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      for (const h of alive()) {
        const top = h.y - (h.duck ? 95 : 185) * HH / 210;
        if (Math.abs(b.x - h.x) < 26 + b.r && b.y + b.r > top && b.y - b.r < h.y) { if (h.inv <= 0 && h.p.present) { hurt(h); b.dead = true; } }
      }
    }
    for (let i = balls.length - 1; i >= 0; i--) { const b = balls[i]; if (b.dead || b.x < cam - 60 || b.x > cam + W + 200 || b.y > H + 40) balls.splice(i, 1); }

    // power-up capsules (shoot them or touch them)
    for (const it of items) {
      it.t += dt; it.y = GY - 230 + Math.sin(it.t * 2) * 25;
      if (!it.got) for (const h of alive()) if (Math.abs(h.x - it.x) < 60 && h.y - 200 < it.y + 30 && h.y > it.y - 30) grab(h, it);
    }
    for (const b of bolts) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 1500 * dt; b.r += dt * 8; b.life -= dt; if (b.y > GY) { b.y = GY; b.vy *= -0.4; b.vx *= 0.7; } }
    for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].life <= 0) bolts.splice(i, 1);

    // nudge players who stand still with no enemies around
    const busy = foes.some(e => e.x > cam && e.x < cam + W) || boss;
    hintT = (!busy && live.length && live.every(h => h.idle > 2.5)) ? hintT + dt : 0;

    G.scores = heroes.map(h => h.score);
    if (win) { win += dt; if (win > 4.5) G.over = true; }
    else if (!live.length) { endT += dt; if (endT > 2) G.over = true; }
    if (t > 420) G.over = true; // safety: 7 minutes max
  };
  function grab(h, it) {
    if (!h || it.got) return;
    it.got = true; sfx('good'); const P = POW[it.k];
    if (it.k === 'H') h.hp = Math.min(6, h.hp + 2); else { h.pow = it.k; h.powT = 15; }
    award(h, 50, it.x, it.y - 40, P.c);
    ctx.fx.text(`${P.name} • ${P.hi}`, clamp(it.x - cam, 220, W - 220), 200, P.c, 36);
  }
  
  // ---------- drawing ----------
  const SKY = [];
  for (let i = 0; i < 70; i++) SKY.push({ x: rand(0, W), y: rand(0, 380), r: rand(1, 2.6), ph: rand(0, 6) });
  const MOUNT = Array.from({ length: 14 }, (_, i) => ({ x: i * 230 + rand(-40, 40), h: rand(140, 260), w: rand(160, 260) }));
  function drawWorld(g) {
    const sky = g.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#1a0b3d'); sky.addColorStop(0.6, '#4b1f7a'); sky.addColorStop(1, '#c45aa0');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (S.hiQ) { g.fillStyle = '#fff'; for (const s of SKY) { g.globalAlpha = 0.4 + 0.4 * Math.sin(t * 2 + s.ph); g.fillRect(s.x, s.y, s.r, s.r); } g.globalAlpha = 1; }
    // two moons
    g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(1010 - cam * 0.03, 120, 62, 0, 7); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.arc(990 - cam * 0.03, 105, 14, 0, 7); g.arc(1035 - cam * 0.03, 140, 10, 0, 7); g.fill();
    g.fillStyle = '#9fe8ff'; g.beginPath(); g.arc(820 - cam * 0.05, 200, 26, 0, 7); g.fill();
    // far crystal mountains
    g.fillStyle = '#5a2a8a';
    const span = 14 * 230;
    for (const m of MOUNT) { const x = ((m.x - cam * 0.2) % span + span) % span - 200; g.beginPath(); g.moveTo(x, GY - 40); g.lineTo(x + m.w / 2, GY - 40 - m.h); g.lineTo(x + m.w, GY - 40); g.fill(); }
    g.fillStyle = '#7a3aa8';
    for (const m of MOUNT) { const x = ((m.x * 1.3 + 90 - cam * 0.45) % span + span) % span - 200; g.beginPath(); g.moveTo(x, GY); g.lineTo(x + m.w * 0.3, GY - m.h * 0.55); g.lineTo(x + m.w * 0.6, GY); g.fill(); }
    // alien mushrooms / plants (mid layer)
    if (S.hiQ) for (let k = 0; k < 8; k++) {
      const x = ((k * 330 - cam * 0.7) % 2640 + 2640) % 2640 - 100;
      g.fillStyle = '#3a1660'; g.fillRect(x - 6, GY - 90, 12, 90);
      g.fillStyle = k % 2 ? '#ff6fd8' : '#4df0c6'; g.beginPath(); g.ellipse(x, GY - 92, 46, 22, 0, Math.PI, 0); g.fill();
    }
    // ground
    g.fillStyle = '#2b6b5e'; g.fillRect(0, GY, W, H - GY);
    g.fillStyle = '#58e0b5'; g.fillRect(0, GY, W, 10);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let k = 0; k < 12; k++) { const x = ((k * 140 - cam) % 1680 + 1680) % 1680 - 120; g.fillRect(x, GY + 26, 70, 12); g.fillRect(x + 50, GY + 54, 50, 10); }
    // platforms
    for (const pl of PLATS) {
      const x = pl.x - cam; if (x > W || x + pl.w < 0) continue;
      g.fillStyle = '#3d2466'; rrect(g, x, pl.y, pl.w, 34, 10); g.fill();
      g.fillStyle = '#9b7bff'; rrect(g, x, pl.y, pl.w, 10, 5); g.fill();
      g.fillStyle = 'rgba(155,123,255,0.25)'; g.fillRect(x + 20, pl.y + 34, pl.w - 40, 8);
    }
    // finish gate towers at the boss arena
    const gx = BOSS_X - cam + 20;
    if (gx < W + 40) { g.fillStyle = '#ff4fa3'; g.fillRect(gx - 10, GY - 300, 20, 300); txt(g, '⚡', gx, GY - 320, 40, '#ffe066'); }
  }
  function drawFoe(g, e) {
    const x = e.x - cam, y = e.y, fl = e.hit > 0;
    g.save(); g.translate(x, y);
    if (e.type === 'walker') {
      const st = Math.sin(e.t * 9) * (e.vx ? 8 : 0);
      g.fillStyle = '#555c6e'; g.fillRect(-22, -36 + 0, 12, 36 + st * 0.3); g.fillRect(10, -36, 12, 36 - st * 0.3);
      g.fillStyle = fl ? '#fff' : '#9aa3b8'; rrect(g, -32, -96, 64, 62, 14); g.fill();
      g.fillStyle = '#1b1f2e'; rrect(g, -24, -86, 48, 22, 10); g.fill();
      g.fillStyle = '#ff4d4d'; g.beginPath(); g.arc(-8 + Math.sin(e.t * 2) * 6, -75, 6, 0, 7); g.fill();
      g.strokeStyle = '#9aa3b8'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -96); g.lineTo(0, -112); g.stroke();
      g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(0, -114, 5, 0, 7); g.fill();
      g.fillStyle = '#6c7590'; g.fillRect(-46, -62, 18, 12);
    } else if (e.type === 'slime') {
      const sq = e.y < GY ? 0.85 : 1 + Math.sin(e.t * 8) * 0.06;
      g.scale(1 / sq, sq);
      g.fillStyle = fl ? '#fff' : '#5be36b'; g.beginPath(); g.ellipse(0, -24, 32, 26, 0, Math.PI, 0); g.lineTo(32, 0); g.lineTo(-32, 0); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(-12, -36, 8, 5, -0.4, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-10, -24, 8, 0, 7); g.arc(12, -24, 8, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(-12, -23, 4, 0, 7); g.arc(10, -23, 4, 0, 7); g.fill();
    } else if (e.type === 'drone') {
      g.translate(0, -e.h / 2 - 0);
      g.fillStyle = 'rgba(159,232,255,0.6)'; g.beginPath(); g.ellipse(0, -10, 22, 18, 0, Math.PI, 0); g.fill();
      g.fillStyle = fl ? '#fff' : '#ff9a3b'; g.beginPath(); g.ellipse(0, 0, 46, 14, 0, 0, 7); g.fill();
      g.fillStyle = '#ffe066'; for (let k = -2; k <= 2; k++) { g.globalAlpha = 0.5 + 0.5 * Math.sin(e.t * 8 + k); g.beginPath(); g.arc(k * 16, 2, 4, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      g.fillStyle = '#111'; g.beginPath(); g.arc(-6, -12, 3, 0, 7); g.arc(6, -12, 3, 0, 7); g.fill();
    } else if (e.type === 'turret') {
      const h = nearest(e.x, e.y - 40), a = h ? Math.atan2(h.y - 120 - (e.y - 50), h.x - e.x) : Math.PI;
      g.fillStyle = '#4b4f63'; rrect(g, -38, -20, 76, 20, 6); g.fill();
      g.save(); g.translate(0, -40); g.rotate(a); g.fillStyle = '#2b2e3d'; g.fillRect(0, -7, 48, 14); g.restore();
      g.fillStyle = fl ? '#fff' : '#c04bd8'; g.beginPath(); g.arc(0, -22, 32, Math.PI, 0); g.fill();
      g.fillStyle = '#ffe066'; g.beginPath(); g.arc(0, -36, 7, 0, 7); g.fill();
    }
    g.restore();
  }
  function drawBoss(g) {
    const x = boss.x - cam, y = GY + boss.bob, fl = boss.hit > 0, mad = boss.hp < boss.max / 2;
    g.save(); g.translate(x, y);
    // treads
    g.fillStyle = '#2b2e3d'; rrect(g, -130, -50 - boss.bob, 260, 50, 24); g.fill();
    g.fillStyle = '#555c6e'; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(-100 + k * 40, -25 - boss.bob, 12, 0, 7); g.fill(); }
    // body
    g.fillStyle = fl ? '#fff' : mad ? '#b34a5a' : '#7b84a3'; rrect(g, -110, -390, 220, 330, 30); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; rrect(g, -110, -150, 220, 90, 20); g.fill();
    // face screen
    g.fillStyle = '#141826'; rrect(g, -80, -370, 160, 70, 16); g.fill();
    g.fillStyle = mad ? '#ff4d4d' : '#ffd84a';
    g.beginPath(); g.arc(-35, -335, 12, 0, 7); g.arc(35, -335, 12, 0, 7); g.fill();
    g.fillRect(-30, -312, 60, 5);
    // glowing core (weak spot = double damage)
    const pu = 0.6 + 0.4 * Math.sin(boss.t * 6);
    g.fillStyle = `rgba(125,255,125,${0.25 * pu})`; g.beginPath(); g.arc(0, -250, 52, 0, 7); g.fill();
    g.fillStyle = '#7dff7d'; g.beginPath(); g.arc(0, -250, 30, 0, 7); g.fill();
    g.fillStyle = '#e8ffe8'; g.beginPath(); g.arc(-8, -258, 9, 0, 7); g.fill();
    // arm cannon
    g.fillStyle = '#5a6180'; rrect(g, -190, -280, 90, 56, 16); g.fill();
    g.fillStyle = '#2b2e3d'; g.beginPath(); g.arc(-190, -252, 22, 0, 7); g.fill();
    g.fillStyle = '#ff9a3b'; g.globalAlpha = 0.5 + 0.5 * Math.sin(boss.t * 10); g.beginPath(); g.arc(-190, -252, 12, 0, 7); g.fill(); g.globalAlpha = 1;
    // antenna
    g.strokeStyle = '#7b84a3'; g.lineWidth = 6; g.beginPath(); g.moveTo(40, -390); g.lineTo(60, -440); g.stroke();
    g.fillStyle = '#ff4fa3'; g.beginPath(); g.arc(60, -444, 10, 0, 7); g.fill();
    g.restore();
    // health bar
    const bw = 520, bx = W / 2 - bw / 2;
    g.fillStyle = 'rgba(0,0,0,0.5)'; rrect(g, bx - 6, 96, bw + 12, 30, 12); g.fill();
    g.fillStyle = mad ? '#ff4d4d' : '#ff9a3b'; rrect(g, bx, 102, bw * Math.max(0, boss.hp) / boss.max, 18, 9); g.fill();
    txt(g, 'MEGA-BOT ZORKO', W / 2, 146, 24, '#fff');
  }
  function drawGun(g, x, y, a, col, hot) {
    g.save(); g.translate(x, y); g.rotate(a);
    if (Math.cos(a) < 0) g.scale(1, -1);
    g.fillStyle = col; rrect(g, -6, -11, 50, 22, 8); g.fill();
    g.fillStyle = '#20243a'; g.fillRect(-4, 6, 14, 18);
    g.fillStyle = '#fff'; rrect(g, 40, -6, 16, 12, 5); g.fill();
    if (hot) { g.fillStyle = 'rgba(255,240,150,0.9)'; g.beginPath(); g.arc(60, 0, 10 + Math.random() * 5, 0, 7); g.fill(); }
    g.restore();
  }
  function drawHero(g, h) {
    if (h.out) return;
    if (h.inv > 0 && Math.floor(h.inv * 10) % 2) return;
    const x = h.x - cam;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x, h.ground ? h.y : Math.max(h.y, platUnder(h.x) ? platUnder(h.x).y : GY), 52, 13, 0, 0, 7); g.fill();
    if (!h.p.lm || !h.p.f) return;
    const { s, map } = mapper(h);
    drawAvatar(g, h.p, { map, scale: s, label: n > 1 });
    // space helmet visor ring
    const hd = map(h.p.lm[0]), r = Math.max(10, h.p.f.T * s * 0.3);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 4; g.beginPath(); g.arc(hd.x, hd.y, r * 1.25, 0, 7); g.stroke();
    h.arms.forEach((a, i) => {
      if (!a) return;
      const w = map(h.p.lm[i ? 16 : 15]);
      drawGun(g, w.x, w.y, Math.atan2(a.dy, a.dx), h.pow ? POW[h.pow].c : h.p.color, a.on && h.cd[i] > (h.pow === 'R' ? 0.06 : 0.17));
    });
  }
  G.draw = (g) => {
    g.save();
    if (shake > 0) g.translate(rand(-8, 8) * shake, rand(-8, 8) * shake);
    drawWorld(g);
    for (const it of items) {
      if (it.got) continue; const x = it.x - cam, P = POW[it.k];
      g.fillStyle = P.c; g.globalAlpha = 0.3; g.beginPath(); g.arc(x, it.y, 42, 0, 7); g.fill(); g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, it.y, 34, 24, 0, 0, 7); g.fill();
      g.strokeStyle = P.c; g.lineWidth = 6; g.stroke();
      txt(g, it.k === 'H' ? '❤' : it.k, x, it.y + 1, 28, P.c);
    }
    for (const e of foes) drawFoe(g, e);
    if (boss && !(win > 0.8)) drawBoss(g);
    for (const b of bolts) { g.fillStyle = b.c; g.save(); g.translate(b.x - cam, b.y); g.rotate(b.r); g.fillRect(-6, -3, 12, 6); g.restore(); }
    for (const h of heroes) drawHero(g, h);
    // shots
    g.lineCap = 'round';
    for (const s of shots) {
      const x = s.x - cam, c = s.owner.pow ? POW[s.owner.pow].c : s.owner.p.color;
      g.strokeStyle = c; g.lineWidth = 12; g.globalAlpha = 0.35; g.beginPath(); g.moveTo(x, s.y); g.lineTo(x - s.vx * 0.03, s.y - s.vy * 0.03); g.stroke();
      g.globalAlpha = 1; g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, s.y); g.lineTo(x - s.vx * 0.018, s.y - s.vy * 0.018); g.stroke();
    }
    for (const b of balls) {
      const x = b.x - cam;
      g.fillStyle = 'rgba(255,120,40,0.35)'; g.beginPath(); g.arc(x, b.y, b.r * 1.6, 0, 7); g.fill();
      g.fillStyle = b.roll ? '#ff5b5b' : '#ffb347'; g.beginPath(); g.arc(x, b.y, b.r, 0, 7); g.fill();
      g.fillStyle = '#fff6c8'; g.beginPath(); g.arc(x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.35, 0, 7); g.fill();
      if (b.tag && x > 200) txt(g, b.tag, x, b.y - b.r - 26, 24, '#ffe066');
    }
    g.restore();

    // HUD
    heroes.forEach((h, i) => {
      const left = i === 0, x = left ? 130 : W - 30, al = left ? 'left' : 'right';
      txt(g, `${h.p.name.slice(0, 12)}  ${h.score}`, x, 40, 34, h.p.color, al);
      txt(g, h.out ? 'OUT' : `${'❤️'.repeat(Math.max(0, h.hp))}  🤖×${h.lives}`, x, 80, 24, '#fff', al, '700');
      if (h.pow && !h.out) txt(g, `${POW[h.pow].name} ${Math.ceil(h.powT)}s`, x, 112, 20, POW[h.pow].c, al, '700');
    });
    if (!boss) {
      const pr = clamp(cam / BOSS_X, 0, 1), bw = 300, bx = W / 2 - bw / 2;
      g.fillStyle = 'rgba(0,0,0,0.4)'; rrect(g, bx, 26, bw, 14, 7); g.fill();
      g.fillStyle = '#7dff7d'; rrect(g, bx, 26, Math.max(14, bw * pr), 14, 7); g.fill();
      txt(g, '🤖', bx + bw + 22, 33, 26);
    }
    if (t < 6) {
      g.fillStyle = 'rgba(0,0,0,0.45)'; rrect(g, W / 2 - 470, 150, 940, 120, 20); g.fill();
      txt(g, '👉 Point arm = SHOOT  •  Step RIGHT = RUN', W / 2, 186, 32, '#fff');
      txt(g, 'हाथ सीधा करो = गोली • कूदो = Jump • बैठो = Duck', W / 2, 234, 28, '#ffe066');
    }
    if (hintT > 0.5 && Math.floor(t * 2) % 2) txt(g, 'STEP RIGHT ➡  आगे चलो', W / 2, 300, 50, '#7dff7d');
    if (bossIntro > 0) { txt(g, '⚠ WARNING • बड़ा रोबोट!', W / 2, 300, 60, '#ff5b5b'); txt(g, 'Shoot the green core! हरे गोले पर मारो', W / 2, 360, 30, '#7dff7d'); }
    if (win > 0) txt(g, '🏆 PLANET SAVED! • जीत गए!', W / 2, 300, 60, '#ffe066');
    else if (!alive().length) txt(g, 'GAME OVER', W / 2, 300, 70, '#ff5b5b');
  };
  return G;
}

// ======================================================================================
// LASER GALLERY – point your arm like a laser pointer; robots and UFOs pop up, blast them.
// Each straight arm has its own crosshair (so you can use both hands). Friendly aliens = minus points.
// ======================================================================================
export function laserGallery(ctx) {
  const ps = ctx.players, n = ps.length, DUR = 60;
  const SLOTS = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) SLOTS.push({ x: 180 + c * 230 + (r ? 115 : 0) - (r && c === 4 ? 920 : 0), y: r ? 560 : 360, busy: 0 });
  const tg = [], beams = [], scores = ps.map(() => 0), hits = ps.map(() => 0);
  const aim = ps.map(() => [null, null]), cd = ps.map(() => [0, 0]);
  let t = 0, spawn = 0.6;
  const G = { scores, over: false };
  const TYPES = {
    bot: { pts: 10, r: 52, up: 2.2 }, gold: { pts: 40, r: 44, up: 1.1 }, friend: { pts: -20, r: 50, up: 2.0 }, ufo: { pts: 25, r: 56, up: 9 },
  };
  function add() {
    const left = DUR - t, k = Math.random();
    if (k < 0.18) { const d = Math.random() < 0.5 ? 1 : -1; tg.push({ type: 'ufo', x: d > 0 ? -60 : W + 60, y: rand(160, 250), vx: d * rand(200, 320) * (1 + t / 90), t: 0, life: 9, hp: 1 }); return; }
    const free = SLOTS.filter(s => s.busy <= 0); if (!free.length) return;
    const s = pick(free), type = k < 0.3 ? 'gold' : k < 0.48 ? 'friend' : 'bot';
    const life = TYPES[type].up * (left < 20 ? 0.8 : 1);
    s.busy = life + 0.4; tg.push({ type, x: s.x, y: s.y, t: 0, life, hp: 1 });
  }
  // map an arm direction to a screen crosshair; each player aims around their own side in 2P
  function cross(p, a, i) {
    const cx = n === 1 ? W / 2 : (p.i === 0 ? W * 0.3 : W * 0.7);
    return { x: clamp(cx + a.dx * W * 0.62, 20, W - 20), y: clamp(H * 0.62 + a.dy * H * 0.75, 90, H - 20) };
  }
  G.update = (dt) => {
    t += dt; spawn -= dt;
    if (spawn <= 0) { add(); if (n > 1) add(); spawn = Math.max(0.35, 0.9 - t * 0.008); }
    for (const s of SLOTS) s.busy -= dt;
    for (const o of tg) { o.t += dt; if (o.vx) o.x += o.vx * dt; }
    for (let i = tg.length - 1; i >= 0; i--) { const o = tg[i]; if (o.t > o.life || o.dead > 0.4 || (o.vx && (o.x < -100 || o.x > W + 100))) tg.splice(i, 1); else if (o.dead) o.dead += dt; }
    ps.forEach((p, pi) => {
      const arms = armsOf(p);
      arms.forEach((a, i) => {
        cd[pi][i] -= dt;
        if (!a) { aim[pi][i] = null; return; }
        const c = cross(p, a, i), prev = aim[pi][i];
        const cur = prev ? { x: lerp(prev.x, c.x, 0.5), y: lerp(prev.y, c.y, 0.5) } : c;
        aim[pi][i] = { ...cur, on: a.on, wx: a.x, wy: a.y };
        if (!a.on || cd[pi][i] > 0 || t > DUR) return;
        // auto-fire at a target under (or very near) the crosshair
        let best = null, bd = 1e9;
        for (const o of tg) { if (o.dead) continue; const d = Math.hypot(o.x - cur.x, o.y - cur.y); if (d < TYPES[o.type].r + 34 && d < bd) { bd = d; best = o; } }
        if (!best) return;
        cd[pi][i] = 0.28; best.dead = 0.01; sfx(best.type === 'friend' ? 'bad' : 'zap');
        const pts = TYPES[best.type].pts; scores[pi] = Math.max(0, scores[pi] + pts); if (pts > 0) hits[pi]++;
        beams.push({ x1: a.x, y1: a.y, x2: best.x, y2: best.y, c: p.color, life: 0.18 });
        ctx.fx.burst(best.x, best.y, best.type === 'friend' ? '#ff4fa3' : best.type === 'gold' ? '#ffd84a' : '#22e3ff', 16);
        ctx.fx.text(pts > 0 ? '+' + pts : pts + ' 😢', best.x, best.y - 70, pts > 0 ? '#ffe066' : '#ff6b6b', 34);
        if (best.type === 'friend') ctx.flash = 0.2;
      });
    });
    for (const b of beams) b.life -= dt;
    for (let i = beams.length - 1; i >= 0; i--) if (beams[i].life <= 0) beams.splice(i, 1);
    if (t > DUR + 1) { G.over = true; G.summary = null; }
  };
  function drawT(g, o) {
    const pop = o.vx ? 1 : clamp(Math.min(o.t / 0.18, (o.life - o.t) / 0.18), 0, 1), dead = o.dead ? 1 - o.dead / 0.4 : 1;
    g.save(); g.translate(o.x, o.y + (1 - pop) * 80); g.scale(dead, dead); g.globalAlpha = dead;
    if (o.type === 'ufo') {
      g.fillStyle = 'rgba(159,232,255,0.7)'; g.beginPath(); g.ellipse(0, -10, 24, 20, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#7dff7d'; g.beginPath(); g.arc(0, -12, 9, 0, 7); g.fill();
      g.fillStyle = '#8a93ad'; g.beginPath(); g.ellipse(0, 2, 58, 16, 0, 0, 7); g.fill();
      g.fillStyle = '#ffe066'; for (let k = -2; k <= 2; k++) { g.beginPath(); g.arc(k * 20, 4, 4, 0, 7); g.fill(); }
    } else if (o.type === 'friend') {
      g.fillStyle = '#ff8fd0'; g.beginPath(); g.arc(0, -10, 42, 0, 7); g.fill();
      g.strokeStyle = '#ff8fd0'; g.lineWidth = 5; g.beginPath(); g.moveTo(-20, -45); g.lineTo(-30, -70); g.moveTo(20, -45); g.lineTo(30, -70); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(-30, -72, 7, 0, 7); g.arc(30, -72, 7, 0, 7); g.arc(-14, -16, 11, 0, 7); g.arc(14, -16, 11, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(-14, -14, 5, 0, 7); g.arc(14, -14, 5, 0, 7); g.fill();
      g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(0, 2, 12, 0.3, Math.PI - 0.3); g.stroke();
      txt(g, 'FRIEND', 0, 46, 16, '#ff8fd0');
    } else {
      const gold = o.type === 'gold';
      g.fillStyle = gold ? '#ffd84a' : '#9aa3b8'; rrect(g, -44, -52, 88, 78, 18); g.fill();
      g.fillStyle = '#1b1f2e'; rrect(g, -32, -38, 64, 26, 10); g.fill();
      g.fillStyle = gold ? '#ff4fa3' : '#ff4d4d'; g.beginPath(); g.arc(-12, -25, 7, 0, 7); g.arc(12, -25, 7, 0, 7); g.fill();
      g.fillStyle = '#20243a'; g.fillRect(-18, 2, 36, 7);
      g.strokeStyle = gold ? '#ffd84a' : '#9aa3b8'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -52); g.lineTo(0, -70); g.stroke();
      g.fillStyle = '#7dff7d'; g.beginPath(); g.arc(0, -72, 6, 0, 7); g.fill();
      if (gold) txt(g, '+40', 0, 46, 18, '#ffd84a');
    }
    g.restore();
  }
  G.draw = (g) => {
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#0b1a3d'); sky.addColorStop(1, '#2a1150'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // back wall and two counters with holes the targets pop out of
    g.fillStyle = '#16244d'; for (let k = 0; k < 8; k++) g.fillRect(k * 170 + 20, 300, 140, 8);
    for (const o of tg) if (o.vx) drawT(g, o);
    g.save(); g.beginPath(); g.rect(0, 0, W, 392); g.clip(); for (const o of tg) if (!o.vx && o.y < 400) drawT(g, o); g.restore();
    g.fillStyle = '#3d2466'; g.fillRect(0, 392, W, 60); g.fillStyle = '#9b7bff'; g.fillRect(0, 392, W, 8);
    g.save(); g.beginPath(); g.rect(0, 0, W, 592); g.clip(); for (const o of tg) if (!o.vx && o.y > 400) drawT(g, o); g.restore();
    g.fillStyle = '#2b6b5e'; g.fillRect(0, 592, W, H - 592); g.fillStyle = '#58e0b5'; g.fillRect(0, 592, W, 8);
    ps.forEach(p => p.present && drawAvatar(g, p, { alpha: 0.16 }));
    g.lineCap = 'round';
    for (const b of beams) { g.globalAlpha = b.life / 0.18; g.strokeStyle = b.c; g.lineWidth = 10; g.beginPath(); g.moveTo(b.x1, b.y1); g.lineTo(b.x2, b.y2); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
    g.globalAlpha = 1;
    ps.forEach((p, pi) => aim[pi].forEach(a => {
      if (!a) return;
      g.globalAlpha = a.on ? 1 : 0.35; g.strokeStyle = p.color; g.lineWidth = 5;
      g.beginPath(); g.arc(a.x, a.y, 30, 0, 7); g.moveTo(a.x - 44, a.y); g.lineTo(a.x - 16, a.y); g.moveTo(a.x + 16, a.y); g.lineTo(a.x + 44, a.y); g.moveTo(a.x, a.y - 44); g.lineTo(a.x, a.y - 16); g.moveTo(a.x, a.y + 16); g.lineTo(a.x, a.y + 44); g.stroke();
      g.fillStyle = p.color; g.beginPath(); g.arc(a.x, a.y, 5, 0, 7); g.fill();
    }));
    g.globalAlpha = 1;
    ps.forEach((p, i) => { const x = i === 0 ? 130 : W - 30; txt(g, `${p.name.slice(0, 12)}  ${scores[i]}`, x, 40, 36, p.color, i ? 'right' : 'left'); txt(g, `🎯 ${hits[i]}`, x, 80, 24, '#fff', i ? 'right' : 'left', '700'); });
    txt(g, `${Math.ceil(Math.max(0, DUR - t))}s`, W / 2, 40, 44, DUR - t < 10 ? '#ff6b6b' : '#fff');
    if (t < 5) { g.fillStyle = 'rgba(0,0,0,0.5)'; rrect(g, W / 2 - 460, 110, 920, 100, 20); g.fill(); txt(g, '👉 Point your arm straight = laser shot', W / 2, 140, 30, '#fff'); txt(g, 'रोबोट पर निशाना लगाओ • गुलाबी दोस्त को मत मारो', W / 2, 182, 26, '#ffe066'); }
  };
  return G;
}

// ======================================================================================
// QUICK DRAW – arms down, wait… FIRE! First to point a straight arm wins the round.
// 1 player vs a robot that gets faster each round; 2 players face each other.
// ======================================================================================
export function quickDraw(ctx) {
  const ps = ctx.players, n = ps.length, ROUNDS = 5;
  const scores = ps.map(() => 0), wins = ps.map(() => 0);
  const G = { scores, over: false, phase: () => phase };
  let round = 1, phase = 'ready', pt = 0, waitFor = 0, react = [], winner = -1, botWins = 0, msg = '', botAt = 0, hat = null, foul = -1, lastMs = 0;
  const armsUp = (p) => armsOf(p).some(a => a && a.on);
  const allDown = () => ps.every(p => p.present && !armsUp(p));
  function newRound() { phase = 'ready'; pt = 0; winner = -1; foul = -1; hat = null; msg = ''; }
  function end(w, why) {
    phase = 'result'; pt = 0; winner = w; msg = why;
    if (w >= 0 && w < n) { wins[w]++; scores[w] += 100 + Math.max(0, Math.round((900 - lastMs) / 5)); sfx('win'); }
    else if (w === 9) { botWins++; sfx('bad'); }
    // the loser gets a harmless "zap" of sparkles; the robot loses its hat
    if (n === 1 && w === 0) hat = { x: 980, y: 340, vx: 260, vy: -700, r: 0 };
    const lx = w === 0 ? 980 : w === 1 || w === 9 ? 300 : -1;
    if (lx > 0) ctx.fx.burst(lx, 400, '#ffe066', 26);
  }
  G.update = (dt) => {
    pt += dt;
    if (hat) { hat.x += hat.vx * dt; hat.y += hat.vy * dt; hat.vy += 1600 * dt; hat.r += dt * 9; }
    if (phase === 'ready') {
      if (allDown() && pt > 1) { phase = 'wait'; pt = 0; waitFor = rand(1.6, 4.0); sfx('tick'); }
    } else if (phase === 'wait') {
      for (let i = 0; i < n; i++) if (armsUp(ps[i])) { foul = i; lastMs = 999; end(n === 1 ? 9 : 1 - i, `${ps[i].name}: too early! FOUL • जल्दी कर दिया`); return; }
      if (pt > waitFor) { phase = 'fire'; pt = 0; sfx('go'); say('Fire!'); botAt = n === 1 ? Math.max(0.36, 0.78 - (round - 1) * 0.09) + rand(-0.05, 0.08) : 99; }
    } else if (phase === 'fire') {
      for (let i = 0; i < n; i++) if (armsUp(ps[i])) { lastMs = Math.round(pt * 1000); end(i, `${ps[i].name} wins! ${lastMs} ms ⚡`); return; }
      if (pt > botAt) { lastMs = Math.round(pt * 1000); end(9, `Robo-Ranger was faster • रोबोट जीता (${Math.round(botAt * 1000)} ms)`); return; }
      if (pt > 3) end(-1, 'Too slow… no winner');
    } else if (phase === 'result' && pt > 2.6) {
      round++;
      if (round > ROUNDS) { G.over = true; G.summary = null; } else newRound();
    }
  };
  function cowbot(g, x, y, face, hasHat, firing) {
    g.save(); g.translate(x, y); g.scale(face, 1);
    g.fillStyle = '#6c7590'; g.fillRect(-26, -80, 18, 80); g.fillRect(8, -80, 18, 80);
    g.fillStyle = '#9aa3b8'; rrect(g, -50, -230, 100, 160, 24); g.fill();
    g.fillStyle = '#1b1f2e'; rrect(g, -38, -210, 76, 34, 12); g.fill();
    g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(-14, -193, 7, 0, 7); g.arc(14, -193, 7, 0, 7); g.fill();
    g.fillStyle = '#7dff7d'; g.beginPath(); g.arc(0, -130, 14, 0, 7); g.fill();
    // arm + blaster
    g.save(); g.translate(-40, -170); g.rotate(firing ? Math.PI : Math.PI / 2 + 0.25);
    g.fillStyle = '#8a93ad'; g.fillRect(0, -9, 70, 18); g.fillStyle = '#ff9a3b'; rrect(g, 60, -12, 46, 24, 8); g.fill(); g.restore();
    if (hasHat) { g.fillStyle = '#8b5a2b'; g.fillRect(-60, -238, 120, 12); rrect(g, -36, -286, 72, 52, 12); g.fill(); g.fillStyle = '#ff4fa3'; g.fillRect(-36, -250, 72, 8); }
    g.restore();
  }
  function hatDraw(g) {
    if (!hat) return;
    g.save(); g.translate(hat.x, hat.y); g.rotate(hat.r);
    g.fillStyle = '#8b5a2b'; g.fillRect(-60, 0, 120, 12); rrect(g, -36, -48, 72, 52, 12); g.fill(); g.fillStyle = '#ff4fa3'; g.fillRect(-36, -12, 72, 8);
    g.restore();
  }
  G.draw = (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 560); sky.addColorStop(0, '#ff7a59'); sky.addColorStop(1, '#ffd27a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff1c2'; g.beginPath(); g.arc(W / 2, 470, 90, 0, 7); g.fill();
    g.fillStyle = '#b85a3a'; g.beginPath(); g.moveTo(0, 560); g.lineTo(0, 300); g.lineTo(140, 250); g.lineTo(220, 360); g.lineTo(380, 380); g.lineTo(380, 560); g.fill();
    g.beginPath(); g.moveTo(W, 560); g.lineTo(W, 280); g.lineTo(W - 160, 240); g.lineTo(W - 260, 370); g.lineTo(W - 380, 390); g.lineTo(W - 380, 560); g.fill();
    g.fillStyle = '#d98b4e'; g.fillRect(0, 560, W, H - 560);
    // cactus-crystals
    g.fillStyle = '#4df0c6'; for (const cx of [460, 820]) { g.fillRect(cx - 10, 470, 20, 90); g.fillRect(cx - 34, 500, 14, 30); g.fillRect(cx + 20, 490, 14, 34); }
    const gone = () => !!hat;
    const firing = phase === 'fire' || phase === 'result';
    // left = player 1, right = player 2 or the robot
    drawPoseInBox(g, ps[0], 300, 600, 300, { label: true });
    if (n > 1) drawPoseInBox(g, ps[1], 980, 600, 300, { label: true });
    else cowbot(g, 980, 600, 1, !gone(), firing && winner === 9);
    hatDraw(g);
    // HUD
    if (n === 1) { txt(g, `${ps[0].name}  ${wins[0]}`, 40, 40, 36, ps[0].color, 'left'); txt(g, `Robo-Ranger  ${botWins}`, W - 40, 40, 36, '#9aa3b8', 'right'); }
    else ps.forEach((p, i) => txt(g, `${p.name.slice(0, 12)}  ${wins[i]}`, i ? W - 40 : 40, 40, 36, p.color, i ? 'right' : 'left'));
    txt(g, `Round ${Math.min(round, ROUNDS)}/${ROUNDS}`, W / 2, 40, 34, '#fff');
    if (phase === 'ready') txt(g, allDown() ? 'Get ready… तैयार' : 'Put your arms DOWN • हाथ नीचे', W / 2, 160, 48, '#fff');
    else if (phase === 'wait') txt(g, 'WAIT… रुको…', W / 2, 160, 70, '#3a1150');
    else if (phase === 'fire') { txt(g, 'FIRE! 🔫', W / 2, 170, 130, '#ff2d55'); txt(g, 'Point your arm! हाथ सीधा करो', W / 2, 260, 32, '#fff'); }
    else txt(g, msg, W / 2, 170, 40, winner === 9 || foul >= 0 ? '#3a1150' : '#ffffff');
  };
  return G;
}
