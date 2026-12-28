// Akhada – Phase 2: the full training library (adds to the 12 core moves in moves.js).
// Moves the camera can judge reuse the core detectors. Floor, twisting and behind-the-back moves use GUIDED TIMER
// mode – the Ustad shows the move and cues each step, and the screen says the camera is not judging it.
// Karlakattai: only swing patterns described by a source we could cite are included, with plain English/Hindi
// descriptions (no invented traditional names). Footwork could not be verified, so it is not included.
import { MOVES, KEHOE, SAMCOURSE } from './moves.js';

const ST = { ll: [4, -2], rl: [4, -2] }, STS = { ll: [2, -3], rl: [2, -3] }, WIDE = { ll: [9, -4], rl: [9, -4] };
const VIS_ARMS = ['arms', 'torso'], VIS_ALL = ['arms', 'torso', 'legs'];
const together = (m) => m.hd < 0.75;
const add = (o) => { MOVES[o.id] = { core: false, camera: o.mode !== 'timer', view: 'front', lvl: 1, swing: false, reps: [8, 10, 12, 15], tempo: 2.5, ...o }; };
const timer = (o) => add({ mode: 'timer', secs: [30, 40, 45, 60], eq: 'none', ...o });
const SQ_BASE = { thV: { k: (m) => m.thighV, env: 'max' } };
const sqDepth = (m, b) => m.thighV / Math.max(8, b.thV || m.thighV);
const SQUAT_DET = (extra = {}) => ({
  sides: ['c'], need: VIS_ALL, minRep: 1.0, maxRep: 10, base: SQ_BASE,
  phases: [
    { id: 'up', en: 'Stand tall', hi: 'सीधे खड़े', test: (m, s, tr, b) => m.kneeMin > 152 && sqDepth(m, b) > 0.82 },
    { id: 'down', en: 'Down', hi: 'नीचे बैठो', test: (m, s, tr, b) => (m.view === 'side' ? m.kneeMin < 105 : sqDepth(m, b) < 0.5) },
  ],
  partial: { hi: 'आधा – और नीचे जाओ' }, prog: (m, s, b) => (1 - sqDepth(m, b)) / 0.5,
  faults: [{ id: 'chest', sev: 1, during: ['down'], en: 'Chest up', hi: 'छाती ऊपर', test: (m) => m.lean > 45, part: [11, 12], arrow: () => [0, -1], at: 'sm' }],
  ...extra,
});
const SQUAT_FRAMES = (hands, eq) => ({
  front: [{ d: 1.0, ...ST, ...hands, eq }, { d: 1.0, ll: [24, -44], rl: [24, -44], tf: 0.4, ...hands, eq }],
  side: [{ d: 1.0, ...STS, lw: [0.25, 0.3], rw: [0.25, 0.3], eq }, { d: 1.0, t: 30, ll: [85, -110], rl: [85, -110], lw: [0.3, 0.32], rw: [0.3, 0.32], eq }],
});
const PEND = (id, eqType) => ({
  sides: ['c'], need: VIS_ARMS, minRep: 1.0, maxRep: 10,
  phases: [
    { id: 'mid', en: 'In the middle', hi: 'बीच में', test: (m) => Math.abs(m.hcx) < 0.22 && together(m) && m.hcy < 0.75 },
    { id: 'side1', en: 'Swing to one side', hi: 'एक तरफ़', backT: 0.9, test: (m) => Math.abs(m.hcx) > 0.36 && together(m), enter: (m, s, tr) => { tr.memo.dir = m.hcx > 0 ? 1 : -1; } },
    { id: 'side2', en: 'Swing to the other side', hi: 'दूसरी तरफ़', test: (m, s, tr) => Math.abs(m.hcx) > 0.36 && Math.sign(m.hcx) === -tr.memo.dir && together(m) },
  ], faults: [],
});
const HOLD_FRONT = (hcyLo, hcyHi) => ({
  kind: 'hold', sides: ['c'], need: VIS_ARMS,
  into: { en: 'Hold it in front', hi: 'सामने पकड़कर रुको' },
  hold: (m) => together(m) && m.hcy > hcyLo && m.hcy < hcyHi && Math.abs(m.hcx) < 0.4,
  faults: [{ id: 'tilt', sev: 1, en: 'Back straight', hi: 'कमर सीधी', test: (m) => Math.abs(m.tilt) > 0.3 || m.lean > 20, part: [11, 12, 23, 24], arrow: () => [0, -1], at: 'sm' }],
});

// ================= WARM-UP & RECOVERY (guided timer) =================
const WHY_WU = 'हल्का वार्म-अप – गिनती की ज़रूरत नहीं';
timer({ id: 'warm_neck', name: 'Neck (gentle)', hi: 'गर्दन (धीरे)', icon: '🙂', sec: ['recovery'], group: 'warm', secs: [30, 30, 30, 30], whyTimer: WHY_WU,
  mus: { p: ['traps'], s: [], t: [] }, breath: 'धीरे साँस', easier: 'सिर्फ़ दाएँ-बाएँ देखो', harder: '—', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'धीरे से दाएँ देखो', en: 'Look right slowly' }, { hi: 'धीरे से बाएँ देखो', en: 'Look left slowly' }, { hi: 'ठोड़ी नीचे, फिर सीधा', en: 'Chin down, then up' }],
  mistakes: ['गर्दन को ज़ोर से घुमाना', 'झटके से करना'],
  frames: { front: [{ d: 1.5, ...ST, t: -6 }, { d: 1.5, ...ST, t: 6 }, { d: 1.5, ...ST }] } });
timer({ id: 'warm_shoulder', name: 'Shoulder circles', hi: 'कंधे घुमाओ', icon: '🔄', sec: ['recovery'], group: 'warm', secs: [40, 40, 40, 40], whyTimer: WHY_WU,
  mus: { p: ['sideDelt', 'traps'], s: ['rearDelt'], t: [] }, breath: 'आराम से साँस', easier: 'छोटे गोले', harder: 'बड़े गोले, हाथ सीधे', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'कंधे ऊपर उठाओ', en: 'Shoulders up' }, { hi: 'पीछे घुमाओ', en: 'Roll back' }, { hi: 'नीचे लाओ', en: 'Down' }],
  mistakes: ['गर्दन आगे झुकाना'],
  frames: { front: [{ d: 0.8, ...ST, lw: [-0.5, 1.0], rw: [0.5, 1.0] }, { d: 0.8, ...ST, lw: [-1.1, -0.3], rw: [1.1, -0.3] }, { d: 0.8, ...ST, lw: [-0.4, -1.1], rw: [0.4, -1.1] }, { d: 0.8, ...ST, lw: [-1.1, 0.4], rw: [1.1, 0.4] }] } });
timer({ id: 'warm_wrist', name: 'Wrist circles', hi: 'कलाई घुमाओ', icon: '✊', sec: ['recovery'], group: 'warm', secs: [30, 30, 30, 30], whyTimer: WHY_WU,
  mus: { p: ['forearms'], s: [], t: [] }, breath: 'आराम से', easier: '—', harder: 'मुट्ठी बंद करके', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'हाथ आगे, कलाई गोल घुमाओ', en: 'Arms forward, circle the wrists' }, { hi: 'उल्टी दिशा में', en: 'Other direction' }],
  mistakes: ['कंधे ऊपर उठाना'],
  frames: { front: [{ d: 1.2, ...ST, lw: [-0.35, 0.15], rw: [0.35, 0.15], lb: 'down', rb: 'down' }, { d: 1.2, ...ST, lw: [-0.3, 0.05], rw: [0.3, 0.05], lb: 'down', rb: 'down' }] } });
timer({ id: 'warm_hip', name: 'Hip circles', hi: 'कमर घुमाओ', icon: '⭕', sec: ['recovery'], group: 'warm', secs: [30, 30, 30, 30], whyTimer: WHY_WU,
  mus: { p: ['obliques', 'lowerBack'], s: ['glutes'], t: [] }, breath: 'आराम से', easier: 'छोटे गोले', harder: '—', standHi: 'सामने खड़े हो, हाथ कमर पर',
  steps: [{ hi: 'हाथ कमर पर, कूल्हे गोल घुमाओ', en: 'Hands on hips, circle the hips' }, { hi: 'उल्टी दिशा में', en: 'Other way' }],
  mistakes: ['सिर भी घुमाना'],
  frames: { front: [{ d: 1, ...WIDE, x: -0.15, t: 6, lw: [-0.45, 0.85], rw: [0.45, 0.85] }, { d: 1, ...WIDE, x: 0.15, t: -6, lw: [-0.45, 0.85], rw: [0.45, 0.85] }] } });
timer({ id: 'warm_ankle', name: 'Ankle circles', hi: 'टखने घुमाओ', icon: '🦶', sec: ['recovery'], group: 'warm', secs: [30, 30, 30, 30], whyTimer: WHY_WU,
  mus: { p: ['calves'], s: [], t: [] }, breath: 'आराम से', easier: 'दीवार पकड़कर', harder: '—', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'एक पंजा ज़मीन पर टिकाकर घुमाओ', en: 'Toe on the floor, circle the ankle' }, { hi: 'दूसरा पैर', en: 'Other foot' }],
  mistakes: ['जल्दी-जल्दी करना'],
  frames: { front: [{ d: 1.4, ll: [4, -2], rl: [12, -20], lw: [-0.45, 0.85], rw: [0.45, 0.85] }, { d: 1.4, ll: [12, -20], rl: [4, -2], lw: [-0.45, 0.85], rw: [0.45, 0.85] }] } });
timer({ id: 'warm_arms', name: 'Arm swings', hi: 'हाथ झुलाओ', icon: '👐', sec: ['recovery'], group: 'warm', secs: [40, 40, 40, 40], whyTimer: WHY_WU,
  mus: { p: ['chest', 'frontDelt'], s: ['rhomboids'], t: [] }, breath: 'खोलते समय साँस लो', easier: 'धीरे', harder: 'तेज़ और बड़ा', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'हाथ खोलो', en: 'Open the arms' }, { hi: 'छाती के आगे क्रॉस करो', en: 'Cross in front of the chest' }],
  mistakes: ['झटका देना'],
  frames: { front: [{ d: 0.7, ...ST, lw: [-1.15, 0.05], rw: [1.15, 0.05] }, { d: 0.7, ...ST, lw: [0.4, 0.25], rw: [-0.4, 0.3], lb: 'down', rb: 'down' }] } });
timer({ id: 'surya', name: 'Surya Namaskar (slow)', hi: 'सूर्य नमस्कार (धीरे)', icon: '🌞', sec: ['recovery', 'desi'], group: 'warm', secs: [60, 90, 120, 120], view: 'side', whyTimer: 'ज़मीन और मोड़ वाले पोज़ – कैमरा भरोसे से नहीं परख सकता',
  mus: { p: ['hamstrings', 'chest', 'abs'], s: ['quads', 'frontDelt', 'lowerBack'], t: [] }, breath: 'ऊपर जाते समय साँस लो, झुकते समय छोड़ो', easier: 'आधा सूर्य नमस्कार (खड़े-खड़े)', harder: 'लगातार 5 राउंड', standHi: 'फ़ोन साइड में, ज़मीन के पास',
  steps: [{ hi: 'हाथ जोड़कर खड़े, फिर ऊपर', en: 'Palms together, then up' }, { hi: 'आगे झुको', en: 'Fold forward' }, { hi: 'प्लैंक / दंड जैसा', en: 'Plank' }, { hi: 'छाती ऊपर (भुजंग)', en: 'Chest up' }],
  mistakes: ['साँस रोकना', 'घुटने पर ज़ोर'],
  frames: { side: [{ d: 1.5, ...STS, lw: [0.05, -1.1], rw: [0.05, -1.1] }, { d: 1.5, t: 120, ll: [-8, 0], rl: [-8, 0], x: -0.4, lw: [0.15, 0.95], rw: [0.15, 0.95], hf: true }, { d: 1.5, t: 66, ll: [-66, 0], rl: [-66, 0], lw: [0, 1.12], rw: [0, 1.12], hf: true }, { d: 1.5, t: 55, ll: [-100, 0], rl: [-100, 0], x: 0.25, lw: [0.2, 1.08], rw: [0.2, 1.08], hf: true }] } });
