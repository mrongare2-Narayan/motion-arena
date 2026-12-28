// Akhada – the movement library. Phase 1 = 12 core moves the camera fully judges (keyframes for the animated Ustad,
// detection phases in order, form rules, common mistakes, one Hindi voice cue per step and per mistake).
// Phase 2 moves are added from library2.js (many of them run in guided-timer mode because a single camera
// cannot judge floor, twisting or behind-the-back work reliably – the screen says so).
//
// Keyframes: hand targets are [x, y] relative to the mid-shoulder point in torso units (front: x = screen right;
// side: x = forwards). lb / rb = elbow direction. Legs use angles. See guru.js.
const STAND = { ll: [4, -2], rl: [4, -2] };
const STAND_S = { ll: [2, -3], rl: [2, -3] };
const VIS_ARMS = ['arms', 'torso'], VIS_ALL = ['arms', 'torso', 'legs'];

// ---------- shared form rules ----------
const F = {
  tilt: { id: 'tilt', sev: 1, en: 'Keep your back straight', hi: 'कमर सीधी', test: (m) => Math.abs(m.tilt) > 0.3, part: [11, 12, 23, 24], arrow: (m) => [m.tilt > 0 ? -1 : 1, 0], at: 'sm' },
  leanBack: { id: 'leanBack', sev: 1, en: "Don't lean back – tight belly", hi: 'पीछे मत झुको, पेट टाइट', test: (m) => m.view === 'side' && (m.f.sm.x - m.f.hm.x) * m.face < -0.25 * m.T, part: [11, 12, 23, 24], arrow: (m) => [m.face, 0], at: 'sm' },
  together: { id: 'together', sev: 1, en: 'Keep both hands together', hi: 'दोनों हाथ साथ रखो', test: (m) => m.hd > 0.9, part: [15, 16], arrow: (m) => [0, 0], at: 'wm' },
  kneesIn: { id: 'kneesIn', sev: 1, en: 'Push your knees out', hi: 'घुटने बाहर की तरफ़', test: (m) => m.view === 'front' && m.kneeIn < 0.72, part: [25, 26], arrowK: true },
  chest: { id: 'chest', sev: 1, en: 'Chest up', hi: 'छाती ऊपर', test: (m) => m.lean > 45, part: [11, 12], arrow: (m) => [0, -1], at: 'sm' },
};
const elbowOut = (s) => ({ id: 'elbowOut', sev: 1, en: 'Keep the elbow close', hi: 'कोहनी पास रखो', test: (m, ss) => m.sd[ss].elOut > 1.0, part: [13, 14], arrowIn: true });

// ---------- shared detection building blocks ----------
const together = (m) => m.hd < 0.75;
const handsHidden = (m) => m.sd.l.wv < 0.5 && m.sd.r.wv < 0.5;
// two hands swinging a single gada / mudgar all the way round the head (360): front → over one shoulder → behind → over the other → front
const SWING360 = (tempo) => ({
  sides: ['c'], need: VIS_ARMS, minRep: tempo * 0.45, maxRep: 14, maxHidden: 3,
  phases: [
    { id: 'front', en: 'Start in front, both hands together', hi: 'सामने, दोनों हाथ साथ', test: (m) => together(m) && m.hcy > -0.3 && m.hcy < 1.05 && Math.abs(m.hcx) < 0.5 },
    { id: 'sh1', en: 'Over one shoulder', hi: 'एक कंधे के ऊपर से', test: (m) => m.hcy > 1.0 && Math.abs(m.hcx) > 0.22, enter: (m, s, tr) => { tr.memo.dir = m.hcx > 0 ? 1 : -1; } },
    { id: 'behind', en: 'Let it hang behind your back', hi: 'पीठ के पीछे लटकाओ', hidden: true, test: (m) => m.sd.l.elUp > 0.1 && m.sd.r.elUp > 0.1 && m.hcy > 1.2 && Math.abs(m.hcx) < 0.45 },
    { id: 'sh2', en: 'Over the other shoulder', hi: 'दूसरे कंधे के ऊपर से', test: (m, s, tr) => m.hcy > 0.9 && Math.abs(m.hcx) > 0.22 && Math.sign(m.hcx) === -tr.memo.dir },
  ],
  faults: [F.tilt, { ...F.together, during: ['front'] }],
});

// ---------------- the 12 core moves ----------------
export const KEHOE = (what) => `S. D. Kehoe, "The Indian Club Exercise" (1866) – ${what}`; // see library2.js, clubs
export const SAMCOURSE = (n) => `Mugdar House, Samtola Training Course for Beginners (mugdarhouse.in) – Lecture ${n}`; // see library2.js, samtola
export const MOVES = {};
const add = (o) => { MOVES[o.id] = { core: false, camera: true, view: 'front', lvl: 1, swing: false, reps: [8, 10, 12, 15], ...o }; };

