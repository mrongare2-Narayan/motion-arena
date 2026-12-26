// Motion Arena – "Dhanush: Astra Shakti" (धनुष: अस्त्र शक्ति): an original archery game inspired by Indian epics.
//   Rounds 1–3: archery practice – side targets, moving targets, flying discs (bullseye = more points).
//   Final: the Maha-Asura attacks the ashram's diyas behind a shield. Only MANTRA SHAKTI breaks it:
//   a mantra + pose appears – hold the pose AND read the mantra aloud → a divine astra, then shoot him while the shield is down.
//   BOW: hold one arm out straight (the bow) · bring the other hand back to your chin/shoulder (draw) · move it away = release.
// All art is drawn in code (no outside images). The asura vanishes in sparkles of light – nothing gory.
import { W, H, S, clamp, lerp, rand, pick, dist, drawPoseInBox, drawTemplate, txt, ptxt, rrect, emoji, sfx, say, POSES, TEMPLATES } from './engine.js';
import { armsOf } from './shooter.js';
import { MANTRAS, recite } from './mantra.js';

const GY = 650, CX = W / 2;
// stick-figure for the "how to hold the bow" card
TEMPLATES.bowDraw = { re: [1.0, 0.72], rw: [1.65, 0.7], le: [-0.55, 0.78], lw: [0.05, 0.62] };
TEMPLATES.bowLoose = { re: [1.0, 0.72], rw: [1.65, 0.7], le: [-0.75, 0.7], lw: [-0.95, 0.45] };
const ASTRA = {
  surya: { name: 'Surya Astra', hi: 'सूर्य अस्त्र', c: '#ffd34a', c2: '#ff9a3b' },
  agni: { name: 'Agni Astra', hi: 'अग्नि अस्त्र', c: '#ff7a2f', c2: '#ffd34a' },
  varuna: { name: 'Varuna Astra', hi: 'वरुण अस्त्र', c: '#3ec8ff', c2: '#b8f0ff' },
  vayu: { name: 'Vayu Astra', hi: 'वायु अस्त्र', c: '#bfffea', c2: '#7dd8c0' },
  trishul: { name: 'Trishul Shakti', hi: 'त्रिशूल शक्ति', c: '#9fe8ff', c2: '#ffffff' },
  chakra: { name: 'Divya Chakra', hi: 'दिव्य चक्र', c: '#ffe066', c2: '#ff9a3b' },
  dharma: { name: 'Dharma Astra', hi: 'धर्म अस्त्र', c: '#fff3b0', c2: '#ffd34a' },
  kavach: { name: 'Divya Kavach', hi: 'दिव्य कवच', c: '#ffe9a8', c2: '#7dff7d' },
};
// the boss asks for these in turn (short, well-known first)
const BOSS_ORDER = ['shiva', 'gita48', 'surya', 'vasudeva', 'agni', 'gita223', 'varuna', 'vayu', 'gita247'].map(id => MANTRAS.find(m => m.id === id));