timer({ id: 'cool_stretch', name: 'Cool-down stretch', hi: 'कूल-डाउन स्ट्रेच', icon: '🧘', sec: ['recovery'], group: 'warm', secs: [60, 60, 60, 60], whyTimer: WHY_WU,
  mus: { p: ['hamstrings', 'lats'], s: ['chest', 'quads'], t: [] }, breath: 'लंबी साँस, धीरे छोड़ो', easier: 'कम खिंचाव', harder: 'हर स्ट्रेच 30 सेकंड', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'हाथ ऊपर, पूरा खिंचाव', en: 'Reach up' }, { hi: 'एक तरफ़ झुको', en: 'Lean to one side' }, { hi: 'दूसरी तरफ़', en: 'Other side' }, { hi: 'आगे झुककर ढीले लटको', en: 'Hang forward, relaxed' }],
  mistakes: ['झटका देना', 'दर्द तक खींचना'],
  frames: { front: [{ d: 2, ...ST, lw: [-0.2, -1.12], rw: [0.2, -1.12] }, { d: 2, ...ST, t: -14, lw: [-0.5, -1.0], rw: [0.1, -1.1] }, { d: 2, ...ST, t: 14, lw: [-0.1, -1.1], rw: [0.5, -1.0] }, { d: 2, ...ST, ts: 0.35, lw: [-0.25, 1.1], rw: [0.25, 1.1] }] } });
timer({ id: 'mobility_flow', name: 'Mobility flow', hi: 'मोबिलिटी फ़्लो', icon: '🌿', sec: ['recovery'], group: 'recovery', secs: [180, 240, 300, 300], whyTimer: 'हल्का रिकवरी फ़्लो',
  mus: { p: ['lowerBack', 'glutes', 'hamstrings'], s: ['traps', 'obliques'], t: [] }, breath: 'नाक से धीरे-धीरे', easier: 'कम समय', harder: 'हर पोज़ में 3 साँस', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'कंधे घुमाओ', en: 'Shoulder rolls' }, { hi: 'कमर घुमाओ', en: 'Hip circles' }, { hi: 'गहरी बैठक में रुको', en: 'Deep squat hold' }, { hi: 'खड़े होकर खिंचाव', en: 'Stand and reach' }],
  mistakes: ['जल्दबाज़ी'],
  frames: { front: [{ d: 2, ...ST, lw: [-1.0, -0.4], rw: [1.0, -0.4] }, { d: 2, ...WIDE, x: 0.12, t: -6, lw: [-0.45, 0.85], rw: [0.45, 0.85] }, { d: 2.5, ll: [26, -48], rl: [26, -48], tf: 0.38, lw: [-0.1, 0.5], rw: [0.1, 0.5], lb: 'down', rb: 'down' }, { d: 2, ...ST, lw: [-0.2, -1.12], rw: [0.2, -1.12] }] } });
timer({ id: 'walk', name: 'Brisk walk 30 min', hi: '30 मिनट तेज़ पैदल', icon: '🚶', sec: ['recovery'], group: 'recovery', secs: [1800, 1800, 1800, 1800], offCam: true, whyTimer: 'बाहर चलना – कैमरे की ज़रूरत नहीं',
  mus: { p: ['calves', 'quads'], s: ['glutes', 'hamstrings'], t: ['abs'] }, breath: 'बात कर सको इतनी तेज़', easier: '20 मिनट', harder: '40 मिनट या हल्की चढ़ाई', standHi: 'फ़ोन साथ ले जाओ या टाइमर चलने दो',
  steps: [{ hi: 'तेज़ कदम, हाथ हिलाते हुए', en: 'Brisk steps, swing the arms' }], mistakes: ['बहुत धीरे टहलना'],
  frames: { side: [{ d: 0.5, ll: [22, -5], rl: [-18, -10], lw: [-0.3, 1.0], rw: [0.35, 0.95] }, { d: 0.5, ll: [-18, -10], rl: [22, -5], lw: [0.35, 0.95], rw: [-0.3, 1.0] }] } });

// ================= GADA =================
add({ id: 'gada_hold', name: 'Gada front hold', hi: 'गदा सामने पकड़ (होल्ड)', icon: '🔨', eq: 'gada', sec: ['gada', 'uttar'], lvl: 1, kind: 'hold', secs: [20, 30, 40, 45],
  pickHi: 'हनुमान गदा उठाओ, दोनों हाथ नीचे हैंडल पर, गदा सामने सीधी', standHi: 'कैमरे की तरफ़ मुँह करके खड़े हो',
  mus: { p: ['forearms', 'frontDelt'], s: ['abs', 'traps'], t: [] }, breath: 'धीरे-धीरे साँस लेते रहो', easier: 'गदा छाती के पास', harder: 'गदा हाथ आगे बढ़ाकर',
  steps: [{ hi: 'गदा सामने सीधी, छाती के सामने पकड़कर रुको', en: 'Hold the gada upright in front' }],
  frames: { front: [{ d: 1, ...WIDE, lw: [-0.02, 0.55], rw: [0.02, 0.55], lb: 'down', rb: 'down', eq: { a: 180 } }], side: [{ d: 1, ...STS, lw: [0.4, 0.5], rw: [0.4, 0.5], eq: { a: 180 } }] },
  det: HOLD_FRONT(0.2, 1.2) });
add({ id: 'gada_1020', name: 'Gada 10-to-2 swing', hi: 'गदा 10-से-2 स्विंग', icon: '🔨', eq: 'gada', sec: ['gada', 'uttar'], lvl: 2, minWeek: 3, swing: true, slow: true,
  pickHi: 'हनुमान गदा उठाओ, दोनों हाथ नीचे हैंडल पर', standHi: 'कैमरे की तरफ़ मुँह करके, पैर खुले, पेट टाइट', tempo: 2.4, reps: [6, 8, 10, 12],
  mus: { p: ['lats', 'forearms', 'rearDelt'], s: ['obliques', 'triceps'], t: ['abs'] }, breath: 'पीछे जाते समय साँस लो, सामने लाते समय छोड़ो', easier: 'गदा पेंडुलम', harder: 'गदा 360',
  steps: [{ hi: 'गदा सामने सीधी', en: 'Gada upright in front' }, { hi: 'एक कंधे के ऊपर से पीछे', en: 'Behind one shoulder' }],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.02, 0.6], rw: [0.02, 0.6], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [0.38, -0.3], rw: [0.48, -0.25], eq: { a: 30, back: true, handsVis: true } }, { d: 0.8, ...WIDE, lw: [-0.02, 0.6], rw: [0.02, 0.6], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [-0.48, -0.25], rw: [-0.38, -0.3], eq: { a: -30, back: true, handsVis: true } }] },
  det: { sides: ['c'], need: VIS_ARMS, minRep: 0.45, perCycle: 2, maxRep: 10,
    phases: [
      { id: 'front', en: 'Gada in front', hi: 'गदा सामने', test: (m) => together(m) && m.hcy > -0.3 && m.hcy < 1.05 && Math.abs(m.hcx) < 0.45 },
      { id: 'sh', en: 'Behind a shoulder', hi: 'कंधे के पीछे', hidden: true, test: (m) => m.hcy > 1.0 && Math.abs(m.hcx) > 0.2 },
    ], faults: [] } });
add({ id: 'gada_squat', name: 'Squat with gada on shoulder', hi: 'गदा कंधे पर – स्क्वाट', icon: '🔨', eq: 'gada', sec: ['gada'], lvl: 3, minWeek: 7, tempo: 2.6, reps: [6, 8, 10, 12],
  pickHi: 'गदा कंधे पर रखो, दोनों हाथों से पकड़ो', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे जितने खुले',
  mus: { p: ['quads', 'glutes'], s: ['abs', 'lowerBack'], t: ['forearms'] }, breath: 'नीचे साँस लो, ऊपर छोड़ो', easier: 'बिना गदा बैठक', harder: 'नीचे 2 सेकंड रुको',
  steps: [{ hi: 'गदा कंधे पर, सीधे खड़े', en: 'Gada on shoulder, stand tall' }, { hi: 'नीचे बैठो', en: 'Squat down' }],
  frames: SQUAT_FRAMES({ lw: [0.3, -0.15], rw: [0.45, -0.05] }, { a: 200 }), det: SQUAT_DET() });
timer({ id: 'gada_lunge', name: 'Lunge with gada', hi: 'गदा के साथ लंज', icon: '🔨', eq: 'gada', sec: ['gada'], lvl: 4, minWeek: 11, view: 'side', whyTimer: 'एक पैर आगे-पीछे – साइड कैमरा भी पक्का नहीं गिन पाता',
  mus: { p: ['quads', 'glutes'], s: ['hamstrings', 'abs'], t: ['forearms'] }, breath: 'नीचे साँस लो, ऊपर छोड़ो', easier: 'बिना गदा', harder: 'चलते हुए लंज', standHi: 'साइड से खड़े हो',
  steps: [{ hi: 'गदा सामने सीधी पकड़ो', en: 'Hold the gada upright' }, { hi: 'एक पैर आगे, घुटना 90°', en: 'Step forward, knee 90°' }, { hi: 'वापस खड़े', en: 'Back up' }], mistakes: ['आगे का घुटना पंजे से आगे', 'कमर झुकना'],
  frames: { side: [{ d: 1.2, ...STS, lw: [0.4, 0.5], rw: [0.4, 0.5], eq: { a: 180 } }, { d: 1.2, ll: [70, -75], rl: [-35, -60], lw: [0.4, 0.5], rw: [0.4, 0.5], eq: { a: 180 } }, { d: 1, ...STS, lw: [0.4, 0.5], rw: [0.4, 0.5], eq: { a: 180 } }] } });
timer({ id: 'gada_press', name: 'Gada offset press (light)', hi: 'गदा ऑफ़सेट प्रेस (हल्का)', icon: '🔨', eq: 'gada', sec: ['gada'], lvl: 3, minWeek: 7, whyTimer: 'असमान वज़न – कैमरा गदा का संतुलन नहीं देख सकता',
  mus: { p: ['frontDelt', 'triceps'], s: ['obliques', 'forearms'], t: [] }, breath: 'ऊपर छोड़ो, नीचे लो', easier: 'हैंडल ऊपर से पकड़ो (छोटा लीवर)', harder: 'हैंडल नीचे से', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'एक हाथ में गदा कंधे पर, सीधी', en: 'Gada upright at the shoulder' }, { hi: 'धीरे सीधा ऊपर', en: 'Press up slowly' }, { hi: 'धीरे नीचे', en: 'Lower slowly' }], mistakes: ['गदा टेढ़ी होना', 'कमर मोड़ना'],
  frames: { front: [{ d: 1.2, ...ST, lw: [-0.55, 1.0], rw: [0.42, -0.05], rb: 'down', eq: { ar: 180 } }, { d: 1.5, ...ST, lw: [-0.55, 1.0], rw: [0.4, -1.12], eq: { ar: 180 } }] } });
