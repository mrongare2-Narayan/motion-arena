// Shared view pieces: scoreboard, scorecard, commentary, bottom sheet. Pure render functions → HTML strings.
import { esc, h, $ } from '../util.js';

export function ballClass(l) { return l.includes('W') ? 'bw' : /^6$|nb\+6/.test(l) ? 'b6' : /^4$|nb\+4/.test(l) ? 'b4' : /wd|nb|b$|lb$/.test(l) ? 'bx' : ''; }
export const ballsHTML = (arr) => `<div class="balls">${(arr || []).map((l) => `<span class="ball ${ballClass(l)}">${esc(l)}</span>`).join('') || '<span class="mut small">No balls yet</span>'}</div>`;

export function boardHTML(sum, { compact = false } = {}) {
  const i = sum.innings[sum.current];
  if (!i) return `<div class="board"><div class="team">${esc(sum.teams.A)} vs ${esc(sum.teams.B)}</div><div class="mut">Match not started</div></div>`;
  const L = sum.live || {};
  const prev = sum.current === 1 ? sum.innings[0] : null;
  const bat = i.batters.filter((b) => b.atCrease);
  const bowl = i.bowlers.find((b) => b.current) || i.bowlers[i.bowlers.length - 1];
  const meta = [`CRR <b>${i.crr.toFixed(2)}</b>`, `Extras <b>${i.extras.total}</b>`];
  if (i.target && !i.complete) meta.push(`Target <b>${i.target}</b>`, `Need <b>${L.need}</b> off <b>${L.ballsLeft}</b>`, `RRR <b>${L.rrr ?? '-'}</b>`);
  else if (prev) meta.push(`${esc(prev.short)} <b>${prev.runs}/${prev.wickets}</b>`);
  return `<div class="board">
    <div class="score"><span class="team">${esc(i.team)}</span><span class="runs">${i.runs}/${i.wickets}</span><span class="ov">(${i.overs}/${sum.overs} ov)</span>${sum.freeHit ? '<span class="freehit">FREE HIT</span>' : ''}</div>
    <div class="meta">${meta.join('')}</div>
    ${compact ? '' : `<div class="players">
      ${bat.map((b) => `<div class="p ${b.onStrike ? 'on' : ''}"><b>${esc(b.name)}</b><span>${b.runs} (${b.balls}) · 4s ${b.fours} · 6s ${b.sixes} · SR ${b.sr}</span></div>`).join('')}
      ${bowl ? `<div class="p"><b>🎯 ${esc(bowl.name)}</b><span>${bowl.overs}-${bowl.maidens}-${bowl.runs}-${bowl.wickets} · Econ ${bowl.econ}</span></div>` : ''}
    </div>`}
    ${ballsHTML(L.lastSix)}
  </div>`;
}

export function scorecardHTML(sum) {
  return sum.innings.map((i, n) => `
  <div class="card">
    <div class="row" style="justify-content:space-between"><h2>${esc(i.team)} <span class="mut">${n === 0 ? '1st' : '2nd'} innings</span></h2><b style="flex:none;font-size:20px">${i.runs}/${i.wickets} <span class="mut small">(${i.overs})</span></b></div>
    <table class="sc" style="margin-top:8px"><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr>
      ${i.batters.map((b) => `<tr><td>${esc(b.name)}${b.atCrease && !i.complete ? (b.onStrike ? ' *' : '') : ''}<small>${esc(b.out ? b.howOut : b.retiredHurt ? 'retired hurt' : 'not out')}</small></td><td><b>${b.runs}</b></td><td>${b.balls}</td><td>${b.fours}</td><td>${b.sixes}</td><td>${b.sr}</td></tr>`).join('')}
      <tr><td>Extras<small>wd ${i.extras.wd}, nb ${i.extras.nb}, b ${i.extras.b}, lb ${i.extras.lb}</small></td><td colspan="5"><b>${i.extras.total}</b></td></tr>
      <tr><td><b>Total</b></td><td colspan="5"><b>${i.runs}/${i.wickets}</b> (${i.overs} ov, RR ${i.crr})</td></tr>
    </table>
    ${i.yetToBat.length ? `<p class="small mut">Yet to bat: ${i.yetToBat.map(esc).join(', ')}</p>` : ''}
    ${i.fow.length ? `<p class="small"><b>Fall of wickets:</b> ${i.fow.map((f) => `${f.runs}-${f.wicket} (${esc(f.batter)}, ${f.over})`).join(', ')}</p>` : ''}
    <table class="sc" style="margin-top:8px"><tr><th>Bowler</th><th>O</th><th>M</th><th>R</th><th>W</th><th>Econ</th><th>Wd</th><th>Nb</th></tr>
      ${i.bowlers.map((b) => `<tr><td>${esc(b.name)}</td><td>${b.overs}</td><td>${b.maidens}</td><td>${b.runs}</td><td><b>${b.wickets}</b></td><td>${b.econ}</td><td>${b.wides}</td><td>${b.noBalls}</td></tr>`).join('')}
    </table>
  </div>`).join('') || '<p class="mut">No innings yet.</p>';
}

export const commentaryHTML = (sum) => `<ul class="comm">${sum.commentary.map((c) => `<li>${esc(c)}</li>`).join('') || '<li class="mut">Commentary will appear here.</li>'}</ul>`;

// Bottom sheet. build(el, close) fills it; returns close().
export function sheet(title, build) {
  const bg = h(`<div class="sheet-bg"><div class="sheet" role="dialog" aria-modal="true"><h2>${esc(title)}</h2><div class="body"></div></div></div>`);
  const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(bg);
  build($('.body', bg), close);
  return close;
}

export function statusDot(status) {
  const map = { online: 'ok', connected: 'ok', live: 'ok', connecting: 'warn', reconnecting: 'warn', 'waiting-video': 'warn', offline: 'bad', error: 'bad', 'not-found': 'bad', rejected: 'bad', lost: 'bad' };
  return `<span class="dot ${map[status] || ''}"></span>`;
}

export function confirmSheet(title, text, okLabel = 'OK') {
  return new Promise((resolve) => {
    let done = false;
    const close = sheet(title, (el, cl) => {
      el.innerHTML = `<p class="mut">${esc(text)}</p><div class="row"><button class="ghost" data-c="0">Cancel</button><button class="danger" data-c="1">${esc(okLabel)}</button></div>`;
      el.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { done = true; cl(); resolve(b.dataset.c === '1'); }));
    });
    const obs = new MutationObserver(() => { if (!done && !document.querySelector('.sheet-bg')) { obs.disconnect(); resolve(false); } });
    obs.observe(document.body, { childList: true });
    return close;
  });
}
