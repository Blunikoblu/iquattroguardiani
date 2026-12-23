import {hairPoints,silver} from './chioma.js?v=20261218z';
// Personaggi low-poly: i quattro Guardiani su uno "scheletro" comune (corpo, testa, braccia e gambe con perno),
// così le animazioni (camminata, saluto, festa, risata, incontro, attesa) valgono per tutti.
// Guardano verso -Z, come la camera con yaw = 0.
import * as THREE from 'three';
import { artGeometry, assignArt, attachArtCloth, replaceArt } from './marechiaro.js?v=202612161845';

const cache = new Map();
const G = (key, make) => cache.get(key) || (cache.set(key, make()), cache.get(key));
const box = (w, h, d) => G(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const ico = (r, d = 0) => G(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d));
const cyl = (a, b, h, s = 7) => G(`c${a},${b},${h},${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const cone = (r, h, s = 4) => G(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
const matCache = new Map();
const lam = c => { const k = 'l' + c; if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: true })); return matCache.get(k); };
const flat = c => { const k = 'f' + c; if (!matCache.has(k)) matCache.set(k, new THREE.MeshBasicMaterial({ color: c })); return matCache.get(k); };

function part(geo, mat, x, y, z, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; }
const shade = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();
const lighten = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k).getHex();

// Ogni costruttore riempie: body (gruppo che contiene torso e testa), head, arms[sx,dx], legs[sx,dx], extra.
// Le coordinate di braccia e torso sono relative al bacino (body), quelle delle gambe al suolo (g).
// I quattro Guardiani, come nelle illustrazioni del libro (stile morbido, testa grande, occhi espressivi):
// Marco con la felpa blu di suo padre, troppo grande; Sophia con la coda alta di capelli scuri e i pantaloncini;
// Giulia con gli occhiali, i capelli mossi e il taccuino; Luca, il più piccolo, ricci e felpa verde. Tutti con lo zaino.
// La pietra (c = colore) brilla nella mano destra.
const SKIN = 0xf0c2a0;
const std = (c, o = {}) => { const k = 's' + c + JSON.stringify(o); if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0, ...o })); return matCache.get(k); };
const sph = (r, w = 16, h = 12) => G(`sp${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const cap = (r, l) => G(`cp${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10));
const capDown = (r, l) => G(`cpd${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10).translate(0, -(l / 2 + r) + r, 0));
function articulatedLimb(parent, x, y, upperLength, lowerLength, radius, upperMaterial, lowerMaterial = upperMaterial) {
  const upper = new THREE.Group(), lower = new THREE.Group();
  upper.position.set(x, y, 0); parent.add(upper);
  lower.position.y = -upperLength; upper.add(lower);
  part(capDown(radius, upperLength), upperMaterial, 0, 0, 0, upper);
  part(capDown(radius * 0.83, lowerLength), lowerMaterial, 0, 0, 0, lower);
  return { upper, lower, upperLength, lowerLength };
}
function leg(parent, x, y, upper, lower, radius, clothes, skin, shoes, sole, shorts) {
  const l = articulatedLimb(parent, x, y, upper, lower, radius, clothes, shorts ? skin : clothes);
  const foot = new THREE.Group(); foot.position.y = -lower; l.lower.add(foot);
  const shoe = part(cap(radius * 0.92, radius * 1.55), shoes, 0, -0.02, -radius * 0.63, foot);
  shoe.rotation.x = Math.PI / 2;
  part(box(radius * 1.75, 0.018, radius * 3.2), sole, 0, -0.051, -radius * 0.64, foot);
  return { ...l, foot };
}
function arm(parent, x, y, upper, lower, radius, sleeve, skin, short) {
  const a = articulatedLimb(parent, x, y, upper, lower, radius, sleeve, short ? skin : sleeve);
  a.hand = part(sph(radius * 0.9, 10, 8), skin, 0, -lower - radius * 0.12, -radius * 0.12, a.lower);
  a.hand.scale.set(0.86, 1.18, 0.72);
  return a;
}
function hairCap(r, material, scale, radius, back = 1.98, waves = false) {
  const geo = G('haircap-' + radius + '-' + back + '-' + waves, () => {
    const slices = 24, rings = 10;
    const pos = [], indices = [];
    for (let row = 0; row <= rings; row++) for (let col = 0; col <= slices; col++) {
      const phi = col / slices * Math.PI * 2;
      const front = (1 + Math.cos(phi)) / 2;
      const edge = back - (back - 1.16) * Math.pow(front, 1.5) + Math.sin(phi * 3) * 0.035 * front;
      const theta = row / rings * edge;
      const surface = radius + (waves ? 0.004 * Math.cos(phi * 8 + theta * 5) * Math.sin(theta) : 0);
      pos.push(Math.sin(theta) * Math.sin(phi) * surface * 1.025, Math.cos(theta) * surface, -Math.sin(theta) * Math.cos(phi) * surface);
      if (row && col) {
        const c = row * (slices + 1) + col, b = c - slices - 1;
        indices.push(b - 1, c, c - 1, b - 1, b, c);
      }
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    return geometry;
  });
  part(geo, material, 0, 0.006 * scale, 0.006 * scale, r.head).scale.setScalar(scale);
}
const blob = (parent, mat, list) => list.forEach(([x, y, z, r, sx = 1, sy = 1, sz = 1]) => { const m = part(sph(r, 12, 10), mat, x, y, z, parent); m.scale.set(sx, sy, sz); });
function face(r, o, s) {
  const H = r.head, skin = std(o.skin ?? (o.sculpted ? 0xdba886 : SKIN)), white = std(0xfff7ee, { roughness: 0.3 }), iris = std(o.iris ?? 0x5a3a22, { roughness: 0.25 }), dark = flat(0x1a120c), brow = std(o.brow ?? o.hair);
  const sculpt = o.sculpted && artGeometry('VoltoAdulto');
  const sculptScale = s / 0.85;
  const faceWidth = o.faceWidth ?? 1;
  if (sculpt) {
    const tone = o.skin ? 0xf0dfd6 : 0xffffff;
    part(sculpt, std(tone, { vertexColors: true, roughness: .8 }), 0, 0, 0, H)
      .scale.set(sculptScale * faceWidth, sculptScale, sculptScale);
  } else {
    // Profilo con tempie, mandibola e mento distinti.
    const skull = G('skull-profile', () => {
      const geo = new THREE.SphereGeometry(0.2, 32, 24);
      const v = geo.attributes.position;
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i), y = v.getY(i), z = v.getZ(i);
        const jaw = THREE.MathUtils.smoothstep(-y, 0.025, 0.18);
        const front = Math.max(0, -z / 0.2);
        const cheek = Math.exp(-Math.pow((y + 0.057) / 0.047, 2)) * Math.min(1, Math.abs(x) / 0.12);
        v.setXYZ(i, x * (0.97 - jaw * 0.23 + cheek * 0.044), y * 1.035,
          z * 0.95 - front * jaw * 0.023);
      }
      geo.computeVertexNormals();
      return geo;
    });
    part(skull, skin, 0, 0, 0, H).scale.setScalar(s);
    for (const side of [-1, 1]) {
      const ear = part(sph(0.032 * s, 12, 8), skin, side * 0.183 * s, -0.024 * s, 0.018 * s, H);
      ear.scale.set(0.61, 1.18, 0.78);
      const hollow = part(sph(0.019 * s, 10, 8), std(shade(o.skin ?? SKIN, 0.76)),
        side * 0.19 * s, -0.026 * s, -0.003 * s, H);
      hollow.scale.set(0.55, 1.1, 0.44);
    }
  }
  r.eyes = []; r.browParts = [];
  for (const sx of [-1, 1]) {
    const eg = new THREE.Group();
    eg.position.set(sx * (sculpt ? .066 * sculptScale * faceWidth : .072 * s), sculpt ? .010 * sculptScale : .012 * s,
      sculpt ? -.139 * sculptScale : -.171 * s);
    H.add(eg);
    const w = part(sph(0.032 * s, 14, 10), white, 0, 0, 0, eg);
    w.scale.set(sculpt ? 1.12 : 1, sculpt ? 0.86 : 0.61, 0.46);
    const irisRadius = sculpt ? .021 : .016;
    part(sph(irisRadius * s, 12, 10), iris, 0, -0.003 * s, -0.016 * s, eg).scale.set(1, 1.08, 0.5);
    part(sph((sculpt ? .011 : .008) * s, 8, 6), dark, 0, -0.003 * s, -0.028 * s, eg).scale.set(1, 1, 0.4);
    part(sph((sculpt ? .005 : .0036) * s, 6, 4), flat(0xffffff), sx * 0.01 * s - 0.006 * s, 0.014 * s, -0.034 * s, eg);
    r.eyes.push(eg);
    if (sculpt) {
      const curve = G('adult-brow', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(-.028, -.005, .006), new THREE.Vector3(-.014, .004, -.003),
        new THREE.Vector3(.006, .006, -.004), new THREE.Vector3(.027, -.003, .005)
      ]), 8, .0042, 5, false));
      const eyebrow=part(curve, brow, sx * .069 * sculptScale * faceWidth, .046 * sculptScale, -.143 * sculptScale, H);
      eyebrow.scale.set(sx * sculptScale, sculptScale, sculptScale);
      eyebrow.restY=eyebrow.position.y; r.browParts.push(eyebrow);
    } else {
      const b = part(cap(0.007 * s, 0.055 * s), brow, sx * 0.075 * s, 0.048 * s, -0.174 * s, H);
      b.rotation.z = Math.PI / 2 - sx * 0.12;
    }
  }
  if (sculpt) return;
  const nose = part(sph(0.023 * s, 12, 10), skin, 0, -0.029 * s, -0.186 * s, H);
  nose.scale.set(0.64, 1.34, 1.06);
  nose.rotation.x = -0.2;
  for (const side of [-1, 1]) {
    const wing = part(sph(0.012 * s, 10, 6), skin, side * 0.014 * s, -0.047 * s, -0.197 * s, H);
    wing.scale.set(1, 0.71, 0.84);
  }
  const lip = G('lip-curve', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.027, -0.085, -0.177), new THREE.Vector3(0, -0.092, -0.185),
    new THREE.Vector3(0.027, -0.085, -0.177)
  ]), 10, 0.003, 5, false));
  part(lip, std(shade(o.skin ?? SKIN, 0.55)), 0, 0, 0, H).scale.setScalar(s);

}
function hair(r, o, s) {
  const H = r.head, m = std(o.hair, { roughness: 0.65 });
  hairCap(r, m, s, 0.211, o.style === 'long' ? 2.03 : 1.86);
  if (o.style === 'messy') blob(H, m, [[-0.09, 0.15, -0.14, 0.07], [0.0, 0.17, -0.15, 0.075], [0.1, 0.14, -0.13, 0.065], [-0.15, 0.06, -0.1, 0.06], [0.16, 0.05, -0.09, 0.055], [-0.05, 0.22, 0.02, 0.08], [0.07, 0.21, 0.06, 0.08], [0, 0.12, 0.17, 0.09], [-0.12, 0.17, 0.08, 0.07], [0.13, 0.17, 0.05, 0.07]].map(a => [a[0] * s, a[1] * s, a[2] * s, a[3] * s]));
  if (o.style === 'curls') { const L = []; for (let i = 0; i < 22; i++) { const th = i / 22 * Math.PI * 2, ph = 0.25 + (i % 3) * 0.35; L.push([Math.cos(th) * Math.sin(ph) * 0.2 * s, (0.08 + Math.cos(ph) * 0.15) * s, Math.sin(th) * Math.sin(ph) * 0.2 * s + 0.01, 0.055 * s]); } L.push([0, 0.2 * s, 0, 0.09 * s], [-0.08 * s, 0.14 * s, -0.15 * s, 0.06 * s], [0.07 * s, 0.15 * s, -0.15 * s, 0.06 * s]); blob(H, m, L); }
  if (o.style === 'tail') {
    const start=H.children.length;
    blob(H, m, [[-0.08, 0.12, -0.15, 0.06, 1.3, 0.6, 0.8], [0.08, 0.12, -0.15, 0.06, 1.3, 0.6, 0.8], [-0.17, 0.0, -0.06, 0.05, 0.7, 1.4, 1], [0.17, 0.0, -0.06, 0.05, 0.7, 1.4, 1]].map(a => [a[0] * s, a[1] * s, a[2] * s, a[3] * s, a[4], a[5], a[6]]));
    const t = new THREE.Group(); t.position.set(0, 0.17 * s, 0.17 * s); H.add(t);
    part(sph(0.03 * s, 8, 6), std(0xd0607a), 0, 0, 0, t);
    blob(t, m, [[0, -0.02, 0.06, 0.07], [0, -0.1, 0.12, 0.08], [0, -0.21, 0.15, 0.075], [0, -0.32, 0.15, 0.065], [0, -0.41, 0.13, 0.05]].map(a => [a[0] * s, a[1] * s, a[2] * s, a[3] * s]));
    if(o.mantle){
      for(const curl of H.children.slice(start,-1)){
        curl.scale.multiplyScalar(.48);
        curl.position.multiplyScalar(.81);
      }
    }
    r.tail = t;
  }
  if (o.style === 'long') {
    blob(H, m, [[-0.1, 0.13, -0.14, 0.07, 1.2, 0.7, 0.8], [0.06, 0.15, -0.15, 0.07, 1.4, 0.6, 0.8], [-0.2, -0.05, -0.04, 0.075, 0.8, 1.5, 1], [0.2, -0.05, -0.04, 0.075, 0.8, 1.5, 1], [-0.19, -0.22, 0.02, 0.08, 0.9, 1.4, 1], [0.19, -0.22, 0.02, 0.08, 0.9, 1.4, 1], [0, -0.12, 0.15, 0.17, 1.15, 1.3, 0.6], [-0.12, -0.3, 0.12, 0.09], [0.12, -0.3, 0.12, 0.09], [0, -0.32, 0.14, 0.1]].map(a => [a[0] * s, a[1] * s, a[2] * s, a[3] * s, a[4] ?? 1, a[5] ?? 1, a[6] ?? 1]));
  }
  if (o.glasses) { const gm = std(0x2a2522, { roughness: 0.4 }); for (const sx of [-1, 1]) { const g = part(G('rim', () => new THREE.TorusGeometry(0.048, 0.007, 6, 18)), gm, sx * 0.072 * s, 0.01 * s, -0.19 * s, H); g.scale.setScalar(s); } part(box(0.05 * s, 0.008, 0.008), gm, 0, 0.02 * s, -0.195 * s, H); }
}
function kid(c, r, o) {
  const s = o.s || 1;
  const top = std(o.top), sleeve = std(o.sleeve ?? o.top), pants = std(o.pants), skin = std(o.skin ?? SKIN), shoe = std(o.shoe ?? 0x6a5040), sole = std(0xeeeae2);
  r.hip = 0.56 * s;
  // busto (felpa o maglietta), un po' più largo se la felpa è grande
  const bw = o.big ? 1.18 : 1;
  const t = part(cap(0.15 * s, 0.17 * s), top, 0, 0.21 * s, 0, r.body); t.scale.set(1.12 * bw, 1, 0.8);
  if (o.hood) { const hd = part(G('hood', () => new THREE.TorusGeometry(0.11, 0.045, 8, 16)), top, 0, 0.41 * s, 0.07 * s, r.body); hd.rotation.x = Math.PI / 2.4; hd.scale.setScalar(s * bw); }
  if (o.inner) { const sh = part(cap(0.1 * s, 0.1 * s), std(o.inner), 0, 0.24 * s, -0.045 * s, r.body); sh.scale.set(0.9, 1, 0.6); part(box(0.008, 0.3 * s, 0.01), std(0xc8c8c8, { metalness: 0.6, roughness: 0.3 }), 0.06 * s, 0.22 * s, -0.115 * s * bw, r.body); }
  if (o.strings) for (const sx of [-1, 1]) part(box(0.008, 0.12 * s, 0.008), std(0xeeeeee), sx * 0.04 * s, 0.31 * s, -0.12 * s, r.body);
  // zaino con spallacci
  const pk = std(o.pack ?? 0x4a3a2e);
  const bag = part(cap(0.12 * s, 0.12 * s), pk, 0, 0.24 * s, 0.17 * s, r.body); bag.scale.set(1.15, 1, 0.55);
  part(box(0.16 * s, 0.07 * s, 0.03), std(o.pack2 ?? 0x5a4636), 0, 0.15 * s, 0.24 * s, r.body);
  for (const sx of [-1, 1]) { const st = part(box(0.035 * s, 0.32 * s, 0.03 * s), pk, sx * 0.1 * s * bw, 0.25 * s, (o.mantle ? -.077 : -.11) * s, r.body); st.rotation.x = 0.1; }
  // testa
  r.headY = 0.62 * s;
  face(r, o, s); hair(r, o, s);
  r.head.scale.setScalar(0.87);
  const shoulder = 0.17 * s * bw, sleeveRadius = (o.big ? 0.060 : 0.049) * s;
  r.arms = [-1, 1].map(side => arm(r.body, side * shoulder, 0.36 * s, 0.156 * s, 0.149 * s, sleeveRadius, sleeve, skin, o.short));
  if (o.sculpted && artGeometry('ManoAdulti')) {
    r.arms.forEach(({hand, lowerLength}, i) => {
      const scale = 0.65 * s;
      hand.geometry = artGeometry('ManoAdulti');
      hand.scale.set((i ? 1 : -1) * scale, scale, scale);
      hand.position.set(0, -lowerLength + 0.19 * scale, 0);
    });
    part(cap(0.048 * s, 0.082 * s), skin, 0, 0.474 * s, 0.004, r.body);
  }
  r.stone = part(ico(0.05 * s, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }), 0, -0.178 * s, -0.046 * s, r.arms[1].lower);
  r.stone.visible = false;
  r.legs = [-1, 1].map(side => leg(r.g, side * 0.086 * s, r.hip, 0.252 * s, 0.249 * s, 0.066 * s, pants, skin, shoe, sole, o.shorts));
  if (o.cargo) r.legs.forEach(({ upper }, i) => part(box(0.03, 0.09 * s, 0.07 * s), std(shade(o.pants, 0.85)), (i ? 1 : -1) * 0.07 * s, -0.17 * s, 0, upper));
}
// Adulti di Marechiaro e di Luminos (non sceglibili): Tonino, le raccoglitrici del sale, l'anziana del sale.
let linen;
function wovenCloth(color) {
  if(!linen){
    const c=document.createElement('canvas');c.width=c.height=64;
    const g=c.getContext('2d');g.fillStyle='#ded9cc';g.fillRect(0,0,64,64);
    for(let i=0;i<64;i+=2){
      g.fillStyle=i%4?'#f7f2e239':'#82796929';
      g.fillRect(i,0,1,64);g.fillRect(0,i,64,1);
    }
    linen=new THREE.CanvasTexture(c);linen.colorSpace=THREE.SRGBColorSpace;
    linen.wrapS=linen.wrapT=THREE.RepeatWrapping;
    linen.repeat.set(3,3);
  }
  const key='cloth-'+color;
  if(!matCache.has(key))matCache.set(key,new THREE.MeshStandardMaterial({color,map:linen,bumpMap:linen,bumpScale:.009,roughness:.93}));
  return matCache.get(key);
}
function adult(r, o) {
  const cloth = o.robe ? wovenCloth(o.cloth) : std(o.cloth), skin = std(o.skin ?? 0xdba886), hairM = std(o.hair, { roughness: 0.7 }), pants = std(o.pants ?? o.cloth);
  r.hip = 0.74;
  const t = part(cap(0.19, 0.3), cloth, 0, 0.3, 0, r.body); t.scale.set(1.05, 1, 0.8);
  if(o.apron){
    const apron = o.robe ? wovenCloth(o.apron) : std(o.apron);
    const apronPanel = G('adult-apron-panel', () => {
      const geometry = new THREE.PlaneGeometry(0.35, 0.44, 10, 7).rotateY(Math.PI);
      const positions = geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), y = positions.getY(i);
        const drop = (0.22 - y) / 0.44;
        const edge = Math.abs(x) / 0.175;
        const crease = Math.cos(x * 47 + drop * 2.8) * (0.005 + 0.008 * drop);
        positions.setXYZ(i,
          x * (0.76 + 0.24 * drop),
          y + (0.011 * edge * edge) * drop,
          0.036 * edge * edge - 0.017 * drop - crease);
      }
      geometry.computeVertexNormals();
      return geometry;
    });
    r.apron=part(apronPanel,apron,0,.146,-.174,r.body);
    part(box(.345,.038,.036),std(o.apron),0,.19,-.177,r.body);
    if(o.robe)part(box(.17,.13,.028),apron,.057,.086,-.175,r.body);
  }
  if(o.robe){
    const dress=G('robe-folds',()=>{
      const geo=new THREE.CylinderGeometry(.176,.292,.72,28,8);
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i),z=p.getZ(i),a=Math.atan2(z,x);
        const drop = (0.36 - y) / 0.72;
        const fold = 1 + (0.034 + drop * 0.115) * Math.cos(a * 9 + drop * 1.65)
          + 0.029 * Math.cos(a * 4 - drop * 2.2);
        const hem = drop ** 5 * (0.012 * Math.sin(a * 5) + 0.008 * Math.cos(a * 9));
        p.setXYZ(i, x * fold, y + hem, z * fold * 0.83);
      }
      geo.computeVertexNormals();return geo;
    });
    r.skirt=part(dress,cloth,0,-.36,0,r.body);
    part(box(.28,.067,.033),std(shade(o.cloth,.66)),0,-.688,-.221,r.body);
  }
  r.headY = 0.76;
  face(r, { hair: o.hair, iris: o.iris ?? 0x4a3a2a, brow: o.hair, skin: o.skin, sculpted: true, faceWidth: o.faceWidth }, 0.85);
  const H = r.head;
  hairCap(r, hairM, 0.85, 0.219, o.long ? 2.12 : 1.88, true);
  if (o.long) blob(H, hairM, [[0, -0.12, 0.13, 0.15, 1.1, 1.4, 0.6], [-0.15, -0.1, 0.0, 0.07, 0.8, 1.6, 1], [0.15, -0.1, 0.0, 0.07, 0.8, 1.6, 1]]);
  if (o.bun) blob(H, hairM, [[0, 0.12, 0.17, 0.08]]);
  if (o.beard) { blob(H, hairM, [[0, -0.1, -0.12, 0.11, 1.2, 0.9, 0.7], [-0.09, -0.04, -0.13, 0.06], [0.09, -0.04, -0.13, 0.06]]); blob(H, hairM, [[-0.05, -0.04, -0.17, 0.035, 1.3, 0.6, 0.6], [0.05, -0.04, -0.17, 0.035, 1.3, 0.6, 0.6]]); }
  if (o.cap) { const cm = std(o.cap); const c1 = part(sph(0.185, 16, 10), cm, 0, 0.105, 0.013, H); c1.scale.set(1.04, 0.5, 1.03); part(box(0.2, 0.02, 0.12), cm, 0, 0.06, -0.2, H); }
  if (o.scarf) { hairCap(r, std(o.scarf), 0.85, 0.226, 2.0); }
  r.arms = [-1, 1].map(side => arm(r.body, side * 0.22, 0.48, 0.21, 0.20, 0.059, cloth, skin, false));
  const handGeometry = artGeometry('ManoAdulti');
  if (handGeometry) {
    r.arms.forEach(({hand}, index) => {
      hand.geometry = handGeometry;
      hand.position.set(0, 0, 0);
      hand.scale.set(index ? 1 : -1, 1, 1);
    });
  }
  const neck = part(cap(0.062, 0.082), skin, 0, 0.654, 0.015, r.body);
  neck.scale.z = 0.92;
  r.neck = neck;
  if (o.basket) {
    const b = new THREE.Group(); b.position.set(0, -0.23, -0.14); r.arms[1].lower.add(b);
    part(cyl(.20,.15,.23,18),wovenCloth(0xb79464),0,-.1,0,b);
    for(let i=0;i<4;i++) {
      const row=part(G('basket-row-'+i,()=>new THREE.TorusGeometry(.164+i*.01,.01,5,20)),std(i%2?0xa58051:0xc39d66),0,-.18+i*.052,0,b);
      row.rotation.x=Math.PI/2;
    }
    part(G('basket-handle',()=>new THREE.TorusGeometry(.177,.018,6,20,Math.PI)),std(0xb78d59),0,.008,0,b);
    if(o.scarf){
      const grains=new THREE.InstancedMesh(ico(1,0),std(0xfff9ee),29);
      const obj=new THREE.Object3D();
      for(let j=0;j<29;j++){
        const a=j*2.4,d=.15*Math.sqrt(j/29);
        obj.position.set(d*Math.cos(a),.067+.04*(1-d/.15),d*Math.sin(a));
        obj.rotation.set(.3,j,.23);obj.scale.set(.043,.029+j%4*.005,.039);
        obj.updateMatrix();grains.setMatrixAt(j,obj.matrix);
      }
      b.add(grains);
    }
    part(cyl(0.18, 0.18, 0.04, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1c8).multiplyScalar(1.6) }), 0, 0.03, 0, b);
  }
  r.legs = o.robe ? [] : [-1, 1].map(side => leg(r.g, side * 0.10, r.hip, 0.34, 0.342, 0.072, pants, skin, std(0x3a2e26), std(0x605144), false));
}
// Una luce di rimbalzo tenue mantiene leggibili gli occhi in controluce.
const courtSurface = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .73 });
courtSurface.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.19;');
};