add({
  id: 'club_circle', core: true, name: 'Club circle (alternate)', hi: 'क्लब चक्कर (बारी-बारी)', icon: '🪵', eq: 'club', sec: ['clubs', 'uttar'], lvl: 1, swing: true,
  pickHi: 'अब क्लब की जोड़ी उठाओ। अंगूठा हैंडल पर सीधा रखो।', standHi: 'कैमरे की तरफ़ मुँह करके खड़े हो। फ़ोन कमर की ऊँचाई पर, ढाई मीटर दूर।', view: 'front',
  mus: { p: ['sideDelt', 'rearDelt', 'forearms'], s: ['traps', 'triceps', 'lats'], t: ['obliques', 'abs'] },
  breath: 'हाथ ऊपर जाए तो साँस लो, नीचे आए तो छोड़ो', easier: 'एक ही हाथ से, बिना क्लब के हवा में चक्कर', harder: 'दोनों हाथ लगातार, बिना रुके 20 चक्कर',
  tempo: 2.4, reps: [8, 10, 12, 16], perSide: true,
  steps: [
    { hi: 'क्लब कमर के पास, हाथ नीचे', en: 'Clubs at your hips' },
    { hi: 'एक हाथ बाहर से ऊपर उठाओ', en: 'One arm up and out' },
    { hi: 'क्लब सिर के पीछे घुमाओ', en: 'Club around behind your head' },
    { hi: 'बाहर से घुमाकर नीचे लाओ', en: 'Circle out and down' },
  ],
  frames: {
    front: [
      { d: 0.55, ...STAND, lw: [-0.55, 1.05], rw: [0.55, 1.05], eq: { al: 15, ar: 15 } },
      { d: 0.55, ...STAND, lw: [-0.55, 1.05], rw: [0.75, -0.95], eq: { al: 15, ar: 175 } },
      { d: 0.6, ...STAND, lw: [-0.55, 1.05], rw: [0.15, -0.35], rb: 'up', eq: { al: 15, ar: 340, backR: true } },
      { d: 0.7, ...STAND, lw: [-0.55, 1.05], rw: [1.35, 0.05], eq: { al: 15, ar: 95 } },
      { d: 0.55, ...STAND, lw: [-0.55, 1.05], rw: [0.55, 1.05], eq: { al: 15, ar: 15 } },
      { d: 0.55, ...STAND, lw: [-0.75, -0.95], rw: [0.55, 1.05], eq: { al: 175, ar: 15 } },
      { d: 0.6, ...STAND, lw: [-0.15, -0.35], lb: 'up', rw: [0.55, 1.05], eq: { al: 340, ar: 15, backL: true } },
      { d: 0.7, ...STAND, lw: [-1.35, 0.05], rw: [0.55, 1.05], eq: { al: 95, ar: 15 } },
    ],
    side: [
      { d: 0.55, ...STAND_S, rw: [0.05, 1.12], lw: [0.05, 1.12], eq: { al: 10, ar: 10 } },
      { d: 0.55, ...STAND_S, rw: [0.35, -1.05], lw: [0.05, 1.12], eq: { al: 10, ar: 180 } },
      { d: 0.6, ...STAND_S, rw: [-0.25, -0.35], rb: 'up', lw: [0.05, 1.12], eq: { al: 10, ar: 345, backR: true } },
      { d: 0.7, ...STAND_S, rw: [1.0, 0.25], lw: [0.05, 1.12], eq: { al: 10, ar: 100 } },
    ],
  },
  det: {
    sides: ['l', 'r'], need: VIS_ARMS, minRep: 1.0, maxRep: 10, alt: true,
    phases: [
      { id: 'hip', en: 'Club at your hip', hi: 'क्लब कमर के पास', test: (m, s) => m.sd[s].wh < 0.5 },
      { id: 'up', en: 'Arm up', hi: 'हाथ ऊपर', test: (m, s) => m.sd[s].wh > 1.15 },
      { id: 'behind', en: 'Club behind your head', hi: 'क्लब सिर के पीछे', hidden: true, test: (m, s) => { const d = m.sd[s]; return d.elUp > 0.2 && d.wr.y > d.el.y + 0.08 * m.T && d.out < d.elOut; } },
      { id: 'out', en: 'Circle out to the side', hi: 'बाहर से घुमाओ', test: (m, s) => m.sd[s].out > 0.9 && m.sd[s].wh < 1.6 },
    ],
    faults: [F.tilt, { ...elbowOut(), during: ['behind'] },
      { id: 'both', sev: 1, en: 'One arm at a time', hi: 'एक-एक हाथ से', test: (m, s, b, tr, side) => m.sd[side === 'l' ? 'r' : 'l'].wh > 1.15, part: [15, 16], arrow: () => [0, 1], at: 'wm' }],
  },
});

add({
  id: 'club_pendulum', core: true, name: 'Club front swing (pendulum)', hi: 'क्लब झूला (आगे-पीछे)', icon: '🪵', eq: 'club', sec: ['clubs', 'uttar'], lvl: 1, swing: true,
  pickHi: 'अब क्लब की जोड़ी उठाओ। अंगूठा हैंडल पर सीधा रखो।', standHi: 'कैमरे की तरफ़ मुँह करके खड़े हो। हाथ सीधे, क्लब नीचे।', view: 'front',
  mus: { p: ['frontDelt', 'forearms'], s: ['traps', 'sideDelt'], t: ['abs', 'lowerBack'] },
  breath: 'ऊपर जाते समय साँस लो, नीचे आते समय छोड़ो', easier: 'कंधे से नीचे तक ही झुलाओ', harder: 'एक-एक हाथ बारी-बारी, कंधे की ऊँचाई तक',
  tempo: 1.6, reps: [10, 12, 15, 20],
  steps: [
    { hi: 'क्लब नीचे, हाथ सीधे', en: 'Clubs down, arms straight' },
    { hi: 'सीधे हाथ आगे कंधे तक उठाओ', en: 'Swing forward to shoulder height' },
  ],
  frames: {
    front: [
      { d: 0.8, ...STAND, lw: [-0.5, 1.1], rw: [0.5, 1.1], eq: { al: 0, ar: 0 } },
      { d: 0.8, ...STAND, lw: [-0.42, 0.02], rw: [0.42, 0.02], lb: 'down', rb: 'down', eq: { al: 180, ar: 180 } },
    ],
    side: [
      { d: 0.8, ...STAND_S, lw: [-0.35, 1.05], rw: [-0.35, 1.05], eq: { al: 330, ar: 330 } },
      { d: 0.8, ...STAND_S, lw: [1.12, 0.05], rw: [1.12, 0.05], eq: { al: 175, ar: 175 } },
    ],
  },
  det: {
    sides: ['c'], need: VIS_ARMS, minRep: 0.8, maxRep: 8,
    phases: [
      { id: 'down', en: 'Clubs down', hi: 'क्लब नीचे', test: (m) => m.sd.l.wh < 0.4 && m.sd.r.wh < 0.4 },
      { id: 'up', en: 'Up to shoulder height', hi: 'कंधे तक ऊपर', test: (m) => m.sd.l.wh > 0.82 && m.sd.r.wh > 0.82 },
    ],
    partial: { hi: 'कंधे तक पूरा उठाओ' }, prog: (m) => Math.min(m.sd.l.wh, m.sd.r.wh) / 0.82,
    faults: [F.tilt, F.leanBack, { id: 'even', sev: 1, en: 'Both arms level', hi: 'दोनों हाथ बराबर', test: (m) => Math.abs(m.sd.l.wh - m.sd.r.wh) > 0.45, part: [15, 16], arrow: () => [0, -1], at: 'wm' }],
  },
});

