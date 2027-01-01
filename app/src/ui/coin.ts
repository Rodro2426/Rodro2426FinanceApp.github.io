// The logo's coin in 3D, for the chat's welcome. Every pixel is worked out on the graphics chip: a disc with relief, lit
// like in a photo studio. It's made once, a moment after the app opens, and lent to each chat: making it takes long
// enough to be felt if it happened while the chat is opening.
const FRAG = `precision highp float;
uniform vec2 res; uniform mat3 R;
const float H = .13;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float arrow(vec2 p){ float d = min(seg(p, vec2(-.43,-.27), vec2(-.17,-.01)), min(seg(p, vec2(-.17,-.01), vec2(.03,-.17)), seg(p, vec2(.03,-.17), vec2(.40,.26))));
  return min(d, min(seg(p, vec2(.41,.27), vec2(.10,.27)), seg(p, vec2(.41,.27), vec2(.41,-.04)))) - .068; }
float letter(vec2 p){ return min(abs(length(p - vec2(.05,.10)) - .27) - .075, seg(p, vec2(-.235,.36), vec2(-.235,-.50)) - .075); }
// What's raised on a face, and how much of it is blue enamel.
float mark(vec2 p, float s){ return s > 0. ? arrow(p) : letter(vec2(-p.x, p.y)); }
float relief(vec2 p, float s){ float r = length(p), a = atan(p.y, p.x);
  float h = smoothstep(.845, .90, r) * .050 - smoothstep(.955, 1., r) * .060;
  h += (1. - smoothstep(.0, .030, abs(r - .715 - .026 * cos(14. * a)) - .012)) * .022;
  return h + (1. - smoothstep(-.022, .022, mark(p, s))) * .034; }
// The studio around the coin: a big soft light above, two tall ones at the sides, and the blue of the app below.
vec3 studio(vec3 d){
  vec3 c = mix(vec3(.20,.17,.20), vec3(.92,.90,.86), smoothstep(-.75, .85, d.y + d.z * .30));
  c += vec3(1.,.97,.90) * 1.25 * smoothstep(.16, .0, abs(d.x + .52 - d.y * .25) - .10) * smoothstep(-.5, .2, d.y);
  c += vec3(1.) * .75 * smoothstep(.10, .0, abs(d.x - .66) - .05);
  c += vec3(.9,.95,1.) * .8 * smoothstep(.55, .95, d.y);
  return c + vec3(.10,.18,.75) * .55 * smoothstep(-.1, -.9, d.y); }
vec4 disc(vec3 o, vec3 d){
  vec3 ro = o * R, rd = d * R; // world to coin
  float best = 1e5, s = 0.; vec3 n = vec3(0.), p = vec3(0.); 
  if (abs(rd.z) > 1e-4) { s = -sign(rd.z); float t = (s * H - ro.z) / rd.z; vec3 q = ro + rd * t; if (t > 0. && dot(q.xy, q.xy) < 1.) { best = t; p = q; } }
  bool side = false; float A = dot(rd.xy, rd.xy), B = dot(ro.xy, rd.xy), C = dot(ro.xy, ro.xy) - 1., D = B * B - A * C;
  if (best > 1e4 && D > 0. && A > 1e-6) { float t = (-B - sqrt(D)) / A; vec3 q = ro + rd * t; if (t > 0. && abs(q.z) < H) { best = t; p = q; side = true; } }
  if (best > 1e4) return vec4(0.);
  float blue = 0.;
  if (side) { float a = atan(p.y, p.x), k = smoothstep(H, H * .78, abs(p.z)); n = vec3(p.xy, sign(p.z) * (1. - k) * .9); n.xy += vec2(-p.y, p.x) * sin(a * 84.) * .55 * k; }
  else { float e = .006; n = vec3(-(relief(p.xy + vec2(e,0.), s) - relief(p.xy - vec2(e,0.), s)) / (2. * e), -(relief(p.xy + vec2(0.,e), s) - relief(p.xy - vec2(0.,e), s)) / (2. * e), 1.);
    n.xy += p.xy * .20; n.z *= s; blue = 1. - smoothstep(-.014, .008, mark(p.xy, s)); }
  n = normalize(R * normalize(n));
  vec3 r = reflect(d, n), env = studio(r); float f = pow(1. - max(dot(-d, n), 0.), 4.);
  vec3 gold = env * mix(vec3(1.,.755,.17), vec3(1.,.95,.78), f) + vec3(.22,.145,.02) + max(env.r - 1., 0.) * vec3(.0,.06,.62);
  if (!side) { float q = length(p.xy); gold *= 1. - .30 * smoothstep(.10, .0, abs(q - .825)); gold *= 1. - .22 * smoothstep(.05, .0, abs(mark(p.xy, s) - .02)); gold *= .94 + .06 * smoothstep(.9, .2, q); }
  vec3 enamel = vec3(.10,.22,.84) * (.50 + .75 * max(dot(n, normalize(vec3(-.3,.7,.7))), 0.)) + env * .10 + pow(max(env.r - 1., 0.), 2.) * .5;
  vec3 c = mix(gold, enamel, blue);
  return vec4(pow(c / (1. + max(c - .9, 0.) * .55), vec3(.94)), 1.); }
vec4 shot(vec2 u){ return disc(vec3(0., 0., 6.), normalize(vec3(u * 1.12, -6.))); }
void main(){ vec4 s = vec4(0.); for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) { vec2 q = (gl_FragCoord.xy + (vec2(float(i), float(j)) + .5) / 2. - .5) / res; s += shot(q * 2. - 1.); } gl_FragColor = s / 4.; }`;