// Mantiene le articolazioni e riutilizza le mesh già presenti nel rig adulto.
function courtStyle(r, name) {
  if (!['Dress', 'Face', 'Hair', 'Eye', 'Sleeve', 'Cuff'].every(k => artGeometry(name + k))) return;
  const dress = replaceArt(r.body, name + 'Dress', r.neck);
  const face = replaceArt(r.head, name + 'Face');
  const hair = r.head.children.find(m => m.isMesh && m !== face);
  assignArt(hair, name + 'Hair');
  hair.visible = true;
  r.head.scale.setScalar(1.09);
  r.headY = .78;
  r.eyes.forEach((pivot, i) => {
    const side = i ? 1 : -1;
    replaceArt(pivot, name + 'Eye');
    pivot.position.set(side * .064, .01, -.141);
    pivot.rotation.y = -side * .24;
  });
  for (const arm of r.arms) {
    arm.hand.scale.multiplyScalar(1.23);
    arm.hand.position.y += .035;
    replaceArt(arm.upper, name + 'Sleeve');
    replaceArt(arm.lower, name + 'Cuff', arm.hand);
  }
  const surface = face.material;
  r.body.traverseVisible(mesh => {
    if (mesh.isMesh && mesh.material === surface) mesh.material = courtSurface;
  });
  if (name === 'Aldor') {
    r.g.scale.setScalar(1.075);
    return;
  }
  // Deformazioni calcolate una volta, con pesi animati sulla GPU.
  function morph(mesh, adjust) {
    const shape = mesh.geometry;
    if (!shape.morphAttributes.position) {
      const target = shape.attributes.position.clone();
      for (let i = 0; i < target.count; i++) adjust(target, i, target.getY(i));
      shape.morphAttributes.position = [target];
    }
    mesh.updateMorphTargets();
  }
  morph(dress, (p, i, y) => {
    const bend = THREE.MathUtils.smoothstep(-y, -.075, .185);
    p.setZ(i, p.getZ(i) * (1 - .42 * bend) - .685 * bend);
    p.setY(i, y + .223 * THREE.MathUtils.smoothstep(-y, .13, .71));
  });
  morph(hair, (p, i, y) => {
    const tip = THREE.MathUtils.smoothstep(-y, .085, .49);
    p.setX(i, p.getX(i) + .046 * tip);
    p.setY(i, y + .019 * tip);
  });
  r.courtPose = (time, seated) => {
    dress.morphTargetInfluences[0] = seated ? 1 : 0;
    hair.morphTargetInfluences[0] = Math.sin(time * 1.65);
  };
}