add({
  id: 'mudgar_single', core: true, name: 'Single mudgar swing (two hands)', hi: 'एक मुगदर, दोनों हाथ – चक्कर', icon: '🏏', eq: 'mudgar', sec: ['mudgar', 'uttar'], lvl: 2, swing: true, minWeek: 3,
  pickHi: 'अब एक मुगदर उठाओ, दोनों हाथों से पकड़ो', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे जितने खुले।', view: 'front', single: true,
  mus: { p: ['lats', 'rearDelt', 'forearms', 'traps'], s: ['triceps', 'obliques', 'rhomboids'], t: ['abs', 'glutes'] },
  breath: 'पीछे जाते समय साँस लो, सामने आते समय छोड़ो', easier: 'सिर्फ़ कंधे के ऊपर ले जाकर वापस (आधा चक्कर, बिना गिनती)', harder: 'मुगदर जोड़ी – बारी-बारी स्विंग',
  tempo: 3.2, reps: [5, 6, 8, 10], altDir: true,
  steps: [
    { hi: 'मुगदर सामने सीधा, दोनों हाथ साथ', en: 'Mudgar upright in front' },
    { hi: 'एक कंधे के ऊपर से ले जाओ', en: 'Over one shoulder' },
    { hi: 'पीठ के पीछे लटकने दो', en: 'Let it hang behind your back' },
    { hi: 'दूसरे कंधे के ऊपर से सामने लाओ', en: 'Over the other shoulder to the front' },
  ],
  frames: null, // = gada 360 frames with a mudgar (filled below)
  det: SWING360(3.2),
});

add({
  id: 'mudgar_alt', core: true, name: 'Mudgar alternate swing (pair)', hi: 'मुगदर जोड़ी – बारी-बारी स्विंग', icon: '🏏', eq: 'mudgar', sec: ['mudgar', 'uttar'], lvl: 3, swing: true, minWeek: 7, pair: true, source: KEHOE('Exercise 19, Inner Back Circle (there with clubs)'),
  pickHi: 'अब मुगदर की जोड़ी उठाओ। दोनों छाती के सामने सीधे।', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे से थोड़े ज़्यादा खुले।', view: 'front',
  mus: { p: ['lats', 'rearDelt', 'forearms', 'traps'], s: ['triceps', 'obliques', 'sideDelt'], t: ['abs', 'lowerBack'] },
  breath: 'मुगदर पीछे गिरे तो साँस लो, छाती पर लौटे तो छोड़ो', easier: 'एक मुगदर दोनों हाथ से (पिछला मूव)', harder: 'दोनों साथ (डबल स्विंग) – सिर्फ़ उस्ताद लेवल',
  tempo: 2.8, reps: [4, 6, 8, 10], perSide: true,
  steps: [
    { hi: 'दोनों मुगदर छाती पर सीधे', en: 'Both mudgars at your chest' },
    { hi: 'एक मुगदर कंधे के पीछे गिराओ', en: 'Drop one behind your shoulder' },
    { hi: 'पीठ के पीछे से बाहर घुमाओ', en: 'Circle behind your back and out' },
    { hi: 'वापस छाती पर', en: 'Back to your chest' },
  ],
  frames: {
    front: [
      { d: 0.6, ...STAND, lw: [-0.24, 0.3], rw: [0.24, 0.3], lb: 'down', rb: 'down', eq: { al: 175, ar: 175 } },
      { d: 0.7, ...STAND, lw: [-0.24, 0.3], rw: [0.32, -0.32], lb: 'down', rb: 'up', eq: { al: 175, ar: 15, backR: true } },
      { d: 0.7, ...STAND, lw: [-0.24, 0.3], rw: [1.25, 0.15], lb: 'down', rb: 'out', eq: { al: 175, ar: 80 } },
      { d: 0.6, ...STAND, lw: [-0.24, 0.3], rw: [0.24, 0.3], lb: 'down', rb: 'down', eq: { al: 175, ar: 175 } },
      { d: 0.7, ...STAND, lw: [-0.32, -0.32], rw: [0.24, 0.3], lb: 'up', rb: 'down', eq: { al: 15, ar: 175, backL: true } },
      { d: 0.7, ...STAND, lw: [-1.25, 0.15], rw: [0.24, 0.3], lb: 'out', rb: 'down', eq: { al: 80, ar: 175 } },
    ],
    side: [
      { d: 0.6, ...STAND_S, lw: [0.35, 0.3], rw: [0.35, 0.3], eq: { al: 180, ar: 180 } },
      { d: 0.7, ...STAND_S, lw: [0.35, 0.3], rw: [-0.15, -0.35], rb: 'up', eq: { al: 180, ar: 350, backR: true } },
      { d: 0.7, ...STAND_S, lw: [0.35, 0.3], rw: [-0.6, 0.55], rb: 'back', eq: { al: 180, ar: 300, backR: true } },
    ],
  },
  det: {
    sides: ['l', 'r'], need: VIS_ARMS, minRep: 1.3, maxRep: 10, alt: true, maxHidden: 3,
    phases: [
      { id: 'chest', en: 'Mudgar at your chest', hi: 'मुगदर छाती पर', test: (m, s) => { const d = m.sd[s]; return d.wh > 0.35 && d.wh < 1.1 && d.out < 0.6 && d.elUp < 0; } },
      { id: 'behind', en: 'Drop it behind your shoulder', hi: 'कंधे के पीछे गिराओ', hidden: true, test: (m, s) => { const d = m.sd[s]; return d.elUp > 0.12 && d.out < 0.75 && d.wh > 1.0; } },
      { id: 'out', en: 'Circle out to the side', hi: 'बाहर से घुमाओ', test: (m, s) => m.sd[s].out > 0.8 },
    ],
    faults: [F.tilt, { ...elbowOut(), during: ['behind'] },
      { id: 'other', sev: 1, en: 'Keep the other mudgar at your chest', hi: 'दूसरा मुगदर छाती पर रखो', test: (m, s, b, tr, side) => m.sd[side === 'l' ? 'r' : 'l'].wh < 0.25, part: [15, 16], arrow: () => [0, -1], at: 'wm' }],
  },
});

