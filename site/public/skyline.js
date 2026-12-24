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
//
// Scrolling on from the hero flies the camera through it (`shots` below):
// this week's closing floors alone, up one firm's tower, only the floors
// you're going for, then dawn. site/app/src/lib/flight.js turns the scroll
// into a place on that route.

const FLOOR_MAX = 1.9; // a floor's height; less when one firm has very many
const TALLEST = 64;
const CELL = 5.7;
const DIST = 104; // from the camera to the middle of the city
const SHORE = 7; // where the river starts

/**
 * How thick the snow is falling, 0 to 1, `dt` ms after it was `falling` that
 * thick and `since` ms after the reader last scrolled or leaned the camera. It
 * holds for a moment, thins out, and has stopped inside five seconds: nothing
 * on the page keeps moving by itself for longer (WCAG 2.2.2).
 */
export const snowfall = (falling, dt, since) => Math.max(0, Math.min(1, falling + dt / 900, 1 - (since - 1700) / 2800));


const CITY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n;
layout(location=2) in vec3 off; layout(location=3) in vec3 size; layout(location=4) in vec4 info; layout(location=5) in float mine; // state, seed, tower, order; one of yours
uniform mat4 vp; uniform vec3 eye; uniform float rise;
out vec3 vN; out vec2 vUV; out vec3 vW; flat out vec4 vI; flat out vec3 vS; flat out float vMine; out float vOn;
void main(){
  vec3 q = p*size; 
  float t = clamp(rise*1.9 - info.w*0.9, 0., 1.);
  vOn = t;
#ifdef WINTER
  if (info.x < -3.5) {
    q.xz -= sign(p.xz)*min(vec2(.26),size.xz*.2)*p.y; // lying snow slopes in from its edge
    q.y *= smoothstep(6.5,10.,distance(off,eye)); // none on a roof right under the camera, where it would be cut open
  }
#endif
  vec3 w = off + q;
  vN = n; vW = w; vI = info; vS = size; vMine = mine;
  vUV = abs(n.x)>.5 ? vec2(p.z*size.z, p.y*size.y) : abs(n.z)>.5 ? vec2(p.x*size.x, p.y*size.y) : p.xz*size.xz;
  gl_Position = vp*vec4(w,1.);
}`;

const CITY_FS = `#version 300 es
precision highp float;
#ifdef WINTER
#define DEEP vec3(.085,.180,.245)
#else
#define DEEP vec3(.060,.150,.170)
#endif
in vec3 vN; in vec2 vUV; in vec3 vW; flat in vec4 vI; flat in vec3 vS; flat in float vMine; in float vOn;
uniform vec3 eye; uniform float pick; uniform float pickFloor; uniform float dawn;
uniform vec3 power; uniform vec3 star; uniform float own; uniform float day; // how bright dark, open and last-week floors are; the featured tower, its floor, how much; yours; daylight
out vec4 o;
float h(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
#ifdef WINTER
float drift(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(vec3(i,3.)),h(vec3(i+vec2(1,0),3.)),f.x),mix(h(vec3(i+vec2(0,1),3.)),h(vec3(i+vec2(1,1),3.)),f.x),f.y); }
// Snow before dawn: blue where only the sky reaches it, warm where it faces the sun; more light the flatter it lies (up, 0 to 1).
vec3 snow(float up, float sun){
  float soft = drift(vW.xz*.9);
  float east = smoothstep(-55.,70.,vW.x);
  vec3 c = mix(vec3(.085,.160,.235), vec3(.460,.640,.800), up)*(.80+.36*soft);
  c += vec3(.62,.330,.190)*(sun*.62+up*east*.13)*(.62+dawn*.8);
  return mix(c, mix(vec3(.66,.76,.84), vec3(.95,.965,.97), up)*(.93+.1*soft)+sun*vec3(.10,.03,-.05), day);
}
#endif
void main(){
  float state = vI.x, seed = vI.y;
  bool here = abs(vI.z-pick)<.5;
  float d = length(vW-eye);
  // Glass, darker towards the viewer, catching the dawn from the right.
  vec3 body = mix(vec3(.012,.040,.052), vec3(.030,.082,.100), fract(seed*7.3));
  body = mix(body, vec3(.33,.45,.50)+.16*fract(seed*5.1), day);
  vec3 c;
#ifdef WINTER
  float dim = mix(1., mix(.78,1.,power.y), 1.-day); // where the other lights go down, so does the snow
  if (state < -3.5) {
    // Rounded by its shading: no hard line where the top meets the sides.
    vec2 rim = vS.xz*.5-vUV;
    bool flatTop = vN.y > .5;
    float y = vUV.y/vS.y, up = flatTop ? mix(.66,1.,smoothstep(0.,.8,min(min(rim.x,rim.y),min(vS.x-rim.x,vS.z-rim.y)))) : mix(.24,.72,y);
    c = snow(up, flatTop ? .45*smoothstep(1.1,0.,rim.x) : max(vN.x,0.)*(.5+.5*y))*dim;
    // It hangs over the edge unevenly, never as far down as the windows.
    if (!flatTop) c = mix(body*.8, c, smoothstep(-.02,.02,vUV.y-vI.w*(1.-drift(vec2(vUV.x*1.6,vI.y*50.+vN.x*9.))*1.1)));
  } else
#endif
  if (state < -2.5) {
    // Streets: dark, with the lamps' light pooling between the blocks.
    vec2 q = abs(fract(vW.xz/vec2(11.4,17.))-.5);
    c = vec3(.012,.034,.042) + day*vec3(.40,.50,.52) + (1.-day)*vec3(.40,.215,.085)*(exp(-min(q.x*11.4,q.y*17.)*.9)*.55+.05)*smoothstep(7.1,2.,vW.z);
#ifdef WINTER
    // The roads are cleared to wet tarmac; the pavements and the river's bank are white.
    float road = min(q.x*11.4,q.y*17.), lie = drift(vW.xz*.9)*.6+drift(vW.xz*3.1)*.4;
    float white = max(smoothstep(.9,1.9,road+lie*.9-.4), smoothstep(4.4,5.2,vW.z))*(1.-smoothstep(6.1,6.9,vW.z+lie*.9));
    float lamps = exp(-road*.55)*smoothstep(7.4,3.,vW.z)*(1.-day);
    c = mix(c, snow(.72,0.)*dim*(.62+.38*smoothstep(3.6,5.6,vW.z)) + vec3(.62,.34,.14)*lamps*.42, white);
#endif
  } else if (vN.y > .5) {
    c = body*1.5 + vec3(.10,.085,.070)*(.5+dawn);
#ifdef WINTER
    // Ledges between floors: next to none over a lit floor, whose windows melt it, so its light stays clear.
    c = mix(c, snow(.85,0.)*dim, (state > .5 ? .12 : 1.)*(.30+.62*smoothstep(.30,.62,drift(vW.xz*1.3+vW.y)))*smoothstep(4.5,9.,d));
#endif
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
      float feat = abs(vI.z-star.x)<.5 ? star.z : 0.;
      lit *= mix(state<.5 ? power.x : state<1.5 ? power.y : power.z, 1., feat);
      if (feat > 0. && abs(floor(vW.y/vS.y*.94)-star.y)<.5) { lit = mix(lit, 1.3, feat); lamp = mix(lamp, vec3(1.,.95,.86), .5*feat); }
      // Yours: that floor bright, the rest of its tower just enough to see which it is.
      if (vMine > .1) { bool mineHere = vMine > .7; lit = mix(lit, mineHere ? 1.8+.3*fract(r*9.) : .30, own); lamp = mix(lamp, mineHere ? vec3(1.,.88,.62) : vec3(1.,.72,.40), own); }
      lit *= 1.-.72*day;
      if (here) { lit = max(lit,.35)*1.25; if (pickFloor > -.5 && abs(floor(vW.y/vS.y*.94)-pickFloor)<.5) { lit = 1.35; lamp = mix(lamp, vec3(1.,.95,.86), .55); } }
      c = mix(c, lamp*lit, cover*(state<.5 ? .85 : 1.));
    } else if (vI.x < -1.5) { c = vec3(1.,.20,.12)*1.1; } // the light on a mast
  }
  // Street light at the foot of everything, then haze with distance.
  bool land = abs(state+3.) < .5;
  if (!land) c += vec3(.36,.20,.085)*exp(-vW.y*.62)*.42*(1.-day);
  float haze = (1.-exp(-max(d-92.,0.)*.0165))*mix(1., .5, smoothstep(0.,40.,vW.y));
  c = mix(c, mix(DEEP, vec3(.50,.300,.180), smoothstep(-60.,50.,vW.x)*.72+dawn*.25)*(1.-day)+vec3(.80,.85,.83)*day, haze*.86);
  // The ground runs out into the haze rather than ending in a line.
  float a = land ? 1.-smoothstep(105.,205.,d) : 1.;
  o = vec4(c*a,a);
}`;

const SKY_VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;

const SKY_FS = `#version 300 es
precision highp float;
uniform sampler2D city; uniform vec2 res; uniform float shore; uniform float hor; uniform float sun; uniform float time; uniform float dawn; uniform float fadeL; uniform float slope; uniform float day; uniform vec3 ground; uniform float high;
#ifdef WINTER
uniform vec4 fall; uniform vec3 size; // how thick it's falling, how far the camera has turned, slid and risen (px); the canvas, and the horizon in it (CSS px)
uniform vec2 words; // on a phone, where the hero's words end (CSS px from the top), and how far they're on screen still (1 to 0)
#endif
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 sky(vec2 uv){
  float asp = res.x/res.y;
  float y = max(uv.y-hor,0.)/(1.-hor);
  float x = (uv.x-sun)*asp;
  vec3 top = vec3(.016,.066,.086), mid = vec3(.040,.180,.212), low = vec3(.330,.355,.320), fire = vec3(1.,.600,.300);
#ifdef WINTER
  // Colder and clearer: a deeper blue, and a paler, pinker light under it.
  top = vec3(.013,.062,.098); mid = vec3(.040,.170,.245); low = vec3(.330,.385,.420); fire = vec3(1.,.625,.390);
#endif
  top = mix(top, vec3(.42,.63,.70), day); mid = mix(mid, vec3(.70,.82,.83), day); low = mix(low, vec3(.99,.90,.76), day); fire = mix(fire, vec3(1.,.80,.55), day);
  vec3 c = mix(mid, top, smoothstep(.10,.85,y));
  float near = exp(-x*x*(1.15-.5*dawn));
  c = mix(c, low, exp(-y*4.6)*(.50+.45*near));
  c = mix(c, fire, exp(-y*7.5)*near*(.74+.2*dawn));
  // From high up, what lies past the last streets is dark land, not sky.
#ifdef WINTER
  c = mix(c, vec3(.090,.150,.190), high*smoothstep(.0,.16,hor-uv.y)*(1.-day));
#else
  c = mix(c, vec3(.075,.105,.110), high*smoothstep(.0,.16,hor-uv.y)*(1.-day));
#endif
  // Long thin cloud, lit from underneath.
  float cl = smoothstep(.50,.86, fbm(vec2(uv.x*asp*1.5+time*.004, uv.y*15.)))*smoothstep(.02,.20,y)*(1.-smoothstep(.45,.95,y));
#ifdef WINTER
  cl *= .45;
#endif
  c += cl*mix(vec3(.018,.050,.056), vec3(.42,.205,.10), near*exp(-y*2.6))*1.05*(1.-.7*day);
  vec2 g = uv*res/2.6; float s = hash(floor(g));
#ifdef WINTER
  s = min(1., s+.0009);
#endif
  c += step(.9986,s)*vec3(.75,.88,.92)*smoothstep(.35,.9,y)*.55*fract(s*917.)*(1.-dawn)*(1.-day);
  return c;
}
vec3 view(vec2 uv, float lod){ vec4 t = textureLod(city, uv, lod); return mix(sky(uv), t.rgb/max(t.a,.001), t.a); }
vec3 glow(vec2 uv){
  vec3 b = vec3(0.);
  float j = hash(gl_FragCoord.xy+fract(time))-.5;
  for (int i=2;i<7;i++){ float l=float(i); vec2 q = uv + j*exp2(l)*.28/res; vec3 t = textureLod(city,q,l).rgb;
#ifdef WINTER
    t *= smoothstep(-.06,.14,t.r-t.b); t.gb = min(t.gb, t.r*vec2(.8,.42)); // only lamps glow, never the snow
#endif
    b += max(t-.085,0.)*(i<4?.30:.42); }
  return b*(1.-.94*day);
}
#ifdef WINTER
// Four sheets of falling snow, one flake to a square: the furthest falls behind the
// towers, small and slow, the nearest is a few large soft ones. As it stops, the
// flakes still in the air land one by one.
float flakes(vec2 uv, float open){
  vec2 p = uv*size.xy + vec2(fall.y,size.z); float s = 0.;
  for (int i=0;i<4;i++){
    float k = float(i), away = i==0 ? 90. : i==1 ? 52. : i==2 ? 27. : 13., cell = 1500./away;
    vec2 q = (p + fall.zw/away + vec2(sin(time*.21+k)*9.+time*(5.+k*4.), time*(17.+k*k*7.+k*9.)))/cell + k*7.3;
    vec2 id = floor(q); float r = hash(id+k*31.);
    vec2 at = .5+(fract(r*vec2(93.7,417.3))-.5)*(i<2 ? .84 : .6) + vec2(sin(time*(.5+r)+r*40.)*.13,0.);
    float wide = (i==0 ? .85 : i==1 ? 1.15 : i==2 ? 1.9 : 3.7)*(.7+.6*fract(r*57.)), d = length(fract(q)-at)*cell;
    s += (1.-smoothstep(wide*.35,wide*1.35,d))*smoothstep(r,r+.1,fall.x*.82)*(i==0 ? .55*open : i==1 ? .62 : i==2 ? .60 : .34);
  }
  return min(s,1.);
}
#endif
void main(){
  vec2 uv = gl_FragCoord.xy/res; vec3 c;
  // The river's edge leans as the camera turns.
  float edge = shore + slope*(uv.x-.5);
  if (uv.y > edge) {
    c = view(uv,0.) + glow(uv);
  } else {
    // The river: the city upside down, broken up by the water, softer nearer to you.
    float d = (edge-uv.y)/max(edge,.001);
    float px = (uv.x-.5)*res.x/res.y;
    float persp = 1./(.06+d);
    float w = noise(vec2(px*persp*2.2+time*.18, persp*13.-time*.5))-.5 + .5*(noise(vec2(px*persp*7.-time*.25, persp*34.-time*.8))-.5);
    vec2 r = vec2(uv.x + w*.016*(.25+d*1.4), edge + (edge-uv.y)*1.12 + w*.045*(.15+d));
    vec3 s = vec3(0.);
    for (int i=0;i<5;i++){ float k=float(i)/4.; vec2 q = r+vec2(0.,(k-.35)*.06*(.25+d*1.6)); s += view(q, 1.+d*2.6)+glow(q)*.8; }
    s /= 5.;
    c = s*vec3(.66,.74,.76)*(1.-d*.62) + vec3(.006,.022,.028);
    c += max(w,0.)*vec3(.05,.05,.045)*(1.-d);
    c *= mix(.55, 1., smoothstep(0.,.03,d));
  }
  // Quieter behind the headline.
  float left = 1.-smoothstep(0.,.62,uv.x);
  c *= 1.-fadeL*left*.30*(1.-day);
  c = c/(1.+max(max(c.r,c.g),c.b)*.16)*1.12;
  // By day the water takes the colour of the page it runs into.
  if (uv.y < edge) c = mix(c, ground, day*smoothstep(0.,.9,(edge-uv.y)/max(edge,.001)));
#ifdef WINTER
  if (fall.x > 0. && uv.y > edge-.05) {
    // Thin behind the words, none behind the menu, and gone at the water.
    float below = (1.-uv.y)*size.y;
    float clear = smoothstep(edge-.05,edge+.01,uv.y)*(1.-fadeL*left*.7)*smoothstep(40.,130.,below)*(1.-words.y*.8*(1.-smoothstep(-40.,20.,below-words.x)));
    c = mix(c, mix(vec3(.80,.88,.94), vec3(1.), day), flakes(uv, 1.-textureLod(city,uv,0.).a)*clear);
  }
#endif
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

/** Every box to draw: [offset 3, size 3, state, seed, tower, order, yours]. In winter, snow lies on the roofs and on each step in a tower. */
function boxes({ towers, floorH }, winter) {
  const out = [];
  const hang = floorH * 0.1; // how far it may hang over an edge: the windows stop a little lower
  const lay = (t, x, y, w, deep, d) => winter && out.push(x, y - hang, t.z, w, deep + hang, d, -4, t.seed, -9, hang, 0);
  for (const t of towers) {
    const cut = [0.62 + t.seed * 0.12, 0.86];
    const wide = (k) => (t.n < 9 ? 1 : k / t.n > cut[1] ? 0.66 : k / t.n > cut[0] ? 0.84 : 1);
    t.firm.floors.forEach((f, k) => {
      const up = k / t.n;
      const s = wide(k);
      out.push(t.x, k * floorH, t.z, t.w * s, floorH * 0.94, t.d * s, f.state, (t.seed + k * 0.137) % 1, t.i, Math.min(1, t.order * 0.7 + up * 0.3), f.mine ? 1 : t.firm.floors.some((o) => o.mine) ? 0.4 : 0);
      out.push(t.x, (k + 0.94) * floorH, t.z, t.w * s * 0.93, floorH * 0.06, t.d * s * 0.93, -1, t.seed, -9, 0, 0);
      // Clear of the windows above it: they start a tenth of the way up a floor.
      if (k + 1 < t.n && wide(k + 1) < s) lay(t, t.x, (k + 0.94) * floorH, t.w * s + 0.14, floorH * 0.15, t.d * s + 0.14);
    });
    lay(t, t.x, t.h, t.w * wide(t.n - 1) + 0.14, 0.6 + t.seed * 0.35, t.d * wide(t.n - 1) + 0.14);
    if (t.n >= 11) {
      out.push(t.x, t.h, t.z, 0.24, 5 + t.seed * 4, 0.24, -1, t.seed, -9, 0, 0);
      out.push(t.x, t.h + 5 + t.seed * 4, t.z, 0.46, 0.46, 0.46, -2, t.seed, -9, 0, 0);
    } else if (t.n < 6 && t.seed > 0.45) {
      out.push(t.x + (t.seed - 0.7) * 2, t.h, t.z, 1.1, 0.7, 1.2, -1, t.seed, -9, 0, 0);
      lay(t, t.x + (t.seed - 0.7) * 2, t.h + (winter ? 0.7 : 0), 1.2, 0.34, 1.3);
    }
  }
  // The ground, back from the river's edge.
  out.push(0, -0.6, SHORE - 170, 900, 0.6, 340, -3, 0.2, -9, 0, 0);
  return new Float32Array(out);
}

/** The first tower a ray meets: { t, at (how far), k (which floor) }, or null. */
function cast(city, eye, dir) {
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

/**
 * A camera standing `far` from a point of the city, `turn` radians round to
 * its left, at height `up`, with that point at (x, y) on the screen.
 */
function aim([px, py, pz], turn, far, up, focal, x, y) {
  return { eye: [px - far * Math.sin(turn), up, pz + far * Math.cos(turn)], yaw: turn, focal, cx: x, horizon: y + (focal * (py - up)) / far };
}

/** The side of a tower with the clearest view of these floors, from how far and how much higher up. */
function clearest(city, t, floors) {
  let best = null;
  for (const [far, lift] of [[30, 2.2], [30, 6], [34, 10], [36, 14], [25, 6]]) {
    for (let deg = -56; deg <= 56; deg += 7) {
      const turn = (deg * Math.PI) / 180;
      let seen = 0;
      for (const k of floors) {
        const y = (k + 0.5) * city.floorH;
        const { eye } = aim([t.x, y, t.z], turn, far, y + lift, 1, 0, 0);
        for (const side of [-0.35, 0, 0.35]) {
          const to = [t.x + side * t.w * Math.cos(turn), y, t.z + side * t.w * Math.sin(turn)];
          if (cast(city, eye, to.map((v, i) => v - eye[i]))?.t === t) seen++;
        }
      }
      // A little to one side shows two faces, which looks better than square on.
      const score = seen / (floors.length * 3) - Math.abs(Math.abs(deg) - 24) / 220 - lift / 120;
      if (!best || score > best.score) best = { score, turn, far, lift };
    }
  }
  return best;
}

const mix = (a, b, t) => a + (b - a) * t;
const mixAll = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], t)) : mix(a, b, t));
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);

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