const MARECHIARO_ART = {
  marco: {
    name: 'Marco', hip: .635, headY: .701, headScale: 1.18, torsoScale: [.94, 1, 1.04],
    eyes: [.047, .01, -.095], shoulders: [.158, .413], arm: [.206, .187],
    leg: [.084, .298, .282], shoeScale: [1.09, 1.03, 1.15], stone: [.024, -.237, -.033]
  },
  sophia: {
    name: 'Sophia', hip: .613, headY: .670, headScale: 1.14, torsoScale: [1, 1, 1],
    eyes: [.046, .01, -.095], shoulders: [.151, .402], arm: [.197, .184],
    leg: [.078, .285, .273], shoeScale: [1, 1, 1], stone: [.024, -.234, -.032],
    tail: [0, .121, .107]
  },
  giulia: {
    name: 'Giulia', hip: .622, headY: .669, headScale: 1.14, torsoScale: [1, 1, 1],
    eyes: [.046, .01, -.095], shoulders: [.149, .405], arm: [.200, .187],
    leg: [.082, .288, .279], shoeScale: [1, 1, 1], stone: [.024, -.237, -.033],
    book: true
  },
  luca: {
    name: 'Luca', hip: .513, headY: .574, headScale: 1.095, torsoScale: [1, 1, 1],
    eyes: [.046, .01, -.095], shoulders: [.134, .335], arm: [.164, .153],
    leg: [.071, .238, .220], shoeScale: [1, 1, 1], stone: [.019, -.193, -.030]
  },
  tonino: {
    name: 'Tonino', hip: .74, headY: .717, headScale: 1, torsoScale: [1, 1, 1],
    eyes: [.042, .007, -.087], shoulders: [.208, .464], arm: [.21, .20],
    leg: [.100, .34, .342], shoeScale: [1, 1, 1]
  }
};