add({
  id: 'gada_pendulum', core: true, name: 'Gada pendulum', hi: 'गदा झूला (दाएँ-बाएँ)', icon: '🔨', eq: 'gada', sec: ['gada', 'uttar'], lvl: 1, swing: true, slow: true,
  pickHi: 'अब हनुमान गदा उठाओ। दोनों हाथ हैंडल के नीचे, गदा सामने लटकाओ।', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे से थोड़े ज़्यादा खुले, घुटने हल्के मुड़े।', view: 'front',
  mus: { p: ['forearms', 'obliques', 'frontDelt'], s: ['lats', 'abs', 'traps'], t: ['glutes', 'quads'] },
  breath: 'झूलते हुए आराम से साँस लेते रहो, रोको मत', easier: 'छोटा झूला – सिर्फ़ जांघ तक', harder: 'बड़ा झूला – कंधे की ऊँचाई तक, फिर 10-से-2 स्विंग',
  tempo: 2.4, reps: [8, 10, 12, 15],
  steps: [
    { hi: 'गदा सामने बीच में लटकाओ', en: 'Gada hanging in the middle' },
    { hi: 'एक तरफ़ झुलाओ', en: 'Swing to one side' },
    { hi: 'दूसरी तरफ़ झुलाओ', en: 'Swing to the other side' },
  ],
  frames: {
    front: [
      { d: 0.6, ll: [8, -4], rl: [8, -4], lw: [-0.05, 1.0], rw: [0.05, 1.0], lb: 'down', rb: 'down', eq: { a: 0 } },
      { d: 0.6, ll: [8, -4], rl: [8, -4], t: -5, lw: [0.6, 0.72], rw: [0.7, 0.7], lb: 'down', rb: 'down', eq: { a: 55 } },
      { d: 0.6, ll: [8, -4], rl: [8, -4], lw: [-0.05, 1.0], rw: [0.05, 1.0], lb: 'down', rb: 'down', eq: { a: 0 } },
      { d: 0.6, ll: [8, -4], rl: [8, -4], t: 5, lw: [-0.7, 0.7], rw: [-0.6, 0.72], lb: 'down', rb: 'down', eq: { a: -55 } },
    ],
    side: [
      { d: 0.6, ...STAND_S, lw: [0.2, 1.05], rw: [0.2, 1.05], eq: { a: 10 } },
      { d: 0.6, ...STAND_S, lw: [0.45, 0.95], rw: [0.45, 0.95], eq: { a: 60 } },
      { d: 0.6, ...STAND_S, lw: [0.2, 1.05], rw: [0.2, 1.05], eq: { a: 10 } },
      { d: 0.6, ...STAND_S, lw: [0.0, 1.08], rw: [0.0, 1.08], eq: { a: 320 } },
    ],
  },
  det: {
    sides: ['c'], need: VIS_ARMS, minRep: 1.0, maxRep: 10,
    phases: [
      { id: 'mid', en: 'Gada in the middle', hi: 'गदा बीच में', test: (m) => Math.abs(m.hcx) < 0.22 && together(m) && m.hcy < 0.75 },
      { id: 'side1', en: 'Swing to one side', hi: 'एक तरफ़ झुलाओ', backT: 0.9, test: (m) => Math.abs(m.hcx) > 0.36 && together(m), enter: (m, s, tr) => { tr.memo.dir = m.hcx > 0 ? 1 : -1; } },
      { id: 'side2', en: 'Swing to the other side', hi: 'दूसरी तरफ़ झुलाओ', test: (m, s, tr) => Math.abs(m.hcx) > 0.36 && Math.sign(m.hcx) === -tr.memo.dir && together(m) },
    ],
    faults: [{ ...F.together }, { id: 'high', sev: 1, en: 'Small swing – slow practice', hi: 'छोटा झूला, धीरे अभ्यास', test: (m) => m.hcy > 1.1, part: [15, 16], arrow: () => [0, 1], at: 'wm' }],
  },
});

