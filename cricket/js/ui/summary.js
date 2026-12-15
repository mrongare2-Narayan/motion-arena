// 9. Match summary: result, full scorecard, branded result poster (download / share), viewer QR.
import { services, go, topbar, fillAds } from '../app.js';
import { $, esc, toast } from '../util.js';
import { ScoringEngine } from '../core/scoring-engine.js';
import { drawPoster, share, watchUrl, qrCanvas } from '../managers/branding.js';
import { scorecardHTML } from './components.js';

export async function summaryScreen(root, id) {
  const m = await services.storage.get('match.' + id);
  if (!m) { toast('Match not found on this phone', 'bad'); go('history'); return; }
  const sum = new ScoringEngine(m.config, m.log).summary();
  const date = new Date(m.createdAt).toLocaleDateString();
  root.innerHTML = `${topbar('Match summary', m.title, 'history')}
  <div class="wrap">
    <div class="result">${esc(sum.result ? sum.result.text : sum.status === 'completed' ? 'Match complete' : 'Match not finished')}</div>
    <div id="poster" class="card" style="padding:10px"></div>
    <div class="row"><button class="pri" id="shareP">📤 Share poster</button><button id="dl">⬇ Download</button></div>
    <div data-ad-slot="summary-banner"></div>
    ${scorecardHTML(sum)}
    <div class="card small mut">Audit log: ${m.log.length} events recorded (${m.log.filter((e) => e.type === 'undo').length} undo corrections).</div>
    <div class="row"><button id="console">Open scoring console</button><button class="ghost" id="newM">New match</button></div>
  </div>`;
  const poster = drawPoster(sum, { title: m.title, venue: m.venue, date, url: watchUrl(m.code), qr: qrCanvas(watchUrl(m.code), 4) });
  const img = new Image(); img.className = 'poster'; img.alt = 'Result poster'; img.src = poster.toDataURL('image/png'); $('#poster').appendChild(img);
  const blob = () => new Promise((r) => poster.toBlob(r, 'image/png'));
  const fname = `${m.title.replace(/[^\w]+/g, '-')}-result.png`;
  $('#dl').onclick = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = fname; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $('#shareP').onclick = async () => {
    const file = new File([await blob()], fname, { type: 'image/png' });
    const r = await share({ title: m.title, text: `${sum.result ? sum.result.text : m.title} – scored live with Cricket Live Studio`, url: watchUrl(m.code), file });
    if (r === 'copied') toast('Sharing not supported here – link copied. Use Download for the poster.');
  };
  $('#console').onclick = async () => { services.session.stop(); await services.matches.load(id); go('score'); };
  $('#newM').onclick = () => go('create');
  fillAds(root);
}
