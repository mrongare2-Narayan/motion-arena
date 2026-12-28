// Akhada – the 3D man (WebGL): does every move, can be turned by hand, and the working muscles heat up.
// One hidden WebGL canvas draws for the whole app; the picture is then copied into the 2D canvas that asked for it.
// The glow is an ESTIMATE from the joint angles and the muscle list of the move. The camera does not measure muscles.
import { makeRig, solve3, effort, add, app, mul, tr, norm, cross, mix, sub, sliceArms, quat } from './rig.js';
import { MOTION, keyAt, cycle3 } from './motion3.js';

const FILE = new URL('../img/body3d.bin', import.meta.url).href, TAU = Math.PI * 2;
let rig = null, mesh = null, gl = null, cv = null, P = null, failed = false, why = ''; const waiting = [];
export const ready3d = () => !!mesh && !failed;
export const wait3d = () => !mesh && !failed; // still loading (well under a second)
export const on3d = (f) => { if (ready3d()) f(); else if (!failed) waiting.push(f); };

// ---------------- loading ----------------
export async function load3d() {
  try {
    const r = await fetch(FILE); if (!r.ok) throw new Error('body3d ' + r.status);
    const buf = await r.arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    let o = 4 + n; const take = (T, c) => { const a = new T(buf.slice(o, o + c * T.BYTES_PER_ELEMENT)); o += a.byteLength; return a; }, N = head.verts;
    const p = take(Int16Array, N * 3), quads = take(Uint16Array, head.quads * 4), hand = take(Uint16Array, head.hand), fist = take(Int16Array, head.hand * 3), bi = take(Uint8Array, N * 4), bw = take(Uint8Array, N * 4), mi = take(Uint8Array, N * 4), mw = take(Uint8Array, N * 4);
    const pos = Float32Array.from(p, x => x / head.scale), fp = pos.slice(); hand.forEach((v, i) => { for (let c = 0; c < 3; c++) fp[v * 3 + c] = fist[i * 3 + c] / head.scale; });
    const idx = new Uint16Array(head.quads * 6); for (let i = 0; i < head.quads; i++) { const q = i * 4; idx.set([quads[q], quads[q + 1], quads[q + 2], quads[q], quads[q + 2], quads[q + 3]], i * 6); }
    const m = { head, N, pos, fp, idx, bi, bw, mi, mw, nor: normals(pos, idx) }; for (let v = head.eyes[0]; v < head.eyes[0] + head.eyes[1]; v++) m.mi[v * 4] = 200; // eyeballs
    head.bones = sliceArms(m); rig = makeRig(head); setup(m); mesh = m; waiting.splice(0).forEach(f => f());
  } catch (e) { console.warn('3D body not available', e); failed = true; why = String(e && e.message || e).slice(0, 80); }
}
function normals(p, idx) {
  const n = new Float32Array(p.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}

// ---------------- shaders ----------------
const VS = `precision highp float;
attribute vec3 aP, aF, aN; attribute vec4 aB, aW, aM, aH; uniform vec4 uB[66]; uniform vec4 uHeat[5]; uniform mat4 uVP; uniform float uFist, uFlat; uniform vec3 uSun;
varying vec3 vN, vR, vW; varying float vH, vE;
float heat(float i){ int k=int(i/4.0+0.01); float r=i-float(k)*4.0; vec4 h= k==0?uHeat[0]: k==1?uHeat[1]: k==2?uHeat[2]: k==3?uHeat[3]:uHeat[4]; return r<0.5?h.x: r<1.5?h.y: r<2.5?h.z:h.w; }
void main(){
  vE = aM.x > 150.0 ? 1.0 : 0.0; vec3 p = mix(aP, aF, uFist); vR = aP;
  float h = 0.0; if (vE < 0.5) { h = max(max(heat(aM.x)*aH.x, heat(aM.y)*aH.y), max(heat(aM.z)*aH.z, heat(aM.w)*aH.w)); } vH = h;
  float leg = smoothstep(1.52,1.56,aP.y)*(1.0-smoothstep(2.18,2.2,aP.y))*(1.0-smoothstep(0.7,0.74,abs(aP.x)));
  p += aN*(h*0.022 + leg*mix(0.05,0.018,smoothstep(1.55,2.05,aP.y)));            // a working muscle swells a little; shorts stand off the skin
  if (aP.y < 0.3) p += aN*0.022;                                                  // shoes
  // dual quaternion skinning: joints turn like real ones and keep their thickness (plain matrix blending makes shoulders cave in)
  vec4 qr=vec4(0.0), qd=vec4(0.0), q0=uB[int(aB.x+0.5)*2]; vec3 lin=vec3(0.0);
  for(int i=0;i<4;i++){ float b = i==0?aB.x: i==1?aB.y: i==2?aB.z:aB.w; float w = i==0?aW.x: i==1?aW.y: i==2?aW.z:aW.w; int k=int(b+0.5)*2; vec4 a=uB[k], d=uB[k+1]; lin+=w*(p+2.0*cross(a.xyz,cross(a.xyz,p)+a.w*p)+2.0*(a.w*d.xyz-d.w*a.xyz+cross(a.xyz,d.xyz))); w*= dot(a,q0)<0.0?-1.0:1.0; qr+=w*a; qd+=w*d; }
  float ql=1.0/length(qr); qr*=ql; qd*=ql;
  vec3 q=p+2.0*cross(qr.xyz,cross(qr.xyz,p)+qr.w*p)+2.0*(qr.w*qd.xyz-qd.w*qr.xyz+cross(qr.xyz,qd.xyz)), n=aN+2.0*cross(qr.xyz,cross(qr.xyz,aN)+qr.w*aN);
  q=mix(q,lin,smoothstep(2.2,2.5,aP.y)*(1.0-smoothstep(2.95,3.12,aP.y))*(1.0-smoothstep(0.50,0.62,abs(aP.x))));  // chest and armpit stretch flat when the arm goes up, instead of ballooning
  if (uFlat > 0.5) { q -= uSun*(q.y/uSun.y); q.y = 0.004; }
  vN=n; vW=q; gl_Position=uVP*vec4(q,1.0);
}`;
const LIGHT = `uniform vec3 uEye; uniform vec3 uRight;
vec3 lit(vec3 col, vec3 N, vec3 V, float spec, vec3 rimc){ vec3 L1=normalize(uRight*-0.55+vec3(0.0,0.75,0.0)+V*0.6), L2=normalize(uRight*0.9+vec3(0.0,0.15,0.0)-V*0.15);
  float d=max(dot(N,L1),0.0), f=max(dot(N,L2),0.0), up=0.5+0.5*N.y; vec3 c=col*(mix(vec3(0.20,0.17,0.19),vec3(0.42,0.42,0.46),up)+vec3(0.95,0.90,0.82)*d+vec3(0.22,0.26,0.36)*f);
  float s=pow(max(dot(N,normalize(L1+V)),0.0),22.0)*spec, r=pow(1.0-max(dot(N,V),0.0),3.0); return c+vec3(s)+rimc*r; }`;
const FS = `precision highp float; varying vec3 vN, vR, vW; varying float vH, vE; uniform float uFlat, uT, uLook; ${LIGHT}
vec3 ramp(float h){ vec3 a=vec3(1.0,0.66,0.14), b=vec3(1.0,0.40,0.06), c=vec3(0.96,0.07,0.03), d=vec3(1.0,0.16,0.06); return h<0.45?mix(a,b,h/0.45): h<0.75?mix(b,c,(h-0.45)/0.30): mix(c,d,(h-0.75)/0.25); }
float inside(float x,float a,float b,float s){ return smoothstep(a-s,a+s,x)*(1.0-smoothstep(b-s,b+s,x)); }
void main(){
  if(uFlat>0.5){ gl_FragColor=vec4(0.0,0.0,0.0,0.30); return; }
  vec3 N=normalize(vN), V=normalize(uEye-vW); vec3 R=vR; float ax=abs(R.x);
  vec3 skin=vec3(0.70,0.47,0.34); float spec=0.13, cloth=0.0;
  if(vE>0.5){ vec2 e=vec2(ax-0.0647,R.y-3.583); float r=length(e); skin= r<0.0058?vec3(0.03): r<0.0135?vec3(0.20,0.11,0.06):vec3(0.86,0.84,0.82); spec=0.5; }
  else {
    float trunk=1.0-step(0.72,ax);
    float hem=1.56, waist=2.17+0.02*cos(R.x*3.0); cloth=trunk*step(hem,R.y)*step(R.y,waist);
    if(cloth>0.5){ skin=vec3(0.13,0.16,0.22); spec=0.03; if(R.y>waist-0.07) skin=vec3(0.07,0.08,0.11); if(ax>0.30&&abs(R.z-0.0)<0.035&&R.y<waist-0.07) skin=vec3(0.55,0.58,0.64); }
    else if(R.y<0.245&&ax<0.8){ skin= R.y<0.05?vec3(0.80):vec3(0.17,0.18,0.21); spec=0.10; if(R.y>0.2) skin=vec3(0.62); }
    else if(R.y>3.4){ // short hair, brows, lips, light stubble
      float line=mix(3.725-1.6*ax*ax, 3.60, smoothstep(0.06,0.135,ax)); line=mix(3.43,line,smoothstep(-0.06,0.10,R.z));
      float hk=smoothstep(line-0.016,line+0.020,R.y); if(hk>0.99){ skin=vec3(0.05,0.04,0.036)*(0.85+0.3*sin(R.x*160.0+R.z*120.0)*sin(R.y*140.0)); spec=0.05; }
      else { skin=mix(skin,vec3(0.06,0.048,0.042),hk); float bc=3.622+0.10*(ax-0.06)-2.2*(ax-0.07)*(ax-0.07); float brow=inside(R.y,bc-0.005,bc+0.006,0.004)*inside(ax,0.028,0.104,0.006)*step(0.12,R.z); skin=mix(skin,vec3(0.06,0.045,0.04),brow*0.9);
        float jaw=smoothstep(3.50,3.45,R.y)*smoothstep(0.0,0.1,R.z); skin=mix(skin,skin*vec3(0.80,0.80,0.82),jaw*0.55); }
    }
  }
  float h=clamp(vH,0.0,1.0), on=smoothstep(0.10,0.80,h); if(vE>0.5||(R.y>3.4)) on=0.0;
  vec3 hot=ramp(h); vec3 base=mix(skin, hot*0.8, on*(cloth>0.5?0.70:0.88));
  vec3 c=lit(base,N,V,spec,vec3(0.16,0.15,0.17)); c+=hot*on*(0.03+0.36*h*h*h)*(0.92+0.08*sin(uT*5.0)); 
  if(uLook>0.5) c=mix(c,vec3(0.95,0.97,1.0),0.55);
  gl_FragColor=vec4(c,1.0);
}`;
const VS2 = `precision highp float; attribute vec3 aP, aN, aC; uniform mat4 uVP; uniform vec4 uM[3]; uniform float uFlat; uniform vec3 uSun; varying vec3 vN, vW, vC; varying vec3 vL;
void main(){ vec4 v=vec4(aP,1.0); vec3 q=vec3(dot(uM[0],v),dot(uM[1],v),dot(uM[2],v)); vN=vec3(dot(uM[0].xyz,aN),dot(uM[1].xyz,aN),dot(uM[2].xyz,aN)); if(uFlat>0.5){ q-=uSun*(q.y/uSun.y); q.y=0.004; } vC=aC; vL=aP; vW=q; gl_Position=uVP*vec4(q,1.0); }`;
const FS2 = `precision highp float; varying vec3 vN, vW, vC, vL; uniform float uFlat, uFloor; uniform vec4 uTint; ${LIGHT}
void main(){ if(uFlat>0.5){ gl_FragColor=vec4(0.0,0.0,0.0,0.30); return; }
  if(uFloor>0.5){ float r=length(vL.xz); float a=(1.0-smoothstep(0.55,1.0,r))*uTint.a; gl_FragColor=vec4(uTint.rgb*a,a); return; }
  vec3 c=vC; if(uTint.a>0.5){ float g=sin(atan(vL.z,vL.x)*7.0+sin(vL.y*9.0)*1.3)*0.5+0.5; c*=0.86+0.2*g; } gl_FragColor=vec4(lit(c,normalize(vN),normalize(uEye-vW),0.28,vec3(0.10)),1.0); }`;
function program(vs, fs) {
  const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
  const o = { p, a: {}, u: {} }; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) { const n = gl.getActiveAttrib(p, i).name; o.a[n] = gl.getAttribLocation(p, n); }
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; o.u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return o;
}
const vbuf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; };
function setup(m) {
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = cv.height = 16; gl = cv.getContext('webgl', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true }); if (!gl) throw new Error('no WebGL');
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); P = null; }); cv.addEventListener('webglcontextrestored', () => { try { setup(mesh); } catch (e) { failed = true; } });
  }
  if (gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) < 90) throw new Error('GPU too small');
  P = { body: program(VS, FS), thing: program(VS2, FS2), b: { aP: vbuf(m.pos), aF: vbuf(m.fp), aN: vbuf(m.nor), aB: vbuf(m.bi), aW: vbuf(m.bw), aM: vbuf(m.mi), aH: vbuf(m.mw) }, idx: vbuf(m.idx, gl.ELEMENT_ARRAY_BUFFER), things: {} };
}