add({
  id: 'gada_360', core: true, name: 'Gada 360', hi: 'गदा 360 (सिर के चारों ओर)', icon: '🔨', eq: 'gada', sec: ['gada', 'uttar'], lvl: 2, swing: true, minWeek: 3, slow: true,
  pickHi: 'अब हनुमान गदा उठाओ। दोनों हाथ नीचे हैंडल पर, गदा सामने सीधी।', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे से ज़्यादा खुले, पेट टाइट।', view: 'front',
  mus: { p: ['lats', 'rearDelt', 'forearms', 'obliques'], s: ['triceps', 'traps', 'abs', 'rhomboids'], t: ['glutes', 'lowerBack'] },
  breath: 'पीछे जाते समय साँस लो, सामने लाते समय छोड़ो', easier: 'गदा 10-से-2 स्विंग (सिर्फ़ कंधे के पीछे तक)', harder: 'एक हाथ ऊपर सरकाकर लंबी लीवर से',
  tempo: 3.4, reps: [4, 6, 8, 10], altDir: true,
  steps: [
    { hi: 'गदा सामने सीधी, दोनों हाथ नीचे', en: 'Gada upright in front' },
    { hi: 'एक कंधे के ऊपर से पीछे ले जाओ', en: 'Over one shoulder' },
    { hi: 'पीठ के पीछे लटकने दो', en: 'Let it hang behind your back' },
    { hi: 'दूसरे कंधे के ऊपर से सामने लाओ', en: 'Over the other shoulder to the front' },
  ],
  frames: {
    front: [
      { d: 0.8, ll: [8, -4], rl: [8, -4], lw: [-0.02, 0.6], rw: [0.02, 0.6], lb: 'down', rb: 'down', eq: { a: 180 } },
      { d: 0.8, ll: [8, -4], rl: [8, -4], lw: [0.38, -0.3], rw: [0.48, -0.25], lb: 'out', rb: 'out', eq: { a: 160 } },
      { d: 0.9, ll: [8, -4], rl: [8, -4], lw: [-0.02, -0.55], rw: [0.04, -0.55], lb: 'up', rb: 'up', eq: { a: 0, back: true } },
      { d: 0.8, ll: [8, -4], rl: [8, -4], lw: [-0.48, -0.25], rw: [-0.38, -0.3], lb: 'out', rb: 'out', eq: { a: 200 } },
    ],
    side: [
      { d: 0.8, ...STAND_S, lw: [0.38, 0.55], rw: [0.38, 0.55], eq: { a: 180 } },
      { d: 0.8, ...STAND_S, lw: [0.15, -0.3], rw: [0.15, -0.3], lb: 'down', rb: 'down', eq: { a: 210 } },
      { d: 0.9, ...STAND_S, lw: [-0.08, -0.5], rw: [-0.08, -0.5], lb: 'up', rb: 'up', eq: { a: 345, back: true } },
      { d: 0.8, ...STAND_S, lw: [0.15, -0.3], rw: [0.15, -0.3], lb: 'down', rb: 'down', eq: { a: 205 } },
    ],
  },
  det: SWING360(3.4),
});
MOVES.mudgar_single.frames = MOVES.gada_360.frames;

// samtola (traditional wooden barbell)
const SQ_BASE = { thV: { k: (m) => m.thighV, env: 'max' }, shY: { k: (m) => m.f.sm.y / m.T, env: 'min' } };
const squatDepth = (m, b) => m.thighV / Math.max(8, b.thV || m.thighV); // 1 standing → ~0.3 thighs level (front view)
const isDown = (m, b) => (m.view === 'side' ? m.kneeMin < 105 : squatDepth(m, b) < 0.5); // front view: 2D knee angles lie, use thigh foreshortening
const isUp = (m, b) => m.kneeMin > 152 && squatDepth(m, b) > 0.82;
add({
  id: 'samtola_squat', core: true, name: 'Samtola squat', hi: 'समतोला स्क्वाट', icon: '🏋️', eq: 'samtola', sec: ['samtola', 'uttar'], lvl: 2, minWeek: 3,
  pickHi: 'अब समतोला उठाओ और छाती के सामने पकड़ो', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे जितने खुले, पंजे हल्के बाहर।', view: 'front',
  mus: { p: ['quads', 'glutes'], s: ['adductors', 'hamstrings', 'lowerBack'], t: ['abs', 'calves', 'frontDelt'] },
  breath: 'नीचे जाते समय साँस लो, ऊपर आते समय छोड़ो', easier: 'कुर्सी पर बैठकर उठना (बॉक्स स्क्वाट)', harder: 'नीचे 2 सेकंड रुको, फिर उठो',
  tempo: 2.6, reps: [8, 10, 12, 15], base: SQ_BASE,
  steps: [
    { hi: 'सीधे खड़े, समतोला छाती पर', en: 'Stand tall, samtola at chest' },
    { hi: 'कूल्हे पीछे, नीचे बैठो', en: 'Hips back and down' },
  ],
  frames: {
    front: [
      { d: 1.0, ...STAND, lw: [-0.32, 0.3], rw: [0.32, 0.3], lb: 'down', rb: 'down', eq: { a: 90 } },
      { d: 1.0, ll: [24, -44], rl: [24, -44], tf: 0.4, lw: [-0.32, 0.3], rw: [0.32, 0.3], lb: 'down', rb: 'down', eq: { a: 90 } },
    ],
    side: [
      { d: 1.0, ...STAND_S, lw: [0.3, 0.3], rw: [0.3, 0.3], eq: { a: 90 } },
      { d: 1.0, t: 30, ll: [85, -110], rl: [85, -110], lw: [0.35, 0.32], rw: [0.35, 0.32], eq: { a: 90 } },
    ],
  },
  det: {
    sides: ['c'], need: VIS_ALL, minRep: 1.0, maxRep: 10, base: SQ_BASE,
    phases: [
      { id: 'up', en: 'Stand tall', hi: 'सीधे खड़े', test: (m, s, tr, b) => isUp(m, b) },
      { id: 'down', en: 'Hips back and down', hi: 'नीचे बैठो, जांघ ज़मीन के बराबर', test: (m, s, tr, b) => isDown(m, b) },
    ],
    partial: { hi: 'आधा स्क्वाट – और नीचे जाओ' }, prog: (m, s, b) => (1 - squatDepth(m, b)) / 0.5,
    faults: [{ ...F.kneesIn, during: ['down'] }, { ...F.chest, during: ['down'] },
      { id: 'hold', sev: 1, en: 'Keep the samtola at your chest', hi: 'समतोला छाती पर रखो', test: (m) => m.hcy < 0.35, part: [15, 16], arrow: () => [0, -1], at: 'wm' }],
  },
});