timer({ id: 'flow_gada', name: 'Gada flow (360 + squat)', hi: 'गदा फ़्लो (360 + स्क्वाट)', icon: '⚡', eq: 'gada', sec: ['modern', 'gada'], lvl: 4, minWeek: 11, swing: true, secs: [45, 60, 60, 90], whyTimer: 'कॉम्बो – कई मूव एक साथ, टाइमर से',
  mus: { p: ['lats', 'quads', 'glutes'], s: ['obliques', 'forearms'], t: ['abs'] }, breath: 'हर मूव के साथ लय में', easier: 'सिर्फ़ 10-से-2 + बैठक', harder: 'दोनों दिशा में 360', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'गदा 360 एक बार', en: 'One 360' }, { hi: 'गदा कंधे पर, एक स्क्वाट', en: 'One squat, gada on shoulder' }], mistakes: ['थकान में फ़ॉर्म बिगड़ना'],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.02, 0.6], rw: [0.02, 0.6], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [0.38, -0.3], rw: [0.48, -0.25], eq: { a: 160 } }, { d: 0.9, ...WIDE, lw: [-0.02, -0.55], rw: [0.04, -0.55], lb: 'up', rb: 'up', eq: { a: 0, back: true } }, { d: 0.8, ...WIDE, lw: [-0.48, -0.25], rw: [-0.38, -0.3], eq: { a: 200 } }, { d: 1, ll: [24, -44], rl: [24, -44], tf: 0.4, lw: [-0.48, -0.25], rw: [-0.38, -0.3], eq: { a: 200 } }] } });

// ================= MUDGAR (single first, then pair) =================
add({ id: 'mudgar_hold', name: 'Mudgar front hold', hi: 'मुगदर सामने पकड़ (होल्ड)', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 2, minWeek: 3, kind: 'hold', secs: [20, 25, 30, 40], single: true,
  pickHi: 'एक मुगदर उठाओ, दोनों हाथ से हैंडल पकड़ो, सामने सीधा', standHi: 'कैमरे की तरफ़ मुँह करके खड़े हो',
  mus: { p: ['forearms', 'frontDelt'], s: ['abs'], t: [] }, breath: 'धीरे-धीरे', easier: 'छाती के पास पकड़ो', harder: 'हाथ आगे बढ़ाकर',
  steps: [{ hi: 'मुगदर छाती के सामने सीधा पकड़कर रुको', en: 'Hold the mudgar upright at your chest' }],
  frames: { front: [{ d: 1, ...ST, lw: [-0.02, 0.4], rw: [0.02, 0.4], lb: 'down', rb: 'down', eq: { a: 180 } }] }, det: HOLD_FRONT(0.3, 1.3) });
add({ id: 'mudgar_pendulum', name: 'Mudgar pendulum (one, two hands)', hi: 'मुगदर झूला (एक, दोनों हाथ)', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 2, minWeek: 3, swing: true, slow: true, single: true, tempo: 2.4,
  pickHi: 'एक मुगदर उठाओ, दोनों हाथों से नीचे लटकाओ', standHi: 'कैमरे की तरफ़ मुँह करके, पैर खुले',
  mus: { p: ['forearms', 'obliques'], s: ['lats', 'abs'], t: [] }, breath: 'झूलते हुए साँस चलती रहे', easier: 'छोटा झूला', harder: 'कंधे की ऊँचाई तक',
  steps: [{ hi: 'मुगदर बीच में लटकाओ', en: 'Mudgar in the middle' }, { hi: 'एक तरफ़ झुलाओ', en: 'Swing to one side' }, { hi: 'दूसरी तरफ़', en: 'To the other side' }],
  frames: { front: [{ d: 0.6, ...WIDE, lw: [-0.05, 1.0], rw: [0.05, 1.0], lb: 'down', rb: 'down', eq: { a: 0 } }, { d: 0.6, ...WIDE, t: -5, lw: [0.6, 0.72], rw: [0.7, 0.7], lb: 'down', rb: 'down', eq: { a: 55 } }, { d: 0.6, ...WIDE, lw: [-0.05, 1.0], rw: [0.05, 1.0], lb: 'down', rb: 'down', eq: { a: 0 } }, { d: 0.6, ...WIDE, t: 5, lw: [-0.7, 0.7], rw: [-0.6, 0.72], lb: 'down', rb: 'down', eq: { a: -55 } }] },
  det: PEND() });
timer({ id: 'mudgar_carry', name: 'Mudgar shoulder carry', hi: 'मुगदर कंधे पर (चलना)', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 2, minWeek: 3, single: true, whyTimer: 'चलते हुए – कैमरे के फ़्रेम से बाहर जाओगे',
  mus: { p: ['traps', 'abs', 'forearms'], s: ['obliques'], t: [] }, breath: 'सामान्य', easier: 'खड़े-खड़े', harder: 'दूसरे कंधे पर भी', standHi: 'कैमरे के सामने आगे-पीछे चलो',
  steps: [{ hi: 'मुगदर कंधे पर टिकाओ', en: 'Mudgar resting on the shoulder' }, { hi: 'सीधे चलो, कमर सीधी', en: 'Walk tall' }], mistakes: ['एक तरफ़ झुकना'],
  frames: { front: [{ d: 0.6, ll: [6, -8], rl: [2, -2], lw: [0.25, -0.05], rw: [0.45, -0.1], eq: { a: 195 } }, { d: 0.6, ll: [2, -2], rl: [6, -8], lw: [0.25, -0.05], rw: [0.45, -0.1], eq: { a: 195 } }] } });
timer({ id: 'mudgar_circle_in', name: 'Mudgar inward circle', hi: 'मुगदर अंदर की ओर चक्कर', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 3, minWeek: 7, swing: true, single: true, whyTimer: 'मुगदर पीठ के पीछे – हाथ छुपते हैं, दिशा कैमरा नहीं बता सकता',
  mus: { p: ['lats', 'rearDelt', 'forearms'], s: ['obliques'], t: [] }, breath: 'पीछे साँस लो, आगे छोड़ो', easier: 'मुगदर पेंडुलम', harder: 'जोड़ी से', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'मुगदर सामने', en: 'Mudgar in front' }, { hi: 'सिर की ओर, अंदर से पीछे', en: 'Inward, behind the head' }, { hi: 'बाहर से सामने', en: 'Out and to the front' }], mistakes: ['कोहनी फैलाना', 'तेज़ झटका'],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.02, 0.4], rw: [0.02, 0.4], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [-0.3, -0.35], rw: [-0.2, -0.4], lb: 'up', rb: 'up', eq: { a: 10, back: true } }, { d: 0.8, ...WIDE, lw: [0.5, -0.1], rw: [0.6, -0.05], eq: { a: 120 } }] } });
timer({ id: 'mudgar_circle_out', name: 'Mudgar outward circle', hi: 'मुगदर बाहर की ओर चक्कर', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 3, minWeek: 7, swing: true, single: true, whyTimer: 'मुगदर पीठ के पीछे – हाथ छुपते हैं',
  mus: { p: ['lats', 'rearDelt', 'forearms'], s: ['obliques'], t: [] }, breath: 'पीछे साँस लो, आगे छोड़ो', easier: 'मुगदर पेंडुलम', harder: 'जोड़ी से', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'मुगदर सामने', en: 'Mudgar in front' }, { hi: 'बाहर से कंधे के पीछे', en: 'Out, behind the shoulder' }, { hi: 'अंदर से सामने', en: 'Back in front' }], mistakes: ['कोहनी फैलाना'],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.02, 0.4], rw: [0.02, 0.4], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [0.5, -0.1], rw: [0.6, -0.05], eq: { a: 120 } }, { d: 0.8, ...WIDE, lw: [0.3, -0.35], rw: [0.2, -0.4], lb: 'up', rb: 'up', eq: { a: -10, back: true } }] } });
timer({ id: 'mudgar_double', name: 'Mudgar double swing (advanced)', hi: 'मुगदर डबल स्विंग (एडवांस)', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 4, minWeek: 11, swing: true, pair: true, source: KEHOE('Exercise 15, both Inner Back Circles together'), whyTimer: 'दोनों मुगदर पीठ के पीछे – कैमरा नहीं देख सकता',
  mus: { p: ['lats', 'rearDelt', 'traps', 'forearms'], s: ['triceps', 'abs'], t: [] }, breath: 'लय में', easier: 'पहले बहुत हल्के वज़न से, या बारी-बारी स्विंग', harder: '—', standHi: 'सामने खड़े हो, पैर चौड़े',
  steps: [{ hi: 'दोनों छाती पर', en: 'Both at the chest' }, { hi: 'दोनों साथ पीछे गिराओ', en: 'Drop both behind' }, { hi: 'दोनों बाहर से सामने', en: 'Both out and to the front' }], mistakes: ['कमर पीछे झुकाना', 'थकान में करना'],
  frames: { front: [{ d: 0.7, ...WIDE, lw: [-0.24, 0.3], rw: [0.24, 0.3], lb: 'down', rb: 'down', eq: { al: 175, ar: 175 } }, { d: 0.7, ...WIDE, lw: [-0.32, -0.32], rw: [0.32, -0.32], lb: 'up', rb: 'up', eq: { al: 15, ar: 15, back: true } }, { d: 0.7, ...WIDE, lw: [-1.25, 0.15], rw: [1.25, 0.15], eq: { al: 80, ar: 80 } }] } });
add({ id: 'mudgar_squat', name: 'Squat with mudgar', hi: 'मुगदर के साथ स्क्वाट', icon: '🏏', eq: 'mudgar', sec: ['mudgar'], lvl: 3, minWeek: 7, single: true, tempo: 2.6, reps: [6, 8, 10, 12],
  pickHi: 'एक मुगदर छाती के सामने सीधा पकड़ो', standHi: 'कैमरे की तरफ़ मुँह करके', mus: { p: ['quads', 'glutes'], s: ['abs', 'forearms'], t: [] }, breath: 'नीचे साँस लो, ऊपर छोड़ो', easier: 'बिना मुगदर बैठक', harder: 'नीचे रुककर',
  steps: [{ hi: 'मुगदर छाती पर, सीधे खड़े', en: 'Mudgar at chest, stand tall' }, { hi: 'नीचे बैठो', en: 'Squat down' }],
  frames: SQUAT_FRAMES({ lw: [-0.02, 0.35], rw: [0.02, 0.35], lb: 'down', rb: 'down' }, { a: 180 }), det: SQUAT_DET() });