// ---------------- equipment and props: small meshes, y = from the fist to the tip ----------------
const WOOD = [0.56, 0.33, 0.17], DARK = [0.36, 0.20, 0.10], BRASS = [0.80, 0.56, 0.20], BAND = [0.86, 0.44, 0.10], IRON = [0.30, 0.31, 0.34], PAD = [0.24, 0.27, 0.33];
export const TIP = { club: 1.05, karla: 1.05, mudgar: 1.42, gada: 1.5 };
function lathe(o, pts, col, seg = 20, axis) { // pts [y, radius] ; axis 'x' turns it on its side
  const sn = pts.slice(1).map(([y, r], i) => { const a = r - pts[i][1], b = y - pts[i][0], L = Math.hypot(a, b) || 1; return [-a / L, b / L]; }); // slope of every ring; joined smoothly unless there is a sharp edge
  const at = (i, k) => { const a = sn[k], b = sn[k === i ? i - 1 : i]; return b && a[0] * b[0] + a[1] * b[1] > 0.5 ? [a[0] + b[0], a[1] + b[1]] : a; };
  for (let i = 0; i < pts.length - 1; i++) { const [y0, r0, c0] = pts[i], [y1, r1] = pts[i + 1], c = c0 || col;
    for (let j = 0; j < seg; j++) { const q = (y, r, k) => { const [ny, nr] = at(y === y0 && r === r0 ? i : i + 1, i); const a = k / seg * TAU, x = Math.cos(a), z = Math.sin(a); return [[x * r, y, z * r], [x * nr, ny, z * nr]]; }, a = q(y0, r0, j), b = q(y1, r1, j), d = q(y1, r1, j + 1), e = q(y0, r0, j + 1);
      for (const [p, n] of [a, b, d, a, d, e]) o.push(...(axis ? [p[1], p[0], p[2], n[1], n[0], n[2]] : [...p, ...n]), ...c); } }
}
function box(o, x0, y0, z0, x1, y1, z1, col) {
  const f = (n, a, b, c, d) => { for (const p of [a, b, c, a, c, d]) o.push(...p, ...n, ...col); };
  f([0, 0, 1], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); f([0, 0, -1], [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); f([1, 0, 0], [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
  f([-1, 0, 0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); f([0, 1, 0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); f([0, -1, 0], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
}
const MAKE = {
  club: (o) => lathe(o, [[-0.13, 0], [-0.12, 0.05], [-0.08, 0.055], [-0.055, 0.03], [0.14, 0.03], [0.34, 0.055], [0.52, 0.095, BAND], [0.56, 0.102], [0.76, 0.125], [0.92, 0.115], [1.01, 0.08], [1.05, 0]], WOOD),
  mudgar: (o) => lathe(o, [[-0.16, 0], [-0.15, 0.06], [-0.10, 0.065], [-0.07, 0.036], [0.34, 0.038], [0.42, 0.10], [0.50, 0.165, BAND], [0.55, 0.18], [0.90, 0.215], [1.22, 0.215, BAND], [1.27, 0.21], [1.38, 0.17], [1.42, 0]], DARK),
  gada: (o) => { lathe(o, [[-0.18, 0], [-0.17, 0.05], [-0.13, 0.055], [-0.11, 0.032], [1.02, 0.036]], WOOD); const c = 1.22, r = 0.24, a = []; for (let i = 0; i <= 14; i++) { const t = -Math.PI / 2 + Math.PI * i / 14; a.push([c + Math.sin(t) * r * 0.98, Math.max(0.0, Math.cos(t) * r) + (i === 7 ? 0.018 : 0)]); } lathe(o, a, BRASS, 24); lathe(o, [[0.96, 0.05], [1.0, 0.075], [1.03, 0.05]], BRASS); lathe(o, [[1.44, 0.07], [1.48, 0.075], [1.52, 0.03], [1.56, 0]], BRASS); },
  samtola: (o) => { lathe(o, [[-0.72, 0], [-0.72, 0.036], [0.72, 0.036], [0.72, 0]], WOOD, 14, 1); for (const s of [-1, 1]) { const a = [[0.56, 0], [0.56, 0.17], [0.60, 0.20], [0.66, 0.205, BAND], [0.72, 0.205], [0.80, 0.19], [0.84, 0.14], [0.85, 0]].map(([y, r, c]) => [y * s, r, c]); lathe(o, s < 0 ? a.slice().reverse() : a, DARK, 22, 1); } },
  bench: (o) => { box(o, -0.75, 0.84, 0.82, 0.75, 0.95, 1.3, PAD); for (const x of [-0.68, 0.6]) for (const z of [0.88, 1.18]) box(o, x, 0, z, x + 0.08, 0.84, z + 0.08, IRON); },
  rail: (o) => { box(o, -0.7, 2.17, 0.69, 0.7, 2.23, 0.75, IRON); for (const x of [-0.7, 0.64]) { box(o, x, 0, 0.69, x + 0.06, 2.17, 0.75, IRON); box(o, x, 0, 0.45, x + 0.06, 0.05, 1.0, IRON); } },
  wall: (o) => box(o, -1.25, 0, -0.5, 1.25, 3.7, -0.4, [0.40, 0.36, 0.34]),
  floor: (o) => { for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, b = (i + 1) / 40 * TAU; o.push(0, 0, 0, 0, 1, 0, 1, 1, 1, Math.cos(b), 0, Math.sin(b), 0, 1, 0, 1, 1, 1, Math.cos(a), 0, Math.sin(a), 0, 1, 0, 1, 1, 1); } },
};
function thing(n) { if (!P.things[n]) { const o = []; MAKE[n](o); P.things[n] = { b: vbuf(new Float32Array(o)), n: o.length / 9 }; } return P.things[n]; }
const along = (p, u) => { const y = norm(u), h = Math.abs(y[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], x = norm(cross(h, y)), z = cross(x, y); return [[x[0], y[0], z[0], p[0]], [x[1], y[1], z[1], p[1]], [x[2], y[2], z[2], p[2]]]; };
function gear(eq, S) { // where every piece of equipment is, from the fists
  if (!eq || eq === 'none') return []; const { l, r } = S.grip, u = S.dirs;
  if (eq === 'samtola') { const x = norm(sub(r, l)), z = norm(cross(x, [0, 1, 0])), y = cross(z, x), m = mix(l, r, 0.5); return [{ m: [[x[0], y[0], z[0], m[0]], [x[1], y[1], z[1], m[1]], [x[2], y[2], z[2], m[2]]], n: eq, c: m }]; }
  if (S.K.u) return [{ m: along(l, u.l), n: eq, tip: add(l, u.l, TIP[eq] * 0.88), k: 'c' }];
  return ['l', 'r'].filter(s => u[s]).map(s => ({ m: along(S.grip[s], u[s]), n: eq, tip: add(S.grip[s], u[s], TIP[eq] * 0.88), k: s }));
}

// ---------------- pose of a move at a moment ----------------
export function pose3(id, t) {
  const q = keyAt(id, t), K = q.K;
  if (K.W !== K.W2) { // one key measures the hands from the chest, the other in the room: join them in the room
    const room = (k) => { if (k.W) return { L: k.L, R: k.R }; const s = solve3(rig, { ...k, u: null, ul: null, ur: null }); return { L: s.grip.l, R: s.grip.r }; }, a = room(K.B), b = room(K.C); K.L = mix(a.L, b.L, K.e); K.R = mix(a.R, b.R, K.e); K.W = true;
  }
  const S = solve3(rig, K); S.k = q.k; S.step = q.step; return S;
}
const REST_POSE = { hip: [0, 2.05, 0], L: [-0.66, -1.0, 0.1], R: [0.66, -1.0, 0.1] };
const boxes = {};
function boundsOf(id, eq) { // the space the whole move needs, so nothing is cut off while it is turned
  if (boxes[id]) return boxes[id]; const T = cycle3(id), b = { x0: 0, x1: 0, z0: 0, z1: 0, y0: 0, y1: 0, pts: [] };
  for (let i = 0; i < 24; i++) { const S = pose3(id, T * i / 24), pts = [[S.grip.l, 0.12], [S.grip.r, 0.12], ...Object.values(S.J).map(p => [p, 0.24]), ...gear(eq, S).flatMap(g => (g.tip ? [[g.tip, 0.34]] : [[add(S.grip.l, norm(sub(S.grip.l, S.grip.r)), 0.45), 0.2], [add(S.grip.r, norm(sub(S.grip.r, S.grip.l)), 0.45), 0.2]]))];
    for (const [p, r] of pts) { b.x0 = Math.min(b.x0, p[0] - r); b.x1 = Math.max(b.x1, p[0] + r); b.z0 = Math.min(b.z0, p[2] - r); b.z1 = Math.max(b.z1, p[2] + r); b.y1 = Math.max(b.y1, p[1] + r); b.pts.push([p, r]); } }
  return (boxes[id] = b);
}

// ---------------- heat: rises with the work, cools slowly ----------------
const ROLE = { p: 1, s: 0.55, t: 0.3 };
export function heatNow(mv, S) { // target heat (0..1) per muscle for this moment of the move
  const e = effort(S), o = {}; if (!mv || !mv.mus) return o; const easy = mv.sec && mv.sec.includes('recovery') || mv.id === 'shadow_footwork' ? 0.62 : 1; // warm-ups, walking and stretching never look like hard work
  for (const r of ['p', 's', 't']) for (const m of mv.mus[r] || []) o[m] = easy * ROLE[r] * (r === 'p' ? 0.34 + 0.66 * (e[m] ?? 0.6) : 0.55 + 0.45 * (e[m] ?? 0.6)); return o;
}
export class Heat { // smooth: a muscle warms up over the first repetitions and glows strongest while it is under load
  constructor() { this.h = {}; this.warm = 0; this.t = null; }
  step(mv, S, t) { const dt = this.t == null ? 0 : Math.max(0, Math.min(0.2, t - this.t)); this.t = t; this.warm = Math.min(1, this.warm + dt / 5); const g = heatNow(mv, S); for (const m of new Set([...Object.keys(g), ...Object.keys(this.h)])) { const a = (g[m] || 0) * (0.62 + 0.38 * this.warm), c = this.h[m] || 0; this.h[m] = c + (a - c) * Math.min(1, dt * (a > c ? 7 : 2.2) + (dt ? 0 : 1)); } return this.h; }
}

// ---------------- drawing ----------------
const mat4mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
// yaw 0 = he looks at you; + turns the camera to the screen's right side of him
function camera(b, w, h, yaw, pitch, zoom = 1) {
  const f = 1 / Math.tan(0.2), a = w / h, c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2], y = yaw * Math.PI / 180, p = pitch * Math.PI / 180;
  const d = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], r = [Math.cos(y), 0, -Math.sin(y)], u = cross(d, r).map(x => x);
  // move back until the whole move fits, and centre it for this angle
  const pts = b.pts || [[b.x0, 0.05], [b.x1, 0.05]].flatMap(([x, r]) => [[[x, b.y0, 0], r], [[x, b.y1, 0], r]]); let D = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const [q, rad] of pts) { const X = q[0] * r[0] + q[2] * r[2], Y = q[0] * u[0] + q[1] * u[1] + q[2] * u[2]; x0 = Math.min(x0, X - rad); x1 = Math.max(x1, X + rad); y0 = Math.min(y0, Y - rad); y1 = Math.max(y1, Y + rad); }
  const dc = c[0] * d[0] + c[1] * d[1] + c[2] * d[2], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; for (let i = 0; i < 3; i++) c[i] = r[i] * cx + u[i] * cy + d[i] * dc;
  for (const [q, rad] of pts) { const e = sub(q, c), qr = Math.abs(e[0] * r[0] + e[2] * r[2]) + rad, qu = Math.abs(e[0] * u[0] + e[1] * u[1] + e[2] * u[2]) + rad, qd = e[0] * d[0] + e[1] * d[1] + e[2] * d[2]; D = Math.max(D, qd + qr * f / a, qd + qu * f); }
  D = D * 1.03 / zoom; const eye = add(c, d, D), n = Math.max(0.1, D - 5), fa = D + 6;
  const V = new Float32Array([r[0], u[0], d[0], 0, r[1], u[1], d[1], 0, r[2], u[2], d[2], 0, -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]), -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]), -(d[0] * eye[0] + d[1] * eye[1] + d[2] * eye[2]), 1]);
  const Pj = new Float32Array([f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, -(fa + n) / (fa - n), -1, 0, 0, -2 * fa * n / (fa - n), 0]); return { VP: mat4mul(Pj, V), eye, r };
}
const SUN = norm([-0.18, 1, 0.12]);
function attr(p, n, b, size, type = gl.FLOAT, nrm = false, stride = 0, off = 0) { const l = p.a[n]; if (l == null || l < 0) return; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, type, nrm, stride, off); }
const off = (p) => Object.values(p.a).forEach(l => gl.disableVertexAttribArray(l));
// o: { S (solved pose), eq, prop, box, yaw, pitch, zoom, heat {muscle: 0..1}, t, floor (colour), ghost }. Returns { canvas, w, h, project(point) → [x, y] in pixels }
export function render3d(w, h, o) {
  if (!ready3d() || !P || gl.isContextLost()) return null; w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
  if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
  const box = o.box || { x0: -0.95, x1: 0.95, y0: 0, y1: 3.95, z0: -0.4, z1: 0.4 }, S = o.S || solve3(rig, REST_POSE), C = camera(box, w, h, o.yaw || 0, o.pitch ?? 8, o.zoom);
  gl.viewport(0, 0, w, h); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clearStencil(0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const B = P.body, T = P.thing, items = [...gear(o.eq, S), ...(o.prop ? [{ n: o.prop, m: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]], prop: true }] : [])];
  const common = (p, flat) => { gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uVP, false, C.VP); gl.uniform1f(p.u.uFlat, flat ? 1 : 0); gl.uniform3fv(p.u.uSun, SUN); gl.uniform3fv(p.u.uEye, C.eye); gl.uniform3fv(p.u.uRight, C.r); };
  const body = (flat) => {
    common(B, flat); const u = new Float32Array(264); rig.bones.forEach((n, i) => { // bone → dual quaternion
      const { R, o: a, p } = S.M[n], c = app(R, a), x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2], q = quat(R);
      u.set(q, i * 8); u.set([0.5 * (x * q[3] + y * q[2] - z * q[1]), 0.5 * (-x * q[2] + y * q[3] + z * q[0]), 0.5 * (x * q[1] - y * q[0] + z * q[3]), -0.5 * (x * q[0] + y * q[1] + z * q[2])], i * 8 + 4); });
    gl.uniform4fv(B.u.uB, u); const ht = new Float32Array(20); mesh.head.muscles.forEach((m, i) => { ht[i] = (o.heat || {})[m] || 0; }); gl.uniform4fv(B.u.uHeat, ht); gl.uniform1f(B.u.uFist, o.eq && o.eq !== 'none' && !o.open || S.K.fist ? 1 : (S.K.flat || 0) > 0.5 ? 0 : 0.3); gl.uniform1f(B.u.uT, o.t || 0); gl.uniform1f(B.u.uLook, 0);
    attr(B, 'aP', P.b.aP, 3); attr(B, 'aF', P.b.aF, 3); attr(B, 'aN', P.b.aN, 3); attr(B, 'aB', P.b.aB, 4, gl.UNSIGNED_BYTE); attr(B, 'aW', P.b.aW, 4, gl.UNSIGNED_BYTE, true); attr(B, 'aM', P.b.aM, 4, gl.UNSIGNED_BYTE); attr(B, 'aH', P.b.aH, 4, gl.UNSIGNED_BYTE, true);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, P.idx); gl.drawElements(gl.TRIANGLES, mesh.idx.length, gl.UNSIGNED_SHORT, 0); off(B);
  };
  const draw = (n, m, flat, tint, floor) => { common(T, flat); const g = thing(n); gl.uniform4fv(T.u.uM, new Float32Array(m.flat())); gl.uniform1f(T.u.uFloor, floor ? 1 : 0); gl.uniform4fv(T.u.uTint, tint || [0, 0, 0, MAKE[n].length && /club|mudgar|gada|samtola|karla/.test(n) ? 1 : 0]); attr(T, 'aP', g.b, 3, gl.FLOAT, false, 36, 0); attr(T, 'aN', g.b, 3, gl.FLOAT, false, 36, 12); attr(T, 'aC', g.b, 3, gl.FLOAT, false, 36, 24); gl.drawArrays(gl.TRIANGLES, 0, g.n); off(T); };
  if (o.floor) { const b = box, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, r = Math.max(b.x1 - b.x0, b.z1 - b.z0) * 0.62; gl.depthMask(false); draw('floor', [[r, 0, 0, cx], [0, 1, 0, 0], [0, 0, r, cz]], false, o.floor, true); gl.depthMask(true); }
  // shadow on the ground: every pixel is darkened only once
  gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.depthMask(false); body(true); for (const g of items) if (!g.prop) draw(g.n === 'karla' ? 'club' : g.n, g.m, true); gl.depthMask(true); gl.disable(gl.STENCIL_TEST);
  body(false); for (const g of items) if (!(g.n === 'wall' && C.eye[2] < -0.5)) draw(g.n === 'karla' ? 'club' : g.n, g.m, false);
  gl.flush();
  const M = C.VP; return { canvas: cv, w, h, sy: cv.height - h, gear: items, project: (p) => { const W = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15]; return [((M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12]) / W * 0.5 + 0.5) * w, (0.5 - (M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13]) / W * 0.5) * h]; } };
}