add({
  id: 'samtola_deadlift', core: true, name: 'Samtola deadlift', hi: 'समतोला डेडलिफ़्ट', icon: '🏋️', eq: 'samtola', sec: ['samtola', 'uttar'], lvl: 2, minWeek: 3,
  pickHi: 'समतोला जांघों के सामने पकड़ो, हाथ सीधे', standHi: 'कैमरे की तरफ़ साइड से खड़े हो (साइड व्यू)। फ़ोन कमर की ऊँचाई पर।', view: 'side',
  mus: { p: ['hamstrings', 'glutes', 'lowerBack'], s: ['lats', 'forearms', 'traps'], t: ['quads', 'abs'] },
  breath: 'झुकने से पहले साँस भरो, खड़े होकर छोड़ो', easier: 'घुटने थोड़े ज़्यादा मोड़ो, कम नीचे तक', harder: 'एक पैर पर (बहुत धीरे)',
  tempo: 2.8, reps: [8, 10, 12, 12],
  steps: [
    { hi: 'सीधे खड़े, समतोला जांघों के सामने', en: 'Stand tall, samtola at thighs' },
    { hi: 'कमर सीधी रखकर कूल्हे पीछे झुको', en: 'Hinge, flat back' },
  ],
  frames: {
    side: [
      { d: 1.1, ...STAND_S, lw: [0.08, 1.1], rw: [0.08, 1.1], eq: { a: 90 } },
      { d: 1.1, t: 72, ll: [12, -18], rl: [12, -18], x: -0.35, lw: [0.02, 1.12], rw: [0.02, 1.12], eq: { a: 90 } },
    ],
    front: [
      { d: 1.1, ...STAND, lw: [-0.3, 1.0], rw: [0.3, 1.0], lb: 'out', rb: 'out', eq: { a: 90 } },
      { d: 1.1, ll: [6, -8], rl: [6, -8], ts: 0.45, lw: [-0.3, 1.08], rw: [0.3, 1.08], lb: 'out', rb: 'out', eq: { a: 90 } },
    ],
  },
  det: {
    sides: ['c'], need: ['torso', 'legs', 15, 16], minRep: 1.2, maxRep: 10, base: SQ_BASE,
    gate: (m) => m.view !== 'side' ? { en: 'Stand side-on to the camera', hi: 'कैमरे की तरफ़ साइड से खड़े हो' } : null,
    phases: [
      { id: 'up', en: 'Stand tall', hi: 'सीधे खड़े, कूल्हे आगे', test: (m) => m.S.hip > 160 },
      { id: 'hinge', en: 'Hinge with a flat back', hi: 'कमर सीधी, कूल्हे पीछे', test: (m) => m.S.hip < 115 },
    ],
    partial: { hi: 'थोड़ा और झुको – समतोला घुटनों से नीचे' }, prog: (m) => (178 - m.S.hip) / 63,
    faults: [
      { id: 'squatting', sev: 1, during: ['hinge'], en: 'Less knee bend – push hips back', hi: 'घुटने कम मोड़ो, कूल्हे पीछे', test: (m) => m.S.knee < 120, part: [25, 26], arrow: (m) => [-m.face, 0], at: 'hm' },
      { id: 'far', sev: 1, during: ['hinge'], en: 'Keep the samtola close to your legs', hi: 'समतोला पैरों के पास रखो', test: (m) => Math.abs(m.S.wr.x - m.S.kn.x) > 0.5 * m.T, part: [15, 16], arrow: (m) => [-m.face, 0], at: 'wm' },
      { id: 'headDown', sev: 1, during: ['hinge'], en: 'Look ahead, neck in line', hi: 'गर्दन सीधी, नज़र आगे', test: (m) => m.f.nose.y > m.f.sm.y + 0.45 * m.T, part: [0], arrow: () => [0, -1], at: 'nose' },
    ],
  },
});

add({
  id: 'samtola_press', core: true, name: 'Samtola shoulder press', hi: 'समतोला शोल्डर प्रेस', icon: '🏋️', eq: 'samtola', sec: ['samtola', 'uttar'], lvl: 2, minWeek: 3,
  pickHi: 'समतोला कंधों पर लाओ, कोहनी नीचे', standHi: 'कैमरे की तरफ़ मुँह करके खड़े हो। पेट टाइट, कूल्हे दबाकर।', view: 'front',
  mus: { p: ['frontDelt', 'sideDelt', 'triceps'], s: ['traps', 'chest'], t: ['abs', 'lowerBack', 'glutes'] },
  breath: 'ऊपर धकेलते समय साँस छोड़ो, नीचे लाते समय लो', easier: 'एक-एक हाथ से, या आधी ऊँचाई तक', harder: 'ऊपर 2 सेकंड रोककर, 3 सेकंड में नीचे',
  tempo: 3.0, reps: [6, 8, 10, 12],
  steps: [
    { hi: 'समतोला कंधों पर', en: 'Samtola at your shoulders' },
    { hi: 'सीधा ऊपर, हाथ पूरे सीधे', en: 'Straight overhead, arms locked' },
    { hi: 'धीरे-धीरे नीचे', en: 'Slowly down' },
  ],
  frames: {
    front: [
      { d: 0.9, ...STAND, lw: [-0.42, -0.05], rw: [0.42, -0.05], lb: 'down', rb: 'down', eq: { a: 90 } },
      { d: 1.5, ...STAND, lw: [-0.4, -1.13], rw: [0.4, -1.13], lb: 'out', rb: 'out', eq: { a: 90 } },
    ],
    side: [
      { d: 0.9, ...STAND_S, lw: [0.15, -0.05], rw: [0.15, -0.05], eq: { a: 90 } },
      { d: 1.5, ...STAND_S, lw: [0.02, -1.12], rw: [0.02, -1.12], eq: { a: 90 } },
    ],
  },
  det: {
    sides: ['c'], need: VIS_ARMS, minRep: 1.1, maxRep: 10,
    phases: [
      { id: 'rack', en: 'Samtola at your shoulders', hi: 'समतोला कंधों पर', test: (m) => m.sd.l.wh > 0.7 && m.sd.l.wh < 1.4 && m.sd.r.wh > 0.7 && m.sd.r.wh < 1.4 },
      { id: 'top', en: 'Press all the way up', hi: 'पूरा ऊपर, हाथ सीधे', test: (m) => m.sd.l.wh > 1.8 && m.sd.r.wh > 1.8 && m.elbowMin > 145 },
    ],
    partial: { hi: 'पूरा ऊपर ले जाओ, कोहनी सीधी' }, prog: (m) => (Math.min(m.sd.l.wh, m.sd.r.wh) - 1.05) / 0.75,
    // the lowering must be slow
    check: (tr, dur, c) => (tr.ph[1] != null && c.t - tr.ph[1] < 0.8 ? { q: 'ok', en: 'Lower it slowly', hi: 'धीरे-धीरे नीचे लाओ' } : null),
    faults: [F.leanBack, { id: 'even', sev: 1, during: ['top'], en: 'Press both arms evenly', hi: 'दोनों हाथ बराबर', test: (m) => Math.abs(m.sd.l.wh - m.sd.r.wh) > 0.35, part: [15, 16], arrow: () => [0, -1], at: 'wm' }, F.tilt],
  },
});