// ================= INDIAN CLUBS / JORI =================
// Checked against S. D. Kehoe, "The Indian Club Exercise" (1866, public domain, archive.org/details/indianclubexerci00kehorich).
// Its names: front circle = across the front of the body, side circle = beside the body like a wheel (both with a straight arm),
// back circle = behind the head with a bent arm, moulinet = a wrist circle with the elbow close. `source` is set only where the path matches the book's
// text. Not in the book: pendulum, cast, and every two-hand mudgar, gada and samtola move (samtola: see below).
const CLUB_T = (o) => timer({ eq: 'club', sec: ['clubs'], swing: true, pickHi: 'अब क्लब की जोड़ी उठाओ। अंगूठा हैंडल पर सीधा रखो।', standHi: 'कैमरे की तरफ़ मुँह करके खड़े हो', mus: { p: ['sideDelt', 'rearDelt', 'forearms'], s: ['traps', 'lats'], t: ['abs'] }, breath: 'ऊपर जाते समय साँस लो', ...o });
CLUB_T({ id: 'club_front_circles', name: 'Club side circles (like a wheel)', hi: 'क्लब साइड चक्कर (पहिए जैसा)', icon: '🪵', lvl: 2, minWeek: 3, source: KEHOE('Exercise 8, Side Circles'), view: 'side', whyTimer: 'क्लब का गोला कैमरे की तरफ़ घूमता है – सामने से नहीं दिखता', easier: 'एक हाथ से', harder: 'बारी-बारी, लगातार',
  steps: [{ hi: 'हाथ सीधे, क्लब नीचे', en: 'Arms straight, clubs down' }, { hi: 'आगे से ऊपर', en: 'Forward and up' }, { hi: 'पीछे से नीचे', en: 'Back and down' }], mistakes: ['कोहनी मोड़ना', 'कमर पीछे झुकाना'],
  frames: { side: [{ d: 0.6, ...STS, lw: [0, 1.15], rw: [0, 1.15], eq: { al: 0, ar: 0 } }, { d: 0.6, ...STS, lw: [1.12, 0], rw: [1.12, 0], eq: { al: 90, ar: 90 } }, { d: 0.6, ...STS, lw: [0.1, -1.12], rw: [0.1, -1.12], eq: { al: 180, ar: 180 } }, { d: 0.6, ...STS, lw: [-1.0, -0.2], rw: [-1.0, -0.2], eq: { al: 270, ar: 270 } }] } });
CLUB_T({ id: 'club_side_circles', name: 'Club front circles (one arm at a time)', hi: 'क्लब सामने का चक्कर (बारी-बारी)', icon: '🪵', lvl: 2, minWeek: 3, source: KEHOE('Outer Front Circle'), whyTimer: 'क्लब का गोला – हाथ की स्थिति से गिनती पक्की नहीं', easier: 'छोटे गोले', harder: 'उल्टी दिशा भी',
  steps: [{ hi: 'हाथ सीधा, क्लब नीचे', en: 'Arm straight, club down' }, { hi: 'बाहर से ऊपर', en: 'Out to the side and up' }, { hi: 'शरीर के सामने से नीचे', en: 'Down across the front of the body' }], mistakes: ['कोहनी मोड़ना', 'कंधे उचकाना'],
  frames: { front: [{ d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [0.5, 1.1], eq: { al: 10, ar: 10 } }, { d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [1.5, 0], eq: { al: 10, ar: 90 } }, { d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [0.5, -1.1], eq: { al: 10, ar: 180 } }, { d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [-0.5, 0], eq: { al: 10, ar: 270 } },
    { d: 0.6, ...ST, lw: [-0.5, 1.1], rw: [0.55, 1.05], eq: { al: 10, ar: 10 } }, { d: 0.6, ...ST, lw: [-1.5, 0], rw: [0.55, 1.05], eq: { al: 90, ar: 10 } }, { d: 0.6, ...ST, lw: [-0.5, -1.1], rw: [0.55, 1.05], eq: { al: 180, ar: 10 } }, { d: 0.6, ...ST, lw: [0.5, 0], rw: [0.55, 1.05], eq: { al: 270, ar: 10 } }] } });
CLUB_T({ id: 'club_mills', name: 'Club back circles (alternate)', hi: 'क्लब पीछे का चक्कर (बारी-बारी)', icon: '🪵', lvl: 2, minWeek: 3, source: KEHOE('Exercise 19, Inner Back Circle'), whyTimer: 'क्लब सिर के पीछे गिरता है – हाथ छुपते हैं', easier: 'एक हाथ से', harder: 'दोनों हाथ बारी-बारी, लगातार',
  steps: [{ hi: 'क्लब सामने, कंधे की ऊँचाई', en: 'Club in front at shoulder height' }, { hi: 'सिर के ऊपर से पीछे गिराओ', en: 'Over the head, let it drop behind' }, { hi: 'बाहर से सामने लाओ', en: 'Out and back to the front' }, { hi: 'अब दूसरा हाथ', en: 'Now the other arm' }], mistakes: ['कोहनी फैलाना', 'सिर आगे झुकाना'],
  frames: { front: [{ d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [0.35, 0.1], rb: 'down', eq: { al: 15, ar: 160 } }, { d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [-0.05, -0.4], rb: 'up', eq: { al: 15, ar: 320, backR: true } }, { d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [1.2, -0.3], eq: { al: 15, ar: 120 } }, { d: 0.6, ...ST, lw: [-0.35, 0.1], lb: 'down', rw: [0.55, 1.05], eq: { al: 160, ar: 15 } }, { d: 0.6, ...ST, lw: [0.05, -0.4], lb: 'up', rw: [0.55, 1.05], eq: { al: 320, ar: 15, backL: true } }, { d: 0.6, ...ST, lw: [-1.2, -0.3], rw: [0.55, 1.05], eq: { al: 120, ar: 15 } }] } });
CLUB_T({ id: 'club_parallel', name: 'Club parallel pattern', hi: 'क्लब साथ-साथ (पैरलल)', icon: '🪵', lvl: 3, minWeek: 7, source: KEHOE('Exercise 14, front half'), whyTimer: 'दोनों क्लब एक दिशा में – कैमरा पैटर्न नहीं पहचानता', easier: 'धीरे, छोटे गोले', harder: 'तेज़ लय',
  steps: [{ hi: 'दोनों क्लब एक तरफ़', en: 'Both clubs to one side' }, { hi: 'ऊपर से साथ घुमाओ', en: 'Over the top together' }, { hi: 'दूसरी तरफ़ नीचे', en: 'Down on the other side' }], mistakes: ['क्लब टकराना'],
  frames: { front: [{ d: 0.7, ...ST, lw: [-1.3, 0.2], rw: [-0.2, 0.35], lb: 'down', rb: 'down', eq: { al: 80, ar: -80 } }, { d: 0.7, ...ST, lw: [-0.4, -1.05], rw: [0.4, -1.05], eq: { al: 180, ar: 180 } }, { d: 0.7, ...ST, lw: [0.2, 0.35], rw: [1.3, 0.2], lb: 'down', rb: 'down', eq: { al: -80, ar: 80 } }] } });
CLUB_T({ id: 'club_alt', name: 'Club alternate pattern', hi: 'क्लब बारी-बारी पैटर्न', icon: '🪵', lvl: 3, minWeek: 7, whyTimer: 'दोनों हाथ अलग चाल – कैमरा पैटर्न नहीं गिनता', easier: 'एक हाथ', harder: 'तेज़ लय',
  steps: [{ hi: 'एक हाथ ऊपर, दूसरा नीचे', en: 'One up, one down' }, { hi: 'जगह बदलो, गोल घुमाते हुए', en: 'Switch, circling' }], mistakes: ['रुक-रुक कर करना'],
  frames: { front: [{ d: 0.7, ...ST, lw: [-0.75, -0.95], rw: [0.55, 1.05], eq: { al: 175, ar: 15 } }, { d: 0.7, ...ST, lw: [-0.55, 1.05], rw: [0.75, -0.95], eq: { al: 15, ar: 175 } }] } });
CLUB_T({ id: 'club_cast', name: 'Behind-the-head cast', hi: 'सिर के पीछे कास्ट', icon: '🪵', lvl: 3, minWeek: 7, whyTimer: 'क्लब सिर के पीछे गिरता है – हाथ छुपते हैं', easier: 'क्लब चक्कर (बारी-बारी)', harder: 'दोनों हाथ बारी-बारी, बिना रुके',
  steps: [{ hi: 'क्लब सामने सीधा', en: 'Club upright in front' }, { hi: 'सिर के पीछे गिराओ', en: 'Drop it behind the head' }, { hi: 'झटके से आगे सीधा ऊपर', en: 'Cast it forward and up' }], mistakes: ['गर्दन से टकराना – धीरे करो', 'कमर झुकाना'],
  frames: { front: [{ d: 0.7, ...ST, lw: [-0.55, 1.05], rw: [0.3, 0.05], rb: 'down', eq: { al: 15, ar: 175 } }, { d: 0.7, ...ST, lw: [-0.55, 1.05], rw: [0.15, -0.35], rb: 'up', eq: { al: 15, ar: 350, backR: true } }, { d: 0.7, ...ST, lw: [-0.55, 1.05], rw: [0.5, -1.0], eq: { al: 15, ar: 175 } }] } });
timer({ id: 'flow_clubs', name: 'Club flow (big + back circles)', hi: 'क्लब फ़्लो (बड़े + पीछे के चक्कर)', icon: '⚡', eq: 'club', sec: ['modern', 'clubs'], lvl: 4, minWeek: 11, swing: true, secs: [60, 60, 90, 90], whyTimer: 'कॉम्बो फ़्लो – टाइमर से',
  pickHi: 'अब क्लब की जोड़ी उठाओ। अंगूठा हैंडल पर सीधा रखो।', standHi: 'सामने खड़े हो', mus: { p: ['sideDelt', 'rearDelt', 'forearms', 'lats'], s: ['traps', 'obliques'], t: ['abs'] }, breath: 'लय में', easier: 'सिर्फ़ चक्कर', harder: 'तेज़ लय',
  steps: [{ hi: 'दो चक्कर हर हाथ', en: 'Two circles each arm' }, { hi: 'दो पीछे के चक्कर हर हाथ', en: 'Two back circles each arm' }], mistakes: ['थकान में फ़ॉर्म बिगड़ना'],
  frames: { front: [{ d: 0.55, ...ST, lw: [-0.55, 1.05], rw: [0.55, 1.05], eq: { al: 15, ar: 15 } }, { d: 0.55, ...ST, lw: [-0.55, 1.05], rw: [0.75, -0.95], eq: { al: 15, ar: 175 } }, { d: 0.6, ...ST, lw: [-0.55, 1.05], rw: [0.15, -0.35], rb: 'up', eq: { al: 15, ar: 340, backR: true } }, { d: 0.7, ...ST, lw: [-0.55, 1.05], rw: [1.35, 0.05], eq: { al: 15, ar: 95 } }] } });

// ================= SAMTOLA =================
// Technique learned from the written lectures 1–8 of Mugdar House's samtola course (mugdarhouse.in/blogs/news, read 2026-12-28; their videos were not seen):
// 1 swing and warm-ups, 2 back and front squat, 4 swing with squat, 5 swing with half squat, 6 clean and press, 7 biceps / triceps, 8 pull over.
// `source` is set only where the lecture describes the movement. The words, order and drawings here are our own.
// Lecture 3 (the swing carried on behind the body) is not clear enough in writing, so it is not included.
// The low side swing and the twist are only NAMED in samtola plans we found (Mugdar House course list, thegreatindianworkout.com 6-week plan) – no `source`.
add({ id: 'samtola_front_squat', name: 'Samtola front squat', hi: 'समतोला फ़्रंट स्क्वाट', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 3, minWeek: 7, tempo: 2.6, reps: [6, 8, 10, 12], source: SAMCOURSE(2),
  pickHi: 'समतोला कंधों के सामने टिकाओ, कोहनी आगे', standHi: 'कैमरे की तरफ़ मुँह करके', mus: { p: ['quads', 'glutes'], s: ['abs', 'lowerBack'], t: ['frontDelt'] }, breath: 'नीचे साँस लो, ऊपर छोड़ो', easier: 'समतोला स्क्वाट (छाती पर)', harder: 'नीचे 2 सेकंड',
  steps: [{ hi: 'समतोला कंधों पर, कोहनी ऊपर', en: 'Samtola on the shoulders, elbows up' }, { hi: 'सीधे नीचे बैठो', en: 'Squat straight down' }],
  frames: SQUAT_FRAMES({ lw: [-0.38, -0.02], rw: [0.38, -0.02], lb: 'down', rb: 'down' }, { a: 90 }), det: SQUAT_DET() });