// Draw a move into a 2D canvas context, in the box x,y,w,h (canvas units; k = real pixels per unit).
// o: { t, yaw, pitch, zoom, heat: Heat | object, trail, floor, still }
export function drawMove3d(g, mv, x, y, w, h, k, o = {}) {
  if (!ready3d() || !MOTION[mv.id]) return null; const m = MOTION[mv.id], t = o.t || 0, S = pose3(mv.id, t), b = boundsOf(mv.id, mv.eq);
  const heat = o.heat instanceof Heat ? o.heat.step(mv, S, t) : o.heat || {}, R = render3d(w * k, h * k, { S, eq: mv.eq, prop: m.prop, box: b, yaw: o.yaw ?? m.yaw, pitch: o.pitch, zoom: o.zoom, heat, t, floor: o.floor }); if (!R) return null;
  g.drawImage(R.canvas, 0, R.sy, R.w, R.h, x, y, w, h);
  if (o.trail && m.flow) trail(g, mv, t, R, x, y, k);
  return S;
}
// where the equipment (or the hand) has just been, and an arrow in the direction it moves now
function trail(g, mv, t, R, x, y, k) {
  if (!mv.eq || mv.eq === 'none') return; const N = 16, step = 0.045, lines = {};
  for (let i = 0; i <= N; i++) { const S = pose3(mv.id, t - i * step); for (const q of gear(mv.eq, S)) { const p = q.tip || q.c, a = R.project(p); (lines[q.k || 'c'] = lines[q.k || 'c'] || []).push([x + a[0] / k, y + a[1] / k]); } }
  g.save(); g.lineCap = 'round';
  for (const a of Object.values(lines)) { let L = 0; for (let i = 1; i < a.length; i++) { const d = Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]); L += d; g.strokeStyle = `rgba(255,190,90,${0.75 * (1 - i / a.length)})`; g.lineWidth = Math.max(1, 7 * (1 - i / a.length)); g.beginPath(); g.moveTo(...a[i - 1]); g.lineTo(...a[i]); g.stroke(); } }
  g.restore();
}
export const info3d = { get why() { return why; },  yaw: (id) => MOTION[id].yaw, pose: (id, t) => pose3(id, t), cycle: cycle3, get rig() { return rig; }, bounds: boundsOf };

// the standing man with a fixed heat per muscle (progress page, muscle list)
export function drawStanding(g, x, y, w, h, k, heat, yaw, t, pitch) { if (!ready3d()) return false; const R = render3d(w * k, h * k, { S: solve3(rig, REST_POSE), eq: 'none', yaw, pitch, heat, t, floor: [0.45, 0.22, 0.12, 0.4] }); if (R) g.drawImage(R.canvas, 0, R.sy, R.w, R.h, x, y, w, h); return !!R; }
