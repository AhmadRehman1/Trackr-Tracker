// The City at 6am, drawn from today's list: every tower is a firm and every
// floor is one of its programmes. A floor is lit amber while it's taking
// applications, red in its last week, and dark until it opens. The front
// page's hero (site/app/src/components/Skyline.jsx) loads this on its own,
// after the page has drawn, so it's not part of the app's script; without
// WebGL 2 the still picture under it (sky/*.webp) stays.
//
// One draw call for the city (a box per floor, instanced) into an
// antialiased buffer, then one full-screen pass that adds the sky, the glow
// around lit windows and the river's reflection. Towers stand straight: the
// horizon is placed by shifting the lens, not by tilting the camera.

const FLOOR_MAX = 1.9; // a floor's height; less when one firm has very many
const TALLEST = 64;
const CELL = 5.7;
const DIST = 104; // from the camera to the middle of the city
const SHORE = 7; // where the river starts

const CITY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 off; layout(location=3) in vec3 size; layout(location=4) in vec4 info; // state, seed, tower, order
uniform mat4 vp; uniform vec3 eye; uniform float rise;
out vec3 vN; out vec2 vUV; out vec3 vW; flat out vec4 vI; flat out vec3 vS; out float vOn;
void main(){
  vec3 q = p*size; 
  float t = clamp(rise*1.9 - info.w*0.9, 0., 1.);
  vOn = t;
  vec3 w = off + q;
  vN = n; vW = w; vI = info; vS = size;
  vUV = abs(n.x)>.5 ? vec2(p.z*size.z, p.y*size.y) : abs(n.z)>.5 ? vec2(p.x*size.x, p.y*size.y) : p.xz*size.xz;
  gl_Position = vp*vec4(w,1.);
}`;

const CITY_FS = `#version 300 es
precision highp float;
in vec3 vN; in vec2 vUV; in vec3 vW; flat in vec4 vI; flat in vec3 vS; in float vOn;
uniform vec3 eye; uniform float pick; uniform float pickFloor; uniform float dawn;
out vec4 o;
float h(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
void main(){
  float state = vI.x, seed = vI.y;
  bool here = abs(vI.z-pick)<.5;
  float d = length(vW-eye);
  // Glass, darker towards the viewer, catching the dawn from the right.
  vec3 body = mix(vec3(.012,.040,.052), vec3(.030,.082,.100), fract(seed*7.3));
  vec3 c;
  if (state < -2.5) {
    // Streets: dark, with the lamps' light pooling between the blocks.
    vec2 q = abs(fract(vW.xz/vec2(11.4,17.))-.5);
    c = vec3(.012,.034,.042) + vec3(.40,.215,.085)*(exp(-min(q.x*11.4,q.y*17.)*.9)*.55+.05)*smoothstep(7.1,2.,vW.z);
  } else if (vN.y > .5) {
    c = body*1.5 + vec3(.10,.085,.070)*(.5+dawn);
  } else {
    float side = vN.x > .5 ? 1. : 0.;
    c = body*(side>.5 ? 1.7 : vN.x<-.5 ? .65 : 1.) + side*vec3(.115,.066,.036)*(.55+dawn);
    if (state > -.5) {
      float wide = abs(vN.x)>.5 ? vS.z : vS.x;
      float cols = max(3., floor(wide/.52));
      vec2 g = vec2((vUV.x/wide+.5)*cols, (vUV.y/vS.y)*2.);
      vec2 id = floor(g), f = fract(g);
      vec2 aa = fwidth(g);
      vec2 e = smoothstep(vec2(.13,.20)-aa, vec2(.13,.20)+aa, f)*(1.-smoothstep(vec2(.87,.84)-aa, vec2(.87,.84)+aa, f));
      float cover = mix(e.x*e.y, .47, clamp(max(aa.x,aa.y)*1.3-.35,0.,1.));
      float r = h(vec3(id+vN.xz*7., seed*91.+vW.y*.0)+floor(vI.w*400.));
      vec3 lamp; float lit;
      if (state < .5) { lamp = vec3(.30,.50,.56); lit = r > .90 ? .42 : .055; }
      else if (state < 1.5) { lamp = mix(vec3(1.,.60,.22), vec3(1.,.80,.47), r); lit = r < .10 ? .20 : .62+.55*fract(r*13.); }
      else { lamp = mix(vec3(1.,.22,.12), vec3(1.,.38,.20), r); lit = r < .05 ? .4 : .80+.45*fract(r*13.); }
      lit *= smoothstep(0.,1.,vOn*1.6-r*.6);
      if (side>.5||vN.x<-.5) lit *= .8;
      if (here) { lit = max(lit,.35)*1.25; if (pickFloor > -.5 && abs(floor(vW.y/vS.y*.94)-pickFloor)<.5) { lit = 1.35; lamp = mix(lamp, vec3(1.,.95,.86), .55); } }
      c = mix(c, lamp*lit, cover*(state<.5 ? .85 : 1.));
    } else if (vI.x < -1.5) { c = vec3(1.,.20,.12)*1.1; } // the light on a mast
  }
  // Street light at the foot of everything, then haze with distance.
  if (state > -2.5) c += vec3(.36,.20,.085)*exp(-vW.y*.62)*.42;
  float haze = (1.-exp(-max(d-92.,0.)*.0165))*mix(1., .5, smoothstep(0.,40.,vW.y));
  c = mix(c, mix(vec3(.060,.150,.170), vec3(.50,.300,.180), smoothstep(-60.,50.,vW.x)*.72+dawn*.25), haze*.86);
  // The ground runs out into the haze rather than ending in a line.
  float a = state < -2.5 ? 1.-smoothstep(105.,205.,d) : 1.;
  o = vec4(c*a,a);
}`;

const SKY_VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;

const SKY_FS = `#version 300 es
precision highp float;
uniform sampler2D city; uniform vec2 res; uniform float shore; uniform float hor; uniform float sun; uniform float time; uniform float dawn; uniform float fadeL;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 sky(vec2 uv){
  float asp = res.x/res.y;
  float y = max(uv.y-hor,0.)/(1.-hor);
  float x = (uv.x-sun)*asp;
  vec3 top = vec3(.016,.066,.086), mid = vec3(.040,.180,.212), low = vec3(.330,.355,.320), fire = vec3(1.,.600,.300);
  vec3 c = mix(mid, top, smoothstep(.10,.85,y));
  float near = exp(-x*x*(1.15-.5*dawn));
  c = mix(c, low, exp(-y*4.6)*(.50+.45*near));
  c = mix(c, fire, exp(-y*7.5)*near*(.74+.2*dawn));
  // Long thin cloud, lit from underneath.
  float cl = smoothstep(.50,.86, fbm(vec2(uv.x*asp*1.5+time*.004, uv.y*15.)))*smoothstep(.02,.20,y)*(1.-smoothstep(.45,.95,y));
  c += cl*mix(vec3(.018,.050,.056), vec3(.42,.205,.10), near*exp(-y*2.6))*1.05;
  vec2 g = uv*res/2.6; float s = hash(floor(g));
  c += step(.9986,s)*vec3(.75,.88,.92)*smoothstep(.35,.9,y)*.55*fract(s*917.)*(1.-dawn);
  return c;
}
vec3 view(vec2 uv, float lod){ vec4 t = textureLod(city, uv, lod); return mix(sky(uv), t.rgb/max(t.a,.001), t.a); }
vec3 glow(vec2 uv){
  vec3 b = vec3(0.);
  float j = hash(gl_FragCoord.xy+fract(time))-.5;
  for (int i=2;i<7;i++){ float l=float(i); vec2 q = uv + j*exp2(l)*.28/res; vec3 t = textureLod(city,q,l).rgb; b += max(t-.085,0.)*(i<4?.30:.42); }
  return b;
}
void main(){
  vec2 uv = gl_FragCoord.xy/res; vec3 c;
  if (uv.y > shore) {
    c = view(uv,0.) + glow(uv);
  } else {
    // The river: the city upside down, broken up by the water, softer nearer to you.
    float d = (shore-uv.y)/max(shore,.001);
    float px = (uv.x-.5)*res.x/res.y;
    float persp = 1./(.06+d);
    float w = noise(vec2(px*persp*2.2+time*.18, persp*13.-time*.5))-.5 + .5*(noise(vec2(px*persp*7.-time*.25, persp*34.-time*.8))-.5);
    vec2 r = vec2(uv.x + w*.016*(.25+d*1.4), shore + (shore-uv.y)*1.12 + w*.045*(.15+d));
    vec3 s = vec3(0.);
    for (int i=0;i<5;i++){ float k=float(i)/4.; vec2 q = r+vec2(0.,(k-.35)*.06*(.25+d*1.6)); s += view(q, 1.+d*2.6)+glow(q)*.8; }
    s /= 5.;
    c = s*vec3(.66,.74,.76)*(1.-d*.62) + vec3(.006,.022,.028);
    c += max(w,0.)*vec3(.05,.05,.045)*(1.-d);
    c *= mix(.55, 1., smoothstep(0.,.03,d));
  }
  // Quieter behind the headline.
  float left = 1.-smoothstep(0.,.62,uv.x);
  c *= 1.-fadeL*left*.30;
  c = c/(1.+max(max(c.r,c.g),c.b)*.16)*1.12;
  c += (hash(gl_FragCoord.xy+fract(time)*61.)-.5)*.016;
  o = vec4(c,1.);
}`;

const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Where each firm's tower stands: the biggest round two centres, as London has, the rest thinning out. */
function plan(firms) {
  const rand = rng(29);
  const max = Math.max(...firms.map((f) => f.floors.length));
  const floorH = Math.min(FLOOR_MAX, TALLEST / max);
  const cores = [[18, -26], [64, -40]];
  const cells = [];
  for (let gx = -26; gx <= 26; gx++) {
    for (let gz = 0; gz < 20; gz++) {
      if (gx % 6 === 3) continue; // streets running back from the river
      const x = 12 + gx * CELL;
      const z = SHORE - 5 - gz * CELL * (1 + gz * 0.02);
      const far = Math.min(...cores.map(([cx, cz], i) => Math.hypot((x - cx) / 2.3, (z - cz) * 0.8) + i * 5));
      cells.push({ x, z, d: far + rand() * 9, row: gz });
    }
  }
  cells.sort((a, b) => a.d - b.d);
  const order = [...firms].sort((a, b) => b.floors.length - a.floors.length);
  const taken = new Set();
  const towers = [];
  order.forEach((firm, i) => {
    const n = firm.floors.length;
    // Big firms stand apart from each other and off the front row.
    const cell = cells.find((c, k) => !taken.has(k) && (n < 6 || (c.row > 0 && towers.every((t) => t.n < 6 || Math.hypot(t.x - c.x, (t.z - c.z) * 0.55) > (n > 8 ? 9 : 7.2)))) && (taken.add(k), true));
    if (!cell) return;
    const w = n >= 6 ? 4.3 + rand() * 0.9 : 3 + rand() * 1.9;
    towers.push({ firm, n, i, x: cell.x + (rand() - 0.5) * 0.7, z: cell.z + (rand() - 0.5) * 0.7, w, d: n >= 6 ? w * (0.85 + rand() * 0.25) : 3 + rand() * 1.9, h: n * floorH, seed: rand(), order: Math.min(1, cell.d / 62) });
  });
  return { towers, floorH };
}

/** Every box to draw: [offset 3, size 3, state, seed, tower, order]. */
function boxes({ towers, floorH }) {
  const out = [];
  for (const t of towers) {
    const cut = [0.62 + t.seed * 0.12, 0.86];
    t.firm.floors.forEach((f, k) => {
      const up = k / t.n;
      const s = t.n < 9 ? 1 : up > cut[1] ? 0.66 : up > cut[0] ? 0.84 : 1;
      out.push(t.x, k * floorH, t.z, t.w * s, floorH * 0.94, t.d * s, f.state, (t.seed + k * 0.137) % 1, t.i, Math.min(1, t.order * 0.7 + up * 0.3));
      out.push(t.x, (k + 0.94) * floorH, t.z, t.w * s * 0.93, floorH * 0.06, t.d * s * 0.93, -1, t.seed, -9, 0);
    });
    if (t.n >= 11) {
      out.push(t.x, t.h, t.z, 0.24, 5 + t.seed * 4, 0.24, -1, t.seed, -9, 0);
      out.push(t.x, t.h + 5 + t.seed * 4, t.z, 0.46, 0.46, 0.46, -2, t.seed, -9, 0);
    } else if (t.n < 6 && t.seed > 0.45) out.push(t.x + (t.seed - 0.7) * 2, t.h, t.z, 1.1, 0.7, 1.2, -1, t.seed, -9, 0);
  }
  // The ground, back from the river's edge.
  out.push(0, -0.6, SHORE - 170, 900, 0.6, 340, -3, 0.2, -9, 0);
  return new Float32Array(out);
}

function cube() {
  const v = [];
  const face = (n, a, b, c, d) => [a, b, c, a, c, d].forEach((p) => v.push(...p, ...n));
  const [l, r, f, k] = [-0.5, 0.5, 0.5, -0.5];
  face([0, 0, 1], [l, 0, f], [r, 0, f], [r, 1, f], [l, 1, f]);
  face([1, 0, 0], [r, 0, f], [r, 0, k], [r, 1, k], [r, 1, f]);
  face([-1, 0, 0], [l, 0, k], [l, 0, f], [l, 1, f], [l, 1, k]);
  face([0, 1, 0], [l, 1, f], [r, 1, f], [r, 1, k], [l, 1, k]);
  return new Float32Array(v);
}

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "skyline: shader");
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(p, i);
    u[name] = gl.getUniformLocation(p, name);
  }
  return { p, u };
}

/**
 * Draws the city on `canvas`.
 * - firms: [{ name, floors: [{ state: 0 dark | 1 open | 2 last week, ... }] }]
 * - frame(): { shore, top, core, quiet } where the river starts and how high the tallest tower
 *   may reach (px from the canvas's top), where the middle of the city stands (0 to 1 across),
 *   and how much to darken behind text on the left (0 to 1)
 * - onPick({ firm, floor, x, y } | null): the floor under the pointer
 * - still: one picture, redrawn only when something changes
 * Returns { pick(x, y), spots(names), stop() }, or null when it can't.
 */
export function skyline(canvas, firms, { frame, onPick, onReady, still = false } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl || !firms.length) return null;
  // Drawn by the processor, not a graphics chip: one picture, so it never slows the page.
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  if (info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) still = true;

  const city = plan(firms);
  const data = boxes(city);
  const count = data.length / 10;
  const top = Math.max(...city.towers.map((t) => t.h)) + 9;
  const A = program(gl, CITY_VS, CITY_FS);
  const B = program(gl, SKY_VS, SKY_FS);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, cube(), gl.STATIC_DRAW);
  for (const [i, o] of [[0, 0], [1, 12]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, o);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  for (const [i, n, o] of [[2, 3, 0], [3, 3, 12], [4, 4, 24]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, o);
    gl.vertexAttribDivisor(i, 1);
  }
  const blank = gl.createVertexArray();

  // Drawn antialiased, then copied to a texture whose smaller copies make the glow.
  const msaa = gl.createFramebuffer();
  const flat = gl.createFramebuffer();
  const color = gl.createRenderbuffer();
  const depth = gl.createRenderbuffer();
  const tex = gl.createTexture();
  let W = 0, H = 0, cssW = 0, cssH = 0;
  let view = null; // the numbers that put a point of the city on the screen
  const look = { x: 0, tx: 0, y: 0, ty: 0 };
  let picked = null;
  let raf = 0, begun = 0, last = 0, seen = true, stopped = false;

  function resize() {
    const box = canvas.getBoundingClientRect();
    cssW = box.width;
    cssH = box.height;
    const dpr = Math.min(devicePixelRatio || 1, cssW > 1600 ? 1.25 : cssW < 700 ? 2 : 1.75);
    const w = Math.max(2, Math.round(cssW * dpr));
    const h = Math.max(2, Math.round(cssH * dpr));
    if (w === W && h === H) return;
    W = canvas.width = w;
    H = canvas.height = h;
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, W, H);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, flat);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  }

  function draw(now) {
    if (!W) return;
    const f = frame?.() ?? {};
    const shoreY = f.shore ?? cssH * 0.78;
    const high = shoreY - (f.top ?? cssH * 0.12);
    const time = still ? 40 : now / 1000;
    const rise = still ? 1 : Math.min(1, (now - begun) / 2600);
    const dawn = f.dawn ?? 0;
    // px per unit at the middle of the city, so the tallest tower just fits.
    const scale = high / top;
    const focal = scale * DIST;
    const eye = [look.x * 5 + (still ? 0 : Math.sin(time * 0.05) * 2.2), 16.5 - look.y * 4, DIST - 22];
    const yaw = -eye[0] / (DIST * 1.1);
    const core = f.core ?? 0.68;
    // The water's edge goes exactly at shoreY.
    const shorePx = (focal * eye[1]) / (eye[2] - SHORE);
    const horizon = shoreY - shorePx;
    const cx = cssW * core - focal * (30 / DIST);
    view = { eye, yaw, focal, cx, horizon };
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const [near, far] = [4, 400];
    const fx = (2 * focal) / cssW, fy = (2 * focal) / cssH;
    const ox = (2 * cx) / cssW - 1, oy = 1 - (2 * horizon) / cssH;
    // view-projection: turn by yaw about the eye, then a shifted lens.
    const X = [c, 0, s], Z = [-s, 0, c];
    const dot = (a) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    const row = (a, b, t) => a.map((v, i) => v * fx - b[i] * t);
    const r0 = row(X, Z, ox), r1 = [-Z[0] * oy, fy, -Z[2] * oy];
    const k1 = -(far + near) / (far - near), k2 = (-2 * far * near) / (far - near);
    const m = new Float32Array([
      r0[0], r1[0], Z[0] * k1, -Z[0],
      r0[1], r1[1], 0, 0,
      r0[2], r1[2], Z[2] * k1, -Z[2],
      dot(X) * fx - dot(Z) * ox, -eye[1] * fy - dot(Z) * oy, dot(Z) * k1 + k2, -dot(Z),
    ]);

    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(A.p);
    gl.uniformMatrix4fv(A.u.vp, false, m);
    gl.uniform3fv(A.u.eye, eye);
    gl.uniform1f(A.u.rise, rise);
    gl.uniform1f(A.u.dawn, dawn);
    gl.uniform1f(A.u.pick, picked ? picked.t.i : -5);
    gl.uniform1f(A.u.pickFloor, picked ? picked.k : -1);
    gl.bindVertexArray(vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, count);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, flat);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(B.p);
    gl.uniform2f(B.u.res, W, H);
    gl.uniform1f(B.u.shore, 1 - shoreY / cssH);
    gl.uniform1f(B.u.hor, 1 - horizon / cssH);
    gl.uniform1f(B.u.sun, Math.min(0.94, core + 0.08));
    gl.uniform1f(B.u.time, time);
    gl.uniform1f(B.u.dawn, dawn);
    gl.uniform1f(B.u.fadeL, f.quiet ?? 0);
    gl.bindVertexArray(blank);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now) {
    raf = 0;
    if (stopped || !seen) return;
    if (!begun) begun = now;
    const dt = Math.min(60, now - (last || now));
    last = now;
    const ease = 1 - Math.exp(-dt / 420);
    look.x += (look.tx - look.x) * ease;
    look.y += (look.ty - look.y) * ease;
    draw(now);
    onReady?.();
    onReady = null;
    if (!still) raf = requestAnimationFrame(tick);
  }
  const wake = () => {
    if (!raf && !stopped) raf = requestAnimationFrame(tick);
  };

  const project = ({ eye, yaw, focal, cx, horizon }, x, y, z) => {
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
    const far = -(-s * dx + c * dz);
    return { x: cx + ((c * dx + s * dz) * focal) / far, y: horizon - (dy * focal) / far, scale: focal / far };
  };

  /** The tower and floor at a point of the canvas (CSS px). */
  function hit(px, py) {
    if (!view) return null;
    const { eye, yaw, focal, cx, horizon } = view;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const [vx, vy] = [(px - cx) / focal, (horizon - py) / focal];
    const dir = [c * vx + s, vy, s * vx - c];
    let best = null;
    for (const t of city.towers) {
      let [t0, t1] = [0, 1e9];
      for (const [o, d, lo, hi] of [[eye[0], dir[0], t.x - t.w / 2, t.x + t.w / 2], [eye[1], dir[1], 0, t.h], [eye[2], dir[2], t.z - t.d / 2, t.z + t.d / 2]]) {
        const [a, b] = [(lo - o) / (d || 1e-9), (hi - o) / (d || 1e-9)];
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
      if (t0 < t1 && (!best || t0 < best.at)) best = { t, at: t0, k: Math.min(t.n - 1, Math.max(0, Math.floor((eye[1] + dir[1] * t0) / city.floorH))) };
    }
    return best;
  }

  function pick(px, py) {
    const now = px == null ? null : hit(px, py);
    if (now?.t === picked?.t && now?.k === picked?.k) return now;
    picked = now;
    if (still) wake();
    if (!now) onPick?.(null);
    else {
      const p = project(view, now.t.x, (now.k + 0.5) * city.floorH, now.t.z + now.t.d / 2);
      onPick?.({ firm: now.t.firm, floor: now.t.firm.floors[now.k], x: p.x + (now.t.w / 2) * p.scale, y: p.y });
    }
    return now;
  }

  const onResize = () => {
    resize();
    if (still) wake();
  };
  const sizes = new ResizeObserver(onResize);
  sizes.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    last = 0;
    if (seen) wake();
  });
  io.observe(canvas);
  canvas.addEventListener("webglcontextlost", stop);
  resize();
  wake();

  function stop() {
    stopped = true;
    cancelAnimationFrame(raf);
    sizes.disconnect();
    io.disconnect();
    canvas.classList.remove("is-on");
  }

  return {
    still,
    pick,
    /** The pointer's place, -1 to 1 each way: the camera leans a little with it. */
    lean: (x, y) => ([look.tx, look.ty] = [x, y]),
    redraw: () => still && wake(),
    stop,
  };
}