timer({ id: 'samtola_lunge', name: 'Samtola lunge', hi: 'समतोला लंज', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 3, minWeek: 7, view: 'side', whyTimer: 'एक पैर आगे-पीछे – पक्की गिनती नहीं',
  pickHi: 'समतोला छाती पर पकड़ो', standHi: 'साइड से खड़े हो', mus: { p: ['quads', 'glutes'], s: ['hamstrings', 'adductors'], t: ['abs'] }, breath: 'नीचे साँस लो', easier: 'बिना समतोला', harder: 'चलते हुए',
  steps: [{ hi: 'समतोला छाती पर', en: 'Samtola at chest' }, { hi: 'एक कदम आगे, दोनों घुटने 90°', en: 'Step forward, both knees 90°' }, { hi: 'वापस, फिर दूसरा पैर', en: 'Back, then other leg' }], mistakes: ['आगे का घुटना अंदर गिरना'],
  frames: { side: [{ d: 1.2, ...STS, lw: [0.3, 0.3], rw: [0.3, 0.3], eq: { a: 90 } }, { d: 1.2, ll: [70, -75], rl: [-35, -60], lw: [0.3, 0.3], rw: [0.3, 0.3], eq: { a: 90 } }] } });
timer({ id: 'samtola_row', name: 'Samtola bent-over row', hi: 'समतोला बेंट-ओवर रो', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 2, minWeek: 3, view: 'side', whyTimer: 'झुकी हुई पीठ में कोहनी का खिंचाव – साइड कैमरा भी पक्का नहीं',
  pickHi: 'समतोला जांघों के सामने पकड़ो', standHi: 'साइड से खड़े हो', mus: { p: ['lats', 'rhomboids'], s: ['biceps', 'rearDelt', 'lowerBack'], t: ['forearms'] }, breath: 'खींचते समय छोड़ो', easier: 'कम झुककर', harder: 'ऊपर 1 सेकंड रोककर',
  steps: [{ hi: 'कमर सीधी, आगे झुको', en: 'Hinge, flat back' }, { hi: 'समतोला पेट की ओर खींचो', en: 'Pull to the belly' }, { hi: 'धीरे नीचे', en: 'Lower slowly' }], mistakes: ['कमर गोल करना', 'झटके से खींचना'],
  frames: { side: [{ d: 1, t: 60, ll: [10, -18], rl: [10, -18], x: -0.3, lw: [0.02, 1.12], rw: [0.02, 1.12], eq: { a: 90 } }, { d: 1.2, t: 60, ll: [10, -18], rl: [10, -18], x: -0.3, lw: [-0.2, 0.6], rw: [-0.2, 0.6], lb: 'back', rb: 'back', eq: { a: 90 } }] } });
timer({ id: 'samtola_clean', name: 'Samtola clean', hi: 'समतोला क्लीन', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 3, minWeek: 7, view: 'side', whyTimer: 'तेज़ तकनीकी मूव – पहले कोच से सीखें, कैमरा नहीं परखता',
  pickHi: 'समतोला जांघों के सामने', standHi: 'साइड से खड़े हो', mus: { p: ['glutes', 'hamstrings', 'traps'], s: ['quads', 'frontDelt', 'forearms'], t: ['abs'] }, breath: 'उठाने से पहले साँस भरो', easier: 'डेडलिफ़्ट + कंधे तक (धीरे)', harder: 'क्लीन + प्रेस',
  steps: [{ hi: 'घुटनों तक झुको', en: 'Hinge to the knees' }, { hi: 'कूल्हों से झटका, समतोला ऊपर', en: 'Drive the hips, pull up' }, { hi: 'कंधों पर पकड़ो', en: 'Catch at the shoulders' }], mistakes: ['हाथों से खींचना', 'कमर गोल'],
  frames: { side: [{ d: 1, t: 55, ll: [30, -50], rl: [30, -50], x: -0.25, lw: [0.05, 1.1], rw: [0.05, 1.1], eq: { a: 90 } }, { d: 0.6, ...STS, heel: 0.6, lw: [0.15, 0.4], rw: [0.15, 0.4], eq: { a: 90 } }, { d: 1.2, ...STS, lw: [0.2, -0.02], rw: [0.2, -0.02], eq: { a: 90 } }] } });
timer({ id: 'samtola_halo', name: 'Samtola halo', hi: 'समतोला हेलो (सिर के चारों ओर)', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 3, minWeek: 7, whyTimer: 'सिर के पीछे घुमाना – हाथ छुपते हैं',
  pickHi: 'समतोला दोनों हाथों से बीच में पकड़ो', standHi: 'सामने खड़े हो', mus: { p: ['sideDelt', 'traps', 'triceps'], s: ['abs', 'obliques'], t: [] }, breath: 'सामान्य', easier: 'छोटा घेरा', harder: 'धीरे, दोनों दिशा',
  steps: [{ hi: 'समतोला छाती के सामने', en: 'Samtola in front of the chest' }, { hi: 'सिर के एक ओर से पीछे', en: 'Around one side, behind the head' }, { hi: 'दूसरी ओर से सामने', en: 'Back round the other side' }], mistakes: ['सिर झुकाना', 'कमर मोड़ना'],
  frames: { front: [{ d: 0.9, ...ST, lw: [-0.15, 0.2], rw: [0.15, 0.2], lb: 'down', rb: 'down', eq: { a: 90 } }, { d: 0.9, ...ST, lw: [0.3, -0.45], rw: [0.55, -0.35], eq: { a: 70 } }, { d: 0.9, ...ST, lw: [-0.12, -0.5], rw: [0.12, -0.5], lb: 'up', rb: 'up', eq: { a: 90, back: true } }, { d: 0.9, ...ST, lw: [-0.55, -0.35], rw: [-0.3, -0.45], eq: { a: 110 } }] } });
timer({ id: 'samtola_twist', name: 'Samtola standing twist', hi: 'समतोला खड़े होकर ट्विस्ट', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 3, minWeek: 7, whyTimer: 'घुमाव कैमरे की दिशा में होता है – 2D में नहीं दिखता',
  pickHi: 'समतोला कंधों के पीछे टिकाओ', standHi: 'सामने खड़े हो', mus: { p: ['obliques'], s: ['abs', 'lowerBack'], t: [] }, breath: 'घूमते समय छोड़ो', easier: 'बिना समतोला, हाथ छाती पर', harder: 'धीमा और रुककर',
  steps: [{ hi: 'समतोला कंधों पर, कूल्हे सीधे', en: 'Samtola on the shoulders, hips square' }, { hi: 'ऊपर का शरीर एक ओर घुमाओ', en: 'Turn the upper body one way' }, { hi: 'दूसरी ओर', en: 'Other way' }], mistakes: ['झटके से घुमाना', 'कूल्हे भी घुमाना'],
  frames: { front: [{ d: 1, ...WIDE, lw: [-0.7, -0.2], rw: [0.7, -0.2], lb: 'up', rb: 'up', eq: { a: 90 } }, { d: 1, ...WIDE, lw: [-0.4, -0.18], rw: [0.4, -0.22], lb: 'up', rb: 'up', eq: { a: 95 } }, { d: 1, ...WIDE, lw: [-0.7, -0.2], rw: [0.7, -0.2], lb: 'up', rb: 'up', eq: { a: 90 } }] } });
add({ id: 'samtola_side_bend', name: 'Samtola side bend (light)', hi: 'समतोला साइड बेंड (हल्का)', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 2, minWeek: 3, tempo: 2.6, reps: [6, 8, 10, 10],
  pickHi: 'समतोला सिर के ऊपर, हाथ सीधे (हल्का रखो)', standHi: 'कैमरे की तरफ़ मुँह करके, पैर खुले', mus: { p: ['obliques'], s: ['lats', 'sideDelt'], t: ['abs'] }, breath: 'झुकते समय छोड़ो', easier: 'समतोला छाती पर', harder: 'धीरे, 2 सेकंड रुककर',
  steps: [{ hi: 'सीधे खड़े', en: 'Stand tall' }, { hi: 'एक तरफ़ झुको', en: 'Bend to one side' }, { hi: 'दूसरी तरफ़', en: 'Bend to the other side' }],
  frames: { front: [{ d: 0.9, ...WIDE, lw: [-0.4, -1.1], rw: [0.4, -1.1], eq: { a: 90 } }, { d: 0.9, ...WIDE, t: -18, lw: [-0.4, -1.1], rw: [0.4, -1.1], eq: { a: 72 } }, { d: 0.9, ...WIDE, lw: [-0.4, -1.1], rw: [0.4, -1.1], eq: { a: 90 } }, { d: 0.9, ...WIDE, t: 18, lw: [-0.4, -1.1], rw: [0.4, -1.1], eq: { a: 108 } }] },
  det: { sides: ['c'], need: ['torso'], minRep: 1.4, maxRep: 12,
    phases: [
      { id: 'mid', en: 'Stand tall', hi: 'सीधे', test: (m) => Math.abs(m.tilt) < 0.1 },
      { id: 'b1', en: 'Bend to one side', hi: 'एक तरफ़ झुको', backT: 2.2, test: (m) => Math.abs(m.tilt) > 0.24, enter: (m, s, tr) => { tr.memo.dir = Math.sign(m.tilt); } },
      { id: 'b2', en: 'Other side', hi: 'दूसरी तरफ़', test: (m, s, tr) => Math.abs(m.tilt) > 0.24 && Math.sign(m.tilt) === -tr.memo.dir },
    ], faults: [{ id: 'fwd', sev: 1, en: "Don't lean forward", hi: 'आगे मत झुको, सिर्फ़ साइड', test: (m) => m.lean > 30 && m.view === 'side', part: [11, 12], arrow: () => [0, -1], at: 'sm' }] } });

