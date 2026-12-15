// Camera adapter: the only place that touches navigator.mediaDevices.
// Interface: isSupported(), whyUnsupported(), listDevices(), open({facing, deviceId}) → MediaStream, close(stream).
// A future native app can provide the same interface backed by a Capacitor / native camera plugin.
export class WebCameraAdapter {
  isSupported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && (window.isSecureContext !== false); }
  whyUnsupported() {
    if (window.isSecureContext === false) return 'Camera needs HTTPS. Open this page on an https:// address (e.g. GitHub Pages) or on localhost.';
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'This browser cannot open the camera. Use Chrome on Android or Safari on iPhone.';
    return '';
  }
  async listDevices() {
    try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || `Camera ${i + 1}` })); }
    catch (e) { return []; }
  }
  async open({ facing = 'environment', deviceId = '', width = 1280, height = 720, fps = 30, audio = false } = {}) {
    const video = { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: fps, max: 30 } };
    if (deviceId) video.deviceId = { exact: deviceId }; else video.facingMode = { ideal: facing };
    try { return await navigator.mediaDevices.getUserMedia({ video, audio }); }
    catch (e) { throw new Error(friendlyError(e)); }
  }
  close(stream) { if (stream) stream.getTracks().forEach((t) => t.stop()); }
}
export function friendlyError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'Camera permission was denied. Allow the camera in the browser site settings and try again.';
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'No matching camera was found on this device.';
  if (n === 'NotReadableError' || n === 'AbortError') return 'The camera is busy in another app or tab. Close it and try again.';
  return (e && e.message) || 'Could not open the camera.';
}