export const COIN = 84;
const TAU = Math.PI * 2, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * x * (x * (x * 6 - 15) + 10));

type Coin = { canvas: HTMLCanvasElement; draw: (t: number, spun: number) => void };
let made: Coin | null | undefined;

/** The coin, or null where the browser can't draw it. */
export function coin(): Coin | null {
  if (made !== undefined) return made;
  const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { antialias: false });
  if (!gl) return (made = null);
  const px = COIN * Math.min(3, Math.max(2, devicePixelRatio || 1)); canvas.width = canvas.height = px;
  let uR: WebGLUniformLocation | null = null;
  const build = () => {
    const p = gl.createProgram()!;
    for (const [kind, src] of [[gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }'], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
    gl.viewport(0, 0, px, px); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    uR = gl.getUniformLocation(p, 'R'); gl.uniform2f(gl.getUniformLocation(p, 'res'), px, px);
    return true;
  };
  if (!build()) return (made = null);
  // The phone takes the drawing away when the app has been in the background; it comes back by itself.
  canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', build);
  /** Second `t`: a slow turn every 5.2 s with a rest facing you, and `spun` (0 to 1) of the two turns a tap gives. */
  const draw = (t: number, spun: number) => {
    const k = t / 5.2, n = Math.floor(k), yaw = TAU * (n + ease((k - n - 0.28) / 0.72) + 2 * (1 - (1 - spun) ** 3)) + Math.sin(t * 1.3) * 0.16, lean = -0.16 + Math.sin(t * 0.9) * 0.07;
    const ca = Math.cos(yaw), sa = Math.sin(yaw), cb = Math.cos(lean), sb = Math.sin(lean);
    gl.uniformMatrix3fv(uR, false, [ca, sb * sa, -cb * sa, 0, cb, sb, sa, -sb * ca, cb * ca]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.style.transform = `translateY(${-2.1 * Math.sin(t * 1.5) - 8 * Math.sin(Math.min(1, spun * 1.7) * Math.PI)}px)`;
  };
  draw(0, 0);
  // Shown once where nobody sees it: the first time a drawing reaches the screen costs two frames.
  canvas.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none'; document.body.append(canvas);
  setTimeout(() => { if (canvas.parentNode === document.body) canvas.remove(); }, 200);
  return (made = { canvas, draw });
}

/** Puts the coin in `box` and keeps it turning. Gives back what takes it out and what spins it. */
export function showCoin(box: HTMLElement) {
  const c = coin(); if (!c) return null;
  let raf = 0, t0 = 0, tap = 0;
  const loop = (now: number) => { raf = requestAnimationFrame(loop); t0 ||= now; if (tap < 0) tap = now; if (box.offsetWidth) c.draw((now - t0) / 1000, tap ? Math.min(1, (now - tap) / 1100) : 0); };
  c.canvas.style.cssText = ''; box.append(c.canvas); c.draw(0, 0); if (!calm()) raf = requestAnimationFrame(loop);
  return { out: () => { cancelAnimationFrame(raf); c.canvas.remove(); }, spin: () => { tap = -1; } };
}