const SAM_T = (o) => timer({ icon: '🏋️', eq: 'samtola', sec: ['samtola'], pickHi: 'समतोला जांघों के सामने पकड़ो, हथेली नीचे की तरफ़', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे से थोड़े ज़्यादा खुले', ...o });
const SAM_SW = (o) => SAM_T({ swing: true, whyTimer: 'समतोला सिर के पीछे से जाता है – हाथ छुपते हैं', breath: 'साँस मत रोको, लय में लेते रहो', ...o });
const SF = (l, r, a, x) => ({ d: 0.7, ...WIDE, lw: l, rw: r, eq: { a }, ...x });
const SAM_ROUND = [SF([0.3, 0.95], [0.75, 0.85], 80), SF([0.2, -0.3], [0.75, -0.4], 100), SF([-0.35, -0.42], [0.35, -0.42], 90, { lb: 'up', rb: 'up', eq: { a: 90, back: true } }), SF([-0.75, -0.4], [-0.2, -0.3], 80), SF([-0.75, 0.85], [-0.3, 0.95], 100)];
const SAM_SQ = { d: 0.8, ll: [24, -44], rl: [24, -44], tf: 0.4, lw: [-0.35, 0.5], rw: [0.35, 0.5], eq: { a: 90 } };
SAM_SW({ id: 'samtola_swing', name: 'Samtola traditional swing', hi: 'समतोला पारंपरिक स्विंग (कंधे से कंधे)', lvl: 2, minWeek: 3, source: SAMCOURSE(1), mus: { p: ['rearDelt', 'sideDelt', 'lats', 'traps'], s: ['obliques', 'triceps', 'forearms'], t: ['abs', 'glutes'] }, easier: 'समतोला हेलो, छोटा घेरा', harder: 'आधी बैठक के साथ स्विंग',
  steps: [{ hi: 'एक तरफ़ नीचे हल्का झूला', en: 'Small swing low on one side' }, { hi: 'उसी कंधे के ऊपर से सिर के पीछे', en: 'Up over that shoulder, behind the head' }, { hi: 'दूसरे कंधे से आगे, नीचे लाकर रोको', en: 'Over the other shoulder, down and under control' }], mistakes: ['छाती आगे गिराना', 'कलाई मोड़ना', 'शुरू में ही पूरा घेरा ज़ोर से लगाना'],
  frames: { front: [...SAM_ROUND, SAM_ROUND[3], SAM_ROUND[2], SAM_ROUND[1]] } });
SAM_T({ id: 'samtola_side_swing', name: 'Samtola side swing (side to side)', hi: 'समतोला साइड स्विंग (इधर-उधर)', lvl: 2, minWeek: 3, swing: true, whyTimer: 'समतोला तेज़ी से शरीर के सामने घूमता है – गिनती पक्की नहीं', breath: 'ऊपर जाते समय साँस छोड़ो', mus: { p: ['obliques', 'glutes'], s: ['frontDelt', 'abs', 'forearms'], t: ['lowerBack', 'hamstrings'] }, easier: 'घुटने की ऊँचाई तक छोटा झूला', harder: 'कंधे की ऊँचाई तक, धीरे',
  steps: [{ hi: 'बीच में नीचे, घुटने हल्के मुड़े', en: 'Low in the middle, knees soft' }, { hi: 'कूल्हे घुमाकर एक तरफ़ ऊपर', en: 'Turn the hips, swing up to one side' }, { hi: 'दूसरी तरफ़', en: 'To the other side' }], mistakes: ['सिर्फ़ कमर मरोड़ना, कूल्हे और एड़ी भी घुमाओ', 'हाथों से खींचना', 'कमर गोल करना'],
  frames: { front: [SF([-0.35, 1.0], [0.35, 1.0], 90), SF([0.4, 0.5], [1.0, 0.3], 72), SF([-0.35, 1.0], [0.35, 1.0], 90), SF([-1.0, 0.3], [-0.4, 0.5], 108)] } });
SAM_T({ id: 'samtola_overhead_sway', name: 'Samtola overhead side to side', hi: 'समतोला सिर के ऊपर, दाएँ-बाएँ', lvl: 2, minWeek: 3, source: SAMCOURSE('1, warm-up'), whyTimer: 'समतोला चेहरे के पास से जाता है – हाथ की गिनती पक्की नहीं', pickHi: 'हल्का समतोला सिर के ऊपर उठाओ, हथेली आगे की तरफ़', breath: 'नीचे लाते समय साँस लो, ऊपर जाते समय छोड़ो', mus: { p: ['lats', 'triceps'], s: ['sideDelt', 'obliques'], t: ['abs', 'traps'] }, easier: 'थोड़ा ही नीचे लाओ', harder: 'नीचे 1 सेकंड रोककर',
  steps: [{ hi: 'सिर के ऊपर, हाथ V जैसे', en: 'Overhead, arms in a V' }, { hi: 'एक तरफ़ लाओ, कोहनी पसली की ओर', en: 'Down to one side, elbow towards the ribs' }, { hi: 'दूसरी तरफ़', en: 'To the other side' }], mistakes: ['हाथों का V खोलना-बंद करना', 'कलाई मोड़ना', 'कमर पीछे झुकाना'],
  frames: { front: [SF([-0.45, -1.1], [0.45, -1.1], 90), SF([0.0, -1.05], [0.75, -0.45], 125), SF([-0.45, -1.1], [0.45, -1.1], 90), SF([-0.75, -0.45], [0.0, -1.05], 55)] } });
SAM_SW({ id: 'samtola_swing_half', name: 'Samtola swing with half baithak', hi: 'समतोला स्विंग + आधी बैठक', lvl: 3, minWeek: 7, source: SAMCOURSE(5), mus: { p: ['rearDelt', 'sideDelt', 'quads', 'glutes'], s: ['lats', 'obliques', 'traps'], t: ['abs', 'forearms'] }, easier: 'समतोला पारंपरिक स्विंग', harder: 'पूरी बैठक के साथ स्विंग',
  steps: [{ hi: 'कंधे के ऊपर से सिर के पीछे', en: 'Over the shoulder, behind the head' }, { hi: 'दूसरे कंधे से आगे', en: 'Forward over the other shoulder' }, { hi: 'उसी तरफ़ आधी बैठक', en: 'Half squat towards that side' }], mistakes: ['ज़बरदस्ती ज़्यादा नीचे जाना', 'घुटना अंदर गिरना', 'लय तोड़ना'],
  frames: { front: [{ ...SAM_ROUND[0], ll: [14, -20], rl: [18, -30], tf: 0.7 }, ...SAM_ROUND.slice(1, 4), { ...SAM_ROUND[4], ll: [18, -30], rl: [14, -20], tf: 0.7 }, SAM_ROUND[3], SAM_ROUND[2], SAM_ROUND[1]] } });
SAM_SW({ id: 'samtola_swing_squat', name: 'Samtola swing with squat', hi: 'समतोला स्विंग + पूरी बैठक', lvl: 3, minWeek: 7, source: SAMCOURSE(4), standHi: 'कैमरे की तरफ़ मुँह करके, पैर चौड़े और पंजे बाहर', mus: { p: ['quads', 'glutes', 'rearDelt', 'sideDelt'], s: ['adductors', 'lats', 'traps'], t: ['abs', 'lowerBack'] }, easier: 'आधी बैठक के साथ स्विंग', harder: 'नीचे 1 सेकंड रुककर',
  steps: [{ hi: 'कंधे के ऊपर से सिर के पीछे', en: 'Over the shoulder, behind the head' }, { hi: 'समतोला सामने आते ही नीचे बैठो', en: 'Squat as it comes to the front' }, { hi: 'पैरों से उठो, स्विंग जारी', en: 'Rise with the legs, keep swinging' }], mistakes: ['घुटने अंदर गिरना', 'कमर से झुकना', 'स्विंग में जल्दबाज़ी'],
  frames: { front: [...SAM_ROUND.slice(1, 4), SAM_SQ, SAM_ROUND[4], SAM_ROUND[3], SAM_ROUND[2], SAM_ROUND[1], SAM_SQ, SAM_ROUND[0]] } });
SAM_T({ id: 'samtola_clean_press', name: 'Samtola clean and press', hi: 'समतोला क्लीन + प्रेस', lvl: 3, minWeek: 7, view: 'side', source: SAMCOURSE(6), whyTimer: 'तेज़ तकनीकी मूव – पहले कोच से सीखें, कैमरा नहीं परखता', standHi: 'साइड से खड़े हो', mus: { p: ['glutes', 'hamstrings', 'frontDelt', 'sideDelt'], s: ['quads', 'traps', 'triceps'], t: ['abs', 'forearms'] }, breath: 'उठाने से पहले साँस भरो, ऊपर धकेलते समय छोड़ो', easier: 'पहले सिर्फ़ क्लीन', harder: 'धीरे-धीरे नीचे लाओ',
  steps: [{ hi: 'घुटने मोड़कर पैरों के सामने नीचे', en: 'Bend the knees, samtola low in front of the legs' }, { hi: 'पैरों से उठो, समतोला छाती तक', en: 'Rise with the legs, samtola to the chest' }, { hi: 'बिना रुके सिर के ऊपर', en: 'Straight on overhead' }], mistakes: ['घुटने सीधे अकड़ाकर रखना', 'कमर गोल', 'नीचे से ही कोहनी मोड़ना'],
  frames: { side: [...MOVES.samtola_clean.frames.side, { d: 1.2, ...STS, lw: [0.02, -1.12], rw: [0.02, -1.12], eq: { a: 90 } }] } });
add({ id: 'samtola_back_squat', name: 'Samtola back squat', hi: 'समतोला बैक स्क्वाट (कंधों के पीछे)', icon: '🏋️', eq: 'samtola', sec: ['samtola'], lvl: 2, minWeek: 3, tempo: 2.6, reps: [8, 10, 12, 15], source: SAMCOURSE(2),
  pickHi: 'समतोला कंधों के पीछे टिकाओ, गर्दन पर नहीं', standHi: 'कैमरे की तरफ़ मुँह करके', mus: { p: ['quads', 'glutes'], s: ['hamstrings', 'adductors', 'lowerBack'], t: ['abs', 'calves'] }, breath: 'नीचे साँस लो, ऊपर छोड़ो', easier: 'समतोला स्क्वाट (छाती पर)', harder: 'नीचे 2 सेकंड',
  steps: [{ hi: 'समतोला कंधों के पीछे, छाती ऊपर', en: 'Samtola behind the shoulders, chest up' }, { hi: 'पहले कूल्हे, फिर घुटने, नीचे बैठो', en: 'Hips first, then knees, squat down' }],
  frames: SQUAT_FRAMES({ lw: [-0.5, -0.1], rw: [0.5, -0.1], lb: 'down', rb: 'down' }, { a: 90, back: true }), det: SQUAT_DET({ need: ['torso', 'legs'] }) }); // the hands are behind the shoulders
SAM_T({ id: 'samtola_curl', name: 'Samtola biceps curl', hi: 'समतोला बाइसेप्स कर्ल', lvl: 2, minWeek: 3, view: 'side', source: SAMCOURSE(7), whyTimer: 'समतोला के गोले हाथ और कोहनी ढक लेते हैं', pickHi: 'समतोला जांघों के सामने पकड़ो, हथेली ऊपर की तरफ़', standHi: 'साइड से खड़े हो', mus: { p: ['biceps'], s: ['forearms'], t: ['abs', 'frontDelt'] }, breath: 'ऊपर लाते समय साँस छोड़ो', easier: 'आधी ऊँचाई तक', harder: '3 सेकंड में नीचे',
  steps: [{ hi: 'हाथ नीचे, हथेली ऊपर की तरफ़', en: 'Arms down, palms up' }, { hi: 'सिर्फ़ कोहनी मोड़कर ऊपर', en: 'Bend only the elbows, lift' }, { hi: 'धीरे नीचे', en: 'Lower slowly' }], mistakes: ['कोहनी आगे ले जाना', 'शरीर झुलाना'],
  frames: { side: [{ d: 1, ...STS, lw: [0.1, 1.08], rw: [0.1, 1.08], eq: { a: 90 } }, { d: 1, ...STS, lw: [0.42, 0.15], rw: [0.42, 0.15], lb: 'back', rb: 'back', eq: { a: 90 } }] } });
SAM_T({ id: 'samtola_triceps', name: 'Samtola triceps (behind the head)', hi: 'समतोला ट्राइसेप्स (सिर के पीछे)', lvl: 3, minWeek: 7, view: 'side', source: SAMCOURSE(7), whyTimer: 'सिर के पीछे जाता है – हाथ छुपते हैं', pickHi: 'हल्का समतोला सिर के ऊपर उठाओ, हथेली आगे की तरफ़', standHi: 'साइड से खड़े हो', mus: { p: ['triceps'], s: ['frontDelt', 'traps'], t: ['abs'] }, breath: 'नीचे लाते समय साँस लो, ऊपर जाते समय छोड़ो', easier: 'थोड़ा ही नीचे लाओ', harder: '3 सेकंड में नीचे',
  steps: [{ hi: 'सिर के ऊपर, हाथ सीधे', en: 'Overhead, arms straight' }, { hi: 'कोहनी मोड़कर सिर के पीछे', en: 'Bend the elbows, lower it behind the head' }], mistakes: ['कमर पीछे झुकाना', 'कोहनियाँ ज़बरदस्ती अंदर दबाना', 'सिर से टकराना, धीरे करो'],
  frames: { side: [{ d: 1.1, ...STS, lw: [0.05, -1.12], rw: [0.05, -1.12], eq: { a: 90 } }, { d: 1.1, ...STS, lw: [-0.3, -0.45], rw: [-0.3, -0.45], lb: 'up', rb: 'up', eq: { a: 90 } }] } });
SAM_T({ id: 'samtola_pullover', name: 'Samtola pull over (lying down)', hi: 'समतोला पुल ओवर (लेटकर)', lvl: 3, minWeek: 7, view: 'side', source: SAMCOURSE(8), whyTimer: 'पीठ के बल लेटकर – कैमरा शरीर नहीं पहचानता', pickHi: 'पीठ के बल लेटो, घुटने मोड़ो। हल्का समतोला छाती के ऊपर पकड़ो', standHi: 'पैर ज़मीन पर टिके, सिर के पीछे जगह खाली', mus: { p: ['lats', 'chest'], s: ['triceps', 'abs'], t: ['obliques'] }, breath: 'पीछे ले जाते समय साँस लो, वापस लाते समय छोड़ो', easier: 'कोहनी हल्की मोड़कर, थोड़ा ही पीछे', harder: 'पीछे 1 सेकंड रोककर',
  steps: [{ hi: 'समतोला छाती के ऊपर, हाथ सीधे', en: 'Samtola above the chest, arms straight' }, { hi: 'धीरे सिर के पीछे, ज़मीन से ऊपर रोको', en: 'Slowly back over the head, stop above the floor' }, { hi: 'वापस छाती के ऊपर', en: 'Back above the chest' }], mistakes: ['कमर ज़मीन से उठाना', 'समतोला ज़मीन तक गिराना', 'भारी समतोला से शुरू करना'],
  frames: { side: [{ d: 1.5, t: -90, ll: [150, -120], rl: [150, -120], lw: [0, -1.1], rw: [0, -1.1], eq: { a: 90 } }, { d: 1.5, t: -90, ll: [150, -120], rl: [150, -120], lw: [-1.0, -0.4], rw: [-1.0, -0.4], eq: { a: 90 } }] } });

// ================= DESI BODYWEIGHT =================
const D = MOVES.dand.det;
add({ id: 'dand_knee', name: 'Knee dand', hi: 'घुटनों वाला दंड', icon: '🐍', eq: 'none', sec: ['desi'], lvl: 1, view: 'side', tempo: 2.6, reps: [5, 6, 8, 10],
  pickHi: 'सामान रख दो। घुटनों के बल दंड', standHi: 'फ़ोन ज़मीन के पास, साइड में 2 मीटर दूर', mus: MOVES.dand.mus, breath: MOVES.dand.breath, easier: 'हाथ बेंच/दीवार पर (इनक्लाइन)', harder: 'पूरा दंड',
  steps: MOVES.dand.steps, frames: { side: MOVES.dand.frames.side.map(f => ({ ...f, ll: [f.ll[0] + 30, -85], rl: [f.rl[0] + 30, -85] })) }, det: { ...D } });
timer({ id: 'dand_incline', name: 'Incline dand (hands on a bench)', hi: 'इनक्लाइन दंड (हाथ बेंच पर)', icon: '🐍', sec: ['desi'], lvl: 1, view: 'side', whyTimer: 'हाथ ऊँची जगह पर – पोज़ अलग, गिनती पक्की नहीं',
  mus: MOVES.dand.mus, breath: MOVES.dand.breath, easier: 'दीवार पर हाथ', harder: 'घुटनों वाला दंड', standHi: 'साइड से',
  steps: [{ hi: 'हाथ बेंच पर, कूल्हे ऊपर', en: 'Hands on a bench, hips high' }, { hi: 'छाती बेंच के पास से आगे', en: 'Swoop low' }, { hi: 'छाती ऊपर', en: 'Chest up' }], mistakes: ['कोहनी बाहर फैलाना'],
  frames: { side: [{ d: 1, t: 100, ll: [-30, 0], rl: [-30, 0], lw: [0.2, 0.7], rw: [0.2, 0.7] }, { d: 1, t: 70, ll: [-55, 0], rl: [-55, 0], lw: [0.3, 0.45], rw: [0.3, 0.45], lb: 'back', rb: 'back' }, { d: 1, t: 35, ll: [-75, 0], rl: [-75, 0], x: 0.2, lw: [0.3, 0.95], rw: [0.3, 0.95] }] } });
add({ id: 'hanuman_dand', name: 'Hanuman dand', hi: 'हनुमान दंड', icon: '🐒', eq: 'none', sec: ['desi', 'uttar'], lvl: 4, minWeek: 11, view: 'side', tempo: 3, reps: [4, 6, 8, 10],
  pickHi: 'सामान रख दो। हनुमान दंड – एक पैर आगे', standHi: 'फ़ोन ज़मीन के पास, साइड में', mus: { p: ['chest', 'triceps', 'quads'], s: ['hamstrings', 'glutes', 'abs'], t: [] }, breath: MOVES.dand.breath, easier: 'पूरा दंड', harder: 'पैर बदलकर लगातार',
  steps: [{ hi: 'एक पैर हाथों के पास आगे, कूल्हे ऊपर', en: 'One foot forward, hips high' }, { hi: 'छाती नीचे से आगे', en: 'Swoop low' }, { hi: 'छाती ऊपर', en: 'Chest up' }],
  frames: { side: MOVES.dand.frames.side.map(f => ({ ...f, rl: [f.rl[0] + 70, -100] })) }, det: { ...D } });
add({ id: 'baithak_support', name: 'Supported baithak', hi: 'सहारे वाली बैठक', icon: '🦵', eq: 'none', sec: ['desi'], lvl: 1, tempo: 2, reps: [8, 12, 15, 20],
  pickHi: 'सामान रख दो। कुर्सी या दीवार पकड़कर बैठक', standHi: 'कैमरे की तरफ़ मुँह करके', mus: MOVES.baithak.mus, breath: MOVES.baithak.breath, easier: 'आधी बैठक', harder: 'पूरी बैठक',
  steps: [{ hi: 'सहारा पकड़कर सीधे खड़े', en: 'Hold support, stand tall' }, { hi: 'नीचे बैठो', en: 'Squat down' }],
  frames: SQUAT_FRAMES({ lw: [-0.3, 0.3], rw: [0.3, 0.3], lb: 'down', rb: 'down' }), det: SQUAT_DET() });
timer({ id: 'sapate', name: 'Sapate (dand + baithak combo)', hi: 'सपाटे (दंड + बैठक)', icon: '🔥', sec: ['desi', 'uttar'], lvl: 3, minWeek: 7, view: 'side', secs: [45, 60, 60, 90], whyTimer: 'खड़े से ज़मीन तक का कॉम्बो – एक कैमरा पूरा नहीं परख सकता',
  mus: { p: ['quads', 'chest', 'triceps'], s: ['glutes', 'abs', 'frontDelt'], t: ['calves'] }, breath: 'लय में', easier: 'बैठक + घुटनों वाला दंड', harder: 'तेज़ लय', standHi: 'फ़ोन साइड में',
  steps: [{ hi: 'एक बैठक', en: 'One baithak' }, { hi: 'हाथ ज़मीन पर, पैर पीछे', en: 'Hands down, feet back' }, { hi: 'एक दंड', en: 'One dand' }, { hi: 'पैर आगे, खड़े', en: 'Feet in, stand' }], mistakes: ['थकान में कमर गिरना'],
  frames: { side: [{ d: 0.8, ...STS, lw: [1.1, 0.1], rw: [1.1, 0.1] }, { d: 0.8, t: 20, ll: [95, -135], rl: [95, -135], heel: 1, lw: [0.3, 1.0], rw: [0.3, 1.0] }, { d: 0.8, t: 128, ll: [-38, 0], rl: [-38, 0], lw: [0.15, 0.95], rw: [0.15, 0.95], hf: true }, { d: 0.8, t: 96, ll: [-72, 0], rl: [-72, 0], x: 0.1, lw: [0.22, 0.42], rw: [0.22, 0.42], lb: 'back', rb: 'back', hf: true }, { d: 0.8, t: 55, ll: [-100, 0], rl: [-100, 0], x: 0.25, lw: [0.2, 1.08], rw: [0.2, 1.08], hf: true }] } });
timer({ id: 'side_plank', name: 'Side plank', hi: 'साइड प्लैंक', icon: '📐', sec: ['desi'], lvl: 2, secs: [15, 20, 30, 40], whyTimer: 'ज़मीन पर, कैमरा शरीर की सीध भरोसे से नहीं देख पाता',
  mus: { p: ['obliques'], s: ['abs', 'abductors', 'sideDelt'], t: [] }, breath: 'धीरे साँस', easier: 'घुटने ज़मीन पर', harder: 'ऊपर वाला पैर उठाओ', standHi: 'फ़ोन सामने, ज़मीन के पास',
  steps: [{ hi: 'कोहनी कंधे के नीचे, शरीर सीधा', en: 'Elbow under shoulder, body straight' }, { hi: 'दूसरी तरफ़', en: 'Other side' }], mistakes: ['कूल्हे गिरना'],
  frames: { front: [{ d: 3, t: 70, ll: [-70, 0], rl: [-66, 0], lw: [0, 0.6], rw: [0.3, -0.9], lb: 'down', hf: true }] } });
timer({ id: 'leg_raise', name: 'Leg raise', hi: 'लेग रेज़', icon: '🦵', sec: ['desi'], lvl: 2, secs: [30, 40, 45, 60], view: 'side', whyTimer: 'लेटकर – कैमरा ठीक कोण से नहीं देख पाता',
  mus: { p: ['abs'], s: ['obliques'], t: ['quads'] }, breath: 'पैर ऊपर जाते समय छोड़ो', easier: 'घुटने मोड़कर', harder: 'नीचे ज़मीन छुए बिना', standHi: 'फ़ोन साइड में, ज़मीन के पास',
  steps: [{ hi: 'पीठ के बल, कमर ज़मीन से चिपकी', en: 'On your back, lower back down' }, { hi: 'पैर सीधे ऊपर', en: 'Legs up straight' }, { hi: 'धीरे नीचे', en: 'Lower slowly' }], mistakes: ['कमर उठना', 'झटका'],
  frames: { side: [{ d: 1.2, t: -90, ll: [90, 0], rl: [90, 0], lw: [-0.2, 0.15], rw: [-0.2, 0.15], hf: false }, { d: 1.2, t: -90, ll: [180, 0], rl: [180, 0], lw: [-0.2, 0.15], rw: [-0.2, 0.15] }] } });
timer({ id: 'hollow', name: 'Hollow hold', hi: 'हॉलो होल्ड', icon: '🥣', sec: ['desi'], lvl: 1, secs: [15, 20, 30, 40], view: 'side', whyTimer: 'लेटकर – कैमरा ठीक कोण से नहीं देख पाता',
  mus: { p: ['abs'], s: ['obliques'], t: ['quads'] }, breath: 'छोटी-छोटी साँस', easier: 'घुटने मोड़कर', harder: 'हाथ सिर के ऊपर', standHi: 'फ़ोन साइड में, ज़मीन के पास',
  steps: [{ hi: 'पीठ के बल, कंधे और पैर ज़रा उठाओ, कमर ज़मीन पर', en: 'Shoulders and legs slightly up, lower back down' }], mistakes: ['कमर उठना'],
  frames: { side: [{ d: 2, t: -78, ll: [105, 0], rl: [105, 0], lw: [0.5, 0.1], rw: [0.5, 0.1] }] } });
timer({ id: 'bridge', name: 'Glute bridge', hi: 'ब्रिज', icon: '🌉', sec: ['desi', 'recovery'], lvl: 1, secs: [30, 40, 45, 60], view: 'side', whyTimer: 'लेटकर – कैमरा ठीक कोण से नहीं देख पाता',
  mus: { p: ['glutes', 'hamstrings'], s: ['lowerBack'], t: ['abs'] }, breath: 'ऊपर छोड़ो', easier: 'छोटी ऊँचाई', harder: 'एक पैर पर', standHi: 'फ़ोन साइड में, ज़मीन के पास',
  steps: [{ hi: 'पीठ के बल, घुटने मुड़े', en: 'On your back, knees bent' }, { hi: 'कूल्हे ऊपर, दबाओ', en: 'Hips up, squeeze' }, { hi: 'धीरे नीचे', en: 'Lower slowly' }], mistakes: ['कमर ज़्यादा मोड़ना'],
  frames: { side: [{ d: 1.2, t: -88, ll: [140, -110], rl: [140, -110], lw: [-0.1, 0.2], rw: [-0.1, 0.2] }, { d: 1.2, t: -70, ll: [115, -95], rl: [115, -95], lw: [-0.1, 0.4], rw: [-0.1, 0.4] }] } });
add({ id: 'wall_sit', name: 'Wall sit', hi: 'वॉल सिट', icon: '🧱', eq: 'none', sec: ['desi'], lvl: 1, kind: 'hold', view: 'side', secs: [20, 30, 40, 60],
  pickHi: 'सामान रख दो। दीवार से पीठ लगाकर बैठो', standHi: 'फ़ोन साइड में, कमर की ऊँचाई पर', mus: { p: ['quads'], s: ['glutes'], t: ['calves'] }, breath: 'साँस मत रोको', easier: 'कम नीचे', harder: 'जांघ बिल्कुल ज़मीन के बराबर',
  steps: [{ hi: 'पीठ दीवार पर, घुटने 90°', en: 'Back on the wall, knees 90°' }],
  frames: { side: [{ d: 1, t: 0, ll: [90, -90], rl: [90, -90], lw: [0.4, 0.75], rw: [0.4, 0.75] }] },
  det: { kind: 'hold', sides: ['c'], need: ['torso', 'legs'], into: { en: 'Sit against the wall, knees 90°', hi: 'दीवार से लगकर बैठो, घुटने 90°' },
    gate: (m) => m.view !== 'side' ? { en: 'Side-on to the camera', hi: 'कैमरे की तरफ़ साइड से' } : null,
    hold: (m) => m.kneeMin < 125 && m.lean < 25, faults: [{ id: 'high', sev: 1, en: 'A bit lower', hi: 'थोड़ा और नीचे', test: (m) => m.kneeMin > 110, part: [25, 26], arrow: () => [0, 1], at: 'hm' }] } });
add({ id: 'skipping', name: 'Skipping (rope or imaginary)', hi: 'रस्सी कूद', icon: '🪢', eq: 'none', sec: ['desi'], lvl: 1, tempo: 0.5, reps: [40, 60, 80, 100], view: 'front',
  pickHi: 'सामान रख दो। रस्सी कूद – रस्सी न हो तो बिना रस्सी', standHi: 'कैमरे की तरफ़ मुँह करके, पूरा शरीर दिखे', mus: { p: ['calves'], s: ['quads', 'glutes'], t: ['forearms', 'abs'] }, breath: 'नाक से, लय में', easier: 'छोटी, धीमी कूद', harder: 'एक पैर पर बारी-बारी',
  steps: [{ hi: 'पंजों पर हल्की कूद', en: 'Light hops on the toes' }],
  frames: { front: [{ d: 0.25, ...ST, lw: [-0.55, 0.85], rw: [0.55, 0.85] }, { d: 0.25, ...ST, heel: 2.2, lw: [-0.55, 0.85], rw: [0.55, 0.85] }] },
  det: { sides: ['c'], need: ['torso', 'legs'], minRep: 0.18, maxRep: 3, base: { hipY: { k: (m) => m.f.hm.y / m.T, env: 'max' } },
    phases: [
      { id: 'ground', en: 'On the ground', hi: 'ज़मीन पर', hold: 0.03, test: (m, s, tr, b) => m.f.hm.y / m.T > (b.hipY || 0) - 0.06 },
      { id: 'air', en: 'Hop', hi: 'कूदो', hold: 0.03, test: (m, s, tr, b) => m.f.hm.y / m.T < (b.hipY || 0) - 0.14 },
    ], faults: [] } });
timer({ id: 'shadow_footwork', name: 'Shadow footwork', hi: 'शैडो फ़ुटवर्क', icon: '👣', sec: ['desi'], lvl: 1, secs: [45, 60, 60, 90], whyTimer: 'तेज़ पैरों का काम – गिनती की ज़रूरत नहीं',
  mus: { p: ['calves', 'quads'], s: ['glutes', 'adductors'], t: ['abs'] }, breath: 'लय में', easier: 'धीरे', harder: 'तेज़, हाथ गार्ड में', standHi: 'सामने खड़े हो',
  steps: [{ hi: 'घुटने हल्के मुड़े, आगे-पीछे छोटे कदम', en: 'Soft knees, small steps forward and back' }, { hi: 'दाएँ-बाएँ', en: 'Side to side' }], mistakes: ['एड़ी पर उतरना'],
  frames: { front: [{ d: 0.4, ll: [14, -20], rl: [6, -10], x: -0.1, lw: [-0.2, 0.0], rw: [0.25, -0.05], lb: 'down', rb: 'down' }, { d: 0.4, ll: [6, -10], rl: [14, -20], x: 0.1, lw: [-0.25, -0.05], rw: [0.2, 0.0], lb: 'down', rb: 'down' }] } });

// ================= DAKSHIN AKHADA: KARLAKATTAI-STYLE CLUB SWINGS =================
// Source: Om Shiva Yoga, "Karlakattai" page (omshivayoga.com/karlakattai): "You swing a wooden club around your shoulders,
// across your body, and overhead, in patterns that repeat in sets" • "Every swing is counted … per side, per direction" •
// "Your feet stay planted throughout." Wikipedia "Indian club": Karalakattai is a Tamil Nadu club practice.
// We use these plain descriptions only – no traditional swing names were found in a reliable source, so none are invented.
const KSRC = 'Om Shiva Yoga – "Karlakattai" page; Wikipedia – "Indian club"';
const KARLA = (o) => timer({ eq: 'karla', sec: ['dakshin'], swing: true, source: KSRC, pickHi: 'करलाकट्टई नहीं है तो हल्का एक क्लब उठाओ', standHi: 'कैमरे की तरफ़ मुँह करके, पैर ज़मीन पर जमे रहें', whyTimer: 'क्लब कंधे के पीछे जाता है – कैमरा भरोसे से नहीं गिन सकता', breath: 'ज़ोर लगाते समय छोड़ो, लौटते समय लो (स्रोत के अनुसार)', secs: [40, 60, 60, 90], mus: { p: ['sideDelt', 'rearDelt', 'forearms', 'lats'], s: ['traps', 'obliques'], t: ['abs'] }, ...o });
KARLA({ id: 'karla_shoulder', name: 'Around-the-shoulder swing', hi: 'कंधे के चारों ओर स्विंग', icon: '🌴', lvl: 1,
  easier: 'बिना वज़न, हाथ से अभ्यास', harder: 'हर तरफ़ गिनती बढ़ाओ', steps: [{ hi: 'क्लब सामने सीधा, दोनों हाथ', en: 'Club upright in front' }, { hi: 'एक कंधे के पीछे से घुमाओ', en: 'Swing it around behind one shoulder' }, { hi: 'सामने वापस, फिर दूसरा कंधा', en: 'Back to the front, then the other shoulder' }],
  mistakes: ['पैर हिलाना – पैर जमे रहें', 'झटके से घुमाना'],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.02, 0.45], rw: [0.02, 0.45], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [0.3, -0.3], rw: [0.4, -0.25], eq: { a: 20, back: true } }, { d: 0.8, ...WIDE, lw: [-0.02, 0.45], rw: [0.02, 0.45], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [-0.4, -0.25], rw: [-0.3, -0.3], eq: { a: -20, back: true } }] } });