export function dhanush(ctx) {
  const ps = ctx.players, n = ps.length, HH = n === 1 ? 330 : 290, voice = ctx.voice;
  ps.forEach(p => p.adapt = true);
  if (voice) voice.prep();
  const xs = n === 1 ? [CX] : [CX - 170, CX + 170];
  const archers = ps.map((p, i) => ({ p, i, x: xs[i], score: 0, bow: -1, aim: null, aimT: 0, charge: 0, drawn: false, drawT: 0, cd: 0, lastAim: null, flash: 0 }));
  const arrows = [], foes = [], fire = [], lights = [], beams = [];
  let t = 0, diyas = 5, wave = 0, waveT = 0, queue = [], banner = null, endT = 0, win = 0, boss = null, hintT = 0;
  let mc = null, astra = null, mi = 0, fails = 0, shake = 0, shots = 0, hits = 0;
  const G = { scores: archers.map(() => 0), over: false };
  const ROUNDS = [
    { type: 'board', k: 8, gap: 2.4, name: 'Round 1: Lakshya • लक्ष्य', sub: 'Hit the targets on both sides • दोनों तरफ़ निशाना लगाओ' },
    { type: 'mover', k: 8, gap: 2.4, name: 'Round 2: Moving targets • चलते निशाने', sub: 'They slide up and down • ऊपर-नीचे चलते हैं' },
    { type: 'disc', k: 10, gap: 1.8, name: 'Round 3: Flying discs • उड़ती थालियाँ', sub: 'Shoot them in the air • हवा में मारो' },
  ];

  // ---------- practice rounds ----------
  function startWave(k) {
    wave = k; waveT = 0; queue = [];
    if (k >= ROUNDS.length) { startBoss(); return; }
    const R = ROUNDS[k], cnt = Math.round(R.k * (n > 1 ? 1.5 : 1));
    for (let i = 0; i < cnt; i++) queue.push({ at: 2.8 + i * R.gap / (n > 1 ? 1.3 : 1), type: R.type, side: i % 2 ? 1 : -1 });
    banner = { s: R.name, sub: R.sub, t: 2.8 };
    if (k === 0) say('Hit the targets!');
  }
  function spawn(type, side) {
    // targets sit out to the sides, away from the players in the middle
    const sx = () => side < 0 ? rand(90, CX - (n > 1 ? 330 : 230)) : rand(CX + (n > 1 ? 330 : 230), W - 90);
    const e = { type, side, x: sx(), y: rand(260, 470), r: 48, t: 0, life: 7, hit: 0, pop: 0 };
    if (type === 'mover') Object.assign(e, { base: rand(300, 430), amp: rand(90, 140), spd: rand(1.4, 2.1), life: 8, r: 44 });
    if (type === 'disc') Object.assign(e, { x: side < 0 ? -40 : W + 40, y: rand(380, 470), vx: -side * rand(260, 340), vy: -rand(420, 520), r: 34, life: 6 });
    foes.push(e);
    return e;
  }
  function startBoss() {
    boss = { x: W - 170, side: 1, hp: 40 + 14 * (n - 1), max: 40 + 14 * (n - 1), shield: true, open: 0, t: 0, atk: 3, hit: 0, intro: 2.5, next: 3.5 };
    banner = { s: 'MAHA-ASURA! • महा-असुर', sub: 'Arrows bounce off his shield – mantra + pose will break it!', t: 3.2 }; sfx('boom'); say('The great asura is here! Use mantra power!'); foes.length = 0; queue = []; shake = 0.6;
  }

  // ---------- bow: read the body ----------
  // a hand is "drawn" when it is back at the chin / either shoulder while the other arm is held out straight
  function readBow(a) {
    const p = a.p, f = p.f;
    a.aim = null; a.drawn = false;
    if (!f || !p.present) { a.bow = -1; return; }
    const arms = armsOf(p), T = f.T;
    const near = (k) => {
      const w = p.lm[k]; if (w.v < 0.3) return false;
      return (dist(w, f.nose) < 0.8 * T || dist(w, f.ls) < 0.65 * T || dist(w, f.rs) < 0.65 * T) && w.y > f.nose.y - 0.45 * T;
    };
    let bow = -1;
    for (const i of [0, 1]) if (arms[i] && arms[i].on && near(i ? 15 : 16)) bow = i;
    if (bow < 0) for (const i of [0, 1]) if (arms[i] && arms[i].on && !(arms[1 - i] && arms[1 - i].on)) { bow = i; break; }
    if (bow < 0 && a.bow >= 0 && arms[a.bow] && arms[a.bow].on) bow = a.bow;
    if (bow >= 0) { a.bow = bow; a.aim = arms[bow]; a.lastAim = { dx: arms[bow].dx, dy: arms[bow].dy }; a.aimT = t; a.drawn = near(bow ? 15 : 16); }
  }
  // the player's body, scaled into the scene
  function mapper(a) {
    const f = a.p.f, s = HH / (3.4 * f.T), base = a.p.base || { hipY: f.hm.y };
    const hipY = GY - 1.75 * f.T * s + clamp(f.hm.y - base.hipY, -0.6 * f.T, 1.2 * f.T) * s;
    return { s, map: (q) => ({ x: a.x + (q.x - f.hm.x) * s, y: hipY + (q.y - f.hm.y) * s }) };
  }
  function shoot(a) {
    if (!a.lastAim || !a.p.f) return;
    const { map } = mapper(a), w = map(a.p.lm[a.bow ? 16 : 15]);
    let ang = Math.atan2(a.lastAim.dy, a.lastAim.dx), assisted = false;
    // gentle aim assist toward the asura closest to where the bow points
    let best = 0.3, tgt = null;
    const cands = foes.filter(e => !e.dead).map(e => ({ x: e.x, y: e.y }));
    if (boss && boss.intro <= 0) cands.push({ x: boss.x, y: GY - 230 });
    for (const b of fire) cands.push({ x: b.x, y: b.y });
    for (const c of cands) { if (c.x < -30 || c.x > W + 30) continue; const d = Math.atan2(c.y - w.y, c.x - w.x) - ang, dd = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); if (dd < best) { best = dd; tgt = c; } }
    if (tgt) { ang = lerp(ang, Math.atan2(tgt.y - w.y, tgt.x - w.x), boss ? 0.8 : 0.55); assisted = true; }
    shots++;
    const sp = 1100 + 900 * a.charge, full = a.charge >= 0.85;
    arrows.push({ x: w.x + Math.cos(ang) * 30, y: w.y + Math.sin(ang) * 30, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, g: assisted ? 0 : 420, owner: a, dmg: full ? 2 : 1, full, life: 1.6 });
    sfx(full ? 'slice' : 'zap'); a.cd = 0.28; a.flash = 0.15;
  }
  const award = (a, pts, x, y, c = '#ffe066') => { if (!a) return; a.score += pts; ctx.fx.text('+' + pts, x, y, c, 30); };
  // a target is hit: points by ring (bullseye = centre)
  function hitTarget(e, s) {
    e.dead = true; hits++;
    const d = Math.hypot(s.x - e.x, s.y - e.y) / e.r;
    let pts = e.type === 'disc' ? 150 : d < 0.35 ? 100 : d < 0.7 ? 60 : 30;
    if (e.type === 'mover') pts += 20;
    const bull = e.type !== 'disc' && d < 0.35;
    sfx(bull ? 'good' : 'pop');
    for (let i = 0; i < (S.hiQ ? 16 : 8); i++) lights.push({ x: e.x, y: e.y, vx: rand(-220, 220), vy: rand(-260, 60), life: rand(0.5, 1), c: pick(e.type === 'disc' ? ['#ffb22e', '#ffe066', '#fff'] : ['#e63946', '#ffffff', '#ffd34a']) });
    award(s.owner, pts, e.x, e.y - e.r - 20, bull ? '#7dff7d' : '#ffe066');
    if (bull) ctx.fx.text('BULLSEYE! 🎯', e.x, e.y - e.r - 60, '#7dff7d', 28);
  }
  function loseDiya(x) {
    if (win) return;
    diyas--; sfx('hit'); ctx.flash = 0.25; shake = 0.3;
    ctx.fx.text('🪔 −1', clamp(x, 120, W - 120), GY - 260, '#ff6b6b', 40);
    if (diyas <= 0) { endT = 0.01; say('The diyas went out. Try again!'); }
  }

  // ---------- mantra challenge ----------
  function startMantra() {
    let m;
    m = BOSS_ORDER[mi++ % BOSS_ORDER.length];
    mc = { m, ph: 'show', t: 0, poseT: 0, poseOk: false, lastPose: -9, done: false, low: fails >= 2, limit: 22 };
    sfx('good');
    if (voice) voice.stop();
    recite(m.dev, () => { if (mc && mc.m === m && mc.ph === 'show') goListen(); });
    setTimeout(() => { if (mc && mc.m === m && mc.ph === 'show') goListen(); }, 9000);
  }
  function goListen() { if (!mc) return; mc.ph = 'do'; mc.t = 0; if (voice) voice.start(mc.m, mc.low); }
  function mantraUpdate(dt) {
    mc.t += dt;
    if (mc.ph === 'show') return;
    if (mc.ph === 'fail') { if (mc.t > 2.4) { mc = null; boss.next = 6; } return; }
    const pose = POSES[mc.m.pose];
    const inPose = ps.some(p => p.present && p.f && pose.check(p));
    if (inPose) { mc.poseT += dt; mc.lastPose = mc.t; } else mc.poseT = Math.max(0, mc.poseT - dt * 0.5);
    mc.poseOk = mc.poseT > 0.8 && mc.t - mc.lastPose < 1.5;
    if (voice) voice.update(dt);
    const vmode = voice ? voice.mode : 'none';
    const vOk = vmode === 'none' ? mc.poseT > 3 : voice.ok;
    if (mc.poseOk && vOk) { fails = 0; launchAstra(mc.m); mc = null; if (voice) voice.stop(); return; }
    if (mc.t > mc.limit) { mc.ph = 'fail'; mc.t = 0; fails++; sfx('bad'); if (voice) voice.stop(); say('Try again!'); }
  }
  function launchAstra(m) {
    const A = ASTRA[m.astra];
    astra = { k: m.astra, A, t: 0, hits: [], m };
    sfx('win'); say(A.name + '!'); shake = 0.5;
    astra.hits = [{ boss: true, at: 1.4 }];
    archers.forEach(a => award(a, 250, a.x, GY - HH - 40, A.c));
    if (m.astra === 'kavach') diyas = Math.min(5, diyas + 2);
    else if (diyas < 5 && m.tier === 2) diyas++;
  }
  function astraUpdate(dt) {
    astra.t += dt;
    for (const h of astra.hits) {
      if (h.done || astra.t < h.at) continue;
      h.done = true;
      if (h.boss && boss) {
        const dmg = Math.round(boss.max * 0.34);
        boss.hp -= dmg; boss.hit = 0.3; boss.shield = false; boss.open = 12; shake = 0.6; sfx('boom');
        ctx.fx.text(`−${dmg}  SHIELD BROKEN • कवच टूटा`, CX, 200, '#fff3b0', 38);
        if (boss.hp <= 0) bossDown();
      }
    }
    for (const b of fire) b.dead = true;
    if (astra.t > 2.6) astra = null;
  }
  function bossDown() {
    win = 0.01; sfx('win'); say('Victory! The Maha-Asura is defeated!'); shake = 1;
    archers.forEach(a => award(a, 1500 + diyas * 200, a.x, GY - HH - 60, '#7dff7d'));
    for (let i = 0; i < 60; i++) lights.push({ x: boss.x + rand(-120, 120), y: GY - rand(40, 420), vx: rand(-200, 200), vy: rand(-300, -50), life: rand(0.8, 1.8), c: pick(['#fff3b0', '#ffd34a', '#ffffff']) });
    ctx.fx.confetti(140);
  }

  // ---------- update ----------
  startWave(0);
  G.update = (dt) => {
    t += dt; shake = Math.max(0, shake - dt); hintT += dt;
    if (banner && (banner.t -= dt) <= 0) banner = null;
    for (const l of lights) { l.x += l.vx * dt; l.y += l.vy * dt; l.vy += 120 * dt; l.life -= dt; }
    for (let i = lights.length - 1; i >= 0; i--) if (lights[i].life <= 0) lights.splice(i, 1);
    if (win) { win += dt; if (win > 4.5) G.over = true; G.scores = archers.map(a => a.score); return; }
    if (endT) { endT += dt; if (endT > 2.2) G.over = true; G.scores = archers.map(a => a.score); return; }

    if (mc) { mantraUpdate(dt); G.scores = archers.map(a => a.score); return; } // time stands still while the mantra is said
    if (astra) astraUpdate(dt);

    // bows
    for (const a of archers) {
      a.cd -= dt; a.flash -= dt;
      readBow(a);
      if (a.aim && a.drawn) { a.charge = Math.min(1, a.charge + dt * 1.6); a.drawT = t; }
      else if (a.charge > 0) {
        // hand left the anchor point = release (only if the bow was aimed a moment ago)
        if (a.charge >= 0.3 && a.cd <= 0 && t - a.aimT < 0.35) shoot(a);
        a.charge = 0;
      }
    }

    // spawn queue
    waveT += dt;
    while (queue.length && queue[0].at <= waveT) { queue.sort((p, q) => p.at - q.at); spawn(queue.shift().type); }
    if (!boss && queue.length === 0 && !foes.some(e => !e.dead) && !astra) { startWave(wave + 1); }

    // targets
    for (const e of foes) {
      if (e.dead) continue;
      e.t += dt; e.pop = Math.min(1, e.pop + dt * 4);
      if (e.type === 'mover') e.y = e.base + Math.sin(e.t * e.spd) * e.amp;
      if (e.type === 'disc') { e.x += e.vx * dt; e.vy += 260 * dt; e.y += e.vy * dt; }
      if (e.t > e.life || e.y > H + 60 || e.x < -80 || e.x > W + 80) { e.dead = true; if (e.type !== 'disc') ctx.fx.text('miss', e.x, e.y, '#c9d2ff', 22); }
    }
    for (let i = foes.length - 1; i >= 0; i--) if (foes[i].dead) foes.splice(i, 1);

    // boss
    if (boss) {
      boss.t += dt; boss.hit -= dt;
      if (boss.intro > 0) boss.intro -= dt;
      else {
        if (!boss.shield) { boss.open -= dt; if (boss.open <= 0) { boss.shield = true; boss.next = 2.5; ctx.fx.text('Shield is back! • कवच वापस', CX, 220, '#c4a8ff', 34); } }
        if (boss.shield && !astra) { boss.next -= dt; if (boss.next <= 0) startMantra(); }
        boss.atk -= dt;
        if (boss.atk <= 0 && !astra) {
          const mad = boss.hp < boss.max / 2;
          boss.atk = mad ? 2.4 : 3.2;
          { const tx = CX + rand(-30, 30), sx = boss.x - 110, sy = GY - 300, T = 2.6; fire.push({ x: sx, y: sy, vx: (tx - sx) / T, vy: -260, g: 2 * (GY - 80 - sy + 260 * T) / (T * T), r: 22, t: 0 }); }
          sfx('pop');
        }
      }
    }
    for (const b of fire) {
      if (b.dead) continue;
      b.t += dt; b.x += b.vx * dt; b.vy += b.g * dt; b.y += b.vy * dt;
      if (b.y > GY - 80 && Math.abs(b.x - CX) < 120) { b.dead = true; loseDiya(b.x); }
      if (b.y > H + 40) b.dead = true;
    }
    for (let i = fire.length - 1; i >= 0; i--) if (fire[i].dead) fire.splice(i, 1);

    // arrows
    for (const s of arrows) {
      s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      for (const e of foes) {
        if (e.dead || Math.hypot(s.x - e.x, s.y - e.y) > e.r + 8) continue;
        s.life = 0; hitTarget(e, s);
        break;
      }
      if (s.life > 0) for (const b of fire) if (!b.dead && Math.hypot(b.x - s.x, b.y - s.y) < b.r + 14) { b.dead = true; s.life = 0; award(s.owner, 30, b.x, b.y - 20, '#9fe8ff'); sfx('pop'); break; }
      if (s.life > 0 && boss && boss.intro <= 0 && Math.abs(s.x - boss.x) < 120 && s.y > GY - 430 && s.y < GY - 20) {
        s.life = 0;
        if (boss.shield) { sfx('tick'); if (Math.random() < 0.4) ctx.fx.text('Shield! मंत्र शक्ति चाहिए', boss.x - 80, GY - 460, '#c4a8ff', 24); }
        else { boss.hp -= s.dmg; boss.hit = 0.12; s.owner.score += 20 * s.dmg; sfx('tick'); if (boss.hp <= 0) bossDown(); }
      }
    }
    for (let i = arrows.length - 1; i >= 0; i--) { const s = arrows[i]; if (s.life <= 0 || s.x < -60 || s.x > W + 60 || s.y > H + 40 || s.y < -200) arrows.splice(i, 1); }

    // full Shakti meter → mantra time
    G.scores = archers.map(a => a.score);
    G.summary = [`🎯 ${hits} of ${shots} arrows hit the target`, win ? 'Maha-Asura defeated with mantra shakti! 🪔 महा-असुर हारा!' : boss ? 'Next time: pose + mantra breaks his shield • पोज़ + मंत्र = कवच टूटेगा' : 'Reach the Maha-Asura to use mantra power'];
    if (t > 420) G.over = true; // safety: 7 minutes max
  };
  G.end = () => { if (voice) voice.stop(); };

  // ---------- drawing ----------
  const STARS = Array.from({ length: 50 }, () => ({ x: rand(0, W), y: rand(0, 300), r: rand(1, 2.4), ph: rand(0, 6) }));
  const HILLS = Array.from({ length: 9 }, (_, i) => ({ x: i * 170 - 60 + rand(-30, 30), h: rand(90, 170), w: rand(220, 320) }));
  function drawWorld(g) {
    const sky = g.createLinearGradient(0, 0, 0, GY);
    sky.addColorStop(0, '#1b1446'); sky.addColorStop(0.55, '#5a2a6e'); sky.addColorStop(1, '#e0875a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (S.hiQ) { g.fillStyle = '#fff'; for (const s of STARS) { g.globalAlpha = 0.3 + 0.35 * Math.sin(t * 2 + s.ph); g.fillRect(s.x, s.y, s.r, s.r); } g.globalAlpha = 1; }
    // moon
    g.fillStyle = '#fff1c9'; g.beginPath(); g.arc(1080, 110, 46, 0, 7); g.fill();
    g.fillStyle = '#5a2a6e'; g.beginPath(); g.arc(1100, 98, 42, 0, 7); g.fill();
    // hills + forest
    g.fillStyle = '#3b2457';
    for (const m of HILLS) { g.beginPath(); g.moveTo(m.x, GY - 60); g.quadraticCurveTo(m.x + m.w / 2, GY - 60 - m.h * 1.6, m.x + m.w, GY - 60); g.fill(); }
    g.fillStyle = '#24304a';
    for (let k = 0; k < 22; k++) { const x = k * 62 + (k % 3) * 9, h = 70 + (k * 37 % 50); g.beginPath(); g.moveTo(x - 26, GY - 20); g.lineTo(x, GY - 20 - h); g.lineTo(x + 26, GY - 20); g.fill(); }
    // ground
    g.fillStyle = '#3d5c3a'; g.fillRect(0, GY - 20, W, H - GY + 20);
    g.fillStyle = '#5f8a4e'; g.fillRect(0, GY - 20, W, 8);
    g.fillStyle = 'rgba(0,0,0,0.15)'; for (let k = 0; k < 10; k++) g.fillRect(k * 140 + 30, GY + 20 + (k % 2) * 22, 60, 8);
    drawAshram(g);
  }
  function drawAshram(g) {
    const x = CX, y = GY - 20;
    // hut with a small saffron flag
    g.fillStyle = '#8a5a3a'; g.fillRect(x - 90, y - 110, 180, 110);
    g.fillStyle = '#c99a5b'; g.beginPath(); g.moveTo(x - 120, y - 105); g.lineTo(x, y - 190); g.lineTo(x + 120, y - 105); g.fill();
    g.fillStyle = '#5a3520'; rrect(g, x - 26, y - 70, 52, 70, 22); g.fill();
    g.strokeStyle = '#5a3520'; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y - 190); g.lineTo(x, y - 250); g.stroke();
    g.fillStyle = '#ff9933'; g.beginPath(); g.moveTo(x, y - 250); g.lineTo(x + 44 + Math.sin(t * 4) * 4, y - 238); g.lineTo(x, y - 222); g.fill();
  }
  function drawDiyas(g) {
    const x = CX, y = GY + 34;
    for (let i = 0; i < 5; i++) {
      const dx = x - 100 + i * 50, lit = i < diyas;
      g.fillStyle = '#b8642e'; g.beginPath(); g.ellipse(dx, y + 6, 18, 8, 0, 0, Math.PI); g.fill(); g.fillRect(dx - 18, y + 2, 36, 5);
      if (lit) {
        const fl = 1 + 0.12 * Math.sin(t * 11 + i * 2);
        if (S.hiQ) { g.fillStyle = 'rgba(255,200,80,0.25)'; g.beginPath(); g.arc(dx, y - 10, 22, 0, 7); g.fill(); }
        g.fillStyle = '#ffb22e'; g.beginPath(); g.ellipse(dx, y - 8, 6, 13 * fl, 0, 0, 7); g.fill();
        g.fillStyle = '#fff3b0'; g.beginPath(); g.ellipse(dx, y - 5, 3, 6 * fl, 0, 0, 7); g.fill();
      } else { g.fillStyle = 'rgba(200,200,200,0.4)'; g.beginPath(); g.arc(dx, y - 14 - (t * 20 % 20), 4, 0, 7); g.fill(); }
    }
  }
  function drawTarget(g, e) {
    const sc = e.type === 'disc' ? 1 : 0.4 + 0.6 * e.pop;
    if (e.type === 'disc') {
      g.save(); g.translate(e.x, e.y); g.rotate(e.t * 3);
      g.fillStyle = '#c96a1f'; g.beginPath(); g.ellipse(0, 0, e.r, e.r * 0.45, 0, 0, 7); g.fill();
      g.fillStyle = '#ffb22e'; g.beginPath(); g.ellipse(0, -3, e.r * 0.75, e.r * 0.3, 0, 0, 7); g.fill();
      g.fillStyle = '#ffe9a8'; g.beginPath(); g.ellipse(0, -4, e.r * 0.3, e.r * 0.12, 0, 0, 7); g.fill();
      g.restore(); return;
    }
    // wooden stand
    g.fillStyle = '#6b4a2b'; g.fillRect(e.x - 5, e.y, 10, GY - e.y);
    g.fillRect(e.x - 30, GY - 8, 60, 8);
    g.save(); g.translate(e.x, e.y); g.scale(sc, sc);
    const rings = ['#ffffff', '#e63946', '#ffffff', '#e63946', '#ffd34a'];
    rings.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(0, 0, e.r * (1 - i * 0.2), 0, 7); g.fill(); });
    g.strokeStyle = '#6b4a2b'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, e.r, 0, 7); g.stroke();
    g.restore();
    // time left
    const left = clamp(1 - e.t / e.life, 0, 1);
    g.strokeStyle = left < 0.3 ? '#ff6b6b' : 'rgba(255,255,255,0.7)'; g.lineWidth = 4;
    g.beginPath(); g.arc(e.x, e.y, e.r + 10, -Math.PI / 2, -Math.PI / 2 + 6.283 * left); g.stroke();
  }
  function drawBoss(g) {
    const x = boss.x, y = GY - 10, fl = boss.hit > 0, mad = boss.hp < boss.max / 2, br = Math.sin(boss.t * 2) * 6;
    const show = boss.intro > 0 ? clamp(1 - boss.intro / 2.5, 0, 1) : 1;
    g.save(); g.translate(x + (1 - show) * 300, y); g.scale(-1, 1);
    const body = fl ? '#fff' : mad ? '#8a2a4a' : '#5a2f8f';
    // legs + dhoti
    g.fillStyle = '#2b1a2e'; g.fillRect(-50, -90, 34, 90); g.fillRect(16, -90, 34, 90);
    g.fillStyle = '#7a1f2b'; g.beginPath(); g.moveTo(-70, -150); g.lineTo(70, -150); g.lineTo(60, -80); g.lineTo(-60, -80); g.fill();
    g.fillStyle = '#ffd34a'; g.fillRect(-70, -156, 140, 10);
    // body
    g.fillStyle = body; g.beginPath(); g.ellipse(0, -230 + br, 90, 95, 0, 0, 7); g.fill();
    // necklace
    g.fillStyle = '#ffd34a'; for (let k = -4; k <= 4; k++) { g.beginPath(); g.arc(k * 15, -292 + br + Math.abs(k) * -3 + 12, 6, 0, 7); g.fill(); }
    // head + crown
    g.fillStyle = body; g.beginPath(); g.arc(0, -350 + br, 56, 0, 7); g.fill();
    g.fillStyle = '#ffd34a'; g.beginPath(); g.moveTo(-50, -380 + br); for (let k = 0; k <= 4; k++) { g.lineTo(-50 + k * 25, -430 + br + (k % 2) * 22); } g.lineTo(50, -380 + br); g.fill();
    g.fillStyle = '#e63946'; g.beginPath(); g.arc(0, -404 + br, 8, 0, 7); g.fill();
    // horns
    g.fillStyle = '#f4e3c1';
    g.beginPath(); g.moveTo(-44, -374 + br); g.quadraticCurveTo(-96, -400 + br, -86, -456 + br); g.lineTo(-30, -390 + br); g.fill();
    g.beginPath(); g.moveTo(44, -374 + br); g.quadraticCurveTo(96, -400 + br, 86, -456 + br); g.lineTo(30, -390 + br); g.fill();
    // face
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-20, -356 + br, 13, 0, 7); g.arc(22, -356 + br, 13, 0, 7); g.fill();
    g.fillStyle = mad ? '#ff2a2a' : '#c0182a'; g.beginPath(); g.arc(-18, -354 + br, 6, 0, 7); g.arc(24, -354 + br, 6, 0, 7); g.fill();
    g.strokeStyle = '#1c1024'; g.lineWidth = 6; g.beginPath(); g.moveTo(-36, -378 + br); g.lineTo(-6, -368 + br); g.moveTo(36, -378 + br); g.lineTo(6, -368 + br); g.stroke();
    g.fillStyle = '#1c1024'; rrect(g, -26, -326 + br, 52, 16, 8); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-20, -326 + br); g.lineTo(-14, -306 + br); g.lineTo(-8, -326 + br); g.moveTo(20, -326 + br); g.lineTo(14, -306 + br); g.lineTo(8, -326 + br); g.fill();
    // arms
    g.strokeStyle = body; g.lineWidth = 30; g.lineCap = 'round';
    g.beginPath(); g.moveTo(70, -270 + br); g.lineTo(130, -200 + Math.sin(boss.t * 3) * 20); g.stroke();
    g.beginPath(); g.moveTo(-70, -270 + br); g.lineTo(-120, -330 + br); g.stroke();
    g.fillStyle = '#ff7a2f'; g.globalAlpha = 0.6 + 0.4 * Math.sin(boss.t * 9); g.beginPath(); g.arc(-126, -340 + br, 24, 0, 7); g.fill(); g.globalAlpha = 1;
    g.restore();
    // shield bubble
    if (boss.shield && boss.intro <= 0) {
      const pu = 0.5 + 0.5 * Math.sin(t * 4);
      g.strokeStyle = `rgba(196,168,255,${0.5 + 0.3 * pu})`; g.lineWidth = 8; g.beginPath(); g.ellipse(x, GY - 230, 160, 250, 0, 0, 7); g.stroke();
      g.fillStyle = `rgba(160,120,255,${0.12 + 0.06 * pu})`; g.fill();
    } else if (!boss.shield) txt(g, `⚡ ${Math.ceil(boss.open)}s`, x, GY - 500, 30, '#7dff7d');
    // health bar
    const bw = 520, bx = W / 2 - bw / 2;
    g.fillStyle = 'rgba(0,0,0,0.5)'; rrect(g, bx - 6, 96, bw + 12, 30, 12); g.fill();
    g.fillStyle = boss.shield ? '#a78bfa' : '#ff6b6b'; rrect(g, bx, 102, bw * Math.max(0, boss.hp) / boss.max, 18, 9); g.fill();
    txt(g, boss.shield ? 'MAHA-ASURA • 🛡 shield – needs mantra power' : 'MAHA-ASURA • shield broken – shoot now! अभी मारो!', W / 2, 146, 22, '#fff');
  }
  function drawBow(g, a) {
    if (!a.p.lm || !a.p.f || a.bow < 0 || !a.aim) return;
    const { map } = mapper(a), w = map(a.p.lm[a.bow ? 16 : 15]), hd = map(a.p.lm[a.bow ? 15 : 16]);
    const ang = Math.atan2(a.aim.dy, a.aim.dx);
    const r = clamp(HH * 0.28, 70, 110), nx = -Math.sin(ang), ny = Math.cos(ang);
    const tip1 = { x: w.x + nx * r, y: w.y + ny * r }, tip2 = { x: w.x - nx * r, y: w.y - ny * r };
    // bow limbs (a curved golden arc bulging forward)
    g.strokeStyle = '#7a4a1a'; g.lineWidth = 11; g.lineCap = 'round';
    g.beginPath(); g.moveTo(tip1.x, tip1.y); g.quadraticCurveTo(w.x + Math.cos(ang) * r * 0.75, w.y + Math.sin(ang) * r * 0.75, tip2.x, tip2.y); g.stroke();
    g.strokeStyle = a.charge >= 0.85 ? '#fff3b0' : '#ffcf4a'; g.lineWidth = 5; g.stroke();
    // string: pulled to the drawing hand while drawn
    const pull = a.drawn ? hd : { x: w.x - Math.cos(ang) * 6, y: w.y - Math.sin(ang) * 6 };
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(tip1.x, tip1.y); g.lineTo(pull.x, pull.y); g.lineTo(tip2.x, tip2.y); g.stroke();
    if (a.drawn) {
      // nocked arrow + power glow
      const ex = w.x + Math.cos(ang) * 30, ey = w.y + Math.sin(ang) * 30;
      g.strokeStyle = '#e8d3a8'; g.lineWidth = 5; g.beginPath(); g.moveTo(pull.x, pull.y); g.lineTo(ex, ey); g.stroke();
      g.fillStyle = '#d7dbe8'; g.beginPath(); g.moveTo(ex + Math.cos(ang) * 16, ey + Math.sin(ang) * 16); g.lineTo(ex + nx * 8, ey + ny * 8); g.lineTo(ex - nx * 8, ey - ny * 8); g.fill();
      g.strokeStyle = a.charge >= 0.85 ? '#ffe066' : a.p.color; g.lineWidth = 6;
      g.beginPath(); g.arc(hd.x, hd.y, 26, -Math.PI / 2, -Math.PI / 2 + 6.283 * a.charge); g.stroke();
      if (a.charge >= 0.3 && S.hiQ) { // dotted aim line
        g.fillStyle = 'rgba(255,255,255,0.55)';
        for (let k = 1; k < 9; k++) { const d = k * 60; g.beginPath(); g.arc(w.x + Math.cos(ang) * d, w.y + Math.sin(ang) * d, 3, 0, 7); g.fill(); }
      }
    }
  }
  function drawArcher(g, a) {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(a.x, GY, 60, 14, 0, 0, 7); g.fill();
    if (!a.p.lm || !a.p.f || !a.p.present) return;
    const { s, map } = mapper(a);
    drawPoseInBox(g, a.p, a.x, GY, HH, { label: n > 1 });
    // little tilak-style headband
    const hd = map(a.p.lm[0]), r = Math.max(10, a.p.f.T * s * 0.3);
    g.strokeStyle = '#ff9933'; g.lineWidth = 5; g.beginPath(); g.arc(hd.x, hd.y, r * 1.02, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    drawBow(g, a);
  }
  function drawArrows(g) {
    for (const s of arrows) {
      const a = Math.atan2(s.vy, s.vx), c = Math.cos(a), sn = Math.sin(a);
      g.strokeStyle = s.full ? 'rgba(255,224,102,0.45)' : 'rgba(255,255,255,0.25)'; g.lineWidth = 10; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - c * 70, s.y - sn * 70); g.stroke();
      g.strokeStyle = '#e8d3a8'; g.lineWidth = 4; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - c * 48, s.y - sn * 48); g.stroke();
      g.fillStyle = s.full ? '#ffe066' : '#d7dbe8'; g.beginPath(); g.moveTo(s.x + c * 12, s.y + sn * 12); g.lineTo(s.x - sn * 7, s.y + c * 7); g.lineTo(s.x + sn * 7, s.y - c * 7); g.fill();
      g.fillStyle = s.owner.p.color; g.fillRect(s.x - c * 48 - 4, s.y - sn * 48 - 4, 8, 8);
    }
  }
  function drawAstra(g) {
    const k = astra.k, A = astra.A, e = astra.t, fade = clamp(e < 0.3 ? e / 0.3 : (2.6 - e) / 0.6, 0, 1);
    g.save(); g.globalAlpha = fade;
    if (k === 'surya' || k === 'dharma') {
      const gr = g.createRadialGradient(CX, 60, 10, CX, 60, 900); gr.addColorStop(0, 'rgba(255,243,176,0.9)'); gr.addColorStop(0.4, 'rgba(255,200,80,0.35)'); gr.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = A.c; g.lineWidth = 6;
      for (let i = 0; i < 16; i++) { const an = i / 16 * 6.283 + e * 0.6; g.beginPath(); g.moveTo(CX + Math.cos(an) * 90, 60 + Math.sin(an) * 90); g.lineTo(CX + Math.cos(an) * 150, 60 + Math.sin(an) * 150); g.stroke(); }
      g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(CX, 60, 70, 0, 7); g.fill();
    } else if (k === 'varuna') {
      const r = e * 520;
      g.fillStyle = 'rgba(62,200,255,0.45)';
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(CX + s * (r - 120), GY); g.quadraticCurveTo(CX + s * r, GY - 260, CX + s * (r + 60), GY); g.fill(); }
    } else if (k === 'vayu') {
      g.strokeStyle = 'rgba(191,255,234,0.7)'; g.lineWidth = 5;
      for (let i = 0; i < 8; i++) { const x = (i * 170 + e * 400) % (W + 200) - 100; g.beginPath(); for (let k2 = 0; k2 < 30; k2++) { const yy = GY - k2 * 12, rr = 10 + k2 * 2.2; g.lineTo(x + Math.cos(e * 10 + k2) * rr, yy); } g.stroke(); }
    } else if (k === 'kavach') {
      g.strokeStyle = A.c; g.lineWidth = 10; g.beginPath(); g.ellipse(CX, GY, 260 + e * 120, 260 + e * 60, 0, Math.PI, 0); g.stroke();
      g.fillStyle = 'rgba(255,233,168,0.18)'; g.fill();
    }
    g.restore();
    // projectiles to every asura
    for (const h of astra.hits) {
      const tg = h.boss ? (boss ? { x: boss.x, y: GY - 230 } : null) : { x: h.e.x, y: h.e.y - h.e.h / 2 };
      if (!tg) continue;
      const p = clamp((e - (h.at - 0.6)) / 0.6, 0, 1); if (p <= 0 || h.done && e > h.at + 0.25) continue;
      const src = k === 'chakra' || k === 'dharma' ? { x: CX, y: GY - HH } : { x: tg.x, y: -40 };
      const x = lerp(src.x, tg.x, p), y = lerp(src.y, tg.y, p);
      if (k === 'trishul') { g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.beginPath(); let yy = 0, xx = tg.x; g.moveTo(xx, 0); while (yy < y) { yy += 40; xx = tg.x + rand(-18, 18); g.lineTo(xx, Math.min(yy, y)); } g.stroke(); txt(g, '🔱', x, y, 50, A.c); }
      else if (k === 'chakra') { g.save(); g.translate(x, y); g.rotate(e * 20); g.strokeStyle = A.c; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.stroke(); for (let j = 0; j < 8; j++) { g.rotate(0.785); g.beginPath(); g.moveTo(22, 0); g.lineTo(32, 0); g.stroke(); } g.restore(); }
      else if (k === 'agni') { g.fillStyle = '#ff7a2f'; g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); g.fillStyle = '#ffd34a'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,122,47,0.5)'; g.lineWidth = 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 80); g.stroke(); }
      else if (k === 'varuna' || k === 'vayu' || k === 'kavach' || k === 'surya') { g.fillStyle = A.c; g.globalAlpha = 0.8; g.beginPath(); g.arc(tg.x, tg.y, 30 + p * 30, 0, 7); g.fill(); g.globalAlpha = 1; }
      else { const a2 = Math.atan2(tg.y - src.y, tg.x - src.x); g.strokeStyle = A.c; g.lineWidth = 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(a2) * 60, y - Math.sin(a2) * 60); g.stroke(); }
    }
    if (e < 2.2) { txt(g, `${A.name} • ${A.hi}`, CX, 260, 54, A.c); }
  }
  function drawMantra(g) {
    const m = mc.m, A = ASTRA[m.astra];
    g.fillStyle = 'rgba(10,5,30,0.62)'; g.fillRect(0, 0, W, H);
    // scroll
    const sx = 150, sy = 40, sw = W - 300, sh = 300;
    g.fillStyle = '#f6e7c1'; rrect(g, sx, sy, sw, sh, 24); g.fill();
    g.fillStyle = '#c99a5b'; rrect(g, sx - 16, sy - 8, 32, sh + 16, 14); g.fill(); rrect(g, sx + sw - 16, sy - 8, 32, sh + 16, 14); g.fill();
    g.strokeStyle = '#b8862e'; g.lineWidth = 3; rrect(g, sx + 26, sy + 14, sw - 52, sh - 28, 16); g.stroke();
    ptxt(g, `🕉️ MANTRA SHAKTI • मंत्र शक्ति  →  ${A.name} (${A.hi})`, CX, sy + 40, 22, '#7a3a12', 'center', '800');
    const big = m.dev.length > 22 ? 36 : 54;
    ptxt(g, m.dev, CX, sy + 110, big, '#5a1a0a', 'center', '800');
    ptxt(g, m.rom, CX, sy + 168, 26, '#7a3a12', 'center', '700');
    ptxt(g, `${m.meanHi} • ${m.mean}`, CX, sy + 210, 20, '#5a4a3a', 'center', '600');
    // pose card
    const P = POSES[m.pose];
    g.fillStyle = 'rgba(0,0,0,0.45)'; rrect(g, 40, 360, 250, 300, 20); g.fill();
    drawTemplate(g, m.pose, 165, 380, 230, mc.poseOk ? '#7dff7d' : '#ffffff', 9);
    txt(g, `${P.name} • ${P.hi}`, 165, 640, 22, mc.poseOk ? '#7dff7d' : '#fff');
    // status row
    const vmode = voice ? voice.mode : 'none';
    if (mc.ph === 'show') {
      txt(g, '🔊 Suno… phir pose karke bolo • सुनो, फिर पोज़ करके बोलो', CX, sy + sh - 34, 24, '#7a3a12');
    } else if (mc.ph === 'fail') {
      txt(g, 'Koi baat nahi! Phir koshish karenge • फिर कोशिश करेंगे 🙏', CX, 420, 38, '#ffe066');
    } else {
      const left = Math.max(0, mc.limit - mc.t);
      const pill = (x, label, ok, sub) => {
        g.fillStyle = ok ? 'rgba(60,180,90,0.9)' : 'rgba(0,0,0,0.55)'; rrect(g, x - 210, 380, 420, 92, 22); g.fill();
        txt(g, (ok ? '✅ ' : '') + label, x, 410, 28, '#fff'); ptxt(g, sub, x, 450, 18, '#e6e6ff', 'center', '600');
      };
      pill(520, 'Pose • पोज़', mc.poseOk, mc.poseOk ? 'Hold it! रुको' : `Do: ${P.name} (${P.hi})`);
      const vOk = vmode === 'none' ? mc.poseT > 3 : voice.ok;
      const vsub = vmode === 'speech' ? (voice.heard ? `सुना: “${voice.heard.slice(0, 34)}”` : (voice.where === 'phone' ? '🎤 Phone sun raha hai… zor se bolo' : '🎤 Sun rahe hain… zor se bolo'))
        : vmode === 'loud' ? '🎤 Zor se bolo (mic level)' : 'No mic – pose 3 s hold karo';
      pill(960, vmode === 'none' ? 'Hold • रुको' : 'Mantra • मंत्र', vOk, vsub);
      // voice meter
      const sc = vmode === 'none' ? clamp(mc.poseT / 3, 0, 1) : clamp(voice.score / (vmode === 'speech' ? voice.bar : 1), 0, 1);
      g.fillStyle = 'rgba(255,255,255,0.2)'; rrect(g, 770, 484, 380, 14, 7); g.fill();
      g.fillStyle = vOk ? '#7dff7d' : '#ffd34a'; rrect(g, 770, 484, 380 * sc, 14, 7); g.fill();
      if (voice && voice.level > 0.05) { g.fillStyle = '#9fe8ff'; rrect(g, 770, 504, 380 * voice.level, 6, 3); g.fill(); }
      // timer ring
      g.strokeStyle = left < 5 ? '#ff6b6b' : '#ffd34a'; g.lineWidth = 8; g.beginPath(); g.arc(W - 70, 420, 34, -Math.PI / 2, -Math.PI / 2 + 6.283 * left / mc.limit); g.stroke();
      txt(g, `${Math.ceil(left)}`, W - 70, 420, 28, '#fff');
      if (mc.low) ptxt(g, 'Easy mode: bas zor se bolo • बस ज़ोर से बोलो', 960, 530, 18, '#ffe066', 'center', '700');
    }
  }
  function drawHud(g) {
    archers.forEach((a, i) => {
      const x = i === 0 ? 140 : W - 30, al = i === 0 ? 'left' : 'right';
      txt(g, `${a.p.name.slice(0, 12)}  ${Math.floor(a.score)}`, x, 40, 36, a.p.color, al);
    });
    if (boss) ptxt(g, `🪔 ${diyas}/5 diyas • दीये`, W / 2, 74, 22, '#ffe9a8', 'center', '800');
    else if (wave < ROUNDS.length) {
      ptxt(g, `Round ${wave + 1}/3 → then the Maha-Asura`, W / 2, 34, 22, '#ffe9a8', 'center', '800');
      ptxt(g, `🎯 ${hits} hits`, W / 2, 64, 20, '#fff', 'center', '700');
    }
  }
  function drawHint(g) {
    if (hintT > 10 || mc || boss) return;
    g.fillStyle = 'rgba(0,0,0,0.55)'; rrect(g, W / 2 - 420, 110, 840, 150, 20); g.fill();
    const ph = (t % 2) < 1.2 ? 'bowDraw' : 'bowLoose';
    drawTemplate(g, ph, W / 2 - 330, 118, 130, '#ffe066', 7);
    ptxt(g, 'One arm straight = BOW • एक हाथ सीधा = धनुष', W / 2 - 230, 145, 24, '#fff', 'left', '800');
    ptxt(g, 'Other hand to your chin = PULL • दूसरा हाथ ठोड़ी तक खींचो', W / 2 - 230, 185, 22, '#ffe9a8', 'left', '700');
    ptxt(g, 'Move it away = SHOOT! • छोड़ो = तीर!', W / 2 - 230, 225, 22, '#7dff7d', 'left', '700');
  }
  G.draw = (g) => {
    g.save();
    if (shake > 0) g.translate(rand(-8, 8) * shake, rand(-8, 8) * shake);
    drawWorld(g);
    for (const e of foes) drawTarget(g, e);
    if (boss && !(win > 1)) drawBoss(g);
    for (const b of fire) {
      g.fillStyle = 'rgba(255,122,47,0.35)'; g.beginPath(); g.arc(b.x, b.y, b.r * 1.7, 0, 7); g.fill();
      g.fillStyle = '#ff7a2f'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill();
      g.fillStyle = '#ffd34a'; g.beginPath(); g.arc(b.x, b.y, b.r * 0.5, 0, 7); g.fill();
    }
    for (const a of archers) drawArcher(g, a);
    drawDiyas(g);
    drawArrows(g);
    for (const l of lights) { g.globalAlpha = clamp(l.life * 1.5, 0, 1); g.fillStyle = l.c; g.beginPath(); g.arc(l.x, l.y, 4, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (astra) drawAstra(g);
    g.restore();
    drawHud(g);
    drawHint(g);
    if (banner && !mc) { txt(g, banner.s, CX, 300, 52, '#ffe9a8'); if (banner.sub) txt(g, banner.sub, CX, 360, 28, '#fff'); }
    if (mc) { drawMantra(g); for (const a of archers) if (a.p.present) drawPoseInBox(g, a.p, n === 1 ? W - 220 : (a.i ? W - 140 : W - 300), H - 20, 180, { alpha: 0.95 }); }
    if (endT) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, H / 2 - 70, W, 140); txt(g, 'The diyas went out • दीये बुझ गए', CX, H / 2, 48, '#ffe066'); }
    if (win) txt(g, '🏹 VICTORY! विजय! 🪔', CX, 260, 70, '#fff3b0');
  };
  return G;
}