function finishMarechiaroAvatar(r, profile) {
  const { name, eyes, shoulders, arm: armLengths, leg: legDimensions } = profile;
  const pieces = ['Torso', 'Head', 'Eye', 'ArmCloth', 'Hand', 'LegCloth', 'Boot'];
  if (profile.tail) pieces.push('Tail');
  if (profile.book) pieces.push('Book');
  if (!pieces.every(piece => artGeometry(name + piece))) return;
  r.artSkeletons = [];
  r.hip = profile.hip;
  r.headY = profile.headY;
  replaceArt(r.body, name + 'Torso').scale.set(...profile.torsoScale);
  replaceArt(r.head, name + 'Head');
  r.head.scale.setScalar(profile.headScale);
  r.eyes.forEach((pivot, i) => {
    replaceArt(pivot, name + 'Eye');
    pivot.position.set((i ? 1 : -1) * eyes[0], eyes[1], eyes[2]);
  });
  r.arms.forEach((arm, i) => {
    const side = i ? 1 : -1;
    const [upper, lower] = armLengths;
    arm.upperLength = upper;
    arm.lowerLength = lower;
    arm.upper.position.set(side * shoulders[0], shoulders[1], 0);
    arm.lower.position.y = -upper;
    replaceArt(arm.lower, name + 'Hand', r.stone).scale.x = side;
    r.artSkeletons.push(attachArtCloth(arm.upper, arm.lower, name + 'ArmCloth', upper));
  });
  r.legs.forEach((leg, i) => {
    const side = i ? 1 : -1;
    const [spacing, upper, lower] = legDimensions;
    leg.upperLength = upper;
    leg.lowerLength = lower;
    leg.upper.position.set(side * spacing, r.hip, 0);
    leg.lower.position.y = -upper;
    leg.foot.position.y = -lower;
    for (const child of leg.lower.children) if (child.isMesh) child.visible = false;
    const boot = replaceArt(leg.foot, name + 'Boot');
    boot.scale.set(...profile.shoeScale);
    if (!boot.geometry.boundingBox) boot.geometry.computeBoundingBox();
    const { min, max } = boot.geometry.boundingBox;
    leg.sole = { height: min.y * boot.scale.y, toe: min.z * boot.scale.z, heel: max.z * boot.scale.z };
    r.artSkeletons.push(attachArtCloth(leg.upper, leg.lower, name + 'LegCloth', upper));
  });
  if (r.stone && profile.stone) r.stone.position.set(...profile.stone);
  if (r.book && profile.book) {
    replaceArt(r.book, name + 'Book');
    r.book.position.z = -.085;
  }
  if (r.tail && profile.tail) {
    replaceArt(r.tail, name + 'Tail');
    r.tail.position.set(...profile.tail);
  }
}