KARLA({ id: 'karla_across', name: 'Across-the-body swing', hi: 'शरीर के आर-पार स्विंग', icon: '🌴', lvl: 2,
  easier: 'छोटा झूला', harder: 'ज़्यादा गिनती, दोनों दिशा', steps: [{ hi: 'क्लब एक तरफ़ नीचे', en: 'Club low on one side' }, { hi: 'शरीर के आर-पार दूसरी तरफ़ ऊपर', en: 'Across the body, up to the other side' }, { hi: 'वापस', en: 'And back' }],
  mistakes: ['कमर ज़्यादा मोड़ना', 'पैर हिलाना'],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.55, 0.8], rw: [-0.45, 0.82], lb: 'down', rb: 'down', eq: { a: -40 } }, { d: 0.8, ...WIDE, lw: [0.45, -0.25], rw: [0.55, -0.2], eq: { a: 150 } }] } });
KARLA({ id: 'karla_overhead', name: 'Overhead swing', hi: 'सिर के ऊपर स्विंग', icon: '🌴', lvl: 3, minWeek: 7,
  easier: 'कंधे के चारों ओर स्विंग', harder: 'हर दिशा में ज़्यादा गिनती', steps: [{ hi: 'क्लब सामने', en: 'Club in front' }, { hi: 'सिर के ऊपर से घुमाओ', en: 'Circle it overhead' }, { hi: 'सामने वापस', en: 'Back to the front' }],
  mistakes: ['सिर से टकराना – धीरे और कंट्रोल', 'पीठ मोड़ना'],
  frames: { front: [{ d: 0.8, ...WIDE, lw: [-0.02, 0.45], rw: [0.02, 0.45], lb: 'down', rb: 'down', eq: { a: 180 } }, { d: 0.8, ...WIDE, lw: [-0.05, -0.9], rw: [0.05, -0.9], eq: { a: 120 } }, { d: 0.8, ...WIDE, lw: [-0.05, -0.75], rw: [0.05, -0.75], lb: 'up', rb: 'up', eq: { a: 0, back: true } }, { d: 0.8, ...WIDE, lw: [-0.05, -0.9], rw: [0.05, -0.9], eq: { a: 240 } }] } });
export const LIB2 = true;
