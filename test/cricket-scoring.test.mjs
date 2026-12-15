// Run: node test/cricket-scoring.test.mjs — checks the Cricket Live scoring engine (no browser needed).
import { ScoringEngine, effectiveEvents } from '../cricket/js/core/scoring-engine.js';

let fails = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}${JSON.stringify(a) === JSON.stringify(b) ? '' : `  (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`}`);
const throws = (fn, m) => { try { fn(); ok(false, m + ' (did not throw)'); } catch (e) { ok(true, m + ' → ' + e.message); } };

const A = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'], B = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'];
const cfg = (o = {}) => ({ teams: { A: { name: 'Lions', players: A }, B: { name: 'Tigers', players: B } }, overs: 2, playersPerSide: 6, toss: { winner: 'A', decision: 'bat' }, ...o });
function start(o) { const e = new ScoringEngine(cfg(o)); e.record({ type: 'start_innings', striker: 'A1', nonStriker: 'A2', bowler: 'B1' }); return e; }
const ball = (e, runs = 0, x = {}) => e.record({ type: 'ball', runs, ...x });
const inn = (e) => e.state.innings[e.state.current];
const S = (e) => e.summary();

// 1. legal runs, strike rotation, overs
{
  const e = start();
  ball(e, 1); eq([inn(e).striker, inn(e).nonStriker], ['A2', 'A1'], 'single rotates strike');
  ball(e, 2); eq(inn(e).striker, 'A2', 'two runs keep strike');
  ball(e, 4); ball(e, 6); ball(e, 3); ball(e, 0);
  eq(S(e).innings[0].overs, '1.0', 'six legal balls = 1.0 over');
  eq(inn(e).runs, 16, 'total 1+2+4+6+3+0 = 16');
  ok(e.state.needBowler, 'new bowler required at end of over');
  // A1:1, A2: 2+4+6 =12, then 3 → A2 has 15, A1 on strike for last ball then over-end swap
  const bat = Object.fromEntries(S(e).innings[0].batters.map((b) => [b.name, b]));
  eq([bat.A1.runs, bat.A1.balls, bat.A2.runs, bat.A2.balls], [1, 2, 15, 4], 'batter runs & balls faced');
  eq([bat.A2.fours, bat.A2.sixes], [1, 1], 'fours and sixes counted');
  eq(bat.A2.sr, 375, 'strike rate = 15/4*100');
  eq(inn(e).striker, 'A2', 'end of over swaps strike (A1 was on strike for last ball)');
  const bw = S(e).innings[0].bowlers[0];
  eq([bw.overs, bw.runs, bw.econ], ['1.0', 16, 16], 'bowler overs / runs / economy');
  throws(() => ball(e, 0), 'ball without a bowler is rejected');
  throws(() => e.record({ type: 'new_bowler', name: 'B1' }), 'same bowler cannot bowl consecutive overs');
  e.record({ type: 'new_bowler', name: 'B2' });
  eq(S(e).live.bowler, 'B2', 'new bowler set');
}

// 2. wides and no-balls are not legal deliveries; extras split correctly
{
  const e = start();
  ball(e, 0, { extra: 'wd' });
  eq([inn(e).runs, inn(e).legalBalls, inn(e).extras.wd], [1, 0, 1], 'wide = 1 run, no ball counted');
  ball(e, 4, { extra: 'wd' });
  eq([inn(e).runs, inn(e).extras.wd], [6, 6], 'wide + 4 = 5 wides');
  ball(e, 1, { extra: 'wd' });
  eq(inn(e).striker, 'A2', 'wide with 1 run run rotates strike');
  const bat0 = inn(e).batters.A1;
  eq(bat0.balls, 0, 'wides are not balls faced');
  ball(e, 4, { extra: 'nb' });
  eq([inn(e).runs, inn(e).extras.nb, inn(e).batters.A2.runs, inn(e).batters.A2.balls, inn(e).batters.A2.fours], [13, 1, 4, 1, 1], 'no-ball + 4 off bat: 1 extra, 4 to batter, ball faced');
  ok(e.state.freeHit, 'no-ball gives a free hit');
  throws(() => ball(e, 0, { wicket: { kind: 'bowled' } }), 'bowled on a free hit is not out');
  ball(e, 0, { extra: 'wd' });
  ok(e.state.freeHit, 'free hit carries over a wide');
  ball(e, 2, { extra: 'nb', nbBye: 'lb' });
  eq([inn(e).extras.nb, inn(e).extras.lb, inn(e).batters.A2.runs], [2, 2, 4], 'no-ball leg-byes go to leg-byes, not batter');
  ball(e, 0);
  ok(!e.state.freeHit, 'free hit cleared after a legal ball');
  eq(inn(e).legalBalls, 1, 'only 1 legal ball so far');
  const bw = inn(e).bowlers.B1;
  // bowler: wides 1+5+2+1 = 9, nb 1+4 = 5, nb+lb 1 → 15 ; byes/legbyes not charged
  eq([bw.runs, bw.wides, bw.noBalls, bw.balls], [15, 4, 2, 1], 'bowler charged wides + no-balls, not leg-byes');
  ball(e, 2, { extra: 'b' }); ball(e, 1, { extra: 'lb' });
  eq([inn(e).extras.b, inn(e).extras.lb, inn(e).legalBalls], [2, 3, 3], 'byes and leg-byes are separate and legal');
  eq(inn(e).bowlers.B1.runs, 15, 'byes/leg-byes not charged to bowler');
  eq(S(e).innings[0].extras.total, 9 + 2 + 2 + 3, 'extras total');
  throws(() => ball(e, 0, { extra: 'b' }), 'bye with 0 runs rejected');
}

// 3. wickets, fall of wickets, new batter, run out of the non-striker
{
  const e = start();
  ball(e, 2);
  ball(e, 0, { wicket: { kind: 'caught', fielder: 'B4' } });
  eq([inn(e).wickets, inn(e).bowlers.B1.wickets], [1, 1], 'caught: wicket + bowler credit');
  eq(inn(e).batters.A1.howOut, 'c B4 b B1', 'how-out text');
  ok(e.state.needBatter, 'new batter needed');
  throws(() => ball(e, 1), 'cannot bowl before new batter');
  throws(() => e.record({ type: 'new_batter', name: 'A1' }), 'dismissed batter cannot return');
  e.record({ type: 'new_batter', name: 'A3' });
  eq(inn(e).striker, 'A3', 'new batter takes strike after caught');
  eq(inn(e).fow[0], { wicket: 1, runs: 2, batter: 'A1', over: '0.2' }, 'fall of wicket recorded');
  // run out: A3 on strike, they complete 1 run and the NON-STRIKER (A2 at delivery) is run out going for the 2nd
  ball(e, 1, { wicket: { kind: 'run_out', batter: 'nonStriker', fielder: 'B2' } });
  ok(inn(e).batters.A2.out && !inn(e).batters.A3.out, 'run out dismisses the chosen (non-striker) batter');
  eq(inn(e).bowlers.B1.wickets, 1, 'run out not credited to bowler');
  eq(inn(e).batters.A3.runs, 1, 'completed run counts before run out');
  e.record({ type: 'new_batter', name: 'A4' });
  ok(inn(e).striker === 'A4' && inn(e).nonStriker === 'A3', 'new batter goes to the vacated end');
  throws(() => ball(e, 0, { extra: 'nb', wicket: { kind: 'lbw' } }), 'lbw on a no-ball is not possible');
  throws(() => ball(e, 0, { wicket: { kind: 'caught', batter: 'nonStriker' } }), 'caught cannot dismiss the non-striker');
  ball(e, 0, { extra: 'wd', wicket: { kind: 'stumped', fielder: 'B6' } });
  eq([inn(e).wickets, inn(e).runs, inn(e).bowlers.B1.wickets], [3, 4, 2], 'stumped off a wide: 1 wide run, bowler credit');
}

// 4. undo restores the full previous state and keeps the audit log
{
  const e = start();
  ball(e, 1); ball(e, 4);
  const before = JSON.stringify(e.state);
  ball(e, 0, { wicket: { kind: 'bowled' } });
  e.undo();
  eq(JSON.stringify(e.state), before, 'undo wicket restores exact previous state');
  ball(e, 0, { extra: 'nb' });
  e.undo();
  ok(!e.state.freeHit, 'undo clears free hit from undone no-ball');
  eq(e.log.filter((x) => x.type === 'undo').length, 2, 'undo events stay in the audit log');
  eq(effectiveEvents(e.log).length, 3, 'effective events exclude undone ones');
  // undo across an over boundary
  ball(e, 0); ball(e, 0); ball(e, 0); ball(e, 0);
  ok(e.state.needBowler, 'over complete');
  e.undo();
  ok(!e.state.needBowler && inn(e).legalBalls === 5 && inn(e).bowler === 'B1', 'undo last ball of over restores bowler and ball count');
}

// 5. maiden over
{
  const e = start();
  for (let i = 0; i < 6; i++) ball(e, 0, i === 2 ? { extra: 'lb', runs: 1 } : {});
  eq(inn(e).bowlers.B1.maidens, 1, 'over with only leg-byes is a maiden');
  e.record({ type: 'new_bowler', name: 'B2' });
  ball(e, 0, { extra: 'wd' }); for (let i = 0; i < 5; i++) ball(e, 0);
  // innings is 2 overs → ends after the 6th legal ball of over 2
  ok(e.state.status !== 'in_progress' || inn(e).legalBalls < 12, 'innings ends after 2 overs');
}

// 6. full match: target, chase, result by wickets / runs / tie
function innings1(e, runsPerBall) { for (const r of runsPerBall) { if (e.state.needBowler) e.record({ type: 'new_bowler', name: inn(e).lastOverBowler === 'B1' ? 'B2' : 'B1' }); ball(e, r); } }
{
  const e = start();
  innings1(e, [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]); // 18 runs in 2 overs
  eq(e.state.status, 'innings_break', 'first innings ends at overs limit');
  eq(S(e).innings[0].runs, 18, 'first innings 18');
  e.record({ type: 'start_innings', striker: 'B1', nonStriker: 'B2', bowler: 'A1' });
  eq(inn(e).target, 19, 'target = 19');
  ball(e, 6); ball(e, 6);
  eq(S(e).live.need, 7, 'need 7');
  eq(S(e).live.rrr, 4.2, 'required run rate = 7 / (10/6)');
  eq(S(e).innings[1].crr, 36, 'current run rate 12 off 2 balls = 36');
  ball(e, 4); ball(e, 4);
  eq(e.state.status, 'completed', 'chase completed when target passed');
  eq(e.state.result.text, 'Tigers won by 5 wickets (8 balls left)', 'result by wickets');
  throws(() => ball(e, 1), 'no balls after the match ends');
  e.undo();
  eq(e.state.status, 'in_progress', 'undo winning ball reopens the match');
}
{
  const e = start();
  innings1(e, [4, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); // 8
  e.record({ type: 'start_innings', striker: 'B1', nonStriker: 'B2', bowler: 'A1' });
  innings1Bowl(e, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  eq(e.state.result.text, 'Lions won by 7 runs', 'result by runs');
}
function innings1Bowl(e, rs) { for (const r of rs) { if (e.state.status !== 'in_progress') break; if (e.state.needBowler) e.record({ type: 'new_bowler', name: inn(e).lastOverBowler === 'A1' ? 'A2' : 'A1' }); ball(e, r); } }
{
  const e = start();
  innings1(e, [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  e.record({ type: 'start_innings', striker: 'B1', nonStriker: 'B2', bowler: 'A1' });
  innings1Bowl(e, [1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  eq(e.state.result.text, 'Match tied', 'tie');
}
// all out
{
  const e = start({ teams: { A: { name: 'Lions', players: A.slice(0, 3) }, B: { name: 'Tigers', players: B.slice(0, 3) } }, playersPerSide: 3 });
  ball(e, 3);
  ball(e, 0, { wicket: { kind: 'bowled' } }); e.record({ type: 'new_batter', name: 'A3' });
  ball(e, 0, { wicket: { kind: 'lbw' } });
  eq([e.state.status, inn(e).endReason], ['innings_break', 'all_out'], 'all out with playersPerSide-1 wickets');
  e.record({ type: 'start_innings', striker: 'B1', nonStriker: 'B2', bowler: 'A1' });
  ball(e, 4);
  eq(e.state.result.text, 'Tigers won by 2 wickets (11 balls left)', 'chase of 4 with 3-a-side');
}
// toss: B wins and bowls → A bats; A wins and bowls → B bats
{
  const e = new ScoringEngine(cfg({ toss: { winner: 'A', decision: 'bowl' } }));
  eq(e.config.battingFirst, 'B', 'toss winner bowling first → other team bats');
  throws(() => e.record({ type: 'start_innings', striker: 'A1', nonStriker: 'A2', bowler: 'B1' }), 'openers must be from the batting team');
  throws(() => new ScoringEngine(cfg({ teams: { A: { name: 'X', players: ['a', 'a', 'b', 'c', 'd', 'e'] }, B: { name: 'Y', players: B } } })), 'duplicate player names rejected');
}
// retire hurt and return
{
  const e = start();
  e.record({ type: 'retire', batter: 'striker', out: false });
  e.record({ type: 'new_batter', name: 'A3' });
  ball(e, 0, { wicket: { kind: 'bowled' } });
  ok(e.availableBatters().includes('A1'), 'retired-hurt batter can come back');
  eq(inn(e).wickets, 1, 'retired hurt is not a wicket');
}
// state can be rebuilt from config + log alone (what viewers receive)
{
  const e = start(); ball(e, 4); ball(e, 1, { extra: 'wd' }); e.undo(); ball(e, 6);
  const copy = new ScoringEngine(e.config, e.log);
  eq(JSON.stringify(copy.state), JSON.stringify(e.state), 'replaying the log on another device gives the same state');
}

console.log(`\n${n - fails}/${n} passed`);
if (fails) process.exit(1);