add({
  id: 'plank', core: true, name: 'Plank', hi: 'प्लैंक', icon: '🧱', eq: 'none', sec: ['desi', 'modern'], lvl: 1, kind: 'hold',
  pickHi: 'सामान रख दो। अब प्लैंक – बिना सामान के', standHi: 'फ़ोन ज़मीन के पास, आपकी साइड में 2 मीटर दूर (साइड व्यू)।', view: 'side',
  mus: { p: ['abs', 'obliques'], s: ['frontDelt', 'glutes', 'lowerBack'], t: ['quads', 'chest'] },
  breath: 'धीरे-धीरे साँस लेते रहो, साँस मत रोको', easier: 'घुटनों के बल प्लैंक', harder: 'एक हाथ आगे बढ़ाकर',
  secs: [20, 30, 40, 60],
  steps: [{ hi: 'सिर से एड़ी तक एक सीधी लाइन', en: 'Straight line head to heels' }],
  frames: {
    side: [{ d: 1, t: 66, ll: [-66, 0], rl: [-66, 0], lw: [0.0, 1.12], rw: [0.0, 1.12], hf: true }],
  },
  det: {
    kind: 'hold', sides: ['c'], need: ['torso'], needNear: true,
    gate: null,
    into: { en: 'Get into plank, side-on to the camera', hi: 'साइड से प्लैंक में आओ' },
    hold: (m) => m.lean > 55 && m.S.line > 150 && Math.abs(m.S.sag) < 0.35,
    faults: [
      { id: 'sag', sev: 2, en: "Hips are sagging – lift them", hi: 'कमर नीचे मत गिराओ, ऊपर उठाओ', test: (m) => m.S.sag > 0.17, part: [23, 24], arrow: () => [0, -1], at: 'hm' },
      { id: 'pike', sev: 1, en: 'Hips too high – lower them', hi: 'कूल्हे थोड़े नीचे', test: (m) => m.S.sag < -0.22, part: [23, 24], arrow: () => [0, 1], at: 'hm' },
    ],
  },
});

add({
  id: 'baithak', core: true, name: 'Baithak (Indian squat)', hi: 'बैठक', icon: '🦵', eq: 'none', sec: ['desi', 'uttar'], lvl: 1,
  pickHi: 'सामान रख दो। अब बैठक – बिना सामान के', standHi: 'कैमरे की तरफ़ मुँह करके, पैर कंधे जितने खुले।', view: 'front',
  mus: { p: ['quads', 'glutes', 'calves'], s: ['hamstrings', 'adductors'], t: ['abs', 'lowerBack'] },
  breath: 'नीचे जाते समय साँस छोड़ो, ऊपर आते समय लो (पारंपरिक लय)', easier: 'दीवार या कुर्सी पकड़कर (सहारे वाली बैठक)', harder: 'लगातार 25, बिना रुके',
  tempo: 1.8, reps: [10, 15, 20, 25], base: SQ_BASE,
  steps: [
    { hi: 'सीधे खड़े, हाथ आगे', en: 'Stand tall, arms forward' },
    { hi: 'एड़ी उठाकर नीचे बैठो, हाथ पीछे', en: 'Down on your toes, arms back' },
  ],
  frames: {
    front: [
      { d: 0.8, ...STAND, lw: [-0.3, 0.15], rw: [0.3, 0.15], lb: 'down', rb: 'down' },
      { d: 0.8, ll: [26, -48], rl: [26, -48], tf: 0.38, heel: 1, lw: [-0.6, 0.95], rw: [0.6, 0.95] },
    ],
    side: [
      { d: 0.8, ...STAND_S, lw: [1.1, 0.1], rw: [1.1, 0.1] },
      { d: 0.8, t: 20, ll: [95, -135], rl: [95, -135], heel: 1, lw: [-0.4, 1.0], rw: [-0.4, 1.0] },
    ],
  },
  det: {
    sides: ['c'], need: VIS_ALL, minRep: 0.7, maxRep: 8, base: SQ_BASE,
    phases: [
      { id: 'up', en: 'Stand tall', hi: 'सीधे खड़े', test: (m, s, tr, b) => isUp(m, b) },
      { id: 'down', en: 'All the way down', hi: 'पूरा नीचे बैठो', test: (m, s, tr, b) => isDown(m, b) },
    ],
    partial: { hi: 'आधी बैठक – पूरा नीचे जाओ' }, prog: (m, s, b) => (1 - squatDepth(m, b)) / 0.5,
    faults: [{ ...F.chest, during: ['down'] }, { ...F.kneesIn, during: ['down'] }],
  },
});