const BUILDERS = {
  zeffira(c,r) {
    kid(c,r,{top:0x295449,pants:0x243b36,hair:0x98b8ba,brow:0x553229,skin:0x925c40,iris:0xa9eeee,
      style:'tail',mantle:true,sculpted:true,pack:0x395548,pack2:0x517968,shoe:0x594033,faceWidth:.96});
    const face=r.head.children[0];
    if(face.geometry===artGeometry('VoltoAdulto')){
      face.material=face.material.clone();
      face.material.color.setHex(0xb68f7e);
    }
    r.head.scale.setScalar(.97);
    // Le palpebre restano sui perni del volto. Le iridi hanno luce propria.
    const moon=std(0x3c878e,{emissive:0x58cbc5,emissiveIntensity:.39,roughness:.29});
    for(const eye of r.eyes){
      const [white,iris,pupil,glint]=eye.children;
      white.scale.multiplyScalar(1.24);
      iris.material=moon;iris.scale.set(1.41,1.39,.64);
      iris.position.x=-Math.sign(eye.position.x)*.004;
      pupil.position.x=iris.position.x;
      const rim=part(G('zeffira-iris',()=>new THREE.TorusGeometry(.0265,.0029,5,24)),flat(0x21505a),iris.position.x,-.003,-.021,eye);
      rim.scale.y=1.02;
      pupil.scale.set(1.57,1.66,.5);pupil.position.z=-.032;
      glint.scale.setScalar(1.19);glint.position.set(.007,.009,-.041);
    }
    const leaves=G('zeffira-silver',()=>{
      const geo=new THREE.BufferGeometry(),indices=[],tints=[];
      for(let i=0;i<silver.length;i++){
        const c=silver[i]/255;
        tints.push(c*.67,c*.87,c);
        if(i%24>=3 && i%3!==0)indices.push(i-4,i,i-1,i-4,i-3,i);
      }
      geo.setAttribute('position',new THREE.Float32BufferAttribute(hairPoints.map(v=>v*.0001),3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
      geo.setIndex(indices);geo.computeVertexNormals();return geo;
    });
    const canopy=part(leaves,std(0xffffff,{vertexColors:true,side:THREE.DoubleSide,roughness:.36,metalness:.17,
      emissive:0x91b4ca,emissiveIntensity:.078}),0,0,0,r.head);
    r.windHair=canopy;
    r.tail.scale.set(.74,.72,.44);
    const edging=std(0xcbdaa4,{roughness:.48});
    const mantle=G('zeffira-mantle',()=>{
      const cloth=new THREE.CylinderGeometry(.104,.239,.205,32,5, true);
      const p=cloth.attributes.position;
      for(let i=0;i<p.count;i++){
        const a=Math.atan2(p.getX(i),p.getZ(i)),f=.5-p.getY(i)/.205;
        p.setXYZ(i,p.getX(i),p.getY(i)+f*f*(.023*Math.cos(9*a)-.025*Math.cos(a)),p.getZ(i)*.83);
      }
      cloth.computeVertexNormals();return cloth;
    });
    part(mantle,std(0x4e8773,{side:THREE.DoubleSide}),0,.37,0,r.body);
    part(G('zeffira-trim',()=>new THREE.TorusGeometry(.117,.012,5,24)),edging,0,.445,0,r.body).rotation.x=1.57;
    part(ico(.033,1),moon,0,.365,-.157,r.body).scale.set(.7,1.37,.74);
    const belt=part(cyl(.159,.153,.045,20),std(0x906645),0,.094,0,r.body);
    belt.scale.z=.82;
    for(let i=0;i<13;i++){
      const a=i*2*Math.PI/13;
      const lock=part(ico(.058,1),std(i%2?0xa7cec2:0xe6eee4),.192*Math.cos(a),.12+.05*Math.sin(a),.151*Math.sin(a),r.head);
      lock.position.multiplyScalar(.72);lock.scale.set(.5,.8,.34);lock.rotation.z=Math.cos(a)*.64;
      const leaf=part(ico(.058,1),std(i%2?0x4e8671:0x396957),.145*Math.cos(a),.018,.12*Math.sin(a),r.body);
      leaf.scale.set(.85,1.34,.31);leaf.rotation.set(.26,Math.PI/2-a,.18,'YXZ');
    }
  },
  custodeRoccia(c,r){adult(r,{cloth:0x3c3942,apron:0x716356,skin:0x969493,hair:0xb6b0a7,iris:0xe5a645,robe:true,beard:true})},
  spiritoAcqua(c,r){adult(r,{cloth:0x368baa,apron:0x85e2ef,skin:0x8ddcef,hair:0x216c97,iris:0xd9ffff,robe:true,long:true})},
  mercante(c,r){adult(r,{cloth:0x764035,apron:0xe2a347,hair:0x502f27,skin:0xb87a58,beard:true,robe:true})},
  solare(c,r){adult(r,{cloth:0xffe6af,apron:0x548694,hair:0xc49154,bun:true,robe:true})},
  marco(c, r) { kid(c, r, { top: 0x26489a, sleeve: 0x22418c, inner: 0x7a838c, big: true, hood: true, pants: 0x6a5a44, cargo: true, hair: 0x3d2414, brow: 0x2a1a10, style: 'messy', pack: 0x2e2620, pack2: 0x4a3a2c }); },
  sophia(c, r) { kid(c, r, { top: 0xe8e4dc, short: true, pants: 0x5a7aa6, shorts: true, hair: 0x2a1a14, style: 'tail', pack: 0x2e2a28, pack2: 0x4a4038, shoe: 0x5a4a3a }); },
  giulia(c, r) {
    kid(c, r, { top: 0xcfc8bc, pants: 0x5a7090, hair: 0x9a6a3c, brow: 0x6a4424, style: 'long', glasses: true, pack: 0x8a7a64, pack2: 0x6a5a48, iris: 0x6a4a2a });
    const nb = new THREE.Group(); nb.position.set(0, -0.10, -0.064); r.arms[0].lower.add(nb); nb.rotation.x = -0.3; r.book = nb;
    part(box(0.15, 0.2, 0.035), std(0x6a3e20), 0, 0, 0, nb); part(G('rosa', () => new THREE.TorusGeometry(0.035, 0.005, 4, 16)), new THREE.MeshBasicMaterial({ color: 0xd8b26a }), 0, 0, -0.02, nb);
  },
  luca(c, r) { kid(c, r, { s: 0.86, top: 0x56704a, pants: 0x4a5a78, hair: 0x7a4a26, brow: 0x5a3418, style: 'curls', hood: true, strings: true, pack: 0x5a4636, pack2: 0x3e3026 }); },
  tonino(c, r) { adult(r, { cloth: 0x46586a, pants: 0x34343c, hair: 0xd8d4cc, beard: true, cap: 0x23365a }); },
  alithea(c,r) { adult(r,{cloth:0xd9e1eb,apron:0xa6b8cf,hair:0xf0f0ee,long:true,robe:true,faceWidth:.96,iris:0x6a849d});  courtStyle(r, 'Alithea'); },
  aldor(c,r) { adult(r,{cloth:0xc2c9c4,apron:0xe8e8d9,hair:0x605a50,robe:true,faceWidth:1.04,iris:0x567b9c});  courtStyle(r, 'Aldor'); },
  raccoglitrice(c,r,variant){
    const [fabric,trim,hair,iris]=[
      [0x367992,0xe6b04e,0x56352a,0x4b7369],
      [0x8c5269,0xf2bc73,0x32252b,0x574331],
      [0x437c6a,0xf0cd91,0x78442b,0x66858d]
    ][variant];
    adult(r,{cloth:0xeee1c6,apron:fabric,hair,iris,scarf:fabric,robe:true,basket:true,faceWidth:.96+.018*variant});
    const silk=wovenCloth(fabric),brass=std(trim,{metalness:.28,roughness:.36});
    const band=(parent,radius,tube,y,mat,depth)=>{
      const m=part(G('salina-'+radius+'-'+tube,()=>new THREE.TorusGeometry(radius,tube,6,26)),mat,0,y,0,parent);
      m.rotation.x=Math.PI/2;m.scale.y=depth;return m;
    };
    band(r.head,.197,.013,.071,brass,.98).rotation.z=.12;
    blob(r.head,silk,[[.15,.06,.15,.067,1.1,.95,1],[.18,.014,.17,.052,.86,1.72,.8]]);
    for(const side of [-1,1]){
      const lock=part(sph(.052,10,7),std(hair),side*.159,.041,-.104,r.head);
      lock.scale.set(.55,1.65,.73);lock.rotation.z=side*.34;
      part(ico(.023,1),brass,side*.179,-.082,-.022,r.head);
      const tail=part(sph(.049,10,6),silk,.152+side*.035,-.086,.164,r.head);
      tail.scale.set(.7,2.4,.46);tail.rotation.z=.23*side;
    }
    band(r.body,.201,.026,.13,silk,.84);
    band(r.body,.205,.009,.155,brass,.84);
    band(r.body,.283,.018,-.649,silk,.84);
    band(r.body,.277,.008,-.61,brass,.84);
    const collar=band(r.body,.126,.024,.552,silk,.9);
    collar.rotation.x+=.23;
    part(ico(.031,1),brass,0,.49,-.133,r.body);
  },
  pescatore(c, r) { adult(r, { cloth: 0xc86a3a, pants: 0x2f3e56, hair: 0x4a3222, cap: 0x2f5a7a, skin: 0xc99070 }); },
  'mamma-marco'(c, r) { adult(r, { cloth: 0x668272, apron: 0xd7bc9a, hair: 0x50362b, long: true, pants: 0x53504b }); },
  fornaia(c, r) { adult(r, { cloth: 0xf2ede2, apron: 0xe8dcc4, hair: 0x5a3a26, bun: true, pants: 0x6a4a3a }); },
  bambina(c, r) { kid(c, r, { s: 0.82, top: 0xe87a9a, pants: 0x6a8ac8, shorts: true, short: true, hair: 0xb07a3a, brow: 0x7a4a22, style: 'tail', sculpted: true, pack: 0xf0c050, pack2: 0xd8a830 }); r.stone.visible = false; },
    anziana(c, r) { adult(r, { cloth: 0xe0d8c8, apron: 0xb8ad94, hair: 0xe8e4dc, long: true, bun: true, robe: true, basket: true, faceWidth: .97 }); },
};

function makeSprite(canvas, h) {
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  s.scale.set(canvas.width / canvas.height * h, h, 1); s.renderOrder = 10; return s;
}
// Etichetta sopra la testa: testo disegnato su canvas (mai HTML).
export function makeLabel(text, color = '#f5c56b') {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = '600 40px ui-sans-serif, system-ui, sans-serif';
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 44;
  c.width = Math.min(512, w); c.height = 64;
  g.font = font; g.fillStyle = 'rgba(16,16,36,0.82)';
  g.beginPath(); g.roundRect(0, 0, c.width, 64, 30); g.fill();
  g.fillStyle = color; g.beginPath(); g.arc(24, 32, 8, 0, 7); g.fill();
  g.fillStyle = '#ecebe6'; g.textBaseline = 'middle'; g.fillText(text, 38, 34, c.width - 46);
  return makeSprite(c, 0.2);
}
// Fumetto con testo (chat o battute del robottino). Il testo è disegnato su canvas: niente HTML.
export function makeBubble(text, opts = {}) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const W = 520, font = '500 30px ui-sans-serif, system-ui, sans-serif';
  g.font = font;
  const words = String(text).split(' '); const lines = []; let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > W - 48 && line) { lines.push(line); line = w; } else line = t; }
  lines.push(line); const ML = opts.maxLines || 3; if (lines.length > ML) { lines.length = ML; lines[ML - 1] = lines[ML - 1].replace(/\s*\S*$/, '') + '…'; }
  const tw = Math.min(W - 48, Math.max(...lines.map(l => g.measureText(l).width)));
  c.width = Math.ceil(tw + 48); c.height = 30 + lines.length * 38 + 26;
  g.font = font;
  g.fillStyle = opts.bg || '#ecebe6'; g.beginPath(); g.roundRect(2, 2, c.width - 4, c.height - 26, 18); g.fill();
  g.beginPath(); g.moveTo(c.width / 2 - 12, c.height - 25); g.lineTo(c.width / 2, c.height - 4); g.lineTo(c.width / 2 + 12, c.height - 25); g.fill();
  g.fillStyle = opts.fg || '#141413'; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, 24, 18 + i * 38, c.width - 48));
  return makeSprite(c, c.height / 512 * 1.15 * (opts.scale || 1));
}

