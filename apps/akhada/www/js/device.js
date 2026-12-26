// Akhada – what the phone does around a workout: landscape, full screen, screen kept on.
// In the Android app this goes through the AkhadaNative bridge; in a browser through the web APIs (best effort).
const N = window.AkhadaNative || null;
export const inApp = !!N;
let wake = null;
async function keepAwake() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { } }
export async function workoutMode(on) {
  if (N) { N.workoutMode(on); return; }
  try {
    if (on) {
      keepAwake();
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } else {
      if (wake) { wake.release(); wake = null; }
      if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock();
      if (document.fullscreenElement) await document.exitFullscreen();
    }
  } catch (e) { }
}
export const reAwake = () => { if (!N) keepAwake(); };
export const openAppSettings = () => { if (N) N.openAppSettings(); };