function program(gl, vs, fs, winter) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, winter ? src.replace("\n", "\n#define WINTER\n") : src);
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
 *   On the flight it also gives { stops, at, win, day }: the shots in order ("hero", "week", "firm",
 *   "mine", "dawn", "day"), how far along (even steps rest on a shot, odd ones travel to the next),
 *   the part of the canvas on screen { top, h }, and how light the morning gets (0 to 1)
 * - star, climb: the firm whose tower the "firm" shot goes up, and the floors it stops at; ground: the page's colour, which the river turns to by day
 * - onDraw({ stop, q, moving, where(firm, floor) }): after each frame, for labels that stay on a floor
 * - onPick({ firm, floor, x, y } | null): the floor under the pointer
 * - still: one picture, redrawn only when something changes
 * - winter: snow on the roofs and the bank, a colder sky and, unless it's still, snow falling while
 *   the reader moves the camera. Without it nothing here differs from the rest of the year
 * Returns { still, pick(x, y), lean(x, y), redraw(), stop() }, or null when it can't.
 */
export function skyline(canvas, firms, { frame, onPick, onReady, onDraw, star, climb: climbed = [0], ground = () => [0.94, 0.957, 0.957], still = false, winter = false } = {}) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl || !firms.length) return null;
  // Drawn by the processor, not a graphics chip: one picture, so it never slows the page.
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  if (info && /swiftshader|llvmpipe|software|basic render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))) still = true;

  const city = plan(firms);
  const data = boxes(city, winter);
  const count = data.length / 11;
  const top = Math.max(...city.towers.map((t) => t.h)) + 9;
  const towerOf = new Map(city.towers.map((t) => [t.firm.name, t]));
  const hottest = [...city.towers].sort((a, b) => b.firm.floors.filter((f) => f.state === 2).length - a.firm.floors.filter((f) => f.state === 2).length)[0];
  const starred = towerOf.get(star);
  const climb = starred && climbed.filter((k) => k < starred.n);
  const side = starred && clearest(city, starred, climb);
  const middle = [28, 0, -30];
  const A = program(gl, CITY_VS, CITY_FS, winter);
  const B = program(gl, SKY_VS, SKY_FS, winter);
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
  for (const [i, n, o] of [[2, 3, 0], [3, 3, 12], [4, 4, 24], [5, 1, 40]]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o);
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
  let route = 0, slow = 0; // how far along the flight
  // Falling snow: how thick, when the reader last moved the camera, and how far it has slid sideways.
  let falling = 0, stirred = 0, slid = 0, was = null, scrolled = 0;
  let raf = 0, begun = 0, last = 0, seen = true, stopped = false;

  // Fewer pixels when the device can't keep up (see tick).
  let sharp = 1;

  function resize() {
    const box = canvas.getBoundingClientRect();
    cssW = box.width;
    cssH = box.height;
    const dpr = Math.min(devicePixelRatio || 1, cssW > 1600 ? 1.25 : cssW < 700 ? 2 : 1.75) * sharp;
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

  /**
   * The camera and the lights for each part of the front page. `w` is the
   * part of the canvas on screen; `q` is how far through its rest a shot is
   * (0 to 1), so each keeps moving a little while you read.
   */
  function shots(f, time) {
    const w = f.win ?? { top: 0, h: cssH };
    const wide = cssW >= 960;
    const [x, y] = [cssW * (wide ? 0.69 : 0.54), (part) => w.top + w.h * part];
    const size = Math.min(w.h, cssW * 1.5);
    const all = { power: [1, 1, 1], feat: 0, own: 0, dawn: 0, day: 0, sun: null };
    return {
      hero() {
        const shoreY = f.shore ?? cssH * 0.78;
        // px per unit at the middle of the city, so the tallest tower just fits.
        const focal = ((shoreY - (f.top ?? cssH * 0.12)) / top) * DIST;
        const eye = [look.x * 5 + (still ? 0 : Math.sin(time * 0.05) * 2.2), 16.5 - look.y * 4, DIST - 22];
        // The water's edge goes exactly at shoreY.
        return { ...all, eye, yaw: -eye[0] / (DIST * 1.1), focal, cx: cssW * (f.core ?? 0.68) - focal * (30 / DIST), horizon: shoreY - (focal * eye[1]) / (eye[2] - SHORE), dawn: f.dawn ?? 0 };
      },
      // Low over the water, towards the firm with the most closing this week.
      week: (q) => ({ ...all, ...aim([hottest.x, hottest.h * 0.45, hottest.z], mix(-0.2, -0.13, q), mix(66, 58, q), 13, size * 1.12, x, y(wide ? 0.52 : 0.72)), power: [0.12, 0.09, 1.35] }),
      // One tower, going up it floor by floor.
      firm(q) {
        // Between the floors on the list, resting a little on each.
        const step = q * (Math.min(f.steps ?? climb.length, climb.length) - 1);
        const i = Math.min(climb.length - 1, Math.floor(step));
        const k = mix(climb[i], climb[i + 1] ?? climb[i], smooth(step - i));
        return { ...all, ...aim([starred.x, (k + 0.5) * city.floorH, starred.z], side.turn + mix(-0.05, 0.05, q), side.far, (k + 0.5) * city.floorH + side.lift, size * 0.92, x, y(wide ? 0.56 : 0.8)), power: [0.45, 0.24, 0.24], feat: 1, floor: climb[Math.round(step)] };
      },
      // High up, looking down over all of it.
      mine: (q) => ({ ...all, ...aim(middle, mix(0.1, 0.17, q), 112, mix(44, 39, q), size * (wide ? 1.22 : 1.12), wide ? cssW * 0.62 : x, y(wide ? 0.66 : 0.8)), power: [0.05, 0.05, 0.05], own: 1 }),
      // Back over the river as it gets light.
      dawn: (q) => ({ ...all, ...aim(middle, mix(0.06, 0.02, q), 112, mix(15, 12, q), size * 1.12, x, y(wide ? 0.7 : 0.84)), power: [1, 0.9, 0.95], own: 0.6, dawn: mix(0.5, 1, q), day: mix(0, 0.1, q) }),
      day: () => ({ ...all, ...aim(middle, 0, 120, 12, size * 1.12, x, y(wide ? 0.7 : 0.84)), dawn: 1, day: f.day ?? 1 }),
    };
  }

  /** The camera now: resting on a shot, or part way between two. */
  function camera(f, time) {
    const all = shots(f, time);
    const stops = (f.stops ?? ["hero"]).map((id) => (id === "firm" && !starred ? "mine" : id));
    const last = stops.length * 2 - 1;
    const at = Math.min(last - 0.0001, Math.max(0, still ? Math.round((route - 0.5) / 2) * 2 + 0.5 : route));
    const leg = Math.floor(at);
    const [i, t] = [leg >> 1, at - leg];
    if (leg % 2 === 0) return { ...all[stops[i]](t), stop: stops[i], q: t, moving: false };
    const [a, b] = [all[stops[i]](1), all[stops[i + 1]](0)];
    const out = { stop: t < 0.5 ? stops[i] : stops[i + 1], q: t < 0.5 ? 1 : 0, moving: true, floor: a.feat ? a.floor : b.floor };
    for (const key of ["eye", "yaw", "cx", "horizon", "power", "feat", "own", "dawn", "day"]) out[key] = mixAll(a[key], b[key], smooth(t));
    // The sun comes up once the words have left.
    if (stops[i + 1] === "day") out.day = mix(a.day, b.day, smooth(Math.max(0, (t - 0.4) / 0.6)));
    out.focal = Math.exp(mix(Math.log(a.focal), Math.log(b.focal), smooth(t)));
    return out;
  }

  function draw(now) {
    if (!W) return;
    const f = frame?.() ?? {};
    const time = still ? 40 : now / 1000;
    const rise = still ? 1 : Math.min(1, (now - begun) / 2600);
    const shot = camera(f, time);
    const { yaw, focal, cx, horizon, dawn, day } = shot;
    const eye = shot.stop === "hero" && !shot.moving ? shot.eye : [shot.eye[0] + look.x * 1.2, shot.eye[1] - look.y * 0.8, shot.eye[2]];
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
    gl.uniform1f(A.u.day, day);
    gl.uniform3fv(A.u.power, shot.power);
    gl.uniform3f(A.u.star, starred?.i ?? -5, shot.floor ?? -1, shot.feat);
    gl.uniform1f(A.u.own, shot.own);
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
    // The river's edge: a straight line across the screen, or none once the camera is over the city.
    const over = eye[2] - SHORE;
    const edge = (px) => horizon + (focal * eye[1] * (c - (s * (px - cx)) / focal)) / over;
    gl.uniform1f(B.u.shore, over > 2 ? 1 - edge(cssW / 2) / cssH : -1);
    gl.uniform1f(B.u.slope, over > 2 ? (edge(0) - edge(cssW)) / cssH : 0);
    gl.uniform1f(B.u.hor, 1 - horizon / cssH);
    // The sun stays where it rises as the camera turns.
    gl.uniform1f(B.u.sun, (cx + focal * Math.tan(0.37 - yaw)) / cssW);
    gl.uniform1f(B.u.day, day);
    gl.uniform1f(B.u.high, Math.min(1, Math.max(0, (eye[1] - 18) / 22)));
    gl.uniform3fv(B.u.ground, ground());
    gl.uniform1f(B.u.time, time);
    gl.uniform1f(B.u.dawn, dawn);
    gl.uniform1f(B.u.fadeL, f.quiet ?? 0);
    if (winter) {
      if (was) slid += (eye[0] - was[0]) * c + (eye[2] - was[2]) * s;
      was = eye;
      gl.uniform4f(B.u.fall, falling, yaw * focal, slid * focal, eye[1] * focal);
      gl.uniform3f(B.u.size, cssW, cssH, horizon);
      gl.uniform2f(B.u.words, f.top ?? 0, f.quiet ? 0 : Math.min(1, Math.max(0, 2 - route)));
    }
    gl.bindVertexArray(blank);
    // Only the part that's on screen: on a phone the canvas is taller than that. A still
    // picture is drawn whole, as it isn't drawn again for every scroll.
    const px = H / cssH;
    const [from, to] = f.win && !still ? [Math.max(0, f.win.top), Math.min(cssH, f.win.top + f.win.h)] : [0, cssH];
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, Math.floor((cssH - to) * px), W, Math.max(1, Math.ceil((to - from) * px)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    onDraw?.({ stop: shot.stop, q: shot.q, moving: shot.moving, where });
  }

  /** Where a firm's floor is on the canvas now (CSS px, its two edges), and whether anything stands in front of it. */
  function where(name, k) {
    const t = towerOf.get(name);
    if (!t || !view) return null;
    const p = project(view, t.x, (k + 0.5) * city.floorH, t.z + t.d / 2);
    const at = [t.x, (k + 0.5) * city.floorH, t.z + t.d / 2 - 0.1];
    const seen = cast(city, view.eye, at.map((v, i) => v - view.eye[i]))?.t === t;
    return { x: p.x + (t.w / 2) * p.scale, left: p.x - (t.w / 2) * p.scale, y: p.y, seen };
  }

  function tick(now) {
    raf = 0;
    if (stopped || !seen) return;
    if (!begun) begun = stirred = now;
    const dt = Math.min(60, now - (last || now));
    last = now;
    const ease = 1 - Math.exp(-dt / 420);
    look.x += (look.tx - look.x) * ease;
    look.y += (look.ty - look.y) * ease;
    // The camera glides after the scroll, so a mouse wheel's steps don't show.
    const goal = frame?.().at ?? 0;
    if (still || Math.abs(goal - route) < 0.0005) route = goal;
    else route += (goal - route) * (1 - Math.exp(-dt / 130));
    if (winter && !still) {
      if (goal !== scrolled) stirred = now;
      scrolled = goal;
      falling = snowfall(falling, dt, now - stirred);
    }
    // Struggling (under about 40 frames a second for a while): draw fewer pixels.
    if (!still && dt > 0) {
      slow = dt > 25 ? slow + 1 : Math.max(0, slow - 0.5);
      if (slow > 40 && sharp > 0.55) {
        sharp *= 0.8;
        slow = 0;
        resize();
      }
    }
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
    return cast(city, eye, dir);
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
    lean: (x, y) => {
      [look.tx, look.ty] = [x, y];
      stirred = performance.now();
    },
    redraw: () => still && wake(),
    stop,
  };
}