const emoteTex = new Map();
function emoteSprite(glyph) {
  if (!emoteTex.has(glyph)) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#ecebe6'; g.beginPath(); g.arc(64, 60, 54, 0, 7); g.fill();
    g.beginPath(); g.moveTo(52, 108); g.lineTo(64, 126); g.lineTo(76, 108); g.fill();
    g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(glyph, 64, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; emoteTex.set(glyph, t);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emoteTex.get(glyph), transparent: true, depthWrite: false }));
  s.scale.set(0.4, 0.4, 1); s.renderOrder = 11;
  return s;
}

const shadowGeo = new THREE.CircleGeometry(0.32, 12);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });

const ANIMS = { wave: 2.0, laugh: 1.8, party: 2.6, hop: 0.6, meet: 1.3 };

function walkingFoot(phase, gait, run, stride, sole) {
  const stance = 0.62 - run * 0.13;
  const step = stride * stance * 0.5 * gait;
  const swing = THREE.MathUtils.smoothstep(phase, stance, 1);
  let forward = phase < stance ? step * (1 - 2 * phase / stance) : step * (2 * swing - 1);
  let lift = Math.sin(swing * Math.PI) * gait * (0.084 + 0.082 * run);
  if (!sole) return { forward, lift: lift + 0.061, pitch: Math.sin(swing * 2 * Math.PI) * gait * (0.13 + run * 0.17) };

  const contact = phase / stance;
  const heel = (0.17 + run * 0.05) * gait;
  const toe = (0.25 + run * 0.12) * gait;
  const pitch = phase < stance
    ? heel * (1 - THREE.MathUtils.smoothstep(contact, 0, 0.23)) - toe * THREE.MathUtils.smoothstep(contact, 0.73, 1)
    : THREE.MathUtils.lerp(-toe, heel, swing);
  const pivot = pitch >= 0 ? sole.heel : sole.toe;
  const sin = Math.sin(pitch), cos = Math.cos(pitch);
  lift += pivot * sin - sole.height * cos;
  forward += sole.height * sin + pivot * (cos - 1);
  return { forward, lift, pitch };
}

// Le forme sono condivise, i pesi di animazione appartengono al singolo avatar.
const poseCache = new WeakMap();
const shirtShapes = new WeakMap();
function poseShape(mesh, name, deform) {
  const geo = mesh.geometry;
  let slots = poseCache.get(geo);
  if (!slots) { slots = new Map(); poseCache.set(geo, slots); }
  if (!slots.has(name)) {
    const targets = geo.morphAttributes.position ??= [];
    const p = geo.attributes.position.clone();
    p.name = name;
    for (let i=0; i<p.count; i++) deform(p,i,p.getX(i),p.getY(i),p.getZ(i));
    slots.set(name, targets.push(p)-1);
  }
  mesh.updateMorphTargets();
  const slot = slots.get(name);
  return value => { mesh.morphTargetInfluences[slot] = value; };
}

function prepareMotion(a,r) {
  const smooth = THREE.MathUtils.smoothstep;
  const royal = a.kind==='alithea' || a.kind==='aldor';
  const face = a.head.children.find(o=>o.isMesh && o.visible);
  const adult = face?.geometry===artGeometry('VoltoAdulto');
  const wide = royal || adult, fisherman = a.kind==='tonino';
  if (face?.geometry.attributes.color) {
    // Deformazione continua fra sorriso e guance, sotto il bordo degli occhiali.
    const width = wide ? .057 : fisherman ? .048 : .035;
    const lip = wide ? -.087 : fisherman ? -.065 : -.079;
    a.smile = poseShape(face,'Sorriso',(p,i,x,y,z)=>{
      const u=Math.abs(x)/width;
      const weight=smooth(-z,wide ? .092:.062,wide ? .13:.09) *
        (1-smooth(Math.abs(y-lip),.012,.037)) * (1-smooth(u,1.08,1.87));
      if(!weight)return;
      const lift=(.009*smooth(u,.12,1)-.002)*weight;
      p.setXYZ(i,x*(1+.105*weight),y+lift,z-.003*weight);
    });
    if(!adult) a.brows = poseShape(face,'Espressione',(p,i,x,y,z)=>{
      const side=Math.abs(x);
      const w=smooth(y,wide ? .026:.044,wide ? .046:.055)*(1-smooth(y,.071,.089))*
        smooth(-z,.075,.097)*(1-smooth(side,wide ? .092:.066,wide ? .112:.084));
      p.setY(i,y+w*(.011-.006*side/.08+(x>0 ? .002:0)));
    });
  }
  if(adult) a.browParts=r.browParts;
  for(const eye of a.eyes) {
    const globe=eye.children.find(o=>o.isMesh && o.visible);
    if(!globe?.geometry.attributes.color){
      if(globe){
        const openMaterial=globe.material, lash=eye.children[2].material;
        eye.closeLid=amount=>{
          eye.scale.y=1-.93*amount;
          globe.material=amount>.84?lash:openMaterial;
          for(const detail of eye.children)if(detail!==globe)detail.visible=amount<=.84;
        };
      }
      continue;
    }
    const radius=wide ? .034:fisherman ? .024:.029;
    eye.closeLid=poseShape(globe,'Palpebra',(p,i,x,y,z)=>{
      const u=x/radius;
      p.setXYZ(i,x,.005*u*u-.006+y*.065,z*.58-.004);
    });
    const geo=globe.geometry;
    if(!geo.morphAttributes.color){
      const tint=geo.attributes.color.clone();
      for(let i=0;i<tint.count;i++)tint.setXYZ(i,.082,.038,.026);
      geo.morphAttributes.color=[tint];
    }
  }
  const garment=a.body.children.find(o=>o.isMesh && o.visible && o!==r.neck);
  if(garment?.geometry.attributes.color){
    a.hem=poseShape(garment,'Orlo',(p,i,x,y,z)=>{
      const w=royal?smooth(-y,.06,.71):1-smooth(y,.035,.23);
      p.setXYZ(i,x+w*(royal ? .044:.011),y+w*.005*Math.sin(x*23),z+w*.013*Math.cos(x*15));
    });
  }
  if(garment && !a.hem && !r.apron?.visible) {
    // Il busto di base condivide la forma con altre parti. Isola solo la maglia.
    const source=garment.geometry;
    if(!shirtShapes.has(source))shirtShapes.set(source,source.clone());
    garment.geometry=shirtShapes.get(source);
    a.hem=poseShape(garment,'Maglia',(p,i,x,y,z)=>{
      const free=1-smooth(y,-.2,0);
      p.setXYZ(i,x+.009*free,y,z+.008*free*Math.sin(x*20));
    });
  }
  if(r.apron?.visible) {
    a.apronMotion=poseShape(r.apron,'Grembiule',(p,i,x,y,z)=>{
      const free=1-smooth(y,-.215,.024);
      p.setXYZ(i,x+.019*free,y,z+.016*free*Math.sin(x*17));
    });
  }
  a.baseHeadY=a.head.position.y;
  for(const {upper} of a.arms)upper.restY=upper.position.y;
  a.blinkIn=.75+a.seed%3.8;
  a.blinkAge=-1;
  a.blinkCount=0;
  a.breathPhase=a.seed;
  a.fabric=0;
}

