// Small helpers for the Android app. Harmless in a normal browser.
// Android's WebView has no speechSynthesis, so the app lends its own text-to-speech engine.
(function () {
  if (!window.MANative) return;
  document.documentElement.classList.add('native');
  if (window.speechSynthesis) return;
  var live = {}, n = 0;
  window.SpeechSynthesisUtterance = function (text) { this.text = String(text); this.lang = 'en-IN'; this.rate = 1; };
  window.__maSpoken = function (id) { var u = live[id]; delete live[id]; if (u && u.onend) u.onend({}); };
  var api = {
    speak: function (u) { var id = 'u' + (++n); live[id] = u; window.MANative.speak(id, u.text, u.lang, u.rate); },
    cancel: function () { live = {}; window.MANative.stopSpeaking(); },
    getVoices: function () { return []; },
  };
  try { Object.defineProperty(window, 'speechSynthesis', { value: api, configurable: true }); } catch (e) { window.speechSynthesis = api; }
})();