add({
  id: 'dand', core: true, name: 'Dand (Indian push-up)', hi: 'दंड', icon: '🐍', eq: 'none', sec: ['desi', 'uttar'], lvl: 1, view: 'side',
  pickHi: 'सामान रख दो। अब दंड – बिना सामान के', standHi: 'फ़ोन ज़मीन के पास, आपकी साइड में 2 मीटर दूर (साइड व्यू)।',
  mus: { p: ['chest', 'triceps', 'frontDelt'], s: ['lowerBack', 'abs', 'lats'], t: ['glutes', 'hamstrings'] },
  breath: 'नीचे झुकते समय साँस लो, ऊपर छाती उठाते समय छोड़ो', easier: 'घुटनों के बल दंड, या दीवार/बेंच पर हाथ (इनक्लाइन)', harder: 'हनुमान दंड (एक पैर आगे)',
  tempo: 2.6, reps: [5, 8, 10, 15],
  steps: [
    { hi: 'कूल्हे ऊपर, उल्टा V', en: 'Hips high (inverted V)' },
    { hi: 'छाती ज़मीन के पास से आगे सरकाओ', en: 'Swoop low, chest near the floor' },
    { hi: 'हाथ सीधे, छाती ऊपर, नज़र ऊपर', en: 'Arms straight, chest up' },
  ],
  frames: {
    side: [
      { d: 0.9, t: 128, ll: [-38, 0], rl: [-38, 0], x: 0, lw: [0.15, 0.95], rw: [0.15, 0.95], hf: true },
      { d: 0.9, t: 96, ll: [-72, 0], rl: [-72, 0], x: 0.1, lw: [0.22, 0.42], rw: [0.22, 0.42], lb: 'back', rb: 'back', hf: true },
      { d: 0.9, t: 55, ll: [-100, 0], rl: [-100, 0], x: 0.25, lw: [0.2, 1.08], rw: [0.2, 1.08], hf: true },
    ],
  },
  det: {
    sides: ['c'], need: ['torso', 'near'], minRep: 1.2, maxRep: 10,
    gate: (m) => m.lean < 35 && m.shUpHip > 0.6 ? { en: 'Get down: hands on the floor', hi: 'नीचे आओ, हाथ ज़मीन पर' } : null,
    phases: [
      { id: 'pike', en: 'Hips high', hi: 'कूल्हे ऊपर', test: (m) => m.shUpHip < -0.3 },
      { id: 'low', en: 'Swoop low', hi: 'छाती ज़मीन के पास', test: (m) => m.S.elbow < 125 && m.shUpHip > -0.25 && m.shUpHip < 0.35 },
      { id: 'cobra', en: 'Chest up, arms straight', hi: 'छाती ऊपर, हाथ सीधे', test: (m) => m.S.elbow > 145 && m.shUpHip > 0.35 },
    ],
    partial: { hi: 'पूरा दंड करो – नीचे से आगे और छाती ऊपर' },
    faults: [],
  },
});

// ---------------- sections of the Akhada menu ----------------
export const SECTIONS = [
  { id: 'uttar', icon: '🛕', name: 'Uttar Akhada', hi: 'उत्तर अखाड़ा (पहलवानी)', color: '#ff7a1a', desc: 'Pehlwani: dand, baithak, gada, mudgar, samtola' },
  { id: 'dakshin', icon: '🌴', name: 'Dakshin Akhada', hi: 'दक्षिण अखाड़ा (करलाकट्टई)', color: '#2fb380', desc: 'Karlakattai-style club swings (sourced)' },
  { id: 'gada', icon: '🔨', name: 'Gada', hi: 'गदा', color: '#e0a030', desc: 'Hanuman gada swings and holds' },
  { id: 'mudgar', icon: '🏏', name: 'Mudgar', hi: 'मुगदर', color: '#b0603a', desc: 'Single first, then the pair' },
  { id: 'clubs', icon: '🪵', name: 'Indian Clubs / Jori', hi: 'क्लब / जोड़ी', color: '#d08a4a', desc: 'Light pair of clubs' },
  { id: 'samtola', icon: '🏋️', name: 'Samtola', hi: 'समतोला', color: '#c9772f', desc: 'Wooden barbell' },
  { id: 'desi', icon: '🤸', name: 'Desi Bodyweight', hi: 'देसी कसरत', color: '#e85a4f', desc: 'Dand, baithak, plank, core' },
  { id: 'modern', icon: '⚡', name: 'Modern Strength Flow', hi: 'मॉडर्न फ़्लो', color: '#7a6cff', desc: 'Combos and flows (L4)' },
  { id: 'recovery', icon: '🌿', name: 'Recovery', hi: 'रिकवरी', color: '#3fbf9f', desc: 'Warm-up, mobility, stretch' },
];
export const CORE_IDS = Object.values(MOVES).filter(m => m.core).map(m => m.id);
export const LEVELS = [
  { n: 1, name: 'Shishya', en: 'Beginner', hi: 'शिष्य', desc: 'Front holds, pendulums, light clubs, easy dand-baithak' },
  { n: 2, name: 'Sadhak', en: 'Intermediate', hi: 'साधक', desc: 'Basic circles and swings, samtola basics' },
  { n: 3, name: 'Pehlwan', en: 'Advanced', hi: 'पहलवान', desc: '360, mudgar alternate swing, full dand, sapate' },
  { n: 4, name: 'Ustad', en: 'Expert', hi: 'उस्ताद', desc: 'Combos and flows' },
];
export const movesIn = (sec) => Object.values(MOVES).filter(m => m.sec.includes(sec));
export const frameSet = (mv, view) => (mv.frames && (mv.frames[view] || mv.frames.front || mv.frames.side)) || [{ d: 1 }];
export const hasView = (mv, view) => !!(mv.frames && mv.frames[view]);
export const targetOf = (mv, lv) => mv.kind === 'hold' || mv.mode === 'timer' ? (mv.secs || [30, 40, 45, 60])[lv - 1] : mv.reps[lv - 1];