function expression(a,dt,time,breath,sw,run,seated) {
  const smooth=THREE.MathUtils.smoothstep;
  const gesture=a.anim;
  const strength=gesture?Math.sin(Math.PI*gesture.t/gesture.dur):0;
  const laugh=gesture?.name==='laugh'?strength:0;
  const talk=a.bubble ? .5+.5*Math.sin(a.bubble.t*17) : 0;
  const joy=Math.min(1,.12+.07*Math.sin(time*1.1+a.seed)+strength*.57+laugh*.42+talk*.17);
  a.smile?.(joy);
  const lift=.15*Math.sin(time*1.29+a.seed)+.78*strength+.15*talk-.23*a.gait*run;
  a.brows?.(lift);
  if(a.browParts)for(const b of a.browParts)b.position.y=b.restY+.008*lift;
  if(a.blinkAge<0){
    a.blinkIn-=dt;
    if(a.blinkIn<=0)a.blinkAge=0;
  }
  let blink=0;
  if(a.blinkAge>=0){
    const t=a.blinkAge+=dt;
    blink=smooth(t,0,.074)*(1-smooth(t,.103,.238));
    if(t>=.238){
      a.blinkAge=-1;
      const n=++a.blinkCount;
      a.blinkIn=(n+Math.floor(a.seed))%7===0 ? .14:3.58+1.33*Math.sin(n*2.39+a.seed)-.4*run;
    }
  }
  for(const eye of a.eyes){
    const close=Math.max(blink,laugh*(.18+.07*Math.sin(time*15)));
    if(eye.closeLid)eye.closeLid(close);
    else eye.scale.y=1-.93*close;
  }
  const rise=breath*(.006+.002*run)+.005*laugh*Math.sin(time*15);
  a.body.scale.z=1+breath*.017;
  a.body.scale.y=1+rise;
  a.head.position.y=a.baseHeadY+.4*rise;
  for(const {upper} of a.arms)upper.position.y=upper.restY+rise;
  const wind=.16*Math.sin(time*1.7+a.seed);
  a.fabric+=((seated?0:sw*(.77+.35*run)+wind)-a.fabric)*(1-Math.exp(-dt*8));
  a.hem?.(a.fabric);
  a.apronMotion?.(a.fabric);
  if(a.skirt)a.skirt.rotation.z=.047*a.fabric;
}

export class Avatar {
  constructor(kind, color, nick, opts = {}) {
    this.kind = BUILDERS[kind] ? kind : 'marco'; this.color = color;
    this.g = new THREE.Group();
    this.body = new THREE.Group(); this.head = new THREE.Group();
    this.g.add(this.body); this.body.add(this.head);
    const r = { g: this.g, body: this.body, head: this.head, arms: [], legs: [], eyes: [] };
    BUILDERS[this.kind](new THREE.Color(color).getHex(), r, opts.variant ?? 0);
    const art = MARECHIARO_ART[this.kind];
    if (art) finishMarechiaroAvatar(r, art);
    Object.assign(this, { courtPose: r.courtPose, arms: r.arms, legs: r.legs, eyes: r.eyes, tail: r.tail, floats: !!r.floats, hip: r.hip, stone: r.stone });
    this.body.position.y = r.hip; this.head.position.y = r.headY;
    this.windHair=r.windHair;
    this.artSkeletons = r.artSkeletons;
    this.topY = r.hip + r.headY + 0.45;
    if (!opts.noShadow) { const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.006; this.g.add(sh); this.shadow = sh; }
    if (nick != null) { this.label = makeLabel(nick, color); this.label.position.y = this.topY; this.g.add(this.label); }
    this.walk = 0; this.gait = 0; this.emote = null; this.bubble = null; this.anim = null; this.seated = false;
    this.lookT = 0; this.lookYaw = 0; this.seed = Math.random() * 100;
    this.skirt=r.skirt?.visible?r.skirt:null;
    prepareMotion(this,r);
  }
  setNick(nick) {
    if (this.label) { this.g.remove(this.label); this.label.material.map.dispose(); this.label.material.dispose(); }
    this.label = makeLabel(nick, this.color); this.label.position.y = this.topY; this.g.add(this.label);
  }
  showEmote(glyph) {
    if (this.emote) { this.g.remove(this.emote.s); this.emote.s.material.dispose(); }
    const s = emoteSprite(glyph); s.position.y = this.topY + 0.4; this.g.add(s);
    this.emote = { s, t: 0 };
  }
  say(text, ms = 6000, opts) {
    this.clearBubble();
    const s = makeBubble(text, opts); s.position.y = this.topY + 0.2 + s.scale.y / 2; this.g.add(s);
    this.bubble = { s, t: 0, life: ms / 1000 };
  }
  clearBubble() {
    if (!this.bubble) return; this.g.remove(this.bubble.s); this.bubble.s.material.map.dispose(); this.bubble.s.material.dispose(); this.bubble = null;
  }
  play(name) { if (ANIMS[name]) this.anim = { name, t: 0, dur: ANIMS[name] }; }
  dance() { this.play('party'); }
  setSeated(v) { this.seated = v; }
  setShadow(height, hidden) {
    if (!this.shadow) return;
    this.shadow.visible = !hidden;
    this.shadow.position.y = 0.006 - Math.max(0, height);
  }

