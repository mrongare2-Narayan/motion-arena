// Cricket Live Studio – scoring engine.
// Pure JavaScript, no DOM / browser APIs, so it runs in the browser, in Node tests and later inside a
// Capacitor / native shell unchanged.
//
// Event-sourced: the match is { config, log }. `log` is an append-only list of events
// (start_innings, ball, new_batter, new_bowler, swap_strike, retire, end_innings, undo).
// The match state is ALWAYS rebuilt by replaying the log, so "undo" restores the exact previous
// state and every correction stays visible in the log for auditing (undo is itself an event).

export const WICKET_KINDS = {
  bowled:      { label: 'Bowled',       bowlerCredit: true,  on: ['legal'] },
  caught:      { label: 'Caught',       bowlerCredit: true,  on: ['legal'] },
  lbw:         { label: 'LBW',          bowlerCredit: true,  on: ['legal'] },
  stumped:     { label: 'Stumped',      bowlerCredit: true,  on: ['legal', 'wd'] },
  hit_wicket:  { label: 'Hit wicket',   bowlerCredit: true,  on: ['legal', 'wd'] },
  run_out:     { label: 'Run out',      bowlerCredit: false, on: ['legal', 'wd', 'nb', 'b', 'lb'], runsAllowed: true, chooseBatter: true },
  obstructing: { label: 'Obstructing the field', bowlerCredit: false, on: ['legal', 'wd', 'nb', 'b', 'lb'], runsAllowed: true, chooseBatter: true },
};
// On a free hit only these dismissals count.
const FREE_HIT_KINDS = ['run_out', 'obstructing'];

export const DEFAULT_RULES = {
  wideRuns: 1,          // penalty for a wide
  noBallRuns: 1,        // penalty for a no-ball
  freeHit: true,        // a no-ball gives a free hit on the next delivery
  ballsPerOver: 6,
  maxOversPerBowler: 0, // 0 = no limit
};

const other = (t) => (t === 'A' ? 'B' : 'A');
const clone = (o) => JSON.parse(JSON.stringify(o));
export const oversText = (balls, bpo = 6) => `${Math.floor(balls / bpo)}.${balls % bpo}`;
const r2 = (n) => (Number.isFinite(n) ? Math.round(n * 100) / 100 : 0);

// ---------------------------------------------------------------- config
export function normalizeConfig(cfg) {
  const c = clone(cfg || {});
  if (!c.teams || !c.teams.A || !c.teams.B) throw new Error('Both teams are required');
  for (const k of ['A', 'B']) {
    const t = c.teams[k];
    t.name = String(t.name || ('Team ' + k)).trim();
    t.short = String(t.short || t.name.slice(0, 3)).toUpperCase().slice(0, 4);
    t.players = (t.players || []).map((p) => String(p).trim()).filter(Boolean);
    if (new Set(t.players).size !== t.players.length) throw new Error(`${t.name}: player names must be unique`);
  }
  c.overs = Math.max(1, Math.min(50, Math.floor(+c.overs || 0)));
  if (!+cfg.overs) throw new Error('Overs must be at least 1');
  c.playersPerSide = Math.floor(+c.playersPerSide || Math.min(c.teams.A.players.length, c.teams.B.players.length) || 11);
  if (c.playersPerSide < 2) throw new Error('At least 2 players per side');
  for (const k of ['A', 'B']) {
    if (c.teams[k].players.length < c.playersPerSide) throw new Error(`${c.teams[k].name} needs ${c.playersPerSide} players`);
    c.teams[k].players = c.teams[k].players.slice(0, c.playersPerSide); // playing XI
  }
  c.toss = c.toss || { winner: 'A', decision: 'bat' };
  if (!['A', 'B'].includes(c.toss.winner) || !['bat', 'bowl'].includes(c.toss.decision)) throw new Error('Invalid toss');
  c.battingFirst = c.toss.decision === 'bat' ? c.toss.winner : other(c.toss.winner);
  c.rules = { ...DEFAULT_RULES, ...(c.rules || {}) };
  return c;
}