  // L'andatura dipende dalla distanza reale percorsa, anche per gli altri visitatori.
  update(dt, speed, time, airborne = false) {
    const seated = !!this.seated;
    this.courtPose?.(time, seated);
    const moving = !seated && !airborne && speed > 0.10;
    const run = THREE.MathUtils.smoothstep(speed, 2.2, 3.8);
    const reference = this.legs[0];
    const strideScale = reference?.sole ? Math.min(1.05, (reference.upperLength + reference.lowerLength) / 0.58) : 1;
    const stride = (0.85 + run * 0.45) * strideScale;
    const k = 1 - Math.exp(-dt * 13);
    this.gait += ((moving ? 1 : 0) - this.gait) * k;
    if (moving) this.walk = (this.walk + dt * speed / stride * Math.PI * 2) % (Math.PI * 2);
    const sw = Math.cos(this.walk) * this.gait;
    this.breathPhase += dt*(1.59+.14*Math.sin(this.seed)+this.gait*(.61+.84*run));
    const breath = Math.sin(this.breathPhase)+.09*Math.sin(this.breathPhase*2);
    let hipOffset = seated ? (this.seated === 'repair' ? -0.27 : -0.23) : -this.gait * (0.025 + 0.025 * run) + breath * 0.0015;
    let lean = this.gait * (0.045 + 0.15 * run);
    let tilt = sw * 0.025, twist = sw * 0.065, headPitch = -lean * 0.45, headTilt = -tilt * 0.55;
    const arms = [-sw * (0.26 + run * 0.22), sw * (0.26 + run * 0.22)];
    const elbows = [0.2 + run * 0.45, 0.2 + run * 0.45];
    const spread = [-0.11, 0.11];
    if (!moving && !seated) {
      this.lookT -= dt;
      if (this.lookT <= 0) { this.lookT = 2.5 + Math.random() * 4; this.lookYaw = (Math.random() - 0.5) * 0.65; }
    } else this.lookYaw = 0;
    if (!seated && airborne) {
      hipOffset = -0.065; arms[0] = 0.42; arms[1] = -0.08; lean = 0.12; headPitch = -0.05;
    }
    if (seated) {
      lean = 0.055;
      arms.fill(0.35);
      elbows.fill(0.45);
      if (this.seated === 'repair') {
        const phase = time * 2.45 + this.seed;
        const pull = THREE.MathUtils.smoothstep(Math.sin(phase), -0.43, 0.87);
        const ease = 1 - pull;
        lean = 0.24 - pull * 0.052 + breath * 0.009;
        headPitch = 0.22 + ease * 0.085;
        headTilt = -0.032 + pull * 0.058;
        twist = -0.032 * pull;
        arms[0] = 0.39 + 0.036 * Math.cos(phase);
        arms[1] = 0.33 + pull * 0.20;
        elbows[0] = 0.85 + pull * 0.08;
        elbows[1] = 0.73 + pull * 0.20;
        spread[0] = -0.095 - pull * 0.035;
        spread[1] = 0.045 + pull * 0.17;
      }
    }
    const a = this.anim;
    if (a) {
      a.t += dt;
      const p = Math.min(1, a.t / a.dur), env = Math.sin(p * Math.PI);
      if (a.name === 'wave' || a.name === 'meet') {
        const raise = Math.min(1, p * 6, (1 - p) * 6);
        arms[1] += 1.65 * raise; elbows[1] += 0.85 * raise;
        spread[1] += (0.3 + Math.sin(a.t * 14) * 0.23) * raise;
        headTilt += 0.13 * env;
      } else if (a.name === 'laugh') {
        lean += 0.17 * env; headPitch -= 0.21 * env; tilt += Math.sin(a.t * 15) * 0.035 * env;
      } else if (a.name === 'party' || a.name === 'hop') {
        hipOffset += 0.095 * env; arms[0] += 0.93 * env; arms[1] += 1.26 * env;
        spread[0] -= 0.32 * env; spread[1] += 0.32 * env;
      }
      if (p >= 1) this.anim = null;
    }

    const footTargets = this.legs.map(({ sole }, i) => {
      const cycle = (this.walk / (2 * Math.PI) + i * 0.5) % 1;
      return walkingFoot(cycle, this.gait, run, stride, sole);
    });
    let bodyHeight = this.hip + hipOffset;
    if (!seated && !airborne) {
      this.legs.forEach(({ upperLength, lowerLength, sole }, i) => {
        if (!sole) return;
        const { forward, lift } = footTargets[i];
        const reach = upperLength + lowerLength - 0.005;
        bodyHeight = Math.min(bodyHeight, lift + Math.sqrt(Math.max(0, reach * reach - forward * forward)));
      });
    }
    this.body.position.y += (bodyHeight - this.body.position.y) * k;
    this.body.rotation.set(lean, twist, tilt);
    this.legs.forEach(({ upper, lower, foot, upperLength, lowerLength, sole }, i) => {
      upper.position.y = this.body.position.y;
      const { forward, lift, pitch } = footTargets[i];
      const down = Math.max(0.08, upper.position.y - lift);
      const d = Math.min(Math.hypot(down, forward), upperLength + lowerLength - 0.0001);
      const cosKnee = (d * d - upperLength * upperLength - lowerLength * lowerLength) / (2 * upperLength * lowerLength);
      const cosHip = (upperLength * upperLength + d * d - lowerLength * lowerLength) / (2 * upperLength * d);
      let knee = -Math.acos(THREE.MathUtils.clamp(cosKnee, -1, 1));
      let hip = Math.atan2(forward, down) + Math.acos(THREE.MathUtils.clamp(cosHip, -1, 1));
      if (seated) { hip = 1.43; knee = -1.52; }
      else if (airborne) { hip = i ? 0.38 : 0.68; knee = i ? -0.71 : -0.93; }
      const footBlend = sole && moving ? 1 : k;
      upper.rotation.x += (hip - upper.rotation.x) * footBlend;
      lower.rotation.x += (knee - lower.rotation.x) * footBlend;
      const roll = seated ? 0 : airborne ? -0.19 : pitch;
      foot.rotation.x = -upper.rotation.x - lower.rotation.x + roll;
    });
    this.arms.forEach(({ upper, lower }, i) => {
      upper.rotation.x += (arms[i] - upper.rotation.x) * k;
      upper.rotation.z += (spread[i] - upper.rotation.z) * k;
      lower.rotation.x += (elbows[i] - lower.rotation.x) * k;
    });
    this.head.rotation.y += ((this.lookOverride ?? this.lookYaw) - this.head.rotation.y) * Math.min(1, dt * 4);
    this.head.rotation.x += (headPitch - this.head.rotation.x) * k;
    this.head.rotation.z += (headTilt - this.head.rotation.z) * k;
    if (this.tail) {
      this.tail.rotation.y += (sw * 0.26 + breath * 0.055 - this.tail.rotation.y) * k;
      this.tail.rotation.x += (-this.gait * 0.12 + (airborne ? 0.16 : 0) - this.tail.rotation.x) * k;
    }
    if(this.windHair){
      const breeze=.017+.048*(this.windStrength||0);
      this.windHair.rotation.z=breeze*Math.sin(3.1*time);
      this.windHair.rotation.y=breeze*Math.cos(2.4*time);
    }
    expression(this,dt,time,breath,sw,run,seated);
    if (this.stone) this.stone.scale.setScalar(1 + Math.sin(time * 2.4 + this.seed) * 0.14);

    if (this.emote) {
      const e = this.emote; e.t += dt;
      e.s.position.y = this.topY + 0.4 + Math.min(e.t, 0.3) * 0.5 + (this.bubble ? this.bubble.s.scale.y : 0);
      const s = e.t < 0.15 ? e.t / 0.15 : e.t > 2.2 ? Math.max(0, 1 - (e.t - 2.2) / 0.4) : 1;
      e.s.scale.set(0.4 * s, 0.4 * s, 1);
      if (e.t > 2.6) { this.g.remove(e.s); e.s.material.dispose(); this.emote = null; }
    }
    if (this.bubble) {
      const b = this.bubble; b.t += dt;
      b.s.material.opacity = b.t < 0.15 ? b.t / 0.15 : b.t > b.life - 0.3 ? Math.max(0, (b.life - b.t) / 0.3) : 1;
      if (b.t > b.life) this.clearBubble();
    }
  }
  dispose() {
    for (const skeleton of this.artSkeletons ?? []) skeleton.dispose();
    this.clearBubble();
    if (this.label) { this.label.material.map.dispose(); this.label.material.dispose(); }
    if (this.emote) this.emote.s.material.dispose();
  }
}

// Anteprima per la scelta dell'avatar (renderer separato, solo mentre è visibile).
export function previewRenderer(canvas) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  const sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight(0xfff1e0, 0x2a2622, 1.6));
  const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(2, 3, -2); sc.add(dl);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 20); cam.position.set(0, 1.2, -3.9); cam.lookAt(0, 0.92, 0);
  let av = null, run = true, last = performance.now(), demoT = 0;
  function set(kind, color) {
    if (av) { sc.remove(av.g); av.dispose(); }
    av = new Avatar(kind, color, null, { noShadow: true }); sc.add(av.g); av.play('wave');
  }
  function loop(t) {
    if (!run) return;
    const w = canvas.clientWidth, hh = canvas.clientHeight;
    if (w && canvas.width !== Math.round(w * r.getPixelRatio())) { r.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (av) {
      av.g.rotation.y = Math.sin(t / 1600) * 0.5; av.update(dt, 0, t / 1000);
      demoT += dt; if (demoT > 4) { demoT = 0; av.play(['wave', 'laugh', 'party', 'hop'][Math.floor(Math.random() * 4)]); }
    }
    r.render(sc, cam); requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  return { set, stop() { run = false; r.dispose(); r.forceContextLoss(); } };
}