// ---------------------------------------------------------------- state
function newInnings(cfg, batting, target) {
  const bowling = other(batting);
  return {
    batting, bowling, target: target || null,
    runs: 0, wickets: 0, legalBalls: 0,
    extras: { wd: 0, nb: 0, b: 0, lb: 0 },
    batters: {}, battingOrder: [], bowlers: {}, bowlingOrder: [],
    striker: null, nonStriker: null, bowler: null, lastOverBowler: null,
    over: { bowler: null, runs: 0, legal: 0, changed: false },
    fow: [], deliveries: [], complete: false, endReason: null,
  };
}
const batterRec = (order) => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: false, retiredHurt: false, howOut: 'not out', order });
const bowlerRec = () => ({ balls: 0, runs: 0, wickets: 0, maidens: 0, wides: 0, noBalls: 0 });

export function initialState(cfg) {
  return { config: cfg, innings: [], current: -1, status: 'not_started', needBatter: false, needBowler: false, freeHit: false, result: null, commentary: [], lastEventId: 0 };
}

// ---------------------------------------------------------------- reducer
function addBatter(inn, name) {
  if (!inn.batters[name]) { inn.batters[name] = batterRec(inn.battingOrder.length + 1); inn.battingOrder.push(name); }
  else inn.batters[name].retiredHurt = false;
}
function addBowler(inn, name) {
  if (!inn.bowlers[name]) { inn.bowlers[name] = bowlerRec(); inn.bowlingOrder.push(name); }
}
function playersOf(s, team) { return s.config.teams[team].players; }
function assertPlayer(s, team, name, role) {
  if (!playersOf(s, team).includes(name)) throw new Error(`${name || '(none)'} is not in the ${s.config.teams[team].name} XI (${role})`);
}
function availableBatters(s) {
  const inn = s.innings[s.current];
  return playersOf(s, inn.batting).filter((p) => p !== inn.striker && p !== inn.nonStriker && (!inn.batters[p] || inn.batters[p].retiredHurt));
}

function finishInnings(s, reason) {
  const inn = s.innings[s.current];
  inn.complete = true; inn.endReason = reason;
  inn.striker = inn.nonStriker = inn.bowler = null;
  s.needBatter = s.needBowler = false; s.freeHit = false;
  const T = (k) => s.config.teams[k].name;
  if (s.current === 0) {
    s.status = 'innings_break';
    s.commentary.push(`End of innings: ${T(inn.batting)} ${inn.runs}/${inn.wickets} (${oversText(inn.legalBalls)} ov). Target ${inn.runs + 1}.`);
  } else {
    s.status = 'completed';
    s.result = computeResult(s);
    s.commentary.push(s.result.text);
  }
}

export function computeResult(s) {
  const [i1, i2] = s.innings;
  if (!i1 || !i2) return null;
  const T = (k) => s.config.teams[k].name;
  if (i2.runs > i1.runs) {
    const w = s.config.playersPerSide - 1 - i2.wickets;
    const left = s.config.overs * s.config.rules.ballsPerOver - i2.legalBalls;
    return { winner: i2.batting, margin: w, by: 'wickets', text: `${T(i2.batting)} won by ${w} wicket${w === 1 ? '' : 's'}` + (left > 0 ? ` (${left} ball${left === 1 ? '' : 's'} left)` : '') };
  }
  if (i1.runs > i2.runs) {
    const d = i1.runs - i2.runs;
    return { winner: i1.batting, margin: d, by: 'runs', text: `${T(i1.batting)} won by ${d} run${d === 1 ? '' : 's'}` };
  }
  return { winner: null, margin: 0, by: 'tie', text: 'Match tied' };
}

function checkInningsEnd(s) {
  const inn = s.innings[s.current];
  const c = s.config;
  if (inn.target && inn.runs >= inn.target) return finishInnings(s, 'target'), true;
  if (inn.wickets >= c.playersPerSide - 1) return finishInnings(s, 'all_out'), true;
  if (inn.legalBalls >= c.overs * c.rules.ballsPerOver) return finishInnings(s, 'overs'), true;
  return false;
}

function deliveryLabel(ev, total) {
  const r = ev.runs || 0;
  let l;
  if (ev.extra === 'wd') l = total > 1 ? `${total}wd` : 'wd';
  else if (ev.extra === 'nb') l = ev.nbBye ? `nb+${r}${ev.nbBye}` : (r ? `nb+${r}` : 'nb');
  else if (ev.extra === 'b' || ev.extra === 'lb') l = `${r}${ev.extra}`;
  else l = r === 0 ? '•' : String(r);
  if (ev.wicket) l = (l === '•' ? '' : l + '+') + 'W';
  return l;
}

function commentaryFor(s, inn, ev, ballNo, striker, bowler, total, outName) {
  const r = ev.runs || 0;
  let t;
  if (ev.extra === 'wd') t = total > 1 ? `wide, ${total} runs` : 'wide';
  else if (ev.extra === 'nb') t = 'no-ball' + (r ? (ev.nbBye ? `, ${r} ${ev.nbBye === 'b' ? 'bye' : 'leg-bye'}${r > 1 ? 's' : ''}` : (r === 4 ? ', FOUR off it!' : r === 6 ? ', SIX off it!' : `, ${r} run${r > 1 ? 's' : ''}`)) : '');
  else if (ev.extra === 'b') t = `${r} bye${r === 1 ? '' : 's'}`;
  else if (ev.extra === 'lb') t = `${r} leg-bye${r === 1 ? '' : 's'}`;
  else t = r === 0 ? 'no run' : r === 4 ? 'FOUR!' : r === 6 ? 'SIX!' : `${r} run${r > 1 ? 's' : ''}`;
  if (ev.wicket) t += `. OUT! ${outName} ${WICKET_KINDS[ev.wicket.kind].label.toLowerCase()}` + (ev.wicket.fielder ? ` (${ev.wicket.fielder})` : '');
  return `${ballNo} ${bowler} to ${striker}, ${t}`;
}

function applyBall(s, ev) {
  const inn = s.innings[s.current];
  const R = s.config.rules;
  if (s.status !== 'in_progress') throw new Error('Innings is not in progress');
  if (s.needBatter) throw new Error('Select the new batter first');
  if (s.needBowler || !inn.bowler) throw new Error('Select the bowler first');
  const runs = Math.floor(+ev.runs || 0);
  if (runs < 0 || runs > 7) throw new Error('Runs must be 0–7');
  const extra = ev.extra || null;
  if (![null, 'wd', 'nb', 'b', 'lb'].includes(extra)) throw new Error('Unknown extra ' + extra);
  if (ev.nbBye && !(extra === 'nb' && ['b', 'lb'].includes(ev.nbBye))) throw new Error('nbBye only on a no-ball');
  if ((extra === 'b' || extra === 'lb') && runs < 1) throw new Error('Byes/leg-byes need at least 1 run');

  // ---- wicket validation
  const W = ev.wicket;
  if (W) {
    const k = WICKET_KINDS[W.kind];
    if (!k) throw new Error('Unknown wicket type ' + W.kind);
    const kindOf = extra || 'legal';
    if (!k.on.includes(kindOf)) throw new Error(`${k.label} is not possible on a ${({ wd: 'wide', nb: 'no-ball', b: 'bye', lb: 'leg-bye' })[kindOf] || 'legal ball'}`);
    if (s.freeHit && !FREE_HIT_KINDS.includes(W.kind)) throw new Error(`Free hit: ${k.label} is not out`);
    if (!k.runsAllowed && runs > 0 && kindOf === 'legal') throw new Error(`${k.label}: no runs can be scored on that ball`);
    if (W.batter && !['striker', 'nonStriker'].includes(W.batter)) throw new Error('wicket.batter must be striker or nonStriker');
    if (!k.chooseBatter && W.batter === 'nonStriker') throw new Error(`${k.label} can only dismiss the striker`);
  }

  const striker = inn.striker, bowlerName = inn.bowler;
  const bat = inn.batters[striker], bow = inn.bowlers[bowlerName];
  const legal = extra !== 'wd' && extra !== 'nb';
  let total = 0, toBowler = 0;

  if (extra === null) { total = runs; toBowler = runs; bat.runs += runs; bat.balls++; }
  else if (extra === 'wd') { total = R.wideRuns + runs; toBowler = total; inn.extras.wd += total; bow.wides++; }
  else if (extra === 'nb') {
    total = R.noBallRuns + runs; inn.extras.nb += R.noBallRuns; bow.noBalls++; bat.balls++;
    if (ev.nbBye) { inn.extras[ev.nbBye] += runs; toBowler = R.noBallRuns; }
    else { bat.runs += runs; toBowler = R.noBallRuns + runs; }
  } else { total = runs; inn.extras[extra] += runs; bat.balls++; }

  const offBat = extra === null || (extra === 'nb' && !ev.nbBye);
  if (offBat && ev.boundary !== false) { if (runs === 4) bat.fours++; if (runs === 6) bat.sixes++; }

  inn.runs += total; bow.runs += toBowler; inn.over.runs += toBowler;
  const ballInOverBefore = inn.legalBalls % R.ballsPerOver;
  const overNo = Math.floor(inn.legalBalls / R.ballsPerOver);
  if (legal) { inn.legalBalls++; bow.balls++; inn.over.legal++; }
  const ballNo = `${overNo}.${legal ? ballInOverBefore + 1 : ballInOverBefore}`;

  // ---- strike rotates on odd runs physically run (penalty runs don't count)
  if (runs % 2 === 1) [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];

  // ---- wicket
  let outName = null;
  if (W) {
    const k = WICKET_KINDS[W.kind];
    // Identify the dismissed batter by who they were at the moment of delivery (striker / non-striker),
    // then remove them from whichever end they are now at after the runs they completed.
    const origNon = runs % 2 === 1 ? inn.striker : inn.nonStriker; // non-striker at delivery
    outName = W.batter === 'nonStriker' ? origNon : striker;
    if (W.batterName) { // an explicit name always wins (UI sends it for run-outs)
      if (W.batterName !== striker && W.batterName !== origNon) throw new Error(`${W.batterName} is not batting`);
      outName = W.batterName;
    }
    const ob = inn.batters[outName];
    ob.out = true;
    ob.howOut = howOutText(W, bowlerName);
    inn.wickets++;
    if (k.bowlerCredit) bow.wickets++;
    inn.fow.push({ wicket: inn.wickets, runs: inn.runs, batter: outName, over: oversText(inn.legalBalls, R.ballsPerOver) });
    if (inn.striker === outName) inn.striker = null; else inn.nonStriker = null;
  }

  // ---- free hit flag for the next delivery (a free hit stays on if the free-hit ball is a wide/no-ball)
  s.freeHit = R.freeHit && (extra === 'nb' || (s.freeHit && extra === 'wd'));

  const label = deliveryLabel({ ...ev, runs }, total);
  const text = commentaryFor(s, inn, { ...ev, runs }, ballNo, striker, bowlerName, total, outName);
  inn.deliveries.push({ id: ev.id, ball: ballNo, over: overNo, legal, label, total, wicket: !!W, bowler: bowlerName, striker, text });
  s.commentary.push(text);

  if (checkInningsEnd(s)) return;
  if (W) s.needBatter = true;

  // ---- end of over
  if (legal && inn.legalBalls % R.ballsPerOver === 0) {
    if (inn.over.runs === 0 && !inn.over.changed && inn.over.legal === R.ballsPerOver) bow.maidens++;
    [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
    inn.lastOverBowler = bowlerName; inn.bowler = null; s.needBowler = true;
    inn.over = { bowler: null, runs: 0, legal: 0, changed: false };
    s.commentary.push(`End of over ${inn.legalBalls / R.ballsPerOver}: ${s.config.teams[inn.batting].short} ${inn.runs}/${inn.wickets}`);
  }
}

function howOutText(W, bowler) {
  const f = W.fielder ? W.fielder : '';
  switch (W.kind) {
    case 'bowled': return `b ${bowler}`;
    case 'caught': return f && f === bowler ? `c & b ${bowler}` : `c ${f || '?'} b ${bowler}`;
    case 'lbw': return `lbw b ${bowler}`;
    case 'stumped': return `st ${f || '?'} b ${bowler}`;
    case 'hit_wicket': return `hit wicket b ${bowler}`;
    case 'run_out': return `run out${f ? ` (${f})` : ''}`;
    case 'obstructing': return 'obstructing the field';
    default: return 'out';
  }
}

function applyEvent(s, ev) {
  const inn = s.innings[s.current];
  switch (ev.type) {
    case 'start_innings': {
      if (!(s.status === 'not_started' || s.status === 'innings_break')) throw new Error('Cannot start an innings now');
      if (s.innings.length >= 2) throw new Error('Both innings already played');
      const batting = s.innings.length === 0 ? s.config.battingFirst : s.innings[0].bowling;
      const target = s.innings.length === 1 ? s.innings[0].runs + 1 : null;
      const ni = newInnings(s.config, batting, target);
      s.innings.push(ni); s.current = s.innings.length - 1;
      assertPlayer(s, batting, ev.striker, 'striker'); assertPlayer(s, batting, ev.nonStriker, 'non-striker');
      if (ev.striker === ev.nonStriker) throw new Error('Striker and non-striker must be different');
      assertPlayer(s, ni.bowling, ev.bowler, 'bowler');
      addBatter(ni, ev.striker); addBatter(ni, ev.nonStriker); addBowler(ni, ev.bowler);
      ni.striker = ev.striker; ni.nonStriker = ev.nonStriker; ni.bowler = ev.bowler; ni.over.bowler = ev.bowler;
      s.status = 'in_progress'; s.needBatter = s.needBowler = false; s.freeHit = false;
      s.commentary.push(`${s.config.teams[batting].name} innings begins: ${ev.striker} & ${ev.nonStriker}, ${ev.bowler} to bowl.` + (target ? ` Target ${target}.` : ''));
      return;
    }
    case 'ball': return applyBall(s, ev);
    case 'new_batter': {
      if (!s.needBatter) throw new Error('No batter is needed now');
      if (!availableBatters(s).includes(ev.name)) throw new Error(`${ev.name} cannot bat now`);
      addBatter(inn, ev.name);
      if (!inn.striker) inn.striker = ev.name; else inn.nonStriker = ev.name;
      s.needBatter = false;
      s.commentary.push(`${ev.name} comes to the crease.`);
      return;
    }
    case 'new_bowler': {
      if (s.status !== 'in_progress') throw new Error('Innings is not in progress');
      assertPlayer(s, inn.bowling, ev.name, 'bowler');
      if (ev.name === inn.lastOverBowler) throw new Error(`${ev.name} bowled the previous over`);
      if (ev.name === inn.bowler) throw new Error(`${ev.name} is already bowling`);
      const max = s.config.rules.maxOversPerBowler;
      if (max && inn.bowlers[ev.name] && inn.bowlers[ev.name].balls >= max * s.config.rules.ballsPerOver) throw new Error(`${ev.name} has bowled the maximum ${max} overs`);
      const midOver = !s.needBowler;
      addBowler(inn, ev.name); inn.bowler = ev.name; s.needBowler = false;
      if (midOver) inn.over.changed = true; else inn.over.bowler = ev.name;
      s.commentary.push(midOver ? `Change of bowler mid-over: ${ev.name}.` : `${ev.name} to bowl.`);
      return;
    }
    case 'swap_strike': {
      if (s.status !== 'in_progress') throw new Error('Innings is not in progress');
      [inn.striker, inn.nonStriker] = [inn.nonStriker, inn.striker];
      return;
    }
    case 'retire': {
      if (s.status !== 'in_progress' || s.needBatter) throw new Error('Cannot retire now');
      const name = ev.batter === 'nonStriker' ? inn.nonStriker : inn.striker;
      const b = inn.batters[name];
      if (ev.out) { b.out = true; b.howOut = 'retired out'; inn.wickets++; inn.fow.push({ wicket: inn.wickets, runs: inn.runs, batter: name, over: oversText(inn.legalBalls) }); }
      else { b.retiredHurt = true; b.howOut = 'retired hurt'; }
      if (inn.striker === name) inn.striker = null; else inn.nonStriker = null;
      s.commentary.push(`${name} retired ${ev.out ? 'out' : 'hurt'}.`);
      if (checkInningsEnd(s)) return;
      if (availableBatters(s).length === 0) return finishInnings(s, 'all_out');
      s.needBatter = true;
      return;
    }
    case 'end_innings': {
      if (s.status !== 'in_progress') throw new Error('Innings is not in progress');
      return finishInnings(s, ev.reason || 'declared');
    }
    default: throw new Error('Unknown event ' + ev.type);
  }
}

// undo events remove the latest still-effective event (a stack), keeping the audit trail.
export function effectiveEvents(log) {
  const out = [];
  for (const ev of log) { if (ev.type === 'undo') out.pop(); else out.push(ev); }
  return out;
}

export function replay(config, log) {
  const s = initialState(config);
  for (const ev of effectiveEvents(log)) { applyEvent(s, ev); s.lastEventId = ev.id || s.lastEventId; }
  // a wicket that leaves no one to bat ends the innings
  if (s.status === 'in_progress' && s.needBatter && availableBatters(s).length === 0) finishInnings(s, 'all_out');
  return s;
}

// ---------------------------------------------------------------- facade
export class ScoringEngine {
  constructor(config, log = []) {
    this.config = config.rules && config.battingFirst ? config : normalizeConfig(config);
    this.log = log.slice();
    this.state = replay(this.config, this.log);
  }
  get nextId() { return this.log.reduce((m, e) => Math.max(m, e.id || 0), 0) + 1; }
  record(ev, ts = Date.now()) {
    const e = { ...ev, id: this.nextId, ts };
    const st = replay(this.config, [...this.log, e]); // throws on an illegal event – nothing is recorded
    this.log.push(e); this.state = st;
    return e;
  }
  canUndo() { return effectiveEvents(this.log).length > 0; }
  undo(ts = Date.now()) {
    if (!this.canUndo()) throw new Error('Nothing to undo');
    const eff = effectiveEvents(this.log);
    const e = { type: 'undo', id: this.nextId, ts, target: eff[eff.length - 1].id };
    this.log.push(e); this.state = replay(this.config, this.log);
    return e;
  }
  availableBatters() { return this.state.status === 'in_progress' ? availableBatters(this.state) : []; }
  availableBowlers() {
    const s = this.state, inn = s.innings[s.current];
    if (!inn || s.status !== 'in_progress') return [];
    const max = s.config.rules.maxOversPerBowler, bpo = s.config.rules.ballsPerOver;
    return playersOf(s, inn.bowling).filter((p) => p !== inn.lastOverBowler && p !== inn.bowler && !(max && inn.bowlers[p] && inn.bowlers[p].balls >= max * bpo));
  }
  summary() { return summarize(this.state); }
}

// ---------------------------------------------------------------- derived numbers for the UI
export function summarize(s) {
  const c = s.config, bpo = c.rules.ballsPerOver;
  const inn = s.innings[s.current] || null;
  const innings = s.innings.map((i) => {
    const extrasTotal = i.extras.wd + i.extras.nb + i.extras.b + i.extras.lb;
    return {
      team: c.teams[i.batting].name, short: c.teams[i.batting].short, batting: i.batting, bowling: i.bowling,
      runs: i.runs, wickets: i.wickets, overs: oversText(i.legalBalls, bpo), legalBalls: i.legalBalls,
      crr: i.legalBalls ? r2(i.runs / (i.legalBalls / bpo)) : 0,
      extras: { ...i.extras, total: extrasTotal },
      target: i.target,
      batters: i.battingOrder.map((n) => { const b = i.batters[n]; return { name: n, ...b, sr: b.balls ? r2((b.runs / b.balls) * 100) : 0, onStrike: n === i.striker, atCrease: n === i.striker || n === i.nonStriker }; }),
      bowlers: i.bowlingOrder.map((n) => { const b = i.bowlers[n]; return { name: n, ...b, overs: oversText(b.balls, bpo), econ: b.balls ? r2(b.runs / (b.balls / bpo)) : 0, current: n === i.bowler }; }),
      fow: i.fow, complete: i.complete, endReason: i.endReason,
      yetToBat: c.teams[i.batting].players.filter((p) => !i.batters[p]),
    };
  });
  let live = null;
  if (inn) {
    const ballsLeft = c.overs * bpo - inn.legalBalls;
    const need = inn.target ? Math.max(0, inn.target - inn.runs) : null;
    live = {
      striker: inn.striker, nonStriker: inn.nonStriker, bowler: inn.bowler,
      lastSix: inn.deliveries.slice(-6).map((d) => d.label),
      thisOver: inn.deliveries.filter((d) => d.over === Math.floor(inn.legalBalls / bpo)).map((d) => d.label),
      ballsLeft, need,
      rrr: need !== null && ballsLeft > 0 ? r2(need / (ballsLeft / bpo)) : null,
    };
  }
  return {
    status: s.status, needBatter: s.needBatter, needBowler: s.needBowler, freeHit: s.freeHit,
    teams: { A: c.teams.A.name, B: c.teams.B.name }, overs: c.overs, current: s.current,
    innings, live, result: s.result, commentary: s.commentary.slice(-30).reverse(),
  };
}
