import { sera } from './sera.js?v=20261218c';
import { panorama, faro } from './orizzonte.js?v=20261218c';
// Il mondo del libro, fino al capitolo 5 (livello "B").
// Tre regioni lontane tra loro, collegate come nel libro:
//   M · Marechiaro (x ≈ 0): case bianche sulla collina, molo di legno, Tonino, la barca di Marco.
//   G · Grotta dei Sussurri (x ≈ 200): si arriva in barca; rune azzurre, fessura, caverna di sale, lago, isola delle quattro pietre, arco di luce.
//   L · Luminos (x ≈ 400): spiaggia di sale sotto due soli, ponti di luce, Giardini Sospesi, Giardino dell'Equilibrio,
//       porta del palazzo, belvedere con i quattro cammini (ancora chiusi).
// Si vede solo la regione in cui ti trovi (più leggero sui telefoni).
// I pannelli sono costruiti con h() (DOM + textContent): niente innerHTML.
import * as THREE from 'three';
import {palaceInterior,marbleFloor} from './palazzo.js?v=202612161845';
import { artGeometry, assignArt, replaceArt } from './marechiaro.js?v=202612161845';
import { AVATARS } from './config.js?v=202612151133';
import { h, wrapText } from './util.js?v=202612151133';
import { Avatar } from './avatars.js?v=20261218z';
import { drawRune } from './secrets.js?v=202612151133';

const GOLD = 0xf5c56b;
let seed = 11;
const srnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const rnd = (a, b) => a + Math.random() * (b - a);

// Rettangoli percorribili.
export const AREAS = [
  // Marechiaro
  { id: 'banchina', x0: -12, x1: 12, z0: 12, z1: 18.5 },
  { id: 'molo', x0: -1.6, x1: 1.6, z0: 0, z1: 13.2 },
  // Grotta dei Sussurri
  { id: 'approdo', x0: 195, x1: 205, z0: 15.4, z1: 22 },
  { id: 'tunnel', x0: 198.7, x1: 201.3, z0: 3.8, z1: 16.4 },
  { id: 'fessura', x0: 199.45, x1: 200.55, z0: 0.4, z1: 4.9 },
  { id: 'caverna', x0: 187, x1: 213, z0: -26, z1: 1.3 },
  // Luminos
  { id: 'spiaggia', x0: 386, x1: 414, z0: -6, z1: 10 },
  { id: 'ponte1', x0: 413, x1: 429, z0: 1.1, z1: 2.9 },
  { id: 'giardini', x0: 428, x1: 450, z0: -8, z1: 12.5 },
  { id: 'ponte2', x0: 438.1, x1: 439.9, z0: -22.4, z1: -6.6 },
  { id: 'arena', x0: 428.45, x1: 449.55, z0: -40.55, z1: -19.45, radius: 10.55 },
  { id: 'ponte3', x0: 438.1, x1: 439.9, z0: 11.3, z1: 21.2 },
  { id: 'belvedere', x0: 432, x1: 446, z0: 20, z1: 26 },
];
export function zoneOf(x, z) {
  if (x < 100) return x < -12.0 ? 'scogli' : 'marechiaro';
  if (x < 300) return x > 232 ? 'sala' : z > 1.1 ? 'grotta' : 'lago';
  if (x >= 550) return x < 650 ? 'selva' : x < 750 ? 'monte' : x < 850 ? 'risacca' : 'solaria';
  if (x < 413) return z < -6.2 ? 'percorso' : 'spiaggia';
  if (x < 428.5) return 'ponte';
  if (z < -19.45) return 'arena';
  if (z < -7.6) return 'ponte';
  if (z > 20.1) return 'belvedere';
  if (z > 12.4) return 'ponte';
  return 'giardini';
}
// regioni: M Marechiaro, G grotta, L Luminos; i quattro cammini: V selva, Z monte, R risacca, S solaria
export const regionOf = x => x < 100 ? 'M' : x < 300 ? 'G' : x < 550 ? 'L' : x < 650 ? 'V' : x < 750 ? 'Z' : x < 850 ? 'R' : 'S';

// pseudo-ciclo del giorno a Luminos, uguale per tutti i visitatori: 16 minuti (giorno, tramonto, notte, alba)
export function luminosDay(now = Date.now()) {
  const p = (now / 1000 % 960) / 960;
  if (p < 0.62) return { p, k: 1 };
  if (p < 0.72) return { p, k: 1 - (p - 0.62) / 0.1 };
  if (p < 0.92) return { p, k: 0 };
  return { p, k: (p - 0.92) / 0.08 };
}
// marea di luce: ogni 4 minuti, dura 9 secondi (stesso momento per tutti)
export function tideState(now = Date.now()) { const t = now / 1000 % 240; return { on: t < 9, t, next: 240 - t }; }

export function buildWorld(scene, data, hooks) {
  const mats = new Map();
  const lam = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...o })); return mats.get(k); };
  const glow = (c, o = {}) => { const { k = 3.3, ...rest } = o; const m = new THREE.MeshBasicMaterial({ color: c, ...rest }); m.color.multiplyScalar(k); return m; };
  const mesh = (geo, mat, x, y, z, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
  const box = (w, hh, d, c, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, hh, d), typeof c === 'number' ? lam(c) : c, x, y, z, parent);
  function canvasTex(w, hh, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'); draw(g, w, hh);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData = { c, g }; return t;
  }
  const sign = (w, hh, tex, x, y, z, ry, parent) => { const m = mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshBasicMaterial({ map: tex, transparent: true }), x, y, z, parent); m.rotation.y = ry || 0; return m; };
  const haloTex = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const halo = (color, size, x, y, z, parent, opacity = 0.8) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.set(size, size, 1); s.position.set(x, y, z); parent.add(s); return s;
  };
  function plaque(title, lines, w = 512, hh = 300, col = '#f5c56b', bg = 'rgba(18,16,38,0.92)') {
    return canvasTex(w, hh, (g) => {
      g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, hh, 22); g.fill();
      g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.roundRect(8, 8, w - 16, hh - 16, 16); g.stroke();
      g.fillStyle = col; g.textAlign = 'center'; g.font = `bold ${Math.round(w / 13)}px Georgia`; g.fillText(title, w / 2, hh * 0.32);
      g.fillStyle = '#efeaf8'; g.font = `${Math.round(w / 22)}px Georgia`;
      lines.forEach((l, i) => g.fillText(l, w / 2, hh * 0.53 + i * (w / 17)));
    });
  }

  const objects = [], solids = [], animated = [];
  const areas = AREAS.map(a => ({ ...a }));
  const solid = (x, z, w, d) => solids.push({ x, z, w, d });
  const solidR = (x, z, r) => solids.push({ x, z, r });
  // bordo invisibile di un'isola ellittica: tanti piccoli ostacoli in cerchio, con varchi dove arrivano i ponti
  function edge(cx, cz, rx, rz, gaps = []) {
    for (let a = 0; a < Math.PI * 2; a += 0.06) {
      if (gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 0.16)) continue;
      solidR(cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, 0.45);
    }
  }
  const markerGeo = new THREE.OctahedronGeometry(0.06, 0), markerMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.95, fog: false });
  function add(o) {
    o.pos = new THREE.Vector3(...o.pos);
    o.marker = new THREE.Mesh(markerGeo, markerMat); o.marker.position.copy(o.pos); o.marker.visible = false; scene.add(o.marker);
    objects.push(o); return o;
  }
  const npcs = [];
  function npc(kind, x, z, yaw, opts = {}) {
    const av = new Avatar(kind, '#ffffff', null, {variant: x<400 ? 0 : z<-3 ? 2 : 1});
    av.g.position.set(x, opts.y || 0, z); av.g.rotation.y = yaw; av.homeYaw = yaw; opts.parent.add(av.g);
    if (opts.seated) av.setSeated(opts.seated);
    av.lines = opts.lines || null; av.nextSay = 0;
    npcs.push(av); return av;
  }
  // chi passa vicino riceve il saluto (solo frasi del libro approvate da Nicola)
  animated.push((t, dt, ctx) => { for (const a of npcs) {
    if (!a.g.parent?.visible) continue;
    const dx = (ctx?.me?.x ?? Infinity) - a.g.position.x, dz = (ctx?.me?.z ?? Infinity) - a.g.position.z;
    const nearby = dx * dx + dz * dz < 6.25;
    const facing = nearby && dx * dx + dz * dz > 0.04;
    const wanted = facing ? Math.atan2(-dx, -dz) : a.homeYaw;
    const turn = wanted - a.g.rotation.y;
    if (!a.seated) a.g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 4));
    const look = wanted - a.homeYaw;
    a.lookOverride = a.seated && facing ? Math.max(-0.45, Math.min(0.45, Math.atan2(Math.sin(look), Math.cos(look)))) : null;
    a.update(dt, 0, t);
    if (a.lines && ctx?.me && t > a.nextSay && Math.hypot(a.g.position.x - ctx.me.x, a.g.position.z - ctx.me.z) < 3.2) { a.say(a.lines[Math.floor(Math.random() * a.lines.length)], 6500, { maxLines: 5 }); a.nextSay = t + 45; } } });

  const gM = new THREE.Group(), gG = new THREE.Group(), gL = new THREE.Group();
  scene.add(gM, gG, gL);

  // =====================================================================
  // M · MARECHIARO, ad agosto
  // =====================================================================
  gM.add(new THREE.HemisphereLight(0xbcd9f3, 0xaa9b8a, 0.97));
  const sun = new THREE.DirectionalLight(0xffe0b5, 2.57);
  sun.position.set(-38, 32, -34);
  gM.add(sun);
  let portSky;
  const portBanks=[],portWindows=[],portBoats=[];
  const cloudMaps = Array.from({length:3},(_,variant)=>canvasTex(512,256,(g,w,h)=>{
    for(let j=0;j<26;j++){
      const x=73+j*14, arch=Math.sin(j/25*Math.PI);
      const y=154-arch*56+Math.cos(j*2.15+variant)*26;
      const radius=30+arch*27+(j*13+variant*7)%23;
      const puff=g.createRadialGradient(x,y,0,x,y,radius);
      puff.addColorStop(0,j%4 ? 'rgba(255,253,248,.65)' : 'rgba(204,222,238,.53)');
      puff.addColorStop(.53,'rgba(249,250,247,.28)');
      puff.addColorStop(1,'rgba(234,242,249,0)');
      g.fillStyle=puff; g.fillRect(x-radius,y-radius,radius*2,radius*2);
    }
  }));
  // Cielo d'estate: la direzione del disco coincide con quella della luce.
  {
    const geo = new THREE.SphereGeometry(300, 24, 12);
    const skyMaterial = new THREE.ShaderMaterial({
      uniforms: {
        seaHaze: { value: new THREE.Color(0xd6e8eb) },
        lowBlue: { value: new THREE.Color(0x84b7d4) },
        highBlue: { value: new THREE.Color(0x2d76b0) },
        sunTint: { value: new THREE.Color(0xffe6be) },
        sunAxis: { value: sun.position.clone().normalize() }
      },
      vertexShader: `
        varying vec3 skyWorldPosition;
        void main() {
          skyWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying vec3 skyWorldPosition;
        uniform vec3 seaHaze, lowBlue, highBlue, sunTint, sunAxis;
        void main() {
          vec3 ray = normalize(skyWorldPosition - cameraPosition);
          float height = max(0.0, ray.y);
          vec3 color = mix(seaHaze, lowBlue, smoothstep(0.0, 0.26, height));
          color = mix(color, highBlue, smoothstep(0.15, 0.91, height));
          float facing = dot(ray, sunAxis);
          float haze = smoothstep(0.69, 0.99, facing) * 0.23;
          color = mix(color, sunTint, haze);
          float halo = smoothstep(0.974, 0.9996, facing);
          float disk = smoothstep(0.99957, 0.99972, facing);
          color += sunTint * (halo * 0.52 + disk * 1.9);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      side: THREE.BackSide,
      depthWrite: false
    });
    const sky = mesh(geo, skyMaterial, 100, 0, 0, gM);
    sky.renderOrder = -1;
    const sunDisk = mesh(new THREE.CircleGeometry(9, 20), glow(0xfff8e0, { fog: false }), 120, 110, -230, gM);
    sunDisk.visible = false;
    portSky=skyMaterial;
    const banks = portBanks;
    for (let i=0;i<14;i++){
      const mat = new THREE.SpriteMaterial({map:cloudMaps[i%3],opacity:0.46+i%4*0.077,transparent:true,depthWrite:false,fog:false});
      const cloud = new THREE.Sprite(mat);
      const x=-242+(i*71)%473, y=25+(i*19)%72, z=-122-(i*41)%126;
      cloud.scale.set(76+i%5*12,22+i%4*5,1);
      cloud.position.set(x,y,z); gM.add(cloud);
      banks.push({cloud,x});
    }
    animated.push(t=>{if(gM.visible) banks.forEach(({cloud,x},i)=>{cloud.position.x=x+Math.sin(t*0.035+i)*5;});});
  }
  // il mare (onde sui vertici, ombreggiatura piatta)
  const seaGeo = new THREE.PlaneGeometry(700, 360, 70, 36); seaGeo.rotateX(-Math.PI / 2);
  const seaColor = new THREE.Color(), shoreBlue = new THREE.Color(0x54adaa), deepBlue = new THREE.Color(0x24649b);
  const harborWater = new THREE.Color(0x47b8ae), openWater = new THREE.Color(0x235c86);
  const seaColors = new Float32Array(seaGeo.attributes.position.count * 3);
  for (let i = 0; i < seaGeo.attributes.position.count; i++) {
    const z = seaGeo.attributes.position.getZ(i) - 60;
    const shallow = THREE.MathUtils.smoothstep(z, -62, 10);
    seaColor.copy(openWater).lerp(harborWater, shallow).toArray(seaColors, i * 3);
  }
  seaGeo.setAttribute('color', new THREE.BufferAttribute(seaColors, 3));
  const ripplePixels = new Uint8Array(96*96*4);
  for(let y=0;y<96;y++) for(let x=0;x<96;x++){
    const u=x/96*Math.PI*2, v=y/96*Math.PI*2;
    const swell=Math.cos(5*u+3*v), chop=Math.cos(9*u-7*v);
    ripplePixels.set([128+35*swell+15*chop,128+26*swell-19*chop,246,255],(y*96+x)*4);
  }
  const seaRipples = new THREE.DataTexture(ripplePixels,96,96);
  seaRipples.wrapS=seaRipples.wrapT=THREE.RepeatWrapping;
  seaRipples.repeat.set(28,16);
  seaRipples.generateMipmaps=true;
  seaRipples.minFilter=THREE.LinearMipmapLinearFilter; seaRipples.magFilter=THREE.LinearFilter;
  seaRipples.needsUpdate=true;
  const sea = mesh(seaGeo,new THREE.MeshPhongMaterial({vertexColors:true,normalMap:seaRipples,shininess:44,
    specular:0x7d9fa8,emissive:0x081d2b}),100,-0.45,-60,gM);
  sea.userData.noShadow=true;
  sea.userData.sunDirection = sun.position.toArray();
  sea.userData.sunColor = sun.color.getHex();
  animated.push(t=>{if((gM.visible && sea.visible) || (gG.visible && caveExteriorSea?.parent.visible && caveExteriorSea.visible)) seaRipples.offset.set((t*.025)%1,-(t*.034)%1);});
  // banchina di pietra, il sentiero che sale e la collina con le case bianche a gradini
  const quayTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#877e76'; g.fillRect(0, 0, w, h);
    const colors = ['#d3c7b3', '#bea88d', '#c4b8a9', '#ddd1be', '#ab9b88'];
    for (let row = 0; row < 8; row++) for (let col = -1; col < 8; col++) {
      const x = col * 32 + row % 2 * 16, y = row * 32;
      g.fillStyle = colors[((col + 1) * 13 + row * 7) % colors.length];
      g.fillRect(x + 1, y + 1, 30, 30);
      g.fillStyle = '#f9ead249'; g.fillRect(x + 2, y + 2, 28, 1);
      g.fillStyle = '#544d4935'; g.fillRect(x + 2, y + 29, 28, 1);
      for (let i = 0; i < 13; i++) {
        const px = (i * 13 + col * col * 5 + row * 7) % 28;
        const py = (i * 19 + col * col * 3 + row * 11) % 28;
        g.fillStyle = i % 2 ? '#6d665835' : '#f5ead948'; g.fillRect(x + 2 + px, y + 2 + py, i % 3 + 1, 1);
      }
    }
  });
  quayTex.wrapS = quayTex.wrapT = THREE.RepeatWrapping; quayTex.repeat.set(8, 3);
  mesh(new THREE.BoxGeometry(24.6, 1.2, 9), new THREE.MeshLambertMaterial({ map: quayTex }), 0, -0.6, 15, gM);
  // La strada asseconda la costa: i punti [z, quota, x] governano terreno e movimento.
  const villageProfile = [
    [17.7,0,0],[18.95,0,0],[19.48,0,0],[20.3,0.28,0],[25.4,1.52,4.7],[29.1,2.77,6],
    [33.7,4.13,1.8],[38.1,5.51,-4.75],[41.5,6.83,-5.7],
    [46.3,8.85,-2.5],[49.1,10.05,1.15],[51.8,11.25,0],[56.3,11.25,0]
  ];
  const junctions = [26.9,30.9,34.9,38.9,42.9,46.9];
  const villageLanes = [];
  const villageStreets = [];
  function villageLine(z, axis) {
    for (let i = 1; i < villageProfile.length; i++) {
      const current = villageProfile[i], previous = villageProfile[i - 1];
      if (z > current[0]) continue;
      return THREE.MathUtils.lerp(previous[axis], current[axis],
        THREE.MathUtils.clamp((z - previous[0]) / (current[0] - previous[0]), 0, 1));
    }
    return villageProfile[villageProfile.length - 1][axis];
  }
  const terraceY = 11.25;
  function villageGround(x, z) {
    if (z >= 51.8 && z <= 58.2 && x >= -2.55 && x <= 10.65) return terraceY;
    if (z >= 17.7 && z < 52.15 && Math.abs(x - villageLine(z, 2)) <= 2.13) return villageLine(z, 1);
    const lane = villageLanes.find(l=>Math.abs(l.z-z)<=0.86 && x>=l.left && x<=l.right);
    return lane ? lane.height(x,z) : null;
  }
  function villageWaypoints(from, to) {
    const connected = ({ x, z }) => villageGround(x, z) != null
      || (Math.abs(x) < 11.6 && z >= 12.35 && z <= 19.13)
      || (Math.abs(x) < 1.28 && z >= 0.32 && z < 12.35);
    if (!connected(from) || !connected(to) || Math.max(from.z, to.z) <= 20.3) return [];
    const lower = Math.min(from.z, to.z), upper = Math.max(from.z, to.z);
    const points = villageProfile.filter(([z]) => z > lower + 0.18 && z < upper - 0.18)
      .map(([z, , x]) => ({ x, z }));
    return from.z > to.z ? points.reverse() : points;
  }
  const villageCameraBlockers = [];
  areas.push(
    { id: 'via-del-forno', x0: -11.9, x1: 1.8, z0: 16.35, z1: 19.48 },
    { id: 'piazzetta-alta', x0: -2.55, x1: 10.55, z0: 51.65, z1: 58.0 }
  );
  for (let z = 18.0; z <= 52.2; z += 0.34) {
    const x = villageLine(z, 2);
    areas.push({ id: 'salita-della-costa', x0: x - 1.78, x1: x + 1.78, z0: z - 0.64, z1: z + 0.64 });
  }
  function streetSlab(name, x0, x1, z0, z1, y0, y1, endX = 0) {
    const geometry = new THREE.BufferGeometry().setIndex([0,2,1,1,2,3]);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      x0,y0,z0, x1,y0,z0, x0 + endX,y1,z1, x1 + endX,y1,z1,
    ], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([
      x0 * 0.21,z0 * 0.21, x1 * 0.21,z0 * 0.21, (x0 + endX) * 0.21,z1 * 0.21, (x1 + endX) * 0.21,z1 * 0.21,
    ], 2));
    geometry.computeVertexNormals();
    const road = mesh(geometry, streetMaterial, 0, 0, 0, gM);
    road.name = name;
    road.userData.ground = true;
    villageStreets.push(road);
    return road;
  }
  // Sezione chiusa: le facce laterali hanno UV indipendenti e pietra su tutti i lati.
  function stoneSection(name, front, back, material) {
    const positions = [], uv = [], faces = [];
    const length = Math.hypot(back[0][0] - front[0][0], back[0][2] - front[0][2]);
    for (let i = 0; i < 6; i++) {
      const corners = i < 4
        ? [front[i], back[i], front[(i + 1) % 4], back[(i + 1) % 4]]
        : (i === 4 ? front : back).map((_, j, ring) => ring[[0, 1, 3, 2][j]]);
      const v = positions.length / 3;
      positions.push(...corners.flat());
      const width = i < 4 ? length : 0.6;
      const height = Math.hypot(...corners[2].map((value, j) => value - corners[0][j]));
      uv.push(0,0,width * 0.76,0,0,height * 0.82,width * 0.76,height * 0.82);
      faces.push(v,v+1,v+2,v+2,v+1,v+3);
    }
    const geo = new THREE.BufferGeometry().setIndex(faces);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();
    const stone = mesh(geo, material, 0, 0, 0, gM);
    stone.name = name;
    stone.userData.ground = true;
    return stone;
  }
  const streetTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#6e665a'; g.fillRect(0, 0, w, h);
    const colors = ['#b4a694','#aea08c','#bdb09d','#9e9385','#c6b7a3','#a99d8d'];
    for (let row = 0; row < 8; row++) for (let col = -1; col < 8; col++) {
      const x = col * 32 + row % 2 * 16, y = row * 32;
      const wrapped = (col + 8) % 8;
      g.fillStyle = colors[(row * 11 + wrapped * 7) % colors.length];
      g.beginPath(); g.roundRect(x + 1,y + 1,30,30,3); g.fill();
      g.fillStyle = '#f6e5c050'; g.fillRect(x + 4,y + 3,23,2);
      g.fillStyle = '#75665548'; g.fillRect(x + 4,y + 27,23,2);
    }
  });
  streetTex.wrapS = streetTex.wrapT = THREE.RepeatWrapping;
  streetTex.anisotropy = 4;
  const streetMaterial = new THREE.MeshStandardMaterial({ map: streetTex, bumpMap: streetTex, bumpScale: 0.051, roughness: 0.89 });
  const bakeryLane = streetSlab('Via del Forno', -11.9, 1.78, 16.35, 19.52, 0.014, 0.014);
  assignArt(bakeryLane, 'ViaForno');
  const dryStoneTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#514b42'; g.fillRect(0,0,w,h);
    const minerals = ['#9b8c76','#c0b49e','#a49a87','#807763','#b1a593','#948977'];
    for (let row = 0; row < 7; row++) for (let col = -1; col <= 5; col++) {
      const x = col * 51 + row % 2 * 24, y = row * 37;
      const color = (row * 17 + ((col + 6) % 5) * 11) % minerals.length;
      g.fillStyle = minerals[color]; g.beginPath();
      g.moveTo(x + 2,y + 7); g.lineTo(x + 13,y + 2); g.lineTo(x + 43,y + 3);
      g.lineTo(x + 49,y + 10); g.lineTo(x + 46,y + 30);
      g.lineTo(x + 34,y + 35); g.lineTo(x + 4,y + 32); g.closePath(); g.fill();
      g.fillStyle = '#fff0d557'; g.fillRect(x + 13,y + 5,28,2);
      for (let n = 0; n < 34; n++) {
        g.fillStyle = n % 2 ? '#f5e8cc32' : '#5146324d';
        g.fillRect(x + 6 + (n * 17 + row) % 37,y + 8 + n * 11 % 21,1 + n % 3,1);
      }
    }
  });
  dryStoneTex.wrapS = dryStoneTex.wrapT = THREE.RepeatWrapping;
  const retainingStone = new THREE.MeshStandardMaterial({
    map: dryStoneTex, bumpMap: dryStoneTex, bumpScale: 0.072, side: THREE.DoubleSide, roughness: 0.93
  });
  const coping = [];
  const streetCuts = [...villageProfile.slice(0,-1).map(([z])=>z), ...junctions.flatMap(z=>[z-0.94,z+0.94])]
    .sort((a,b)=>a-b);
  for (let i = 1; i < streetCuts.length; i++) {
    const z0=streetCuts[i-1], z1=streetCuts[i];
    const y0=villageLine(z0,1),y1=villageLine(z1,1),x0=villageLine(z0,2),x1=villageLine(z1,2);
    streetSlab('Salita di Marechiaro', x0 - 2.13, x0 + 2.13, z0, z1, y0 + 0.009, y1 + 0.009, x1 - x0);
    const base = (x,y,z) => [[x-2.22,y-1.6,z],[x+2.22,y-1.6,z],[x+2.22,y-0.007,z],[x-2.22,y-0.007,z]];
    villageCameraBlockers.push(stoneSection('Basamento della salita',base(x0,y0,z0),base(x1,y1,z1),retainingStone));
    // Il varco iniziale lascia libero il passaggio fra il forno e il molo.
    if (z1 <= 19.48 || junctions.some(z=>Math.abs((z0+z1)/2-z)<0.94)) continue;
    for (const side of [-1, 1]) {
      const wall = (x,y,z) => [
        [x + side*1.94,y-1.35,z],[x + side*2.50,y-1.35,z],
        [x + side*2.48,y+0.58,z],[x + side*2.02,y+0.58,z]
      ];
      villageCameraBlockers.push(stoneSection('Muretto in pietra a secco',wall(x0,y0,z0),wall(x1,y1,z1),retainingStone));
      const count = Math.ceil(Math.hypot(z1-z0,x1-x0) / 0.46);
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        coping.push([THREE.MathUtils.lerp(x0,x1,t) + side*2.24, THREE.MathUtils.lerp(y0,y1,t)+0.58,
          THREE.MathUtils.lerp(z0,z1,t), Math.atan2(x1-x0,z1-z0)]);
      }
    }
  }
  if (artGeometry('MurettiForno')) {
    const facing = mesh(artGeometry('MurettiForno'), null, 0, 0, 0, gM);
    assignArt(facing, 'MurettiForno');
    facing.name = 'Pietre in rilievo dei muretti del forno';
  }
  const capGeo = new THREE.IcosahedronGeometry(1,1);
  const caps = new THREE.InstancedMesh(capGeo, new THREE.MeshStandardMaterial({ roughness: 0.92, flatShading: true }),coping.length);
  const capStone = new THREE.Object3D(), capColor = new THREE.Color();
  coping.forEach(([x,y,z,angle],i) => {
    capStone.position.set(x,y,z);
    capStone.rotation.set(Math.sin(i)*0.12,angle+Math.cos(i)*0.2,0);
    capStone.scale.set(0.27+i%4*0.012,0.10+i%3*0.014,0.26+i%5*0.011);
    capStone.updateMatrix(); caps.setMatrixAt(i,capStone.matrix);
    caps.setColorAt(i,capColor.setHex([0xa89b86,0xb7aa95,0x958975,0xa29a8d][i%4]));
  });
  caps.name = 'Pietre di copertura dei muretti';
  gM.add(caps);
  streetSlab('Piazzetta e cortile della casa di Marco', -2.55, 10.65, 51.8, 58.2, terraceY + 0.008, terraceY + 0.008);
  const terraceRing = z => [[-2.61,4.0,z],[10.78,4.0,z],[10.78,terraceY,z],[-2.61,terraceY,z]];
  villageCameraBlockers.push(stoneSection('Basamento della terrazza nella collina',
    terraceRing(51.79),terraceRing(58.25),retainingStone));
  // La fascia del giardino si sovrappone al bordo del lastricato e chiude la vista dal basso.
  const gardenSoil = new THREE.MeshStandardMaterial({map:dryStoneTex,color:0x777e47,bumpMap:dryStoneTex,bumpScale:0.035,roughness:0.98});
  const garden = box(1.68,0.63,5.75,gardenSoil,10.02,terraceY-0.302,55.18,gM);
  garden.name = 'Fascia del giardino raccordata al lastricato';
  garden.userData.ground = true;
  function rail(x0,z0,x1,z1) {
    const length=Math.hypot(x1-x0,z1-z0), yaw=Math.atan2(x1-x0,z1-z0), posts=Math.ceil(length/0.8);
    const iron = lam(0x454239), handrail = lam(0x6a4832);
    for(let i=0;i<=posts;i++){
      const t=i/posts,x=THREE.MathUtils.lerp(x0,x1,t),z=THREE.MathUtils.lerp(z0,z1,t);
      box(0.075,0.96,0.075,iron,x,terraceY+0.48,z,gM);
    }
    for(const dy of [0.43,0.91]){
      box(0.099,0.086,length,dy>0.8 ? handrail : iron,(x0+x1)/2,terraceY+dy,(z0+z1)/2,gM).rotation.y=yaw;
    }
    const rear = Math.abs(z1-z0)<0.01;
    solid((x0+x1)/2,(z0+z1)/2,rear?length:0.12,rear?0.12:length);
  }
  rail(-2.51,51.83,-2.51,58.17);
  rail(10.61,51.83,10.61,58.17);
  rail(-2.51,58.17,10.61,58.17);
  // Radice rocciosa inclinata: il cortile emerge dal versante sopra il mare.
  const spur = new THREE.IcosahedronGeometry(1,2);
  const spurMaterial = new THREE.MeshStandardMaterial({ color:0x817561, map:dryStoneTex, bumpMap:dryStoneTex, bumpScale:0.045, flatShading:true, roughness:0.94 });
  for (const [x,y,z,sx,sy,sz] of [[5,5.3,56.9,6.7,5.65,5.1],[9.4,6.2,56.3,4.8,5.0,5.2],[1.3,5.3,55.6,4.25,4.7,4.6]]) {
    const rock = mesh(spur,spurMaterial,x,y,z,gM);
    rock.scale.set(sx,sy,sz); rock.rotation.y = z;
  }

  // Versante roccioso continuo dalle scogliere alla cresta; lascia aperta la gola della strada.
  function coastHeight(x, z) {
    // Il retro del forno è incassato nel versante: libera l'intera impronta e il marciapiede.
    if (x >= -15.5 && x <= -2.5 && z <= 24.6) return -0.5;
    if (Math.abs(x) <= 13 && z < 20.25) return -0.34;
    const distance = Math.abs(x - villageLine(z, 2));
    const spread = THREE.MathUtils.smoothstep(distance, 2.15, 20);
    const inland = THREE.MathUtils.smoothstep(z, 17, 58);
    const raw = villageLine(z, 1) - 0.65 + spread *
      (inland * 5 + Math.sin(x * 0.19 + z * 0.17) * 1.55 + Math.cos(z * 0.35 - x * 0.15) * 1.25);
    if (z >= 51 && z <= 59 && x >= 9 && x <= 13) return THREE.MathUtils.lerp(terraceY-0.18,raw,THREE.MathUtils.smoothstep(x,10.5,13));
    return raw;
  }
  function coastalStoneMaterial(color = 0xffffff) {
    const material = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.92 });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 stonePoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nstonePoint = position;'
      );
      shader.fragmentShader = 'varying vec3 stonePoint;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float seams = stonePoint.y * 12.0 + stonePoint.x * 2.7 + stonePoint.z * 1.8;
         seams += 0.53 * sin(stonePoint.x * 7.0 - stonePoint.z * 4.0);
         float ledge = smoothstep(0.73, 0.97, sin(seams));
         float grain = sin(stonePoint.x * 33.0 + stonePoint.y * 26.0)
                     * sin(stonePoint.z * 41.0 - stonePoint.y * 17.0);
         diffuseColor.rgb *= 1.02 - 0.19 * ledge + 0.045 * grain;`
      );
    };
    return material;
  }
  function coastalStone(detail, seed) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const source = geo.attributes.position;
    const points = [], indices = [], colors = [], shared = new Map();
    const dry = new THREE.Color(0xa9927c), wet = new THREE.Color(0x5c514b);
    const pale = new THREE.Color(0xc3b29b), tone = new THREE.Color();
    for (let i = 0; i < source.count; i++) {
      const x = source.getX(i), y = source.getY(i), z = source.getZ(i);
      const key = [x, y, z].map(n => Math.round(n * 10000)).join('/');
      if (!shared.has(key)) {
        shared.set(key, points.length / 3);
        const bedding = Math.sin(y * 10 + x * 2.8 + z * 1.7 + seed);
        const lump = Math.cos(x * 4.3 + z * 2.1 + seed) * Math.sin(z * 4.1 - y * 2.9);
        const bulge = 1 + 0.16 * lump + 0.061 * bedding;
        points.push(x * bulge + 0.20 * y, y * bulge + 0.16 * x + 0.08 * z, z * bulge - 0.13 * y);
        const tide = THREE.MathUtils.smoothstep(y + 0.09 * lump, -0.74, 0.12);
        tone.copy(wet).lerp(dry, tide).lerp(pale, tide * (0.24 + bedding * 0.22));
        tone.multiplyScalar(0.94 + 0.10 * lump).toArray(colors, colors.length);
      }
      indices.push(shared.get(key));
    }
    geo.setIndex(indices);
    geo.deleteAttribute('uv');
    geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.deleteAttribute('normal');
    geo.computeVertexNormals();
    return geo;
  }
  const villageTerrain = [];
  const shorelineRocks = [];
  for (const side of [-1, 1]) {
    const positions = [], colors = [], indices = [];
    const grit = new THREE.Color(0xa08d74), shrub = new THREE.Color(0x697b52);
    const across = 22, rows = 38;
    for (let row = 0; row <= rows; row++) for (let col = 0; col <= across; col++) {
      const z = 18.95 + row * 1.05;
      const gap = z >= 51.0 && side > 0 ? 11.0 - villageLine(z, 2) : 2.18;
      const edgeX = villageLine(z, 2) + side * gap;
      const spread = col / across;
      const x = THREE.MathUtils.lerp(edgeX, side * (55 - row * 0.51), spread)
        + Math.sin(col * 1.81 + row * 0.8) * 0.54 * Math.sin(spread * Math.PI);
      const y = coastHeight(x, z);
      positions.push(x, y, z);
      const inland = THREE.MathUtils.smoothstep(z, 19, 30);
      const patch = Math.sin(x * 0.34 + Math.sin(z * 0.22)) * Math.cos(z * 0.33 - x * 0.11);
      const green = inland * (0.39 + 0.29 * patch);
      colors.push(...grit.clone().lerp(shrub, green).multiplyScalar(0.96 + 0.13 * patch).toArray());
      if (row && col) {
        const v = row * (across + 1) + col, a = v - across - 2;
        if (side > 0) indices.push(a, v, a+1, a, v-1, v);
        else indices.push(a, a+1, v, a, v, v-1);
      }
    }
    const coast = new THREE.BufferGeometry().setIndex(indices);
    coast.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    coast.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    coast.computeVertexNormals();
    const ground = mesh(coast, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }), 0, 0, 0, gM);
    ground.userData.ground = true;
    villageCameraBlockers.push(ground);
    villageTerrain.push(ground);
    const cliffs = coastalStone(2, side * 0.9);
    const coastalRock = coastalStoneMaterial();
    for (let i = 0; i < 14; i++) {
      const x = side * (15.8 + i * 2.70 + Math.sin(i * 2.24) * 0.48);
      const z = 16.8 + Math.cos(i * 1.13) * 2.15 + i * 0.15;
      const exposed = THREE.MathUtils.smoothstep(i, 0, 7);
      const outcrop = mesh(cliffs, coastalRock, x, -0.62 + i * 0.17, z, gM);
      outcrop.scale.set(3.0 + Math.cos(i * 1.68) * 0.59, 1.28 + exposed * 1.83 + Math.sin(i * 2.7) * 0.28,
        2.92 + Math.sin(i * 2.33) * 0.63);
      outcrop.rotation.set(Math.sin(i) * 0.11, i * 0.79, Math.cos(i * 0.7) * 0.12);
      shorelineRocks.push(outcrop);
    }
  }
  // case bianche con le persiane verdi
  const houses = [];
  const plaster = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#f0e5d5'; g.fillRect(0, 0, w, h);
    const wash = g.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, '#fff7e44d');
    wash.addColorStop(1, '#a278531f');
    g.fillStyle = wash; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 690; i++) {
      const x = (i * 43 + i * i * 7) % w, y = (i * 29 + i * i * 3) % h;
      g.fillStyle = i % 2 ? '#fefcf3aa' : '#896b5640';
      g.fillRect(x, y, 1 + i % 4, 1 + i % 3);
    }
  });
  const tile = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#85432e'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 16) {
      const i = (x * 3 + y * 11 + x * y / 32) % 7;
      g.fillStyle = ['#b86845','#c17754','#af6143','#ba6c51','#d18860','#a9583c','#be7752'][i];
      g.fillRect(x + 1, y + 1, 14, 14);
      g.fillStyle = '#ffcb9c60'; g.fillRect(x + 3, y + 1, 3, 13);
    }
  });
  const white = new THREE.MeshStandardMaterial({ map: plaster, bumpMap: plaster, bumpScale: 0.009, roughness: 0.88 });
  const roof = new THREE.MeshStandardMaterial({ map: tile, bumpMap: tile, bumpScale: 0.026, roughness: 0.82 });
  const facades = [0xffecd4, 0xf2cbb1, 0xdfa895, 0xefd5a1, 0xf4f0e4].map(color => {
    const material = white.clone(); material.color.setHex(color); return material;
  });
  const shutter = lam(0x3e7668), shutterOpen = lam(0x2f564d), win = lam(0x3a4658);
  const balconyBlooms = [];
  function flowerBox(x,y,z,planterWidth = 0.72) {
    box(planterWidth,0.19,0.24,lam(0xa56649),x,y,z,gM);
    box(planterWidth-0.056,0.04,0.185,lam(0x575542),x,y+0.089,z,gM);
    for (let i=0;i<5;i++) {
      const px=x+(i-2)*planterWidth*0.16, pz=z+Math.sin(i*2.7)*0.07;
      balconyBlooms.push([px,y+0.14+i%3*0.054,pz,i%4]);
    }
  }
  const sill = lam(0xc9bb9e);
  const facadeDetails = [];
  function useFacadeModel(parts, key, x, y, z) {
    const primary = parts[0];
    if (!assignArt(primary, key)) return;
    primary.position.set(x, y, z);
    for (const piece of parts.slice(1)) piece.visible = false;
    const distant = artGeometry(key + 'Distanza');
    if (distant) {
      facadeDetails.push({ mesh: primary, close: primary.geometry, distant });
      primary.geometry = distant;
    }
  }
  animated.push((t, dt, context) => {
    const player = context?.me;
    if (!gM.visible || !player) return;
    for (const { mesh: part, close, distant } of facadeDetails) {
      const dx = player.x - part.position.x;
      const dz = player.z - part.position.z;
      const limit = part.geometry === close ? 13 : 11;
      part.geometry = dx * dx + dz * dz < limit * limit ? close : distant;
    }
  });
  function trimmedWindow(x,y,z,width,height,innerGlass,parent = gM) {
    const slat = lam(0x634936);
    const pane = box(width,height,0.025,innerGlass,x,y,z,parent);
    for (const side of [-1,1]) {
      box(0.055,height+0.11,0.09,slat,x+side*width/2,y,z,parent);
      box(width+0.1,0.058,0.09,slat,x,y+side*height/2,z,parent);
    }
    box(width,0.031,0.057,slat,x,y,z,parent);
    box(0.033,height,0.057,slat,x,y,z,parent);
    box(width+0.17,0.083,0.23,sill,x,y-height/2-0.045,z-0.038,parent);
    return pane;
  }
  function roofPanel(width, thickness, depth, x, y, z, parent = gM) {
    const panel = box(width, thickness, depth, roof, x, y, z, parent);
    useFacadeModel([panel], 'CoppiBorgo', x, y, z);
    if (panel.material !== roof) panel.scale.set(width, thickness / 0.115, depth);
    return panel;
  }
  for (let i = 0; i < 8; i++) {
    const rowZ = 22 + i * 4, span = 47 - i * 2.95;
    for (let x = -span; x < span; x += srnd(5, 8)) {
      const zz = rowZ + Math.sin(x * 0.42 + i * 1.3) * 1.25;
      if (Math.abs(x - villageLine(zz, 2)) < (i === 0 ? 13 : i >= 7 ? 12 : 6.7)) continue;
      const w = srnd(3.3, 4.65), hh = srnd(3.8, 6.4), d = 3.4;
      if (x + w/2 > -12.65 && x - w/2 < -4.55 && zz - d/2 < 25.85) continue;
      const yy = Math.max(0.18,coastHeight(x, zz) - 0.44);
      const base = Math.max(1.75, yy - coastHeight(x,zz - d/2-0.8) + 0.8);
      box(w,base,d,retainingStone,x,yy-base/2+0.025,zz,gM);
      const doorstep = zz-d/2-0.63;
      box(w-0.32,Math.max(0.26,yy+0.20-Math.max(-0.2,coastHeight(x,doorstep))),1.3,retainingStone,
        x,yy-Math.max(0.26,yy+0.20-Math.max(-0.2,coastHeight(x,doorstep)))/2,doorstep,gM);
      const facade = box(w, hh, d, facades[(i * 3 + Math.abs(Math.round(x))) % facades.length], x, yy + hh / 2, zz, gM);
      if (Math.abs(x - villageLine(zz, 2)) < 10) villageCameraBlockers.push(facade);
      houses.push({ x, w, hh, yy, zz, d, row:i });
      solid(x,zz,w,d);
      const pitched = srnd(0, 1) < 0.63;
      if (pitched) {
        const rise = 0.69, half = d * 0.5 + 0.13;
        const span = Math.hypot(half, rise);
        for (const side of [-1, 1]) {
          roofPanel(w + 0.35, 0.115, span, x, yy + hh + rise / 2, zz + side * half / 2)
            .rotation.x = side * Math.atan2(rise, half);
        }
        const gable = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
          0, 0, -d / 2, 0, rise, 0, 0, 0, d / 2
        ], 3));
        gable.computeVertexNormals();
        const masonry = lam(0xe4ddcd, { side: THREE.DoubleSide });
        for (const side of [-1, 1]) mesh(gable, masonry, x + side * w / 2, yy + hh, zz, gM);
      } else {
        roofPanel(w + 0.2, 0.18, d + 0.2, x, yy + hh + 0.09, zz);
      }
      const faceZ = zz - d/2;
      const doorParts = [
        box(0.96,2.1,0.11,lam(0xc5b394),x,yy+1.05,faceZ-0.051,gM),
        box(0.81,1.98,0.12,shutterOpen,x,yy+0.99,faceZ-0.095,gM),
        box(0.99,0.085,0.29,sill,x,yy+0.04,faceZ-0.19,gM)
      ];
      useFacadeModel(doorParts, 'PortaBorgo', x, yy+1.05, faceZ);
      for (let fx = x - w/2 + 0.83; fx < x + w/2 - 0.64; fx += 1.5) {
        const fy = yy + hh * 0.72;
        const firstWindowPart = gM.children.length;
        portWindows.push([fx,fy,faceZ-.201,.57,.81]);
        trimmedWindow(fx,fy,faceZ-0.045,0.57,0.81,win);
        for (const side of [-1,1]) box(0.23,0.81,0.06,side<0 ? shutter : shutterOpen,fx+side*0.44,fy,faceZ-0.062,gM);
        useFacadeModel(gM.children.slice(firstWindowPart), 'FinestraBorgo', fx, fy, faceZ);
        if ((i + Math.round(fx)) % 3 !== 0) flowerBox(fx,fy-0.45,faceZ-0.19);
      }
    }
  }
  // Vicoli lastricati: le traverse si aprono nei muretti e servono le file di case.
  const laneMat = streetMaterial;
  const terrainRay = new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,-1,0),0,46);
  function slopeSkin(x,z){
    terrainRay.ray.origin.set(x,34,z);
    return terrainRay.intersectObjects(villageTerrain,false)[0]?.point.y ?? coastHeight(x,z);
  }
  for(const [index,z] of junctions.entries()){
    const row=index+2, served=houses.filter(house=>house.row===row);
    if(!served.length) continue;
    const center=villageLine(z,2),left=Math.min(center-3,...served.map(house=>house.x-0.7));
    const right=Math.max(center+3,...served.map(house=>house.x+0.7));
    const span=right-left,n=Math.ceil(span/.32),m=5;
    const geo=new THREE.PlaneGeometry(span,1.72,n,m).rotateX(-Math.PI/2).translate((left+right)/2,0,z);
    const p=geo.attributes.position,uv=geo.attributes.uv;
    for(let i=0;i<p.count;i++){
      const px=p.getX(i),pz=p.getZ(i),offset=Math.abs(px-villageLine(pz,2));
      const y=THREE.MathUtils.lerp(villageLine(pz,1),slopeSkin(px,pz),THREE.MathUtils.smoothstep(offset,1.8,2.95));
      p.setY(i,y+0.026); uv.setXY(i,px*.21,pz*.21);
    }
    function height(x,pz){
      const ix=THREE.MathUtils.clamp((x-left)/span*n,0,n-.0001), iz=THREE.MathUtils.clamp((pz-z+.86)/1.72*m,0,m-.0001);
      const c=Math.floor(ix),r=Math.floor(iz),a=(n+1)*r+c,u=ix-c,v=iz-r;
      const y0=p.getY(a),y1=p.getY(a+1),y2=p.getY(a+n+1),y3=p.getY(a+n+2);
      return (u+v<=1 ? y0+u*(y1-y0)+v*(y2-y0) : y3+(1-u)*(y2-y3)+(1-v)*(y1-y3))-0.026;
    }
    villageLanes.push({left,right,z,height});
    areas.push({id:'vicolo-'+row,x0:left,x1:right,z0:z-0.86,z1:z+0.86});
    geo.computeVertexNormals();
    const lane=mesh(geo,laneMat,0,0,0,gM);
    lane.name='Vicolo lastricato di Marechiaro';
    lane.userData.ground=true; villageStreets.push(lane);
    for(const home of served){
      const end=home.zz-home.d/2-.23,start=z+.73;
      if(end<=start+.13) continue;
      const path=mesh(new THREE.PlaneGeometry(0.78,end-start,2,Math.ceil((end-start)/.23)).rotateX(-Math.PI/2),laneMat,home.x,0,(start+end)/2,gM);
      const deck=path.geometry.attributes.position, uv=path.geometry.attributes.uv;
      for(let i=0;i<deck.count;i++){
        const px=home.x+deck.getX(i),pz=path.position.z+deck.getZ(i);
        deck.setY(i,slopeSkin(px,pz)+.036);uv.setXY(i,px*.21,pz*.21);
      }
      path.geometry.computeVertexNormals();
      path.name='Accesso alla porta di una casa';
      path.userData.ground=true;
    }
  }
  // Fiori tra le case, ancorati al triangolo di terreno sottostante.
  const scatter = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0,-1,0),0,46);
  const blooms = [];
  houses.forEach(({x,w,zz,d},index) => {
    if (Math.abs(x - villageLine(zz,2)) > 21) return;
    for (let k = 0; k < 10; k++) {
      const px = x + (k % 2 ? 1 : -1) * (w * 0.5 + 0.29 + k%3*0.12);
      const pz = zz - d * 0.7 + k * 0.31;
      if (villageGround(px,pz) != null || pz < 20.25) continue;
      scatter.ray.origin.set(px,34,pz);
      const [hit] = scatter.intersectObjects(villageTerrain,false);
      if (hit && hit.face.normal.y > 0.55) blooms.push([hit.point, index%4,0.16 + k%5*0.035]);
    }
  });
  const petals = new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),new THREE.MeshStandardMaterial({roughness:0.88}),blooms.length*5);
  const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009,0.014,1,5),lam(0x546a37),blooms.length);
  const flower = new THREE.Object3D(), flowerColor = new THREE.Color();
  blooms.forEach(([point,tone,height],i) => {
    flower.rotation.set(0,0,0); flower.scale.set(1,height,1);
    flower.position.copy(point); flower.position.y += height/2;
    flower.updateMatrix(); stems.setMatrixAt(i,flower.matrix);
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI*2/5 + i*1.9;
      flower.position.set(point.x + Math.cos(angle)*0.035,point.y+height,point.z+Math.sin(angle)*0.035);
      flower.rotation.y = -angle;
      flower.scale.set(0.039,0.016,0.027); flower.updateMatrix();
      petals.setMatrixAt(i*5+j,flower.matrix);
      petals.setColorAt(i*5+j,flowerColor.setHex([0xe5bd59,0xc26c8b,0x9b82b7,0xf6e5d2][tone]));
    }
  });
  petals.name = 'Fiori selvatici vicino alle case';
  petals.userData.noShadow = stems.userData.noShadow = true;
  gM.add(stems,petals);
  // Casa di Marco: portico, aperture nella muratura e cucina visitabile.
  {
    const x = 5.6, front = 54.42, back = 57.84, y = terraceY, wallHeight = 2.9;
    const left = 2.94, right = 8.26, doorHalf = 0.83;
    const grain = canvasTex(128,128,(g,w,h)=>{
      g.fillStyle='#be9a73';g.fillRect(0,0,w,h);
      for(let i=0;i<36;i++){
        g.strokeStyle=i%3?'#7c583535':'#ebc89860';
        g.beginPath();g.moveTo(0,i*3.6);
        for(let x=8;x<=w;x+=8)g.lineTo(x,i*3.6+Math.sin(x*.068+i*.33)*2.1);
        g.stroke();
      }
    });
    const frame = lam(0x435f44), oak = new THREE.MeshStandardMaterial({color:0xa27755,map:grain,bumpMap:grain,bumpScale:0.031,roughness:0.86});
    const cottage = new THREE.Group(); gM.add(cottage);
    cottage.name = 'Casa di Marco e cucina';
    const pane = new THREE.MeshPhongMaterial({ color:0xd9e6d9, transparent:true, opacity:0.14,
      shininess:130, depthWrite:false, side:THREE.DoubleSide });
    function masonry(a,b,low,high,z) {
      villageCameraBlockers.push(box(b-a,high-low,0.25,white,(a+b)/2,y+(low+high)/2,z,cottage));
    }
    const windows = [x-1.72,x+1.72], half = 0.51;
    for (const [a,b] of [[left,windows[0]-half],[windows[0]+half,x-doorHalf],[x+doorHalf,windows[1]-half],[windows[1]+half,right]]) {
      masonry(a,b,0,wallHeight,front);
      solid((a+b)/2,front,b-a,0.25);
    }
    for (const wx of windows) {
      masonry(wx-half,wx+half,0,0.91,front);
      masonry(wx-half,wx+half,2.11,wallHeight,front);
      solid(wx,front,half*2,0.25);
      portWindows.push([wx,y+1.51,front-.071,half*2,1.19]);
      trimmedWindow(wx,y+1.51,front-0.04,half*2,1.19,pane,cottage);
      for (const side of [-1,1]) {
        const shutter = box(0.30,1.11,0.058,frame,wx+side*0.68,y+1.51,front-0.16,cottage);
        useFacadeModel([shutter], 'PersianaCasa', wx+side*0.68, y+1.51, front-0.16);
        shutter.rotation.y = side*0.29;
      }
      flowerBox(wx,y+0.84,front-0.23,0.94);
    }
    masonry(x-doorHalf,x+doorHalf,2.22,wallHeight,front);
    masonry(left,right,0,wallHeight,back);
    solid(x,back,right-left,0.25);
    for (const sx of [left+0.125,right-0.125]) {
      villageCameraBlockers.push(box(0.25,wallHeight,back-front,white,sx,y+wallHeight/2,(front+back)/2,cottage));
      solid(sx,(front+back)/2,0.25,back-front);
    }
    const ridge = 0.66, halfRoof = 1.88;
    for (const side of [-1,1]) {
      roofPanel(5.62,0.16,Math.hypot(halfRoof,ridge),x,y+wallHeight+ridge/2,(front+back)/2+side*halfRoof/2,cottage)
        .rotation.x = side*Math.atan2(ridge,halfRoof);
      const gable = new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute([0,0,-1.72,0,ridge,0,0,0,1.72],3));
      gable.computeVertexNormals();
      mesh(gable,lam(0xe4ddcd,{side:THREE.DoubleSide}),side<0?left:right,y+wallHeight,(front+back)/2,cottage);
    }
    villageCameraBlockers.push(box(5.35,0.13,3.55,oak,x,y+wallHeight-0.09,(front+back)/2,cottage));
    box(4.99,0.018,3.14,new THREE.MeshStandardMaterial({map:streetTex,color:0xcc9b77,roughness:0.91}),x,y+0.016,(front+back)/2,cottage);
    for (const side of [-1,1]) box(0.083,2.24,0.33,oak,x+side*doorHalf,y+1.12,front,cottage);
    box(1.76,0.095,0.29,oak,x,y+2.21,front,cottage);
    const door = new THREE.Group(); cottage.add(door);
    door.position.set(x-doorHalf+0.035,y,front-0.045);
    door.rotation.y = -1.65;
    const doorLeaf = [box(1.48,2.14,0.075,frame,0.74,1.07,0,door)];
    for (let i=0;i<4;i++) doorLeaf.push(box(0.022,1.93,0.012,lam(0x2d4633),0.28+i*0.30,1.07,-0.041,door));
    useFacadeModel(doorLeaf, 'AntaCasa', 0.74, 1.07, 0);
    mesh(new THREE.SphereGeometry(0.045,9,7),lam(0xc89b54),1.34,1.03,-0.058,door);
    solid(x-doorHalf+0.08,front+0.68,0.12,1.42);

    // Lavello, credenza e fornelli lungo le pareti; resta spazio per girare attorno al tavolo.
    const counterX = 7.30, counterZ = 57.23;
    box(1.43,0.83,0.58,frame,counterX,y+0.415,counterZ,cottage);
    box(1.48,0.079,0.63,sill,counterX,y+0.87,counterZ,cottage);
    solid(counterX,counterZ,1.50,0.61);
    box(0.43,0.035,0.33,lam(0x667678),7.58,y+0.917,counterZ,cottage);
    mesh(new THREE.TorusGeometry(0.095,0.015,6,12,Math.PI),lam(0xa4a3a0),7.60,y+1.01,counterZ+0.12,cottage);
    box(0.69,0.81,0.58,lam(0x4a4b43),3.62,y+0.405,57.22,cottage);
    solid(3.62,57.22,0.69,0.58);
    mesh(new THREE.CylinderGeometry(0.125,0.104,0.14,12),lam(0x87513d),3.64,y+0.89,57.22,cottage);
    box(1.14,0.085,0.66,oak,x,y+0.75,54.99+0.85,cottage);
    for (const sx of [-1,1]) for (const sz of [-1,1]) box(0.067,0.72,0.067,oak,x+sx*0.47,y+0.36,55.84+sz*0.24,cottage);
    solid(x,55.84,1.14,0.66);
    mesh(new THREE.SphereGeometry(0.145,12,8),lam(0xe1c38f),x-0.28,y+0.82,55.84,cottage).scale.y=0.27;
    for(const z of [55.13,55.68]) box(0.58,0.052,0.13,oak,8.04,y+1.54,z,cottage);
    const fabricTex=canvasTex(128,128,(g,w,h)=>{
      g.fillStyle='#efe2c5';g.fillRect(0,0,w,h);
      for(let i=0;i<8;i++){
        g.fillStyle='#8c493b58';g.fillRect(i*16,0,7,h);g.fillRect(0,i*16,w,7);
      }
    });
    const fabric=new THREE.MeshStandardMaterial({map:fabricTex,bumpMap:fabricTex,bumpScale:0.017,roughness:0.97});
    box(0.92,0.018,0.52,fabric,x,y+0.807,55.84,cottage);
    for(const [dx,dz] of [[-.31,.14],[.27,-.11]]){
      mesh(new THREE.CylinderGeometry(.104,.09,.019,16),lam(0xf2e5cf),x+dx,y+.826,55.84+dz,cottage);
      mesh(new THREE.CylinderGeometry(.041,.032,.081,12),lam(0x729083),x+dx+.14,y+.86,55.84+dz,cottage);
    }
    for(let i=0;i<5;i++){
      const jar=mesh(new THREE.CylinderGeometry(.045,.054,.14+i%3*.045,12),lam([0x89724d,0x92755c,0x718475][i%3]),
        7.98,y+1.68,55.13+i*.107,cottage);
      jar.rotation.z=Math.sin(i)*0.07;
    }
    box(.58,.42,.045,oak,4.35,y+1.78,back-.153,cottage);
    box(.50,.34,.018,lam(0x9ca5a1),4.35,y+1.78,back-.18,cottage);
    for(const side of [-1,1]) for(const wx of windows) {
      const curtain=box(.23,1.09,.033,fabric,wx+side*.37,y+1.51,front+.16,cottage);
      curtain.rotation.y=side*.19;
    }
    const light = new THREE.PointLight(0xffd49b,4.5,6.3,1.8);
    light.position.set(x,y+2.49,56.20); cottage.add(light);

    const mother = npc('mamma-marco',6.73,56.51,0,{parent:gM,y});
    mother.g.name = 'Mamma di Marco in cucina';
    solidR(6.73,56.51,0.25);
    add({id:'casa-marco',name:'La casa di Marco',pos:[x,y+1.02,front-0.47],radius:1.55,markerY:y+2.43,
      open:()=>[h('h2',{},'La casa di Marco'),h('p',{},'Dalla piazzetta si vede il porto. La porta è aperta, e dalla cucina arriva il rumore delle stoviglie.')]});
    add({id:'mamma-marco',name:'La mamma di Marco',pos:[6.73,y+1.25,56.51],radius:1.24,markerY:y+1.83,
      open:()=>[h('h2',{},'La mamma di Marco'),h('p',{},'«Marco, prima di tornare al molo, fermati un momento. Ho appena messo in tavola.»')]});

    const pot = lam(0xa76043);
    for (const [px,pz] of [[2.3,54.45],[8.95,53.68],[9.65,56.92],[1.00,54.77]]) {
      mesh(new THREE.CylinderGeometry(0.27,0.20,0.37,11),pot,px,y+0.185,pz,gM);
      solidR(px,pz,0.27);
      for (let i=0;i<8;i++) {
        const a=i*2.4;
        balconyBlooms.push([px+Math.cos(a)*0.17,y+0.40+i%4*0.055,pz+Math.sin(a)*0.17,i%4]);
      }
    }
    for (const [a,b] of [[-2.48,-1.76],[1.69,10.58]]) {
      box(b-a,0.58,0.36,retainingStone,(a+b)/2,y+0.29,51.92,gM);
      solid((a+b)/2,51.92,b-a,0.36);
    }
    box(1.39,0.10,0.38,oak,9.49,y+0.43,55.11,gM);
    for (const px of [8.98,10]) box(0.12,0.43,0.33,retainingStone,px,y+0.215,55.11,gM);
    solid(9.49,55.11,1.39,0.38);
  }
  const geraniums = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,1),
    new THREE.MeshStandardMaterial({roughness:0.87}),balconyBlooms.length*2);
  const blossom = new THREE.Object3D(), blossomColor = new THREE.Color();
  balconyBlooms.forEach(([x,y,z,tone],i) => {
    blossom.position.set(x,y-0.08,z); blossom.scale.set(0.102,0.083,0.087); blossom.updateMatrix();
    geraniums.setMatrixAt(2*i,blossom.matrix);
    geraniums.setColorAt(2*i,blossomColor.setHex(0x597141));
    blossom.position.set(x,y,z); blossom.scale.set(0.077,0.052,0.075); blossom.updateMatrix();
    geraniums.setMatrixAt(2*i+1,blossom.matrix);
    geraniums.setColorAt(2*i+1,blossomColor.setHex([0xbc4466,0xe27088,0xe5c0af,0xac4752][tone]));
  });
  geraniums.name = 'Gerani sui davanzali e nel cortile';
  geraniums.userData.noShadow = true;
  gM.add(geraniums);

  // Anatomia condivisa dai tursiopi della traversata e da quelli al largo.
  const dolphinSections = [
    [-0.99,-0.05,0.008,0.008],[-0.94,-0.048,0.047,0.029],[-0.82,-0.038,0.077,0.046],
    [-0.73,0.004,0.116,0.102],[-0.62,0.035,0.163,0.149],[-0.45,0.014,0.207,0.189],
    [-0.2,0,0.221,0.206],[0.06,0.007,0.202,0.185],[0.29,0.011,0.152,0.14],
    [0.49,0.01,0.099,0.094],[0.68,0.016,0.055,0.052],[0.82,0.03,0.035,0.025]
  ];
  const dolphinBody = new THREE.BufferGeometry();
  {
    const positions = [], colors = [], indices = [], sides = 20;
    const back = new THREE.Color(0x415869), flank = new THREE.Color(0x869ba7), belly = new THREE.Color(0xdce3df);
    const color = new THREE.Color();
    dolphinSections.forEach(([z, center, width, height], row) => {
      for (let i = 0; i < sides; i++) {
        const a = i / sides * Math.PI * 2, y = Math.cos(a);
        positions.push(Math.sin(a) * width, center + y * height, z);
        color.copy(flank).lerp(y > 0 ? back : belly, Math.abs(y) ** 1.25);
        colors.push(color.r, color.g, color.b);
        if (row > 0) {
          const u = (row - 1) * sides + i, v = (row - 1) * sides + (i + 1) % sides;
          indices.push(u, u + sides, v, v, u + sides, v + sides);
        }
      }
    });
    dolphinBody.setIndex(indices);
    dolphinBody.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    dolphinBody.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    dolphinBody.computeVertexNormals();
  }
  function finShape(start, curves) {
    const shape = new THREE.Shape();
    shape.moveTo(...start);
    for (const curve of curves) shape.bezierCurveTo(...curve);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: 0.016, steps: 1, bevelSize: 0.013, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 8 });
  }
  const dorsal = finShape([-0.25, 0], [[-0.16,0.12,-0.05,0.31,0.16,0.33],[0.11,0.25,0.06,0.12,0.23,0]]);
  const fluke = finShape([0, 0], [[0.08,-0.08,0.23,-0.13,0.36,-0.06],[0.33,0.05,0.14,0.13,0,0.08],[-0.14,0.13,-0.33,0.05,-0.36,-0.06],[-0.23,-0.13,-0.08,-0.08,0,0]]);
  const flipper = finShape([0, 0], [[0.08,-0.01,0.27,0.13,0.32,0.22],[0.18,0.24,0.03,0.13,0,0]]);
  const dolphinSkin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.39 });
  const finSkin = new THREE.MeshStandardMaterial({ color: 0x536d7c, roughness: 0.47 });
  const eyeGeo = new THREE.SphereGeometry(0.018, 10, 8);
  function dolphin(parent) {
    const d = new THREE.Group(); parent.add(d);
    const body = mesh(dolphinBody, dolphinSkin, 0, 0, 0, d);
    mesh(dorsal, finSkin, 0, 0.15, 0, d).rotation.y = -Math.PI / 2;
    const tail = mesh(fluke, finSkin, 0, 0.03, 0.77, d);
    tail.rotation.x = Math.PI / 2;
    d.userData.flukes = tail;
    for (const side of [-1, 1]) {
      const fin = mesh(flipper, finSkin, side * 0.14, -0.10, -0.31, d);
      fin.rotation.set(Math.PI / 2, 0, side > 0 ? -0.38 : Math.PI + 0.38);
      mesh(eyeGeo, lam(0x1b2428), side * 0.146, 0.042, -0.65, d);
    }
    if (assignArt(body, 'Tursiope')) {
      body.material = dolphinSkin;
      for (const piece of d.children) if (piece !== body && piece !== tail) piece.visible = false;
    }
    if (assignArt(tail, 'CodaTursiope')) {
      tail.material = dolphinSkin;
      tail.position.set(0, 0.03, 0.77);
      tail.rotation.x = Math.PI / 2;
    }
    d.visible = false;
    return d;
  }

  // ---- Marechiaro più viva: buganvillee, gerani, pini marittimi, campanile, faraglioni, gatti del porto, vele, delfini ----
  {
    const bug = [lam(0xc8287a), lam(0xe0449a), lam(0xa8206a)], leafD = lam(0x3f6a34), pot = lam(0xb5603a), ger = [lam(0xd8303a), lam(0xf06a8a), lam(0xffffff)];
    const pineCrown = lam(0x355a2e), pineCrown2 = lam(0x2c4e28), bark = lam(0x6a4a34);
    const blobGeo = new THREE.IcosahedronGeometry(1, 1);
    const ball = (mat, x, y, z, r, parent = gM) => { const m = mesh(blobGeo, mat, x, y, z, parent); m.scale.setScalar(r); return m; };
    // buganvillee che ricadono dalle facciate
    let bi = 0;
    for (const hs of houses) { if (srnd(0, 1) > 0.32) continue; const side = srnd(0, 1) < 0.5 ? -1 : 1, fx = hs.x + side * (hs.w / 2 - 0.35), fz = hs.zz - hs.d / 2 - 0.25;
      for (let k = 0; k < 7; k++) ball(k < 2 ? leafD : bug[(bi + k) % 3], fx + srnd(-0.5, 0.5), hs.yy + hs.hh * srnd(0.35, 1.02), fz + srnd(-0.15, 0.1), srnd(0.28, 0.5)); bi++; }
    // vasi di gerani lungo il bordo della banchina e davanti al forno
    for (const [x, z] of [[-11.4, 18.9], [-10.6, 18.9], [-5.6, 18.95], [-4.8, 18.95], [2.5, 18.9], [3.3, 18.9], [10.6, 18.9], [11.4, 18.9], [-11.6, 12.4], [11.6, 12.4]]) {
      mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.4, 8), pot, x, 0.2, z, gM);
      for (let k = 0; k < 4; k++) ball(k ? ger[(Math.abs(x * 3) + k) % 3 | 0] : leafD, x + srnd(-0.12, 0.12), 0.48 + srnd(0, 0.12), z + srnd(-0.12, 0.12), k ? 0.09 : 0.2);
      if (Math.abs(z - 12.4) < 0.1) solidR(x, z, 0.3);
    }
    // I pini condividono la stessa mesh e passano al modello leggero oltre il versante vicino.
    const detailedPines = [];
    const pine = (x, y, z, s) => {
      const t = mesh(new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 5 * s, 6), bark, x, y + 2.5 * s, z, gM);
      const lean = srnd(-0.2, 0.2);
      t.rotation.z = lean;
      const top = y + 5 * s, crowns = [];
      for (let k = 0; k < 4; k++) {
        const c = ball(k % 2 ? pineCrown : pineCrown2, x + srnd(-1.3, 1.3) * s + Math.sin(lean) * -2.5 * s,
          top + srnd(-0.2, 0.5) * s, z + srnd(-1, 1) * s, 1.5 * s);
        c.scale.y = 0.55 * s;
        crowns.push(c);
      }
      if (!assignArt(t, 'PinoDistanza')) return;
      for (const crown of crowns) crown.visible = false;
      t.position.set(x, y, z);
      t.rotation.y = Math.sin(x * 1.31 + z) * 1.9;
      t.scale.setScalar(s);
      detailedPines.push(t);
    };
    animated.push((t, dt, ctx) => {
      if (!gM.visible || !ctx?.me) return;
      const p = ctx.me;
      for (const pine of detailedPines) {
        const near = Math.hypot(p.x - pine.position.x, p.z - pine.position.z) < 33;
        pine.geometry = artGeometry(near ? 'Pino' : 'PinoDistanza');
      }
    });
    for (let i = 0; i < 9; i++) { const zz = 21 + i * 4, yy = i * 2.2 + 1.1; for (const side of [-1, 1]) if (srnd(0, 1) < 0.75) { const px = side * srnd(42 - i * 2.1, 50 - i * 2.1), pz = zz + srnd(-1, 1); pine(px, coastHeight(px, pz) - 0.15, pz, srnd(0.8, 1.2)); } }
    pine(-24, 0, 26.5, 1.1); pine(30, 2.2, 25, 0.9);
    // il campanile della chiesa, a metà collina
    { const cx = -17, cz = 46.5, cy = coastHeight(cx, cz) - 0.35, ochre = lam(0xe8d2a4);
      box(7, 6, 5, white, cx + 4.5, cy + 3, cz + 0.5, gM); box(7.4, 0.4, 5.4, roof, cx + 4.5, cy + 6.1, cz + 0.5, gM);
      const naveRoof = mesh(new THREE.ConeGeometry(4.6, 2, 4).rotateY(Math.PI / 4),
        roof, cx + 4.5, cy + 7.3, cz + 0.5, gM);
      if (assignArt(naveRoof, 'TettoChiesa')) {
        naveRoof.position.set(cx + 4.5, cy + 6.3, cz + 0.5);
        naveRoof.scale.set(7.43, 2, 5.43);
      } else {
        naveRoof.scale.set(1.08, 1, 0.78);
      }
      const rose = mesh(new THREE.CircleGeometry(0.8, 16), lam(0x3a4658), cx + 4.5, cy + 4.3, cz - 2.02, gM);
      if (assignArt(rose, 'RosoneChiesa')) rose.position.set(cx + 4.5, cy + 4.3, cz - 2.02);
      else rose.rotation.y = Math.PI;
      if (artGeometry('PortoneChiesa')) {
        for (const [px, py, pz, yaw, scale] of [
          [cx + 4.5, cy + 1.37, cz - 2.01, 0, 1],
          [cx + 8.01, cy + 1.05, cz + 0.9, -Math.PI / 2, 0.76]
        ]) {
          const portal = mesh(artGeometry('PortoneChiesa'), null, 0, 0, 0, gM);
          assignArt(portal, 'PortoneChiesa');
          portal.name = 'Portone della chiesa';
          portal.position.set(px, py, pz);
          portal.rotation.y = yaw;
          portal.scale.setScalar(scale);
        }
      }
      box(2.6, 12, 2.6, ochre, cx, cy + 6, cz, gM);
      for (const [dx, dz, yaw] of [[0, -1.32, 0], [1.32, 0, -Math.PI / 2], [-1.32, 0, Math.PI / 2], [0, 1.32, Math.PI]]) {
        const window = box(0.9, 1.5, 0.06, lam(0x2a2620), cx + dx, cy + 10.4, cz + dz, gM);
        if (assignArt(window, 'FinestraCampanile')) window.position.set(cx + dx, cy + 10.4, cz + dz);
        window.rotation.y = yaw;
      }
      mesh(new THREE.ConeGeometry(0.4, 0.55, 10), lam(0x9a7a3a), cx, cy + 10.25, cz, gM);
      box(3, 0.3, 3, ochre, cx, cy + 12.1, cz, gM);
      const towerRoof = mesh(new THREE.ConeGeometry(1.9, 2.6, 4).rotateY(Math.PI / 4), roof, cx, cy + 13.5, cz, gM);
      if (assignArt(towerRoof, 'TettoCampanile')) {
        towerRoof.position.set(cx, cy + 12.2, cz);
        towerRoof.scale.set(3.06, 2.6, 3.06);
      }
      mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), lam(0x3a3a3a), cx, cy + 15.3, cz, gM);
      const clock = canvasTex(64, 64, g => { g.fillStyle = '#fbf6ea'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.strokeStyle = '#3a3026'; g.lineWidth = 3; g.stroke(); g.beginPath(); g.moveTo(32, 32); g.lineTo(32, 12); g.moveTo(32, 32); g.lineTo(46, 36); g.stroke(); });
      sign(1.1, 1.1, clock, cx, cy + 8.3, cz - 1.32, Math.PI, gM).rotation.y = 0; }
    // faraglioni al largo
    const rockM = lam(0x9a8c74), rockD = lam(0x7e715c);
    for (const [x, z, hgt, r] of [[-34, -34, 15, 4], [-27, -40, 10, 3], [-40, -44, 7, 2.6], [46, -58, 12, 3.6]]) {
      const g = new THREE.Group(); g.position.set(x, -1, z); gM.add(g);
      for (let k = 0; k < 4; k++) { const m = mesh(new THREE.DodecahedronGeometry(r * (1 - k * 0.18), 0), k % 2 ? rockD : rockM, srnd(-0.6, 0.6), hgt * (0.15 + k * 0.24), srnd(-0.6, 0.6), g); m.scale.y = 1.4; }
      ball(leafD, 0, hgt * 0.95 + r * 0.5, 0, r * 0.45, g).scale.y = r * 0.18;
      const offshoreRock = replaceArt(g, 'FaraglioneDistanza');
      if (offshoreRock) {
        offshoreRock.scale.set(r, hgt, r * .93);
        offshoreRock.rotation.y = x * .143;
      }
    }
    // lampioni sulla banchina
    for (const x of [-10.8, 10.8]) { mesh(new THREE.CylinderGeometry(0.06, 0.09, 3.2, 6), lam(0x2a2e34), x, 1.6, 12.6, gM); box(0.36, 0.42, 0.36, lam(0x2a2e34), x, 3.35, 12.6, gM); box(0.28, 0.3, 0.28, glow(0xfff0c0, { k: 1.4 }), x, 3.33, 12.6, gM); solidR(x, 12.6, 0.2); }
    // ombrelloni e tavolini davanti al forno
    for (const [x, z, c] of [[-11, 16.2, 0xe8e2d0], [-3.6, 17.4, 0x3f7a8a]]) {
      mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 5), lam(0x6a5a4a), x, 1.15, z, gM);
      mesh(new THREE.ConeGeometry(1.4, 0.5, 8, 1, true), new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, flatShading: true }), x, 2.35, z, gM);
      mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), lam(0xf4f0e6), x, 0.75, z, gM); mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 5), lam(0x3a3a3a), x, 0.37, z, gM);
      for (const a of [0.4, 2.6]) {
        const chair = new THREE.Group();
        const cx = x + Math.cos(a) * 0.79, cz = z + Math.sin(a) * 0.79;
        chair.position.set(cx, 0, cz);
        chair.rotation.y = Math.PI / 2 - a;
        gM.add(chair);
        const wood = lam(0x825a3d);
        box(0.39, 0.047, 0.38, wood, 0, 0.453, 0, chair);
        for (const side of [-1, 1]) {
          box(0.043, 0.45, 0.047, wood, side * 0.155, 0.225, -0.145, chair);
          box(0.043, 0.82, 0.047, wood, side * 0.155, 0.41, 0.145, chair);
          box(0.038, 0.035, 0.30, wood, side * 0.155, 0.24, 0, chair);
        }
        for (const y of [0.64, 0.755]) box(0.35, 0.064, 0.035, wood, 0, y, 0.145, chair);
        chair.name = 'Sedia di legno con quattro gambe';
        solidR(cx, cz, 0.17);
      }
      solidR(x, z, 1.05);
    }
    // gatti del porto che dormono al sole
    const cats = [];
    function catCoat(geometry, col) {
      if (col === 0xd8893a) return geometry;
      const coat = geometry.clone(), colors = coat.getAttribute('color');
      const base = new THREE.Color(col);
      for (let i = 0; i < colors.count; i++) {
        const r = colors.getX(i), g = colors.getY(i), b = colors.getZ(i);
        if (r > g * 1.65 && g < b * 1.38) continue;
        const shade = Math.min(1.13, 0.39 + 0.95 * (r * .30 + g * .58 + b * .12));
        colors.setXYZ(i, base.r * shade, base.g * shade, base.b * shade);
      }
      return coat;
    }
    const cat = (x, y, z, ry, col, col2, parent = gM) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; parent.add(g); const m = lam(col), m2 = lam(col2);
      const fur = new THREE.SphereGeometry(1, 16, 10);
      const b = mesh(fur, m, -0.035, 0.137, 0, g);
      b.scale.set(0.255, 0.133, 0.145);
      mesh(fur, m, 0.15, 0.165, 0, g).scale.set(0.12, 0.14, 0.11);
      mesh(fur, m, 0.27, 0.228, 0, g).scale.set(0.112, 0.10, 0.096);
      mesh(fur, m2, 0.347, 0.196, 0, g).scale.set(0.059, 0.037, 0.061);
      for (const side of [-1, 1]) {
        const e = mesh(new THREE.ConeGeometry(0.042, 0.096, 5), m2, 0.249, 0.315, side * 0.062, g);
        e.rotation.x = side * 0.26;
        mesh(fur, lam(0x302b22), 0.314, 0.244, side * 0.073, g).scale.set(0.015, 0.014, 0.009);
        mesh(fur, m, 0.229, 0.060, side * 0.066, g).scale.set(0.145, 0.04, 0.04);
      }
      const tailLine = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.2,0.13,0), new THREE.Vector3(-0.33,0.061,0.09),
        new THREE.Vector3(-0.34,0.048,0.24), new THREE.Vector3(-0.25,0.067,0.31)
      ]);
      mesh(new THREE.TubeGeometry(tailLine, 13, 0.028, 6, false), m2, 0, 0, 0, g);
      const modeled = assignArt(b, 'GattoPorto');
      if (modeled) {
        b.geometry = catCoat(b.geometry, col);
        for (const piece of g.children) if (piece !== b) piece.visible = false;
      }
      cats.push({ b, restY: modeled ? 1 : 0.13, s: srnd(0, 6) });
      return g;
    };
    cat(-4.1, 0, 13.15, 0.4, 0xd8893a, 0xb86a2a); cat(10.27,0.008,17.22,2.2,0x35353a,0x212125).name = 'Gatto nero sulla banchina'; cat(-9.25,0.008,13.50,-1,0xeeeae2,0x9a9590).name = 'Gatto bianco sulla banchina';
    solidR(-4.1, 13.15, 0.3); solidR(-9.25,13.50,0.26); solidR(10.27,17.22,0.25);
    animated.push(t => { if (!gM.visible) return; for (const c of cats) c.b.scale.y = c.restY * (1 + Math.sin(t * 1.4 + c.s) * 0.036); });
    // vele al largo
    const sails = [];
    for (let i = 0; i < 3; i++) { const g = new THREE.Group(); gM.add(g); box(1.2, 0.5, 4, 0xf4f0e6, 0, 0, 0, g);
      const sg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.3, -1.4, 0, 6, 0.6, 0, 0.3, 1.6], 3)); sg.computeVertexNormals();
      mesh(sg, new THREE.MeshLambertMaterial({ color: i === 1 ? 0xf2d27a : 0xffffff, side: THREE.DoubleSide }), 0, 0, 0, g); g.userData = { z: -60 - i * 22, v: 0.6 + i * 0.25, o: i * 70 }; sails.push(g); }
    animated.push(t => { if (!gM.visible) return; for (const g of sails) { const u = g.userData, x = -90 + ((t * u.v + u.o) % 200); g.position.set(x, -0.1, u.z); g.rotation.set(0, Math.PI / 2, Math.sin(t * 0.8 + u.o) * 0.04); } });
    // un branco di tursiopi che salta al largo, ogni tanto
    const pod = [];
    for (let i = 0; i < 3; i++) pod.push(dolphin(gM));
    animated.push(t => { if (!gM.visible) return; const P = 13, cyc = Math.floor(t / P), u = t / P - cyc, bx = 22 + (cyc % 4) * 9, bz = -26 - (cyc % 3) * 7;
      pod.forEach((d, i) => { const k = (u - i * 0.07) * 5; if (k < 0 || k > 1) { d.visible = false; return; } d.visible = true;
        d.position.set(bx + i * 1.6 + k * 6, -0.4 + Math.sin(k * Math.PI) * 1.6, bz + i * 0.9); d.rotation.order = 'YXZ'; d.rotation.set(Math.cos(k * Math.PI) * 0.9, -Math.PI / 2, 0); }); });
  }
  // Faro sulla cresta di un promontorio, collegato alla costa a ponente.
  const lighthouse = new THREE.Group(); lighthouse.position.set(-49,0,0);
  lighthouse.name = 'Faro sul promontorio'; gM.add(lighthouse);
  const cliffRock = coastalStone(3, 2.4);
  const rockMats = [0xe8e5e0, 0xf0e3ce, 0xd7d5d4].map(coastalStoneMaterial);
  for (const [i,[x,y,z,sx,sy,sz]] of [[0,5,0,12,8.2,11],[7,2.3,8,12,6,9],[1,1.9,-7,11,5.1,7],[-7,3,1,7.8,7.9,8],[6,4.7,1,8,7.9,7],[0,9.3,2,6,4.1,6],[-1,11,1,3.8,2.45,3.9],[-6,0.2,-7,5.5,3.6,4.9],[8,1,13,9,4.6,6]].entries()){
    const outcrop=mesh(cliffRock,rockMats[i%3],x,y,z,lighthouse);
    outcrop.scale.set(sx,sy,sz); outcrop.rotation.set(Math.sin(i)*.19,i*.7,Math.cos(i)*.18);
    shorelineRocks.push(outcrop);
  }
  const crest=13.12;
  mesh(new THREE.CylinderGeometry(2.05,2.35,.49,20),lam(0x9d8b73),0,crest-.17,1,lighthouse);
  const towerBands=[0xf1ead9,0xa4493f,0xf2eee3,0xa4493f,0xf4eee2];
  for(let i=0;i<towerBands.length;i++){
    const r=1.48-i*.086;
    mesh(new THREE.CylinderGeometry(r-.086,r,1.82,24),lam(towerBands[i]),0,crest+.91+i*1.82,1,lighthouse);
  }
  mesh(new THREE.CylinderGeometry(1.47,1.21,.30,24),lam(0x4c5049),0,crest+9.18,1,lighthouse);
  mesh(new THREE.CylinderGeometry(.76,.76,1.23,16),glow(0xffe6ad,{k:1.55}),0,crest+9.94,1,lighthouse);
  for(let i=0;i<10;i++){
    const a=i/10*Math.PI*2;
    box(.043,1.26,.043,lam(0x343b37),Math.cos(a)*.78,crest+9.94,1+Math.sin(a)*.78,lighthouse);
  }
  mesh(new THREE.ConeGeometry(1.01,.87,20),lam(0x404843),0,crest+10.98,1,lighthouse);

  // Gabbiano 3D con ali articolate e remiganti scure.
  const birdBody=new THREE.SphereGeometry(1,14,9);
  const feathers=lam(0xf0f0e8), bill=lam(0xd4a23a), pupil=lam(0x262525);
  const wingPositions=[0,0,-.12, .29,.045,-.15, .55,.02,-.08, .74,-.01,.04,
    .57,-.014,.09, .43,-.028,.19, .23,-.032,.22, 0,0,.15, .28,.072,.02];
  const wingIndices=[0,1,8,1,2,8,2,5,8,5,6,8,6,7,8,7,0,8,2,3,4,2,4,5];
  const wingGeo=new THREE.BufferGeometry().setIndex(wingIndices);
  wingGeo.setAttribute('position',new THREE.Float32BufferAttribute(wingPositions,3));
  wingGeo.computeVertexNormals();
  wingGeo.addGroup(0,18,0); wingGeo.addGroup(18,6,1);
  const wingMats=[lam(0xadb5bc,{side:THREE.DoubleSide}),lam(0x333b43,{side:THREE.DoubleSide})];
  function createGull(parent, detailed = false){
    const bird=new THREE.Group(); parent.add(bird);
    bird.name='Gabbiano dalle remiganti scure';
    mesh(birdBody,feathers,0,0,0,bird).scale.set(.085,.085,.25);
    mesh(birdBody,feathers,0,.059,-.186,bird).scale.set(.067,.067,.088);
    const beak=mesh(new THREE.ConeGeometry(.035,.13,8),bill,0,.04,-.284,bird); beak.rotation.x=-Math.PI/2;
    mesh(birdBody,feathers,0,-.014,.218,bird).scale.set(.095,.023,.14);
    bird.userData.wings=[-1,1].map(side=>{
      mesh(birdBody,pupil,side*.057,.078,-.213,bird).scale.set(.011,.013,.012);
      const pivot=new THREE.Group(); pivot.position.x=side*.054; bird.add(pivot);
      mesh(wingGeo,wingMats,0,0,0,pivot).scale.x=side;
      return pivot;
    });
    if (detailed && artGeometry('GabbianoDistanza')) {
      const body = replaceArt(bird, 'GabbianoDistanza');
      const wings = bird.userData.wings.map((pivot, i) => {
        const wing = replaceArt(pivot, 'AlaDistanza');
        wing.scale.x = i ? 1 : -1;
        return wing;
      });
      bird.userData.art = { body, wings };
    }
    bird.traverse(o=>{o.userData.noShadow=true;});
    return bird;
  }
  function flapGull(bird,phase,effort){
    bird.userData.wings.forEach((wing,i)=>{wing.rotation.z=(i?1:-1)*(.13+Math.sin(phase)*effort);});
  }
  function harbor(p,yaw) {
    const rightX=Math.cos(yaw),rightZ=-Math.sin(yaw);
    const smooth=THREE.MathUtils.smoothstep;
    const inside=p.x>-12 && p.x< -5 && p.z>19.65 && p.z<24.65;
    const open=inside ? .19 : 1;
    const mix={sea:open*(1-.96*smooth(p.z,8,43)),seaPan:-rightZ*.62,
      gull:0,gullPan:0,boat:0,boatPan:0,cafe:0,cafePan:0,oven:0,ovenPan:0,church:0,churchPan:0};
    function hear(key,x,z,range,power=1,height=0){
      const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz,height);
      const volume=power*(1-smooth(d,1.5,range));
      if(volume<=mix[key])return;
      mix[key]=volume;
      mix[key+'Pan']=.8*(dx*rightX+dz*rightZ)/Math.max(1.5,d);
    }
    for(const {b} of gulls)hear('gull',b.position.x,b.position.z,35,open,b.position.y-1.5);
    hear('boat',2.4,4.6,14,open);
    hear('cafe',-11,16.2,11,inside ? .48 : 1);
    hear('cafe',-3.6,17.4,11,inside ? .48 : 1);
    hear('oven',-10.5,23.78,8,inside?1:.25);
    hear('church',-17,46.5,45,open,9);
    return mix;
  }
  const gulls=[];

  for(let i=0;i<7;i++) gulls.push({b:createGull(gM,true),r:8+i*1.8,s:i*2.399,y:i<2 ? 3.2+i*.85 : 6.5+i*1.1,v:.18+i%3*.045,cx:i%2?7:-13,cz:-6-i%4*3});
  animated.push((t, dt, ctx) => {
    if (!gM.visible) return;
    for (const o of gulls) {
      const a = t * o.v + o.s;
      const glide = THREE.MathUtils.smoothstep(Math.sin(t * .81 + o.s), -.12, .68);
      o.b.position.set(o.cx + Math.cos(a) * o.r, o.y + Math.sin(t * .72 + o.s) * .28,
        o.cz + Math.sin(a) * o.r);
      o.b.rotation.set(Math.cos(t * .72 + o.s) * .047, Math.atan2(Math.sin(a), -Math.cos(a)),
        -.11 - .12 * glide, 'YXZ');
      flapGull(o.b, t * 11 + o.s, (1 - glide) * .56);
      const art = o.b.userData.art;
      if (art && ctx?.me) {
        const p = ctx.me;
        const near = Math.hypot(p.x - o.b.position.x, o.b.position.y, p.z - o.b.position.z) < 12;
        art.body.geometry = artGeometry(near ? 'Gabbiano' : 'GabbianoDistanza');
        for (const wing of art.wings) wing.geometry = artGeometry(near ? 'Ala' : 'AlaDistanza');
      }
    }
  });
  // il molo di legno, con i pali
  const planks = canvasTex(256, 512, (g, w, hh) => {
    const tones = ['#a88462', '#967352', '#b08c6b', '#a17a55', '#937051'];
    for (let y = 0; y < hh; y += 16) {
      const row = y / 16;
      g.fillStyle = tones[(row * 7) % tones.length]; g.fillRect(0, y, w, 16);
      g.fillStyle = '#533c2a'; g.fillRect(0, y + 15, w, 1);
      g.fillStyle = 'rgba(255,230,184,.23)'; g.fillRect(0, y + 1, w, 1);
      for (let i = 0; i < 7; i++) {
        const x = (row * 43 + i * 59) % w, yy = y + 3 + (row * 3 + i * 5) % 10;
        g.strokeStyle = i % 2 ? 'rgba(83,60,42,.20)' : 'rgba(255,228,190,.18)';
        g.beginPath(); g.moveTo(x, yy); g.quadraticCurveTo(x + 33, yy + (i % 3) - 1, x + 70, yy); g.stroke();
      }
      g.fillStyle = '#594c40';
      for (const x of [9, w - 9]) { g.beginPath(); g.arc(x, y + 7, 1.4, 0, Math.PI * 2); g.fill(); }
    }
  });
  mesh(new THREE.BoxGeometry(3.2, 0.25, 12.8), new THREE.MeshStandardMaterial({ map: planks, bumpMap: planks, bumpScale: 0.032, roughness: 0.83 }), 0, -0.12, 6.3, gM);
  for (let z = 0.2; z < 12.5; z += 2.05) for (const x of [-1.5, 1.5]) mesh(new THREE.CylinderGeometry(0.13, 0.13, 2.2, 6), lam(0x5a4128), x, 0.0, z, gM);
  // il palo in fondo al molo: il traguardo delle gare di Sophia
  const palo = mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.6, 7), lam(0x6a4a2c), 1.35, 0.55, 0.35, gM); solidR(1.35, 0.35, 0.2);
  // Reti piegate sulla banchina e barche con fasciame, bordo e panche.
  for (const [x, z] of [[-8, 13], [9.5, 13.2]]) {
    const n = mesh(new THREE.IcosahedronGeometry(0.8, 1), lam(0x7a8a6a), x, 0.2, z, gM);
    n.scale.set(1.4, 0.35, 1); solidR(x, z, 1);
  }
  const boats = [];
  const hullOutline = [
    [0, -2.55], [0.45, -1.88], [0.69, -1.12], [0.76, 0.28], [0.65, 1.42], [0.40, 1.79],
    [-0.40, 1.79], [-0.65, 1.42], [-0.76, 0.28], [-0.69, -1.12], [-0.45, -1.88],
  ];
  const hullPositions = [];
  const hullBands = [[0.59, -0.07], [0.94, 0.30], [1, 0.45], [0.90, 0.45], [0.53, 0.12]];
  for (let band = 0; band < hullBands.length - 1; band++) {
    for (let i = 0; i < hullOutline.length; i++) {
      const j = (i + 1) % hullOutline.length;
      for (const [k, edge] of [[i, band], [j, band], [j, band + 1], [i, band], [j, band + 1], [i, band + 1]]) {
        const [x, z] = hullOutline[k], [width, y] = hullBands[edge];
        hullPositions.push(x * width, y + Math.max(0, -z - 1.65) * 0.17, z);
      }
    }
  }
  const hullGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3));
  hullGeo.computeVertexNormals();
  for (let i = 0; i < hullBands.length - 1; i++) hullGeo.addGroup(i * hullOutline.length * 6, hullOutline.length * 6, i);
  const hullFloor = new THREE.ShapeGeometry(new THREE.Shape(hullOutline.map(([x, z]) => new THREE.Vector2(x * 0.56, -z)))).rotateX(-Math.PI / 2);
  const boatPaint = new Map();
  function paintBoat(geometry, col) {
    if (!boatPaint.has(col)) {
      const painted = geometry.clone();
      const colors = painted.getAttribute('color');
      const tint = new THREE.Color(col);
      for (let i = 0; i < colors.count; i++) {
        const red = colors.getX(i), green = colors.getY(i), blue = colors.getZ(i);
        if (green <= red || green < blue * 0.9) continue;
        const shade = Math.min(1.35, 0.46 + green * 2.4);
        colors.setXYZ(i, tint.r * shade, tint.g * shade, tint.b * shade);
      }
      boatPaint.set(col, painted);
    }
    return boatPaint.get(col);
  }
  function boat(x, z, col, ry, parent, lampara) {
    const g = new THREE.Group(); g.position.set(x, -0.3, z); g.rotation.y = ry; parent.add(g);
    const painted = lam(col, { side: THREE.DoubleSide }), wood = lam(0x997552, { side: THREE.DoubleSide });
    mesh(hullGeo, [painted, painted, wood, lam(0xceb492, { side: THREE.DoubleSide })], 0, 0, 0, g);
    mesh(hullFloor, wood, 0, 0.13, 0, g);
    for (const [zSeat, width] of [[-1.10, 1.17], [-0.16, 1.35], [0.76, 1.25]]) box(width, 0.08, 0.27, 0x7c583b, 0, 0.36, zSeat, g);
    if (lampara) {
      box(0.045, 0.7, 0.045, 0x3a2a20, 0, 0.77, -1.7, g);
      box(0.34, 0.045, 0.045, 0x3a2a20, 0, 1.11, -1.7, g);
      mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.20, 8), lam(0x62726a), 0.15, 0.98, -1.7, g);
      mesh(new THREE.ConeGeometry(0.14, 0.11, 8), lam(0x4b4032), 0.15, 1.1, -1.7, g);
      mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.045, 8), lam(0x4b4032), 0.15, 0.87, -1.7, g);
      for (const side of [-1, 1]) {
        const oar = new THREE.Group(); oar.position.set(side * 0.47, 0.46, 0.1); oar.rotation.y = side * 0.10; g.add(oar);
        mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.45, 6), wood, 0, 0, 0, oar).rotation.x = Math.PI / 2;
        box(0.17, 0.035, 0.43, 0xac835c, 0, 0, 0.86, oar);
      }
    }
    const sculptedHull = replaceArt(g, lampara ? 'Barca' : 'BarcaPorto');
    if (sculptedHull) {
      if (!lampara) sculptedHull.geometry = paintBoat(sculptedHull.geometry, col);
      for (const child of g.children) {
        if (child.isGroup) child.visible = false;
      }
    }
    const b = { g, s: rnd(0, 6), y: -0.3 }; boats.push(b); return b;
  }
  const marcoBoat = boat(2.75, 3.2, 0xe8e4da, 0, gM, true);
  boat(-3.2, 7, 0x2f6aa8, 0.1, gM); boat(-5.5, 1.5, 0xb8442e, 0.5, gM); boat(8, -6, 0x3d8a6a, -0.3, gM); boat(-14, -4, 0xd9b04a, 0.8, gM);
  animated.push(t => { for (const b of boats) { if (b.riding) continue; b.g.position.y = b.y + Math.sin(t * 1.2 + b.s) * 0.07; b.g.rotation.z = Math.sin(t * 0.9 + b.s) * 0.04; } });
  // Sagome dei pescherecci, con lo stesso scafo delle barche del porto.
  for (const [x, z, yaw] of [[-49,-109,0.65],[-9,-122,0.95],[35,-101,1.3],[72,-129,0.84]]) {
    const distant = boat(x, z, 0x4b6668, yaw, gM);
    distant.g.scale.setScalar(1.35);portBoats.push(distant);
  }
  // delfini (si vedono durante la traversata)
  const evening=sera({gM,sun,sea,sky:portSky,banks:portBanks,windows:portWindows,boats:portBoats,
    villageLine,villageLanes,haloTex,animated,day:luminosDay});
  const dolphins = [];
  for (let i = 0; i < 4; i++) dolphins.push(dolphin(gM));

  // Tonino, che rammenda le reti seduto su una cassa
  box(0.7, 0.45, 0.6, 0x7a5a3a, -2.9, 0.22, 13.4, gM); solid(-2.9, 13.4, 1.6, 1.4);
  const toninoYaw = -2.52;
  const tonino = npc('tonino', -2.9, 13.4, toninoYaw, { parent: gM, seated: 'repair', lines: ['«Buona marea.»', '♪ … ♪'] });
  const fishingNet = new THREE.Group();
  fishingNet.name = 'Rete di Tonino'; fishingNet.position.set(-2.9, 0, 13.4); fishingNet.rotation.y = toninoYaw;
  gM.add(fishingNet);
  // Maglia in corda, da sopra le ginocchia fino alla banchina, con bordo e galleggianti.
  const columns = 12, rows = 9, cords = [];
  const knots = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (_, col) => {
    const depth = row / rows;
    const across = (col / columns - 0.5) * (1.35 + depth * 0.58);
    const rest = new THREE.Vector3(across,
      0.045 + Math.pow(1 - depth, 1.42) * (0.73 - 0.34 * Math.abs(across)) + Math.sin(col * 0.9 + row) * 0.012,
      -0.29 - depth * 1.41);
    const motion = 1 - THREE.MathUtils.smoothstep(depth, 0, 0.49);
    const right = THREE.MathUtils.smoothstep(col, 4, 8);
    return { rest, point: rest.clone(), left: motion * (1 - right), right: motion * right,
      sag: motion * Math.min(0.06, Math.min(Math.abs(col - 4), Math.abs(col - 8)) * 0.022) };
  }));
  function cord(a, b, radius) {
    cords.push({ a, b, radius });
  }
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
    if (i < columns) cord(knots[j][i], knots[Math.min(j + 1, rows)][i + 1], j === rows ? 0.018 : 0.009);
    if (j < rows) cord(knots[j][i], knots[j + 1][Math.max(i - 1, 0)], i === 0 || i === columns ? 0.016 : 0.009);
    if (j === 0 && i < columns) cord(knots[0][i], knots[0][i + 1], 0.016);
  }
  const ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), lam(0xffffff), cords.length);
  ropes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ropeDummy = new THREE.Object3D(), ropeDirection = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const ropeColors = [0x1b524e, 0x316f62, 0x4a8874, 0xe7bd7b].map(c => new THREE.Color(c));
  function placeCord({ a, b, radius }, i) {
    ropeDirection.subVectors(b.point, a.point);
    ropeDummy.position.copy(a.point).lerp(b.point, 0.5);
    ropeDummy.scale.set(radius, ropeDirection.length(), radius);
    ropeDummy.quaternion.setFromUnitVectors(up, ropeDirection.normalize());
    ropeDummy.updateMatrix();
    ropes.setMatrixAt(i, ropeDummy.matrix);
  }
  const movingCords = [];
  cords.forEach((segment, i) => {
    placeCord(segment, i);
    ropes.setColorAt(i, ropeColors[segment.radius > 0.012 ? 3 : i % 3]);
    if (segment.a.left + segment.a.right + segment.b.left + segment.b.right > 0) movingCords.push([segment, i]);
  });
  ropes.computeBoundingSphere();
  ropes.boundingSphere.radius += 0.4;
  fishingNet.add(ropes);

  const pullLeft = new THREE.Vector3(), pullRight = new THREE.Vector3();
  let nextNetFrame = 0;
  animated.push((t, dt, context) => {
    const here = context?.me;
    if (!gM.visible || !here || Math.hypot(here.x + 2.9, here.z - 13.4) > 18 || t < nextNetFrame) return;
    nextNetFrame = t + 0.030;
    pullLeft.set(-0.010, -0.238, -0.018);
    pullRight.set(0.010, -0.238, -0.018);
    tonino.arms[0].lower.localToWorld(pullLeft);
    tonino.arms[1].lower.localToWorld(pullRight);
    fishingNet.worldToLocal(pullLeft).sub(knots[0][4].rest);
    fishingNet.worldToLocal(pullRight).sub(knots[0][8].rest);
    for (const row of knots) for (const { rest, point, left, right, sag } of row) {
      if (!left && !right) continue;
      point.copy(rest).addScaledVector(pullLeft, left).addScaledVector(pullRight, right);
      point.y -= sag;
    }
    for (const [segment, i] of movingCords) placeCord(segment, i);
    ropes.instanceMatrix.needsUpdate = true;
  });
  const buoyGeo = new THREE.CapsuleGeometry(0.048, 0.074, 4, 8);
  for (let i = 0; i <= columns; i += 2) {
    const p = knots[rows][i].rest;
    const buoy = mesh(buoyGeo, lam(i % 4 ? 0xad5a35 : 0xd4a45f), p.x, p.y + 0.045, p.z, fishingNet);
    buoy.rotation.z = Math.PI / 2;
  }
  add({ id: 'tonino', name: 'Il vecchio Tonino', pos: [-2.9, 0.9, 13.4], radius: 2.3, markerY: 2.3, desc: 'Rammenda le reti al sole.',
    open: () => { hooks.parlaTonino?.(); return [h('h2', {}, 'Il vecchio Tonino'),
      h('p', {}, 'Rammenda le reti al sole e canticchia un motivo senza parole, sempre lo stesso, che nessuno gli ha mai sentito finire.'),
      h('p', { class: 'quote' }, '«Buona marea», dice senza alzare la testa.'),
      h('p', {}, 'È il saluto dei vecchi di Marechiaro, quello che si dice a chiunque prenda il mare. Nessuno sa più da dove venga.'),
      h('p', { class: 'quote' }, '«E girate al largo dalla Secca.»'),
      h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.rotta() }, 'Traccia la rotta'))]; } });
  {
    // Il forno è un vano costruito attorno a due aperture reali.
    const bakery = new THREE.Group();
    bakery.name = 'Interno esplorabile del forno di Donna Rosa';
    gM.add(bakery);
    const bx = -8.5, front = 19.65, back = 24.65;
    if (artGeometry('Forno')) {
      const frontage = mesh(artGeometry('Forno'), null, 0, 0, 0, bakery);
      assignArt(frontage, 'Forno');
      frontage.position.set(bx, 0, front - .013);
      frontage.name = 'Finiture in pietra e intonaco del forno';
    }
    const wood = lam(0x5d3925), oak = lam(0xa7794b), red = lam(0x784038);
    const glass = new THREE.MeshPhongMaterial({
      color: 0xc3e2e4, transparent: true, opacity: 0.13, depthWrite: false, shininess: 160, side: THREE.DoubleSide
    });
    const doorLeft = bx - 0.83, doorRight = bx + 0.83;
    const displayLeft = bx + 1.31, displayRight = bx + 3.04;
    const lo = bx - 3.5, hi = bx + 3.5, height = 3.68;
    function wallPiece(x0,x1,y0,y1,z,depth = 0.28) {
      const wall = box(x1-x0,y1-y0,depth,white,(x0+x1)/2,(y0+y1)/2,z,bakery);
      villageCameraBlockers.push(wall);
      return wall;
    }
    for (const [left,right] of [[lo,doorLeft],[doorRight,displayLeft],[displayRight,hi]]) {
      wallPiece(left,right,0,height,front);
      solid((left+right)/2,front,right-left,0.28);
    }
    wallPiece(doorLeft,doorRight,2.38,height,front);
    wallPiece(displayLeft,displayRight,0,0.77,front);
    wallPiece(displayLeft,displayRight,2.24,height,front);
    solid((displayLeft+displayRight)/2,front,displayRight-displayLeft,0.28);
    for (const x of [lo+0.14,hi-0.14]) {
      const side = box(0.28,height,back-front,white,x,height/2,(front+back)/2,bakery);
      villageCameraBlockers.push(side);
      solid(x,(front+back)/2,0.28,back-front);
    }
    wallPiece(lo,hi,0,height,back);
    solid(bx,back,hi-lo,0.28);
    villageCameraBlockers.push(box(7.06,0.22,back-front+0.39,roof,bx,height+0.11,(front+back)/2,bakery));
    const bakeryTiles = artGeometry('CoppiBorgo');
    if (bakeryTiles) {
      const tileSpan = (back - front + 0.39) / 2;
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        const tiles = mesh(bakeryTiles, null, 0, 0, 0, bakery);
        assignArt(tiles, 'CoppiBorgo');
        tiles.name = 'Coppi del forno';
        tiles.position.set(bx + x * 1.765, height + 0.21, (front + back + z * tileSpan) / 2);
        tiles.scale.set(3.53, 1, tileSpan);
      }
    }
    box(7.05,0.18,back-front+0.25,retainingStone,bx,-0.09,(front+back)/2,bakery);
    streetSlab('Pavimento del forno',lo,hi,front-0.23,back,0.012,0.012);
    areas.push({id:'soglia-forno',x0:doorLeft-0.07,x1:doorRight+0.07,z0:18.55,z1:20.55},
      {id:'interno-forno',x0:lo,x1:hi,z0:19.58,z1:back});
    for (const x of [doorLeft,doorRight]) box(0.075,2.38,0.34,wood,x,1.19,front,bakery);
    box(1.76,0.095,0.34,wood,bx,2.37,front,bakery);
    const door = new THREE.Group();
    door.name = 'Porta di legno aperta';
    door.position.set(doorLeft+0.035,0,front-0.05);
    door.rotation.y = -Math.PI * 0.52;
    bakery.add(door);
    for (const x of [0.055,1.48]) box(0.11,2.28,0.07,red,x,1.15,0,door);
    for (const y of [0.08,1.04,2.22]) box(1.53,0.12,0.075,red,0.768,y,0,door);
    box(1.34,0.83,0.055,red,0.76,0.55,0,door);
    box(1.34,1.08,0.018,glass,0.76,1.62,0,door);
    mesh(new THREE.SphereGeometry(0.048,10,8),lam(0xc29b50),1.37,1.02,-0.06,door);
    solid(doorLeft+0.07,front+0.69,0.12,1.37);

    const wx = (displayLeft+displayRight)/2, ww = displayRight-displayLeft;
    for (const x of [displayLeft,wx,displayRight]) box(0.062,1.49,0.12,wood,x,1.505,front-0.075,bakery);
    for (const y of [0.77,2.24]) box(ww+0.13,0.082,0.23,wood,wx,y,front-0.075,bakery);
    const pane = box(ww-0.07,1.39,0.024,glass,wx,1.50,front-0.048,bakery);
    pane.name = 'Vetro trasparente della vetrina';

    const flourSign = canvasTex(768,320,(g,w,h) => {
      g.clearRect(0,0,w,h);
      g.fillStyle='#28443d'; g.strokeStyle='#edc580'; g.lineWidth=8;
      g.beginPath(); g.roundRect(11,14,w-22,h-28,66); g.fill(); g.stroke();
      g.lineWidth=2; g.beginPath(); g.roundRect(27,30,w-54,h-60,48); g.stroke();
      for (const side of [-1,1]) {
        const x = w/2 + side*275;
        g.strokeStyle='#d9ad64'; g.lineWidth=4;
        g.beginPath(); g.moveTo(x,231); g.lineTo(x-side*14,94); g.stroke();
        for (let i=0;i<5;i++) {
          const y=114+i*19;
          for (const wing of [-1,1]) {
            g.fillStyle='#e3ba71'; g.beginPath();
            g.ellipse(x-side*(14-i*2.7)+wing*10,y,6,14,wing*0.68,0,Math.PI*2); g.fill();
          }
        }
      }
      g.fillStyle='#efcf8b'; g.textAlign='center'; g.font='600 35px Georgia'; g.fillText('F O R N O',w/2,112);
      g.fillStyle='#fff0ce'; g.font='italic 73px Georgia'; g.fillText('Donna Rosa',w/2,199);
      g.fillStyle='#f0ce84'; g.font='24px Georgia'; g.fillText('PANE COTTO A LEGNA',w/2,255);
    });
    box(3.35,1.05,0.09,wood,bx,2.96,front-0.205,bakery);
    sign(3.31,1.05,flourSign,bx,2.96,front-0.254,Math.PI,bakery);

    const loafGeo = new THREE.SphereGeometry(1,14,9);
    const crusts = [lam(0xc18a42),lam(0xa96631),lam(0xdca25a)];
    function bread(x,y,z,i,long = false) {
      const loaf = mesh(loafGeo,crusts[i%3],x,y,z,bakery);
      loaf.scale.set(long ? 0.24 : 0.16,0.093,long ? 0.078 : 0.13);
      loaf.rotation.y = Math.sin(i*3)*0.27;
      for (const offset of [-0.07,0.04]) {
        const scoring = box(0.043,0.009,0.02,0xf2c989,x+offset,y+0.078,z,bakery);
        scoring.rotation.y = -0.55;
      }
    }
    // Banco e ceste espositive, con una corsia aperta per il pubblico.
    const counterX = bx+1.55, counterZ = 22.26;
    box(2.94,0.93,0.68,wood,counterX,0.465,counterZ,bakery);
    box(3.07,0.092,0.81,oak,counterX,0.974,counterZ,bakery);
    solid(counterX,counterZ,2.94,0.72);
    for (let i=0;i<6;i++) bread(counterX-1.24+i*0.5,1.08,counterZ,i,true);
    box(1.73,0.078,0.61,oak,wx,0.82,front+0.39,bakery);
    for (const x of [displayLeft+0.14,displayRight-0.14]) box(0.065,0.86,0.06,wood,x,0.42,front+0.52,bakery);
    solid(wx,front+0.4,1.64,0.57);
    for (let i=0;i<4;i++) bread(displayLeft+0.25+i*0.40,0.95,front+0.37,i);
    for (const y of [0.68,1.13,1.58,2.03]) {
      box(2.95,0.08,0.45,oak,counterX,y,back-0.45,bakery);
      for (let i=0;i<7;i++) bread(counterX-1.25+i*0.4,y+0.133,back-0.44,i+y*100|0);
    }
    for (const x of [counterX-1.43,counterX+1.43]) box(0.078,2.3,0.51,wood,x,1.15,back-0.45,bakery);
    solid(counterX,back-0.46,2.96,0.49);

    // Forno a legna in fondo, a sinistra della scaffalatura.
    const ovenX = bx-2.0, ovenZ = back-0.45;
    box(1.68,0.74,0.88,retainingStone,ovenX,0.37,ovenZ,bakery);
    const ovenFront=ovenZ-0.42;
    for(const side of [-1,1]) box(.39,.90,.93,retainingStone,ovenX+side*.64,1.19,ovenZ,bakery);
    box(1.69,.36,.95,retainingStone,ovenX,1.7,ovenZ,bakery);
    box(1.55,.59,.10,lam(0x261b17),ovenX,1.11,ovenZ+.38,bakery);
    box(1.56,.092,.89,lam(0x67453a),ovenX,.958,ovenZ,bakery);
    for(let i=0;i<13;i++){
      const a=i/12*Math.PI;
      const brick=box(.23,.144,.23,lam([0xb17053,0x985e47,0x9f654d][i%3]),
        ovenX+Math.cos(a)*.56,1.012+Math.sin(a)*.49,ovenFront,bakery);
      brick.rotation.z=a;
    }
    const logGeo = new THREE.CylinderGeometry(.065,.074,.53,10);
    for(let i=0;i<4;i++){
      const log=mesh(logGeo,lam(0x3e291f),ovenX+(i-1.5)*.16,1.038+i%2*.043,ovenZ-.09,bakery);
      log.rotation.set(Math.PI/2,0,(i-1.5)*.31);
    }
    const ember = glow(0xb64323,{k:1.75});
    for(let i=0;i<9;i++) mesh(new THREE.IcosahedronGeometry(.042,0),ember,
      ovenX+(i-4)*.078,1.018,ovenZ-.23+Math.sin(i*3)*.10,bakery);
    const fire = [];
    for(let i=0;i<7;i++){
      const flame=mesh(new THREE.SphereGeometry(1,9,7),glow(i%2?0xff8222:0xffba57,{k:2.1,transparent:true,opacity:.83,depthWrite:false}),
        ovenX+(i-3)*.102,1.17,ovenZ-.11+Math.sin(i*2)*.14,bakery);
      flame.scale.set(.058,.18,.039); fire.push(flame);
    }
    const fireLight = new THREE.PointLight(0xff8238,2.1,3.8,2);
    fireLight.position.set(ovenX,1.22,ovenFront-.15); bakery.add(fireLight);
    const chimneyY=4.74;
    const chimney=box(.65,1.27,.64,retainingStone,ovenX,4.14,ovenZ-.12,bakery);
    chimney.name='Camino in muratura del forno';
    box(.77,.125,.76,retainingStone,ovenX,chimneyY,ovenZ-.12,bakery);
    box(.46,.018,.45,lam(0x312c29),ovenX,chimneyY+.065,ovenZ-.12,bakery);
    const smoke = Array.from({length:10},()=> {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({map:haloTex,color:0xb7b5af,transparent:true,depthWrite:false,opacity:0}));
      puff.name='Fumo del camino'; bakery.add(puff); return puff;
    });
    animated.push((t,dt,ctx)=>{
      if(!gM.visible) return;
      fire.forEach((f,i)=>{
        const lift=.12+.062*Math.sin(t*7.7+i*2.7)+.035*Math.sin(t*13+i);
        f.position.y=1.09+lift;
        f.rotation.z=Math.sin(t*6.4+i)*.3;
        f.scale.y=.075+lift;
      });
      fireLight.visible=ctx?.me ? Math.hypot(ctx.me.x-ovenX,ctx.me.z-ovenZ)<10 : false;
      fireLight.intensity=2.1+.44*Math.sin(t*11)+.24*Math.cos(t*17);
      smoke.forEach((p,i)=>{
        const k=(t*.28+i/smoke.length)%1;
        p.position.set(ovenX+k*k*2.22,chimneyY+.11+k*3.1,ovenZ-.12+k*.54+Math.sin(k*9)*.14);
        p.scale.setScalar(.29+k*1.28);
        p.material.opacity=Math.sin(k*Math.PI)**.62*.33;
      });
    });
    solid(ovenX,ovenZ,1.68,0.9);
    for (const x of [bx-1.47,bx+1.45]) {
      mesh(new THREE.CylinderGeometry(0.011,0.011,0.45,5),wood,x,3.44,21.94,bakery);
      mesh(new THREE.ConeGeometry(0.20,0.2,12),red,x,3.15,21.94,bakery);
      mesh(new THREE.SphereGeometry(0.076,10,7),glow(0xffcd86,{k:1.3}),x,3.06,21.94,bakery);
    }
    const warmth = new THREE.PointLight(0xffc991,5,7,1.7);
    warmth.position.set(bx,2.76,22); bakery.add(warmth);
    add({ id:'forno',name:'Il forno di Donna Rosa',pos:[bx,1.16,18.64],radius:1.85,markerY:2.55,desc:'Entra dalla porta aperta.',
      open:()=>[h('h2',{},'Il forno di Donna Rosa'),h('p',{},'Vieni avanti. Dalla vetrina si vedono il pane sul banco e le pagnotte sulle mensole. La porta è aperta.')] });
    add({ id:'pane-donna-rosa',name:'Il banco del pane',pos:[counterX,0.99,counterZ-0.45],radius:1.30,markerY:1.44,
      open:()=>[h('h2',{},'Il banco del pane'),h('p',{},'Sul banco ci sono filoni e pagnotte dalla crosta dorata. In fondo arde ancora il forno a legna.')] });
  }
  const villageSign = plaque('MARECHIARO', ['Forno di Donna Rosa →', '↑ Casa di Marco'], 640, 380, '#f4dfae', '#403027');
  box(0.09, 1.7, 0.09, 0x6c4a32, 2.14, 0.85, 17.64, gM);
  sign(1.54, 0.9, villageSign, 2.14, 1.48, 17.52, Math.PI, gM);
  solidR(2.14, 17.64, 0.1);
  const pierSign = plaque('MOLO', ['Barche e partenza per mare'], 384, 160, '#f4dfae', '#403027');
  box(0.085, 1.12, 0.085, 0x6c4a32, 1.32, 0.56, 13.18, gM);
  sign(0.88, 0.38, pierSign, 1.32, 1.12, 13.235, 0, gM);
  // Fontana in pietra con acqua corrente, gocce e onde nella vasca.
  {
    const x=-6,z=15.6;
    mesh(new THREE.CylinderGeometry(.94,1.04,.47,24),retainingStone,x,.235,z,gM);
    const rim=mesh(new THREE.TorusGeometry(.863,.079,10,40),sill,x,.49,z,gM);
    rim.rotation.x=-Math.PI/2;
    mesh(new THREE.CircleGeometry(.817,42),new THREE.MeshPhongMaterial({color:0x529899,shininess:95,specular:0x9bd5dd}),
      x,.472,z,gM).rotation.x=-Math.PI/2;
    mesh(new THREE.CylinderGeometry(.109,.21,.76,20),sill,x,.831,z,gM);
    mesh(new THREE.SphereGeometry(.145,16,10),sill,x,1.216,z,gM).scale.y=.38;
    const drops=new THREE.InstancedMesh(new THREE.SphereGeometry(1,7,5),new THREE.MeshPhongMaterial({color:0x92d8e2,shininess:85}),54);
    drops.name='Getti della fontana';
    drops.frustumCulled=false; drops.userData.noShadow=true; gM.add(drops);
    const rings=Array.from({length:4},()=> {
      const ring=mesh(new THREE.RingGeometry(.88,1,24),new THREE.MeshBasicMaterial({color:0xc2e7dc,transparent:true,depthWrite:false}),x,.477,z,gM);
      ring.rotation.x=-Math.PI/2; return ring;
    });
    const drop=new THREE.Object3D();
    animated.push(t=>{
      if(!gM.visible)return;
      for(let i=0;i<drops.count;i++){
        const a=i%6*Math.PI/3, k=(t*1.62+Math.floor(i/6)/9+i%6*.09)%1;
        const r=.055+k*.60;
        drop.position.set(x+Math.cos(a)*r,1.255+.54*k-1.32*k*k,z+Math.sin(a)*r);
        drop.scale.set(.015,.025+.016*k,.015);
        drop.updateMatrix(); drops.setMatrixAt(i,drop.matrix);
      }
      drops.instanceMatrix.needsUpdate=true;
      rings.forEach((ring,i)=>{
        const a=i*Math.PI/2,tick=(t*.93+i*.25)%1;
        ring.position.x=x+Math.cos(a)*.57;ring.position.z=z+Math.sin(a)*.57;
        ring.scale.setScalar(.025+tick*.19);ring.material.opacity=(1-tick)*.65;
      });
    });
    solidR(x,z,1.0);
  }
  add({ id: 'fontana', name: 'La fontana (gara al molo)', pos: [-6, 0.8, 15.6], radius: 2.0, markerY: 1.9, desc: 'Parti da qui e corri fino al palo in fondo al molo.', use: () => hooks.race() });
  // le conchiglie di Luca e la lampara della barca di Marco
  mesh(new THREE.ConeGeometry(0.12, 0.18, 6), lam(0xf0d7c0), -1.0, 0.1, 7.6, gM).rotation.z = 1.3;
  mesh(new THREE.IcosahedronGeometry(0.1, 0), lam(0x9a9488), -0.85, 0.08, 7.9, gM);
  add({ id: 's-conchiglie', name: 'Sassi e conchiglie', pos: [-0.95, 0.15, 7.7], radius: 1.4, hidden: true, secret: 'conchiglie', markerY: 0.8, desc: 'Le conchiglie di Luca.',
    use: () => hooks.toast('🐚 Un sasso e una conchiglia, dimenticati sul molo. Luca ha sempre le tasche piene di sassi e conchiglie raccolti per strada.') });
  add({ id: 's-lampara', name: 'La lampara a prua', pos: [2.75, 0.9, 1.5], radius: 2.1, hidden: true, secret: 'lampara', markerY: 1.6, desc: 'La lampara della barca di Marco.',
    use: () => hooks.toast('🏮 A prua della barca di Marco c\'è una piccola lampara: gliel\'aveva regalata suo padre, per le sere in cui uscivano insieme a pescare con la lenza. È spenta.') });
  add({ id: 'barca', name: 'La barca di Marco', pos: [2.4, 0.5, 4.6], radius: 1.7, markerY: 1.5, desc: 'Si va per mare alla Grotta dei Sussurri.',
    open: () => [h('h2', {}, 'La barca di Marco'),
      h('p', {}, 'È la vecchia barca su cui Marco ha imparato a remare a sei anni. A Marechiaro i ragazzi sanno portare una barca prima di saper nuotare.'),
      h('p', {}, 'La Grotta dei Sussurri si apre alla base delle scogliere, oltre il promontorio a sud del paese. Si vede solo arrivando dal mare.'),
      h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.travel('grotta') }, 'Prendi il mare'))] });

  // il leggio del libro: copertina, ebook, iscrizione
  const coverTex = canvasTex(10, 16, (g) => { g.fillStyle = '#1a2a50'; g.fillRect(0, 0, 10, 16); });
  new THREE.TextureLoader().load(data.copertina || 'img/copertina.jpg', t => { t.colorSpace = THREE.SRGBColorSpace; cover.material.map = t; cover.material.needsUpdate = true; });
  box(0.9, 1.0, 0.6, 0x6a4a2c, 4.6, 0.5, 13.6, gM); solid(4.6, 13.6, 1.1, 0.8);
  const cover = sign(0.64, 1.0, coverTex, 4.6, 1.55, 13.25, 0, gM); cover.rotation.x = -0.28;
  add({ id: 'libro', name: 'Il libro', pos: [4.6, 1.2, 13.1], radius: 2.2, markerY: 2.4, desc: data.cartaceo ? 'Copertina, cartaceo ed ebook.' : data.acquisto ? 'Copertina, ebook e avviso per il cartaceo.' : 'Copertina, uscita e iscrizione.', open: () => bookPanel() });
  box(0.9, 1.0, 0.6, 0x6a4a2c, 7.4, 0.5, 13.6, gM); solid(7.4, 13.6, 1.1, 0.8);
  const countTex = canvasTex(400, 300, () => {}), regSign = sign(0.9, 0.68, countTex, 7.4, 1.4, 13.28, 0, gM); regSign.rotation.x = -0.28;
  add({ id: 'registro', name: data.cartaceo ? 'Dove trovare il libro' : data.acquisto ? 'Avvisami per il cartaceo' : 'Avvisami quando esce', pos: [7.4, 1.1, 13.1], radius: 2.2, markerY: 2.2, desc: data.cartaceo ? 'Il libro cartaceo e l\'ebook su Amazon.' : data.acquisto ? 'Iscrizione per sapere quando esce il libro cartaceo.' : 'Iscrizione per sapere quando esce il libro.', open: () => data.cartaceo ? bookPanel() : signupPanel() });
  function drawCount() {
    const { g } = countTex.userData, c = countdown();
    g.fillStyle = 'rgba(250,244,230,.97)'; g.fillRect(0, 0, 400, 300); g.strokeStyle = '#2f4f9a'; g.lineWidth = 6; g.strokeRect(10, 10, 380, 280);
    g.textAlign = 'center'; g.fillStyle = '#2f4f9a'; g.font = 'bold 30px Georgia'; g.fillText(data.acquisto ? 'IL LIBRO È USCITO' : 'IL LIBRO ESCE', 200, 70);
    g.fillStyle = '#1a1a2a';
    if (data.cartaceo) { g.font = 'bold 38px Georgia'; g.fillText('cartaceo', 200, 130); g.fillText('ed ebook', 200, 175); g.font = '28px Georgia'; g.fillText('su Amazon', 200, 220); }
    else if (data.acquisto) { g.font = 'bold 44px Georgia'; g.fillText('ebook', 200, 140); g.font = '28px Georgia'; g.fillText('su Amazon', 200, 180); g.font = '20px Georgia'; g.fillText('cartaceo in arrivo: ti avviso', 200, 250); }
    else if (c.giorni != null) { g.font = 'bold 92px Georgia'; g.fillText(String(c.giorni), 200, 180); g.font = '26px Georgia'; g.fillText(c.giorni === 1 ? 'giorno' : 'giorni', 200, 220); g.font = '20px Georgia'; g.fillText('lascia la tua email: ti avviso', 200, 262); }
    else { g.font = 'bold 40px Georgia'; wrapText(g, c.periodo || 'presto', 200, 150, 340, 46, 2); g.font = '20px Georgia'; g.fillText('lascia la tua email: ti avviso', 200, 250); }
    countTex.needsUpdate = true;
  }
  drawCount(); setInterval(drawCount, 60000);

  // =====================================================================
  // G · GROTTA DEI SUSSURRI
  // =====================================================================
  const GX = 200;
  gG.add(new THREE.HemisphereLight(0x9ec8e1, 0x27233f, 0.63));
  // fuori: il sole di agosto sulla scogliera, il mare e il cielo (dentro la grotta il sole non arriva)
  let caveExteriorSea;
  { const sunG = new THREE.DirectionalLight(0xfff0d8, 2.2); sunG.position.set(GX + 30, 40, 70); sunG.target.position.set(GX, 0, 12); gG.add(sunG, sunG.target);
    const fillG = new THREE.HemisphereLight(0xcfe6ff, 0x6a5a48, 0.9); fillG.position.set(GX, 30, 40); gG.add(fillG);
    const exterior = new THREE.Group(); gG.add(exterior);
    const geometry = new THREE.PlaneGeometry(500,340,40,34).rotateX(-Math.PI/2);
    const tint = [], vertices = geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const z=vertices.getZ(i)+156;
      seaColor.copy(deepBlue).lerp(shoreBlue,THREE.MathUtils.smoothstep(36-z,-62,10));
      tint.push(...seaColor.toArray());
    }
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(tint,3));
    const caveSea = mesh(geometry,sea.material,GX,-0.45,156,exterior);
    caveSea.name='Mare della Grotta dei Sussurri';
    caveSea.userData.noShadow=true;
    caveSea.userData.caveCoast=true;
    caveExteriorSea=caveSea;
    const geo = new THREE.SphereGeometry(260, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), col = new Float32Array(geo.attributes.position.count * 3), top = new THREE.Color(0x3f86d8), hor = new THREE.Color(0xd6ecff), c = new THREE.Color();
    for (let i = 0; i < geo.attributes.position.count; i++) { c.copy(hor).lerp(top, Math.min(1, geo.attributes.position.getY(i) / 260 * 2.2)); c.toArray(col, i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const skyG = mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }), GX, 0, 40, exterior); skyG.renderOrder = -1;
    // la costa che continua, con il promontorio a nord
    for (const [x, z, w, hh] of [[-72, 12, 53, 26], [72, 8, 63, 24], [-108, 24, 44, 30]]) {
      const rock = mesh(new THREE.IcosahedronGeometry(1, 2), lam(0x6e665e), GX + x, -0.45, z, gG);
      rock.scale.set(w * 0.69, hh, 19);
      rock.rotation.z = Math.sin(x) * 0.13;
    }
    const caveClouds = [];
    for (let i=0;i<9;i++){
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
        map:cloudMaps[i%3],opacity:0.73,transparent:true,depthWrite:false,fog:false
      }));
      cloud.name='Nuvole sopra l’approdo';
      cloud.position.set(GX-103+(i*29)%209,17+(i*13)%43,104+(i*29)%102);
      cloud.scale.set(44+i%4*11,16+i%3*5,1);
      exterior.add(cloud);
      caveClouds.push({cloud,x:cloud.position.x});
    }
    const caveGulls=Array.from({length:5},()=>createGull(exterior,true));
    animated.push(t=>{
      if(!gG.visible || !exterior.visible) return;
      caveClouds.forEach(({cloud,x},i)=>{cloud.position.x=x+Math.sin(t*.031+i)*5.5;});
      caveGulls.forEach((bird,i)=>{
        const angle=t*(.22+i*.021)+i*2.39,r=10+i*2.15;
        bird.position.set(GX+(i%2?7:-9)+Math.cos(angle)*r,5.1+i*.7+Math.sin(t*.8+i)*.4,39+Math.sin(angle)*r);
        bird.rotation.set(.035*Math.cos(t*.8+i),Math.atan2(Math.sin(angle),-Math.cos(angle)),-.19,'YXZ');
        flapGull(bird,t*12+i,Math.max(0,Math.sin(t*1.6+i))*.52);
      });
    });
    // Il profilo di Marechiaro oltre il tratto di mare: case, banchina e faro.
    const distant = new THREE.Group();
    distant.name='Marechiaro in lontananza';
    distant.position.set(GX-26,0,144);
    distant.rotation.y=0.16;
    exterior.add(distant);
    const hill = mesh(new THREE.IcosahedronGeometry(1,2),lam(0x687a68),0,-3.15,12,distant);
    hill.scale.set(21,8.35,11.75);
    box(30,0.64,2.1,lam(0xa6a59a),0,-0.32,-3.15,distant);
    for(let row=0;row<3;row++) for(let i=0;i<9-row;i++){
      const x=(i-(8-row)/2)*3.05 + Math.sin(i*3+row)*0.4;
      const y=row*2.15+0.2, z=0.7+row*2.65;
      const h=1.6+(i*3+row)%4*.3;
      box(2.34,h,1.56,lam([0xe6ca9d,0xc17f62,0xeccba8,0xc4a68f][(i+row)%4]),x,y+h/2,z,distant);
      box(2.48,.21,1.67,lam(0x975743),x,y+h+.09,z,distant);
      box(.26,.39,.06,lam(0x67807a),x-.58,y+h*.63,z-.8,distant);
      box(.26,.39,.06,lam(0x67807a),x+.58,y+h*.63,z-.8,distant);
    }
    const cape=mesh(new THREE.IcosahedronGeometry(1,1),lam(0x887d6a),-19,1.45,-1,distant);
    cape.scale.set(6,5.1,6.6);
    mesh(new THREE.CylinderGeometry(.56,.77,4.7,14),lam(0xe4e0ce),-19,8.35,-1,distant);
    mesh(new THREE.CylinderGeometry(.54,.56,.58,14),lam(0xa25048),-19,9.3,-1,distant);
    mesh(new THREE.ConeGeometry(.68,.65,12),lam(0x46514c),-19,11,-1,distant);
    // dentro la grotta il sole e il cielo non arrivano
    animated.push((t, dt, ctx) => { if (!gG.visible || !ctx?.me) return; const daylight = THREE.MathUtils.smoothstep(ctx.me.z, 7.4, 17.8);
      sunG.intensity = 2.2 * daylight; fillG.intensity = 0.9 * daylight;
      exterior.visible = ctx.me.z > 13.4; });
  }
  // scogliera esterna, con l'apertura bassa e nera
  const cliffDark = lam(0x655c52);
  // Scarpata continua, con strati inclinati e il varco scavato dal mare.
  const cliffPositions = [], cliffColors = [], cliffIndices = [], cliffUV = [];
  const cliffColumns = 48, tiers = 14;
  const rockShades = [0x80776a, 0x9b8b75, 0x776b5b, 0xa49a86, 0x90806c].map(hex => new THREE.Color(hex));
  for (let j = 0; j <= tiers; j++) for (let i = 0; i <= cliffColumns; i++) {
    const x = (i - cliffColumns / 2) * 1.75, y = j * 2.15 - 1.0;
    const slope = Math.abs(x) * 0.045;
    const contour = Math.sin(x * 0.28 + j * 0.53) * 0.91 + Math.sin(x * 0.77 - j * 0.63) * 0.49;
    cliffPositions.push(x, y + Math.sin(x * 0.18) * (j ? 0.54 : 0.08), 16.65 - slope - j * 0.17 + contour);
    cliffColors.push(...rockShades[(j + Math.floor(i / 11)) % rockShades.length].toArray());
    cliffUV.push(i / 8, j / 5);
    if (i && j && !(j <= 2 && i >= 24 && i <= 25)) {
      const v = j * (cliffColumns + 1) + i, a = v - cliffColumns - 2;
      cliffIndices.push(a, a + 1, v, a, v, v - 1);
    }
  }
  const cliffGeo = new THREE.BufferGeometry().setIndex(cliffIndices);
  cliffGeo.setAttribute('position', new THREE.Float32BufferAttribute(cliffPositions, 3));
  cliffGeo.setAttribute('color', new THREE.Float32BufferAttribute(cliffColors, 3));
  cliffGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cliffUV, 2));
  cliffGeo.computeVertexNormals();
  const cliffSkin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87, side: THREE.DoubleSide });
  mesh(cliffGeo, cliffSkin, GX, 0, 0, gG).name = 'Scogliera stratificata';
  const landingRock = box(24, 3, 8, cliffDark, GX, -1.5, 19, gG);
  landingRock.name = 'Piano calpestabile dell’approdo';
  landingRock.userData.ground = true;
  for (let i = 0; i < 18; i++) { const r = mesh(new THREE.DodecahedronGeometry(srnd(0.8, 2), 0), cliffDark, GX + (i % 2 ? 1 : -1) * srnd(7.7, 13.5), srnd(-0.58, 0.12), 21.7 + srnd(0, 1.9), gG); r.scale.y = 0.6; }
  // I banchi di roccia seguono la costa e lasciano libero il varco.
  const rockGeometry = new THREE.DodecahedronGeometry(1, 0);
  const rockMaterial = new THREE.MeshLambertMaterial({ flatShading: true });
  const strata = new THREE.InstancedMesh(rockGeometry, rockMaterial, 92);
  const rock = new THREE.Object3D();
  const rockColors = [0x938776, 0x9e8e7c, 0x746e64, 0x645e55, 0x807564].map(color => new THREE.Color(color));
  function placeRock(i, x, y, z, sx, sy, sz) {
    rock.position.set(x, y, z); rock.rotation.set(0.12 * Math.sin(i), 0.35 * Math.cos(i * 2), 0.11);
    rock.scale.set(sx, sy, sz); rock.updateMatrix();
    strata.setMatrixAt(i, rock.matrix); strata.setColorAt(i, rockColors[i % rockColors.length]);
  }
  for (let i = 0; i < 92; i++) {
    const row = Math.floor(i / 23), col = i % 23 - 11, side = col < 0 ? -1 : 1;
    const x = GX + col * 3.25 + 0.32 * Math.sin(i * 7);
    if (col === 0 && row === 0) continue;
    const width = Math.abs(col) === 1 && row === 0 ? 1.57 : 2.45;
    placeRock(i, x + (Math.abs(col) === 1 && row === 0 ? 1.04 * side : 0), 2.5 + row * 5.8, 15.1 + 0.5 * Math.sin(i * 13), width, 3.15, 1.5);
  }
  placeRock(11, GX, -20, 15, 0.01, 0.01, 0.01);
  gG.add(strata);

  // Alghe basse sulle rocce umide, disposte ai lati dell'ingresso.
  const weedGeo = new THREE.PlaneGeometry(0.12, 1, 1, 4);
  const weeds = [];
  const weedMaterials = [0x3a583c, 0x4b6742, 0x354736].map(color => lam(color, { side: THREE.DoubleSide }));
  for (let i = 0; i < 18; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const height = 0.27 + (i % 5) * 0.09;
    const blade = mesh(weedGeo, weedMaterials[i % 3], GX + side * (1.55 + (i % 7) * 0.10), 0.52 + height / 2, 15.75 + (i % 4) * 0.12, gG);
    blade.scale.y = height; blade.rotation.y = i * 1.85;
    weeds.push(blade);
  }
  animated.push(t => { if (gG.visible) weeds.forEach((blade, i) => { blade.rotation.z = Math.sin(t * 0.8 + i * 0.6) * 0.25; }); });
  // l'interno: buio, soffitto a vista solo nel tunnel
  const wetRock = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#363846'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 540; i++) {
      const x = (i * 43 + i * i * 7) % w, y = (i * 23 + i * i * 3) % h;
      g.fillStyle = i % 4 === 0 ? '#99b1bc35' : i % 3 === 0 ? '#090e1a78' : '#68718560';
      g.fillRect(x, y, 4 + i % 28, 1 + i % 4);
    }
    for (let i = 0; i < 28; i++) {
      const y = i * 9;
      g.strokeStyle = i % 3 === 0 ? '#aacbd650' : '#131a284f';
      g.beginPath(); g.moveTo(0, y);
      for (let x = 16; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 14 + i) * 4);
      g.stroke();
    }
  });
  const layers = wetRock.clone();
  layers.wrapS = layers.wrapT = THREE.RepeatWrapping;
  layers.needsUpdate = true;
  cliffSkin.bumpMap = layers;
  cliffSkin.bumpScale = 0.16;
  rockMaterial.map = wetRock;
  rockMaterial.bumpMap = wetRock;
  rockMaterial.bumpScale = 0.11;
  const tunnelWall = new THREE.MeshStandardMaterial({
    color: 0x9db6c0, map: wetRock, bumpMap: wetRock, bumpScale: 0.085, roughness: 0.66, emissive: 0x101923
  }), salt = lam(0xcfd8e0);
  function caveShell(name, start, end, profile, samples, narrowProfile) {
    const positions = [], uv = [], faces = [];
    for (let row = 0; row <= samples; row++) {
      const z = THREE.MathUtils.lerp(start, end, row / samples);
      const mouth = Math.max(0, 1 - row / (start > 10 ? 7 : 4));
      const narrowing = narrowProfile ? 1-THREE.MathUtils.smoothstep(z,3.8,4.32) : 0;
      profile.forEach(([wideX, wideY], i) => {
        const [narrowX,narrowY] = narrowProfile?.[i] ?? [wideX,wideY];
        const x=THREE.MathUtils.lerp(wideX,narrowX,narrowing);
        const y=THREE.MathUtils.lerp(wideY,narrowY,narrowing);
        const shift = Math.sin(z * 1.1 + i * 0.68) * 0.075;
        positions.push(x + Math.sign(x) * (shift + mouth * (start > 10 ? 0.65 : 0.18)), y + Math.sin(z * 1.04 + i * 1.98) * 0.085 + mouth * Math.max(0,y) * (start > 10 ? 0.25 : 0),
          z + mouth * Math.sin(i * 2.3) * 0.34);
        uv.push(i / (profile.length - 1), row / samples);
        if (row && i) {
          const v = row * profile.length + i, a = v - profile.length - 1;
          faces.push(a, a + 1, v, a, v, v - 1);
        }
      });
    }
    if (start > 10) {
      // Il bordo dell'imbocco si allarga nella parete esterna.
      const offset = positions.length / 3;
      profile.forEach(([x, y], i) => {
        positions.push(x * 2.92, y * 2.05 + 0.03, 15.45 + Math.sin(i * 1.71) * 0.45);
        uv.push(i / (profile.length - 1), 0.13);
        if (i) faces.push(i - 1, i, offset + i, i - 1, offset + i, offset + i - 1);
      });
    }
    const geo = new THREE.BufferGeometry().setIndex(faces);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    mesh(geo, tunnelWall, GX, 0, 0, gG).name = name;
  }
  tunnelWall.side = THREE.DoubleSide;
  caveShell('Volta irregolare del tunnel', 17.85, 0.39, [
    [-1.52,-0.23],[-1.40,0.45],[-1.48,1.21],[-1.30,1.83],[-1.02,2.38],
    [-0.57,2.67],[-0.09,2.54],[0.44,2.70],[0.91,2.39],[1.27,2.03],
    [1.42,1.50],[1.38,0.76],[1.49,-0.23]
  ], 100, [
    [-0.69,-0.23],[-0.66,0.51],[-0.66,1.19],[-0.61,1.78],[-0.48,2.13],
    [-0.30,2.33],[-0.03,2.41],[0.26,2.31],[0.43,2.15],[0.56,1.96],
    [0.64,1.51],[0.68,0.73],[0.70,-0.23]
  ]);
  box(4.6, 0.1, 13, lam(0x2c2a28), GX, 0.0, 10.1, gG);
  // croste di sale e chiazze di alghe sulle pareti
  for (let z = 4.5; z < 16; z += 0.7) for (const sx of [-1, 1]) if (srnd(0, 1) < 0.7) { const y = srnd(0.2, 2.2); box(0.02, srnd(0.08, 0.2), srnd(0.2, 0.5), y < 0.7 ? lam(0x2f4a34) : salt, GX + sx * 1.29, y, z, gG); }
  // le rune azzurre sulla parete del tunnel
  const runeWallTex = canvasTex(512, 128, (g) => { g.clearRect(0, 0, 512, 128); const s = ['vento', 'roccia', 'acqua', 'luce', 'roccia', 'vento', 'acqua']; s.forEach((r, i) => drawRune(g, r, 12 + i * 72, 24, 64, '#7fd4ff', 6)); });
  const runeWall = sign(2.2, 0.55, runeWallTex, GX + 1.29, 1.5, 10.2, -Math.PI / 2, gG); runeWall.material.blending = THREE.AdditiveBlending; runeWall.material.color.setScalar(3.65);
  const runeLight = new THREE.PointLight(0x7ed8ff, 2.8, 5, 1.65); runeLight.position.set(GX + 0.6, 1.5, 10.2); gG.add(runeLight);
  animated.push(t => { if (!gG.visible) return; const k = 0.6 + Math.sin(t * 1.8) * 0.4; runeWall.material.opacity = 0.68 + k * 0.32; runeLight.intensity = 1.7 + k * 1.65; });
  add({ id: 's-rune', name: 'Una fila di segni', pos: [GX + 1.1, 1.3, 10.2], radius: 1.8, secret: 'rune-grotta', markerY: 2.2, desc: 'Le rune azzurre.',
    open: () => [h('h2', {}, 'Le rune azzurre'),
      h('p', {}, 'Non sono graffiti. È una scrittura antica, e brilla di una luce azzurra che non viene dalla torcia.'),
      h('p', {}, 'Giulia li ha già visti: in un libro nella biblioteca del nonno. Sono rune, la scrittura degli antichi popoli del mare. Le copia sul quaderno, segno per segno.'),
      h('p', { class: 'quote' }, '«Il passaggio si apre a coloro che portano i quattro doni.»'),
      h('p', {}, 'Dalla parete opposta arriva un filo d’aria fresca. Segui la parete verso il fondo del tunnel.')] });
  add({ id: 's-silenzio', name: 'Il silenzio', pos: [GX, 0.6, 7.2], radius: 0.8, hidden: true, secret: 'silenzio', proximity: 1.3, markerY: 1.6, desc: 'Troppo silenzioso.',
    use: () => hooks.toast('🤫 Non si sente cadere nemmeno una goccia. In tutte le grotte che conosci, il mare si sente sempre. Qui no.') });
  // la fessura, e la caverna di sale che brilla
  const fissureFloor = box(1.34,.19,3.43,tunnelWall,GX,-.106,2.02,gG);
  fissureFloor.name='Pavimento della fessura';
  fissureFloor.userData.ground=true;
  add({ id: 'fessura', name: 'La fessura nella roccia', pos: [GX, 0.85, 3.9], radius: 1.15, markerY: 1.65,
    desc: 'Un filo d’aria fresca viene da qui.',
    use: () => hooks.toast('La fessura è stretta. Prosegui diritto, uno alla volta.') });
  const CZ = -12.5;
  function lakeDepth(radius){
    return -0.025 - 4.35 * (1 - THREE.MathUtils.smoothstep(radius,3.8,11));
  }
  const bank = mesh(new THREE.RingGeometry(10.98,16,64),lam(0x3a3a46),GX,-0.016,CZ,gG);
  bank.rotation.x=-Math.PI/2;
  const bottom=new THREE.RingGeometry(0.025,11.02,80,24).rotateX(-Math.PI/2);
  const floorPositions=bottom.attributes.position, floorColors=[];
  const shallows=new THREE.Color(0x659798),trench=new THREE.Color(0x1b2b47), bedColor=new THREE.Color();
  for(let i=0;i<floorPositions.count;i++){
    const x=floorPositions.getX(i),z=floorPositions.getZ(i),r=Math.hypot(x,z);
    floorPositions.setY(i,lakeDepth(r)+Math.sin(x*2.4+z*.91)*.08*(1-THREE.MathUtils.smoothstep(r,8,11)));
    floorColors.push(...bedColor.copy(trench).lerp(shallows,THREE.MathUtils.smoothstep(r,4,10.9))
      .multiplyScalar(.84+.13*Math.cos(x*1.7-z*.9)).toArray());
  }
  bottom.computeVertexNormals();
  bottom.setAttribute('color',new THREE.Float32BufferAttribute(floorColors,3));
  const basin=mesh(bottom,new THREE.MeshStandardMaterial({vertexColors:true,bumpMap:wetRock,bumpScale:.12,roughness:.91,
    emissive:0x101f31,emissiveIntensity:.72}),GX,0,CZ,gG);
  basin.name='Fondale profondo del lago';
  const lakeTime = { value: 0 };
  basin.material.onBeforeCompile = shader => {
    shader.uniforms.lakeTime = lakeTime;
    shader.vertexShader = 'varying vec3 lakeBedPoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlakeBedPoint = position;'
    );
    shader.fragmentShader = 'varying vec3 lakeBedPoint;\nuniform float lakeTime;\n' + shader.fragmentShader.replace(
      '#include <opaque_fragment>', `
        vec2 point = lakeBedPoint.xz;
        float t = lakeTime * 0.62;
        float x = point.x * 2.8 + sin(point.y * 1.3 + t) * 0.73;
        float z = point.y * 3.2 + sin(point.x * 1.8 - t) * 0.71;
        float ripple = sin(x + z * 0.47 + t) + 0.73 * sin(z - x * 0.61 - t * 1.23);
        float glint = (1.0 - smoothstep(0.026, 0.20, abs(ripple))) *
          (0.63 + 0.37 * sin(z * 0.81 + x * 0.78 - t));
        float depth = -lakeBedPoint.y;
        float falloff = exp(-depth * 0.82) * smoothstep(0.025, 0.25, depth);
        outgoingLight += vec3(0.075, 0.19, 0.24) * (0.10 + glint * 0.90) * falloff;
        #include <opaque_fragment>
      `
    );
  };
  const wallSalt = artGeometry('SaleParete');
  const clusterSalt = artGeometry('SaleGrappolo');
  // pareti di cristalli di sale (InstancedMesh)
  {
    const pos = [];
    for (let a = 0; a < Math.PI * 2; a += 0.07) for (let k = 0; k < 3; k++) { const r = 15.2 + k * 1.1 + srnd(-0.4, 0.4); const x = GX + Math.cos(a) * r, z = CZ + Math.sin(a) * r * 0.95; if (Math.abs(x - GX) < 1.6 && z > CZ + 12) continue; pos.push([x, z, srnd(1.5, 7) + k * 3, a]); }
    const crystalWallMaterial = new THREE.MeshLambertMaterial({
      color: wallSalt ? 0xb6cbdf : 0x8ba9c3, emissive: 0x22334f,
      vertexColors: !!wallSalt, flatShading: true
    });
    const im = new THREE.InstancedMesh(wallSalt || new THREE.OctahedronGeometry(1, 0), crystalWallMaterial, pos.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const shades = [0xe3f4ff, 0xc3e6ee, 0xdcd9f2, 0xbad0dd].map(c => new THREE.Color(c));
    pos.forEach(([x, z, hh, a], i) => {
      im.setMatrixAt(i, m.compose(p.set(x, hh / 2, z), q.setFromEuler(e.set(srnd(-0.3, 0.3), a, srnd(-0.3, 0.3))),
        s.set(srnd(0.5, 1.1), hh / 2, srnd(0.5, 1.1))));
      if (wallSalt) im.setColorAt(i, shades[i % shades.length]);
    });
    gG.add(im);
    // migliaia di piccoli cristalli: punti luminosi sulle pareti
    const sp = []; for (let i = 0; i < 900; i++) { const a = rnd(0, 6.28), r = rnd(14.6, 16.5); sp.push(GX + Math.cos(a) * r, rnd(0.3, 9), CZ + Math.sin(a) * r * 0.95); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ map: haloTex, color: 0xd7e9ff, size: 0.125, transparent: true, depthWrite: false, opacity: 0.73 })); gG.add(sparks);
    animated.push(t => { if (gG.visible) sparks.material.opacity = 0.60 + Math.sin(t * 2.3) * 0.13; });
  }
  // la volta, così alta che le torce non ci arrivano, con le stalattiti di sale
  { const dome = mesh(new THREE.CylinderGeometry(4, 18.5, 9, 28, 1, true), new THREE.MeshLambertMaterial({ color: 0x23232e, side: THREE.BackSide, flatShading: true }), GX, 15.5, CZ, gG); dome.userData.noShadow = true;
    const stM = new THREE.MeshLambertMaterial({
      color: wallSalt ? 0xcbdcea : 0xaec4d8, emissive: 0x1a2a3a,
      vertexColors: !!wallSalt, flatShading: true
    });
    const ceiling = wallSalt && new THREE.InstancedMesh(wallSalt, stM, 70);
    const hanging = new THREE.Object3D();
    for (let i = 0; i < 70; i++) {
      const a = srnd(0, 6.28), r = srnd(5, 16), y = 11 + (16 - r) * 0.35 + 0.5, l = srnd(0.8, 3.2);
      const width = srnd(0.12, 0.35), x = GX + Math.cos(a) * r, z = CZ + Math.sin(a) * r * 0.95;
      const original = mesh(new THREE.ConeGeometry(width, l, 5), stM, x, y - l / 2, z, gG);
      original.rotation.x = Math.PI;
      if (ceiling) {
        original.visible = false;
        hanging.position.set(x, y - l / 2, z);
        hanging.rotation.set(Math.PI, i * 0.43, 0.14 * Math.sin(i));
        hanging.scale.set(width, l / 2, width * 0.92);
        hanging.updateMatrix();
        ceiling.setMatrixAt(i, hanging.matrix);
      }
    }
    if (ceiling) {
      ceiling.name = 'Stalattiti di sale della Grotta';
      gG.add(ceiling);
    }
    // grandi grappoli di cristalli che brillano di luce propria
    const crG = clusterSalt || new THREE.OctahedronGeometry(1, 0);
    const crM = [
      new THREE.MeshStandardMaterial({ color: 0xd8ecff, emissive: 0x67d2f3, emissiveIntensity: clusterSalt ? 0.72 : 1.35,
        roughness: 0.27, flatShading: true, vertexColors: !!clusterSalt }),
      new THREE.MeshStandardMaterial({ color: 0xeef6ff, emissive: 0xaacbfc, emissiveIntensity: clusterSalt ? 1.27 : 2.35,
        roughness: 0.27, flatShading: true, vertexColors: !!clusterSalt })
    ];
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + srnd(-0.12, 0.12), r = srnd(13.6, 14.6), x = GX + Math.cos(a) * r, z = CZ + Math.sin(a) * r * 0.95; if (Math.abs(x - GX) < 3.5 && z > CZ + 10) continue;
      const g = new THREE.Group(); g.position.set(x, 0, z); gG.add(g);
      for (let k = 0; k < 6; k++) { const hh = srnd(0.8, 2.6) * (k ? 1 : 1.5), m = mesh(crG, crM[k === 0 && i % 3 === 0 ? 1 : 0], srnd(-0.6, 0.6), hh * 0.5, srnd(-0.6, 0.6), g); m.scale.set(srnd(0.18, 0.3), hh * 0.55, srnd(0.18, 0.3)); m.rotation.set(srnd(-0.45, 0.45), srnd(0, 3), srnd(-0.45, 0.45)); }
      solidR(x, z, 1.1); }
    // il lago è così limpido che si possono contare i sassi sul fondo
    const pebbleColors = [0x8a8f9a, 0x6a707c, 0xb0b4bc, 0x9a8a78].map(c => new THREE.Color(c));
    const pebbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), lam(0xffffff), 200);
    const pebble = new THREE.Object3D();
    for (let i = 0; i < pebbles.count; i++) {
      const a = rnd(0, Math.PI * 2), r = Math.sqrt(rnd(0, 1)) * 10.6;
      pebble.position.set(GX + Math.cos(a) * r, lakeDepth(r)+0.098, CZ + Math.sin(a) * r);
      pebble.scale.set(rnd(0.08, 0.22), rnd(0.04, 0.07), rnd(0.08, 0.20));
      pebble.rotation.y = rnd(0, Math.PI);
      pebble.updateMatrix(); pebbles.setMatrixAt(i, pebble.matrix);
      pebbles.setColorAt(i, pebbleColors[i % pebbleColors.length]);
    }
    pebbles.userData.noShadow = true;
    gG.add(pebbles);
  }
  add({ id: 's-sale', name: 'La parete che brilla', pos: [GX - 12.4, 1.4, CZ + 4], radius: 2.2, secret: 'sale', markerY: 2.4, desc: 'Sale che brilla di luce propria.',
    open: () => [h('h2', {}, 'Il lago di cristallo'), h('p', {}, 'Le pareti brillano: migliaia di piccoli cristalli, come il mare di notte quando ci passa sopra una lampara. Il soffitto è così alto che le torce non ci arrivano.'),
      h('p', {}, 'Giulia sfiora la parete e, per abitudine, si porta la punta del dito alla lingua, come fa con gli scogli.'), h('p', { class: 'quote' }, '«È sale. Sale che brilla di luce propria.»')] });
  // Acqua quasi immobile: trasparente dall'alto, riflettente di sbieco.
  const lakeNormals=seaRipples.clone();
  lakeNormals.repeat.set(3.2,2.6);lakeNormals.needsUpdate=true;
  const lakeGlass=new THREE.MeshPhysicalMaterial({
    color:0x65b7c8, normalMap:lakeNormals, normalScale:new THREE.Vector2(.08,.08),
    roughness:.135, metalness:.02, clearcoat:.44, clearcoatRoughness:.14,
    emissive:0x1d5268,emissiveIntensity:.31, transparent:true,opacity:.22,depthWrite:false
  });
  lakeGlass.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 lakeSurfacePoint;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlakeSurfacePoint = position.xy;'
    );
    shader.fragmentShader = 'varying vec2 lakeSurfacePoint;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float radius = length(lakeSurfacePoint);
      float shallows = smoothstep(4.0, 10.7, radius);
      float grazing = pow(1.0 - max(0.0, dot(normalize(vViewPosition), normal)), 3.1);
      vec3 tint = mix(vec3(0.082, 0.25, 0.35), vec3(0.21, 0.48, 0.52), shallows);
      outgoingLight = mix(outgoingLight, tint, 0.22 + grazing * 0.11);
      diffuseColor.a = mix(mix(0.34, 0.14, shallows), 0.65, grazing);
      #include <opaque_fragment>
    `);
  };
  const lake=mesh(new THREE.CircleGeometry(11,80),lakeGlass,GX,0.013,CZ,gG);
  lake.name='Superficie trasparente del lago';
  lake.rotation.x=-Math.PI/2;
  lake.userData.noShadow=true;
  animated.push(t => {
    if (!gG.visible) return;
    lakeTime.value = t;
    lakeNormals.offset.set((t * .011) % 1, (t * .007) % 1);
  });
  const caveLight = new THREE.PointLight(0x8dd7ea, 15, 25, 1.3); caveLight.position.set(GX - 2.2, 5, CZ + 2.6); gG.add(caveLight);
  // l'isola, poco più grande di una barca, con le quattro pietre in cerchio
  mesh(new THREE.CylinderGeometry(2.2, 2.6, 0.5, 9), lam(0x5a5450), GX, -0.2, CZ, gG);
  edge(GX, CZ, 14.6, 13.9, [Math.PI / 2]);
  const stoneTex = {
    marco: (g) => { g.beginPath(); for (let a = 0; a < 9; a += 0.2) g.lineTo(64 + Math.cos(a) * a * 5, 64 + Math.sin(a) * a * 5); g.stroke(); },
    luca: (g) => { g.beginPath(); g.moveTo(64, 104); g.lineTo(64, 34); g.stroke(); for (let y = 50; y < 96; y += 14) { g.beginPath(); g.moveTo(64, y); g.lineTo(42, y - 14); g.moveTo(64, y); g.lineTo(86, y - 14); g.stroke(); } },
    giulia: (g) => { g.beginPath(); g.moveTo(26, 100); g.lineTo(64, 30); g.lineTo(102, 100); g.moveTo(46, 100); g.lineTo(64, 66); g.lineTo(82, 100); g.stroke(); },
    sophia: (g) => { g.beginPath(); for (let a = 0; a < 12; a += 0.2) g.lineTo(64 + Math.cos(a) * a * 3.6, 64 + Math.sin(a) * a * 3.6); g.stroke(); },
  };
  const stones = {};
  AVATARS.forEach((a, i) => {
    const ang = -Math.PI / 2 + i * Math.PI / 2, x = GX + Math.cos(ang) * 1.15, z = CZ + Math.sin(ang) * 1.15;
    const col = new THREE.Color(a.col);
    const st = mesh(new THREE.IcosahedronGeometry(0.26, 0), new THREE.MeshPhysicalMaterial({ color: col, emissive: col, emissiveIntensity: 0.85, roughness: 0.29, clearcoat: 0.8, flatShading: true }), x, 0.6, z, gG); st.scale.y = 1.3;
    const sym = canvasTex(128, 128, (g) => { g.clearRect(0, 0, 128, 128); g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 7; g.lineCap = 'round'; stoneTex[a.id](g); });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sym, transparent: true, depthWrite: false })); sp.scale.set(0.3, 0.3, 1); sp.position.set(x, 0.62, z); gG.add(sp);
    const hl = halo(a.col, 1.2, x, 0.6, z, gG, 0.55);
    const reflection = mesh(new THREE.RingGeometry(0.26, 0.34, 24), glow(a.col, {
      transparent: true, opacity: 0.38, depthWrite: false, k: 1.55,
    }), x, 0.062, z, gG);
    reflection.rotation.x = -Math.PI / 2;
    reflection.userData.noShadow = true;
    stones[a.id] = { st, hl, sp, reflection };
    solidR(x, z, 0.28);
  });
  animated.push(t => { if (!gG.visible) return; Object.values(stones).forEach((o, i) => { o.st.position.y = o.sp.position.y = 0.6 + Math.sin(t * 1.5 + i) * 0.04; o.st.rotation.y = t * 0.4 + i; o.hl.material.opacity = 0.36 + Math.sin(t * 2 + i * 1.3) * 0.13; o.reflection.scale.setScalar(1 + Math.sin(t * 2 + i) * 0.2); }); });
  const STONE_TXT = {
    marco: ['La pietra blu ha la luce del mare a mezzogiorno.', 'Marco ha dodici anni e porta sempre la giacca blu di suo padre, troppo grande, con le maniche che gli coprono metà delle mani. Non ha bisogno di guardare la costa per tenere la rotta: le correnti le sente nei remi. Non ne ha mai parlato con nessuno.', 'Il suo dono: il Flusso.'],
    sophia: ['La pietra bianca è la più luminosa di tutte, eppure la si può guardare senza socchiudere gli occhi.', 'Sophia corre sempre, con la coda alta di capelli scuri che salta a ogni passo. Con Marco fa a gara da quando avevano sei anni: chi arriva prima al molo, alla fontana, in cima alla scogliera. Il punteggio lo tiene lei.', 'Il suo dono: la Luce.'],
    giulia: ['La pietra marrone è scura e calda come terra bagnata.', 'Giulia porta gli occhiali e una borsa a tracolla piena di quaderni e matite. In nessun quaderno c\'è una pagina scritta storta: quelle, Giulia le strappa. Le rune della grotta le ha riconosciute da un libro della biblioteca del nonno.', 'Il suo dono: la Memoria.'],
    luca: ['La pietra verde sembra una foglia controluce.', 'Luca è il più piccolo del gruppo, nove anni appena, e ha sempre le tasche piene di sassi e conchiglie. Quando i delfini nuotano accanto alla barca, chiude gli occhi e sorride, come se ascoltasse qualcosa che gli altri non possono sentire.', 'Il suo dono: la Natura.'],
  };
  AVATARS.forEach((a, i) => {
    const ang = -Math.PI / 2 + i * Math.PI / 2;
    add({ id: 'pietra-' + a.id, name: `La pietra ${a.pietra}`, pos: [GX + Math.cos(ang) * 1.15, 0.6, CZ + Math.sin(ang) * 1.15], radius: 1.5, markerY: 1.25, desc: `La pietra di ${a.nome}.`,
      open: () => [h('h2', {}, 'Le quattro pietre'), h('h3', { style: `color:${a.col === '#f2f4ff' ? '#e8e4f4' : a.col}` }, a.nome),
        ...STONE_TXT[a.id].map(p => h('p', {}, p)),
        h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.takeStone(a.id) }, `Prendi la pietra ${a.pietra}`))] });
  });
  // l'arco di luce sul lago: oltre l'arco, una spiaggia bianca sotto due soli
  const archG = new THREE.Group(); archG.position.set(GX, 0, CZ - 6); gG.add(archG);
  const archRing = mesh(new THREE.TorusGeometry(2.2, 0.12, 8, 40, Math.PI), glow(0xfff4d8), 0, 0, 0, archG);
  const portalTex = canvasTex(256, 128, (g, w, hh) => {
    const gr = g.createLinearGradient(0, 0, 0, hh); gr.addColorStop(0, '#6a4a9a'); gr.addColorStop(0.55, '#f3c47a'); gr.addColorStop(0.7, '#fff6e0'); gr.addColorStop(1, '#f4ecd8'); g.fillStyle = gr; g.fillRect(0, 0, w, hh);
    for (const [x, y, radius, color] of [[100, 54, 13, '#fff3ff'], [163, 46, 17, '#ffdc88']]) {
      const aura = g.createRadialGradient(x, y, radius * 0.6, x, y, radius * 2.4);
      aura.addColorStop(0, color); aura.addColorStop(1, '#fff5db00');
      g.fillStyle = aura; g.fillRect(x - radius * 3, y - radius * 3, radius * 6, radius * 6);
      g.fillStyle = color; g.beginPath(); g.arc(x, y, radius, 0, Math.PI * 2); g.fill();
    }
    for (const [x, y, radius, color] of [[56, 76, 25, '#9c80ad'], [200, 80, 31, '#8e6e9a'], [133, 86, 20, '#bea0bb']]) {
      g.fillStyle = color; g.beginPath(); g.moveTo(x - radius, y);
      g.lineTo(x + radius, y - 3); g.lineTo(x + radius * 0.48, y + 11);
      g.lineTo(x + radius * 0.12, y + 28); g.lineTo(x - radius * 0.48, y + 10);
      g.closePath(); g.fill();
      g.fillStyle = '#ffeac5'; g.fillRect(x - radius * 0.72, y - 2, radius * 1.4, 3);
    }
    for (let i = 0; i < 34; i++) {
      g.fillStyle = i % 3 ? '#fff3cd99' : '#fff8e9';
      g.fillRect(32 + i * 31 % 193, 24 + i * 43 % 90, 1 + i % 2, 1 + i % 2);
    }
  });
  const portalGeo = new THREE.CircleGeometry(2.1, 32, 0, Math.PI);
  const portalUV = portalGeo.attributes.uv;
  for (let i = 0; i < portalUV.count; i++) portalUV.setY(i, portalUV.getY(i) * 2 - 1);
  const portal = mesh(portalGeo, new THREE.MeshBasicMaterial({ map: portalTex, transparent: true, opacity: 0, side: THREE.DoubleSide }), 0, 0, 0, archG);
  const archHalo = halo(0xfff0c8, 6, 0, 1.2, 0, archG, 0);
  archRing.visible = false;
  const stoneCollected = () => hooks.hasStone?.() === true;
  animated.push((t, dt) => {
    if (!gG.visible) return;
    if (!stoneCollected()) { portal.material.opacity = archHalo.material.opacity = 0; archRing.visible = false; return; }
    portal.material.opacity += (0.95 - portal.material.opacity) * (1 - Math.exp(-dt * 4));
    archHalo.material.opacity = portal.material.opacity * (0.45 + Math.sin(t * 2.4) * 0.15);
    archRing.visible = portal.material.opacity > 0.05;
  });
  add({ id: 'arco', name: "L’arco di luce", pos: [GX, 1, CZ - 6], radius: 2.4, markerY: 2.8, desc: 'Il passaggio verso Luminos.',
    enabled: stoneCollected,
    use: () => { if (stoneCollected()) hooks.travel('luminos'); } });
  // la barca all'approdo, per tornare a Marechiaro
  boat(GX + 4.55, 24.92, 0xe8e4da, Math.PI / 2 - 0.11, gG, true);
  mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.46, 9), lam(0x6a4b31), GX + 3.7, 0.22, 22.55, gG);
  const rope = new THREE.CatmullRomCurve3([
    new THREE.Vector3(GX + 3.7, 0.37, 22.55),
    new THREE.Vector3(GX + 3.45, 0.02, 23.56),
    new THREE.Vector3(GX + 2.95, 0.13, 24.77)
  ]);
  mesh(new THREE.TubeGeometry(rope, 14, 0.026, 6, false), lam(0xa58a60), 0, 0, 0, gG);
  add({ id: 'barca-ritorno', name: 'La barca', pos: [GX + 3.6, 0.5, 21.6], radius: 2, markerY: 1.5, desc: 'Torna a Marechiaro.',
    open: () => [h('h2', {}, 'La barca'), h('p', {}, 'Legata a uno sperone di roccia, dove l\'acqua all\'ingresso è bassa.'), h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.travel('marechiaro') }, 'Torna a Marechiaro'))] });

  // =====================================================================
  // L · LUMINOS
  // =====================================================================
  const LX = 400;
  const hemiL = new THREE.HemisphereLight(0xf1e9ff, 0x756b98, 1.22); gL.add(hemiL);
  const sunL = new THREE.DirectionalLight(0xffdba6, 1.68); sunL.position.set(LX + 40, 30, 120); gL.add(sunL);
  // cielo: dal viola al dorato; i due soli; isole di pietra bianca sospese; nubi sotto, dove dovrebbe esserci il mare
  const skyLGeo = new THREE.SphereGeometry(300, 32, 24), skyLCol = new Float32Array(skyLGeo.attributes.position.count * 3);
  skyLGeo.setAttribute('color', new THREE.BufferAttribute(skyLCol, 3));
  const skyL = mesh(skyLGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }), LX + 40, 0, 0, gL); skyL.renderOrder = -1;
  const SKYD = { top: new THREE.Color(0x354898), mid: new THREE.Color(0x62b8ee), hor: new THREE.Color(0xffdfbd), low: new THREE.Color(0xabbee5) };
  const SKYN = { top: new THREE.Color(0x0c153d), mid: new THREE.Color(0x263581), hor: new THREE.Color(0x8466a5), low: new THREE.Color(0x282647) };
  const _c = new THREE.Color(), _a = new THREE.Color(), _b = new THREE.Color();
  const amberSky = new THREE.Color(0xff874e), duskSky = new THREE.Color(0xcf5d91);
  function paintSky(k, east) {
    const dusk = 4*k*(1-k);
    const p = skyLGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 300, z = p.getZ(i) / 300;
      const pick = (S) => y > 0.3 ? _a.copy(S.mid).lerp(S.top, THREE.MathUtils.smoothstep(y, 0.3, 0.9)) : y > 0 ? _a.copy(S.hor).lerp(S.mid, y / 0.3) : _a.copy(S.hor).lerp(S.low, Math.min(1, -y * 4));
      pick(SKYN); _b.copy(_a); pick(SKYD); _c.copy(_b).lerp(_a, k);
      const west = Math.max(0,p.getX(i)/300);
      // Bagliore diffuso dei due soli sulle nubi alte.
      const band = Math.exp(-10*(y-.28)*(y-.28))*west;
      _c.lerp(_a.setHex(0xfff0cf), k*band*(.12+.48*Math.exp(-14*(z-.31)**2)));
      _c.lerp(_a.setHex(0xffab90), dusk*Math.exp(-23*(y-.12)**2)*.58);
      const veil = Math.exp(-13*y*y)*west;
      _c.lerp(duskSky,dusk*veil*0.68);
      _c.lerp(amberSky,dusk*veil*Math.exp(-52*y*y)*0.84);
      // la macchia nera, piccola, a est (dalla parte opposta a quella dove scendono i soli)
      if (z < -0.95 && y > 0.0 && y < 0.1 && Math.abs(p.getX(i) / 300) < 0.25) _c.lerp(_b.set(0x0a0812), Math.min(0.75, (-z - 0.95) * 14) * east);
      _c.toArray(skyLCol, i * 3);
    }
    skyLGeo.attributes.color.needsUpdate = true;
  }
  function makeSun(radius, color, haloColor, x, y, z) {
    const disc = mesh(new THREE.CircleGeometry(radius, 36), glow(color, { fog: false, k: 3.8, transparent: true, depthWrite: false }), x, y, z, gL);
    disc.lookAt(LX + 30, 0, 2);
    const aureole = halo(haloColor, radius * 5.2, x - 1, y, z, gL, 0.53);
    aureole.material.fog = false;
    return [disc, aureole];
  }
  const [sunA, sunHA] = makeSun(7.5, 0xeff4ff, 0xd8ddff, LX + 226, 73, -60);
  sunA.name = 'Sole d’argento';
  const [sunB, sunHB] = makeSun(10.3, 0xffc578, 0xffaf55, LX + 236, 79, 63);
  sunB.name = 'Sole d’oro';
  // stelle e lampare (di notte): le lampare sono luci calde e immobili, basse sull'orizzonte
  const starG = new THREE.BufferGeometry(), sp = []; for (let i = 0; i < 420; i++) { const a = rnd(0, 6.28), e = rnd(0.15, 1.4); sp.push(LX + 40 + Math.cos(a) * Math.cos(e) * 280, Math.sin(e) * 280, Math.sin(a) * Math.cos(e) * 280); }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1, fog: false, transparent: true, opacity: 0 })); gL.add(stars);
  const lp = []; for (let i = 0; i < 140; i++) { const a = rnd(-1.0, 1.0) + Math.PI / 2, r = rnd(220, 270); lp.push(LX + 40 + Math.cos(a) * r, rnd(-6, 8), Math.sin(a) * r); }
  const lampG = new THREE.BufferGeometry(); lampG.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  const lampare = new THREE.Points(lampG, new THREE.PointsMaterial({ map: haloTex, color: new THREE.Color(0xffd27a).multiplyScalar(4), size: 4.5, fog: false, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); gL.add(lampare);
  // Profili irregolari a strati. Le isole lontane sono quinte del panorama.
  const islandMat = lam(0xf2eee6), islandUnder = lam(0xd8cfc0);
  const ledgeMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  // Stratificazione continua sulle pareti, con un bordo calcareo sotto il prato.
  const ledgeColors = [0xabb880, 0x92975f, 0x887663, 0xefd2ac, 0xd7b8a2,
    0x988598, 0xb4a1ac, 0x887d99, 0x655f81, 0x595879].map(c => new THREE.Color(c));
  function ledgeGeometry(seed, distant = false, meadow = false) {
    const n = distant ? 10 : 24, positions = [], colors = [], indices = [];
    const bands = [[0.93,0],[1,-0.05],[0.98,-0.105],[1.015,-0.14],[0.96,-0.29],
      [0.79,-0.41],[0.82,-0.46],[0.69,-0.73],[0.38,-1.02],[0.14,-1.34]];
    const layers = distant ? [0,1,3,5,7,9] : bands.map((_,i) => i);
    const color = new THREE.Color();
    for (const [j, layer] of layers.entries()) for (let i = 0; i < n; i++) {
      const [radius, y] = bands[layer], t = i / n * Math.PI * 2;
      const ridge = Math.sin(3*t + seed) + 0.6*Math.cos(5*t - seed);
      const flute = Math.sin(9*t + seed*3);
      // Fessure verticali e sporgenze sfalsate solo sulle pareti vicine.
      const wall = meadow && layer>=3 ? Math.min(1,(layer-2)*0.45) : 0;
      const split = wall*Math.pow(Math.max(0,Math.cos(5*t+seed+0.48*y)),6);
      const shelf = wall*(0.085*Math.sin(4*t+seed+y*5)+0.045*Math.cos(7*t-y*3));
      const width = radius * (1 + 0.09*ridge + 0.036*flute + 0.045*Math.sin(6*t + y*4) + shelf - 0.17*split);
      const height = y + 0.55*shelf - 0.042*split + 0.036*ridge + Math.abs(y)*(0.12*Math.sin(2*t + seed) + 0.05*flute);
      positions.push(Math.cos(t)*width + y*0.16*Math.sin(seed), height, Math.sin(t)*width + y*0.12*Math.cos(seed));
      color.copy(ledgeColors[layer]).multiplyScalar(0.88 + 0.08*ridge + 0.07*flute - 0.38*split + shelf);
      colors.push(color.r, color.g, color.b);
      if (j) {
        const previous = (j - 1) * n + i, following = (j - 1) * n + (i + 1) % n;
        indices.push(previous, following, previous + n, following, following + n, previous + n);
      }
    }
    const center = positions.length / 3;
    positions.push(0, 0.03, 0, -0.22*Math.sin(seed), -1.67, -0.17*Math.cos(seed));
    colors.push(0.51, 0.57, 0.25, 0.09, 0.085, 0.17);
    const last = center - n;
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n;
      indices.push(center, next, i, center + 1, last + i, last + next);
    }
    // Le macchie seguono i triangoli del prato e condividono la mesh della roccia.
    if (meadow) {
      const stone = new THREE.IcosahedronGeometry(1, 0);
      const point = new THREE.Vector3();
      const tint = new THREE.Color();
      function tuft(x, z, size, height, hex, angle, grass = false) {
        const sector = (Math.atan2(z,x) / (2*Math.PI) + 1) * n % n;
        const a = Math.floor(sector)*3, b = (a+3) % (3*n);
        const det = positions[a]*positions[b+2]-positions[b]*positions[a+2];
        const u = (x*positions[b+2]-z*positions[b])/det;
        const v = (z*positions[a]-x*positions[a+2])/det;
        if (u+v > 0.96) return;
        const y = 0.03*(1-u-v)+u*positions[a+1]+v*positions[b+1];
        const cs = Math.cos(angle), sn = Math.sin(angle);
        function vertex(dx,dy,dz) {
          indices.push(positions.length/3);
          positions.push(x+size*(dx*cs-dz*sn), y+height*dy, z+size*(dz*cs+dx*sn));
          tint.setHex(hex).multiplyScalar(0.74+0.38*dy);
          colors.push(tint.r,tint.g,tint.b);
        }
        if (grass) {
          for (let k=-1; k<=1; k++) {
            const base = k*0.35;
            vertex(base-0.25,-0.2,0);
            vertex(base+0.25,-0.2,0);
            vertex(k*0.95+0.23,1.2-0.34*Math.abs(k),0.29);
            const end = positions.length / 3;
            indices.push(end-1,end-2,end-3);
          }
        } else {
          for (let k=0; k<stone.attributes.position.count; k++) {
            point.fromBufferAttribute(stone.attributes.position,k);
            vertex(point.x,point.y+0.23,point.z*0.84);
          }
        }
      }
      for (let k=0; k<13; k++) {
        const t = seed+k*2.4, radius = 0.33+0.39*(0.5+0.5*Math.cos(k*4.1+seed));
        const x = radius*Math.cos(t), z = radius*Math.sin(t);
        const size = 0.062+0.023*Math.sin(t*3);
        const rock = k%3===0;
        tuft(x,z,size,size*(rock?0.57:0.86),rock?0xe1c6a5:0x507547,t);
        tuft(x+size*0.8,z+size*0.38,size*0.72,size*0.5,rock?0xb7a69a:0x86a04a,t+1);
        for (let j=0; j<5; j++) {
          const a = t+j*1.35;
          tuft(x+0.1*Math.cos(a),z+0.1*Math.sin(a),0.022,0.023+0.011*Math.cos(a),
            j%2?0xb9b954:0x77903c,a,true);
        }
      }
      // Fasci di foglie ancorati al labbro della parete, nella stessa mesh.
      for (let k=0; k<7; k++) {
        const i = (Math.floor(seed*5)+Math.round(k*n/7))%n;
        const t = i*2*Math.PI/n, cs = Math.cos(t), sn = Math.sin(t);
        const lip = (n+i)*3, edge = (3*n+i)*3;
        const reach = Math.max(...[lip,edge].map(p=>positions[p]*cs+positions[p+2]*sn));
        for (let branch=-1; branch<=1; branch++) {
          const length = (0.25+0.12*Math.sin(k*4+seed))*(1-0.42*Math.abs(branch));
          const start = positions.length/3;
          for (let j=0; j<=6; j++) {
            const u=j/6, w=(0.065-0.042*u)*(j%2?1:0.68);
            const offset=branch*(0.068+u*0.024)+0.014*Math.sin(j*2+k);
            const radial=j===0 ? positions[lip]*cs+positions[lip+2]*sn-0.085 : reach+0.026+0.012*Math.sin(j+branch);
            const y=positions[lip+1]+(j===0 ? 0.012 : 0.066)-u*length;
            for (let side=-1; side<=1; side++) {
              const d=radial+(side===0?0.029:0), lateral=offset+w*side;
              positions.push(cs*d-sn*lateral,y+(side===0?-0.028:0),sn*d+cs*lateral);
              tint.setHex(branch===0?0x54803e:0x849e44).multiplyScalar((1.22-0.56*u)*(side===0?1.12:0.8));
              colors.push(tint.r,tint.g,tint.b);
              if (j && side!==-1) {
                const b=start+3*j+side+1;
                indices.push(b-4,b-3,b-1,b-3,b,b-1);
              }
            }
          }
        }
      }
      stone.dispose();
    }
    const geo = new THREE.BufferGeometry().setIndex(indices);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals(); return geo;
  }
  const seeds = [0.8, 2.1, 4.3];
  const ledges = seeds.map(seed => ledgeGeometry(seed, false, true));
  const farLedges = seeds.map(seed => ledgeGeometry(seed, true));
  const floating = [], silhouettes = [];
  function floatIsland(x, y, z, r, i) {
    const g = new THREE.Group(); g.position.set(x, y, z); gL.add(g);
    const shapes = i < 3 ? ledges : farLedges;
    const rock = mesh(shapes[i % shapes.length], ledgeMat, 0, 0, 0, g);
    rock.scale.set(r, r, r * (0.72 + (i % 3) * 0.09)); rock.rotation.y = i * 0.31;
    rock.userData.noShadow = true;
    floating.push({ g, y, s: i * 1.75 }); return g;
  }
  // Tre gruppi composti intorno alla vista d'arrivo, a profondità diverse.
  const nearIsles = [[LX + 64, 2, -24, 8], [LX + 76, -6, 25, 10], [LX + 112, 6, -3, 10]];
  // Tre rami di chioma per pino, con geometrie condivise fra le isole.
  const pineWood = new THREE.BufferGeometry(), woodPoints = [], woodFaces = [];
  for (const [x0,y0,r0,x1,y1,r1] of [
    [0,-0.23,0.07,0.035,0.53,0.039], [0.03,0.43,0.04,-0.16,0.72,0.019],
    [0.03,0.44,0.04,0.2,0.78,0.021], [0.035,0.48,0.036,0.06,0.94,0.016]
  ]) {
    const base = woodPoints.length / 3;
    for (let k=0; k<5; k++) {
      const a=k*Math.PI*2/5, u=Math.cos(a), v=Math.sin(a);
      woodPoints.push(x0+r0*u,y0,r0*v, x1+r1*u,y1,r1*v);
      const b=base+k*2, next=base+((k+1)%5)*2;
      woodFaces.push(b,b+1,next, next,b+1,next+1);
    }
  }
  pineWood.setAttribute('position',new THREE.Float32BufferAttribute(woodPoints,3));
  pineWood.setIndex(woodFaces);
  pineWood.computeVertexNormals();
  const pineCrown = new THREE.IcosahedronGeometry(1,1);
  const lobes = pineCrown.attributes.position, leafTint = [];
  for (let k=0; k<lobes.count; k++) {
    const x=lobes.getX(k), y=lobes.getY(k), z=lobes.getZ(k);
    const ripple=0.1*Math.sin(5*x+3*z)+0.085*Math.cos(7*z-2*y);
    lobes.setXYZ(k,x*(1+ripple),y+0.65*ripple+0.09*x,z*(1+ripple));
    const light=0.81+0.31*y+ripple;
    leafTint.push(light,light,light);
  }
  pineCrown.setAttribute('color',new THREE.Float32BufferAttribute(leafTint,3));
  const barkMat=lam(0x79533c);
  const pineMat=new THREE.MeshStandardMaterial({roughness:0.89,vertexColors:true});
  const greens=[0x42755c,0x63894f,0x81994e].map(hex=>new THREE.Color(hex));
  for (const [x, y, z, r] of nearIsles) {
    const g = floatIsland(x, y, z, r, silhouettes.length);
    silhouettes.push(g);
    const cypress = new THREE.InstancedMesh(pineWood,barkMat,8);
    const crowns = new THREE.InstancedMesh(pineCrown,pineMat,24);
    const tree = new THREE.Object3D();
    for (let i=0; i<cypress.count; i++) {
      const t=i*2.4, radius=r*(0.32+(i%3)*0.13);
      const angle=t+silhouettes.length*1.7;
      const h=r*(0.18+(i%3)*0.052)*(1+0.12*Math.cos(angle));
      const tx=Math.cos(t)*radius, tz=Math.sin(t)*radius*0.68;
      tree.position.set(tx,0,tz);
      tree.rotation.set(0,angle,0);
      tree.scale.setScalar(h);
      tree.updateMatrix();
      cypress.setMatrixAt(i,tree.matrix);
      for (let level=0; level<3; level++) {
        const offset=h*[-0.16,0.2,0.06][level];
        const width=h*(0.245+0.037*Math.sin(angle+level));
        tree.position.set(tx+offset*Math.cos(angle),h*[0.72,0.78,0.94][level],tz-offset*Math.sin(angle));
        tree.scale.set(width,h*(level===2?0.19:0.16),width*0.88);
        tree.rotation.set(0,angle+level,0.12*Math.sin(angle+level));
        tree.updateMatrix();
        crowns.setMatrixAt(i*3+level,tree.matrix);
        crowns.setColorAt(i*3+level,greens[(i+silhouettes.length)%3]);
      }
    }
    cypress.userData.noShadow = crowns.userData.noShadow = true; g.add(cypress, crowns);
  }
  for (let i = 0; i < 16; i++) {
    const a = srnd(0, Math.PI * 2), r = srnd(70, 160);
    floatIsland(LX + 30 + Math.cos(a) * r, srnd(-10, 30), Math.sin(a) * r, srnd(3, 9), i + 3);
  }
  const distantBridge = mesh(new THREE.BoxGeometry(0.55, 0.08, 1), glow(0xffedbe, { transparent: true, opacity: 0.53, k: 1.9 }), 0, 0, 0, gL);
  const distantStart = new THREE.Vector3(), distantEnd = new THREE.Vector3();
  animated.push(t => {
    if (!gL.visible) return;
    for (const f of floating) f.g.position.y = f.y + Math.sin(t * 0.4 + f.s) * 0.42;
    distantStart.copy(silhouettes[0].position); distantStart.y += 0.12;
    distantEnd.copy(silhouettes[2].position); distantEnd.y += 0.12;
    distantBridge.position.copy(distantStart).lerp(distantEnd, 0.5);
    distantBridge.scale.z = distantStart.distanceTo(distantEnd);
    distantBridge.lookAt(distantEnd);
  });
  // Banchi di nubi morbidi in lontananza, raggruppati in un solo InstancedMesh.
  mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd8c8e3, fog: true }), LX, -45, 0, gL);
  const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial(), 120);
  clouds.userData.noShadow = true;
  const cloudColors = [0xf6e5ec, 0xd9cce7, 0xffead9, 0xc7bddc].map(hex => new THREE.Color(hex));
  const puff = new THREE.Object3D();
  for (let i = 0; i < 40; i++) {
    const radius = srnd(6, 14), x = LX + srnd(-150, 200), y = -34 + srnd(-3, 4), z = srnd(-180, 180);
    for (let j = 0; j < 3; j++) {
      puff.position.set(x + (j - 1) * radius * 0.8, y + (j === 1 ? 1.4 : 0), z + (j - 1) * 3);
      puff.scale.set(radius * (0.95 + j * 0.13), radius * (j === 1 ? 0.34 : 0.23), radius * 0.86);
      puff.rotation.y = Math.sin(i + j) * 1.9; puff.updateMatrix();
      clouds.setMatrixAt(i * 3 + j, puff.matrix);
      clouds.setColorAt(i * 3 + j, cloudColors[(i + j) % cloudColors.length]);
    }
  }
  gL.add(clouds);
  // Cumuli dipinti una volta, con base fredda e sommità in controluce.
  const wisps = Array.from({length:3}, (_,v)=>{
    const map = canvasTex(512,256,(ctx,w,h)=>{
      function tuft(x,y,r,stretch) {
        ctx.save();
        ctx.translate(x,y);
        ctx.scale(1,stretch);
        const shade = ctx.createRadialGradient(-r*.16,-r*.44,0,0,0,r);
        shade.addColorStop(0,'#fffef5');
        shade.addColorStop(.53,'#fff3e1');
        shade.addColorStop(.78,'rgba(201,211,239,.84)');
        shade.addColorStop(1,'rgba(183,198,236,0)');
        ctx.fillStyle=shade;
        ctx.fillRect(-r,-r,2*r,2*r);
        ctx.restore();
      }
      tuft(256,164,244,.23);
      for(let j=0;j<35;j++){
        const x=52+12*j+11*Math.sin(19*j+v);
        const arch=Math.exp(-((x-177-v*65)**2)/12500);
        const r=18+(23+48*arch)*(.62+.38*Math.cos(j*2.7+v));
        tuft(x,164-r*.76+12*Math.sin(5*j+v),r,.77+.22*Math.cos(j));
      }
      // Luce uniforme sulla massa per evitare anelli tra i singoli ciuffi.
      ctx.globalCompositeOperation='source-in';
      const light=ctx.createLinearGradient(235,66,249,217);
      light.addColorStop(0,'#fffdf3');
      light.addColorStop(.5,'#fff4e6');
      light.addColorStop(.81,'#d4d7f0');
      light.addColorStop(1,'rgba(195,202,240,0)');
      ctx.fillStyle=light;
      ctx.fillRect(0,0,w,h);
    });
    return new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,fog:false});
  });
  const highClouds = [
    [146,67,-164,118,47], [196,44,-105,86,24], [180,16,-109,118,30],
    [192,91,-39,81,22], [177,74,152,134,54], [175,39,85,110,32],
    [89,24,181,137,40], [155,86,211,109,36], [188,6,6,166,24]
  ].map(([x,y,z,w,h],i)=>{
    const bank = new THREE.Sprite(wisps[i%3]);
    bank.scale.set(w,h,1);
    bank.position.set(LX+x,y,z);
    gL.add(bank);
    return {bank,z};
  });
  const nightMist = new THREE.Color(0x61548d), dayMist = new THREE.Color(0xfff2e7);


  // --- la spiaggia di sale: granelli che brillano di luce propria ---
  // Cristalli di sale: colore, rilievo e rugosità condividono la stessa trama.
  const grainSize = 128;
  const grainRelief = new Uint8Array(grainSize * grainSize);
  const grainGloss = new Uint8Array(grainRelief.length * 4);
  const saltTex = canvasTex(grainSize, grainSize, (g, w, h) => {
    const n = 7;
    const points = Array.from({ length: n * n }, (_, i) => [
      0.12 + ((i * 43 + 17) % 97) / 130,
      0.12 + ((i * 59 + 31) % 101) / 145,
      (i * 49 % 71) / 71
    ]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x * n / w, v = y * n / h, col = Math.floor(u), row = Math.floor(v);
      let nearest = Infinity, next = Infinity, shade = 0;
      for (let j = row - 1; j <= row + 1; j++) for (let i = col - 1; i <= col + 1; i++) {
        const [px, py, tone] = points[((j + n) % n) * n + (i + n) % n];
        const d = (i + px - u) ** 2 + (j + py - v) ** 2;
        if (d < nearest) { next = nearest; nearest = d; shade = tone; }
        else next = Math.min(next, d);
      }
      const seam = Math.min(1, (next - nearest) * 7);
      const fleck = ((x * 167 + y * 251 + x * y * 13) % 97) / 97;
      const light = Math.round(211 + 17 * seam + 10 * shade + 13 * fleck);
      g.fillStyle = `rgb(${light + 3},${light + 2},${light})`;
      g.fillRect(x, y, 1, 1);
      const index = y * w + x;
      grainRelief[index] = Math.round(28 + 143 * seam + 55 * fleck);
      grainGloss.set([255, Math.round(86 + (1 - seam) * 100 + fleck * 30), 255, 255], index * 4);
    }
  });
  const reliefRGBA = new Uint8Array(grainRelief.length * 4);
  grainRelief.forEach((v, i) => reliefRGBA.set([v, v, v, 255], i * 4));
  const saltBump = new THREE.DataTexture(reliefRGBA, grainSize, grainSize);
  const saltRoughness = new THREE.DataTexture(grainGloss, grainSize, grainSize);
  saltBump.flipY = saltRoughness.flipY = true;
  for (const texture of [saltTex, saltBump, saltRoughness]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(10, 7);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }
  const saltSurface = new THREE.MeshStandardMaterial({
    color: 0xfff8f2, map: saltTex, bumpMap: saltBump, bumpScale: 0.017,
    roughnessMap: saltRoughness, roughness: 0.88,
    emissive: 0xe7dff4, emissiveIntensity: 0.085
  });
  const beach = mesh(new THREE.CylinderGeometry(19, 15, 3, 32).scale(1, 1, 0.62), saltSurface, LX, -1.5, 2, gL);
  beach.name = 'Spiaggia di sale bianco';
  beach.userData.ground = true;
  // Bassi mucchi di sale accanto alle ceste, nella zona delle raccoglitrici.
  const saltHeaps = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1), saltSurface, 15);
  saltHeaps.name = 'Sale raccolto accanto alle ceste';
  saltHeaps.userData.noShadow = true;
  const heap = new THREE.Object3D();
  for (let i = 0; i < saltHeaps.count; i++) {
    const row = Math.floor(i / 5), offset = i % 5 - 2;
    heap.position.set(LX + [-4, 3.5, 8][row] + offset * 0.26,
      -0.035, -2.55 + Math.cos(i * 2.4) * 0.36);
    heap.scale.set(0.31 + (i % 3) * 0.08, 0.12 + (i % 4) * 0.035, 0.29);
    heap.rotation.y = i * 2.4;
    heap.updateMatrix();
    saltHeaps.setMatrixAt(i, heap.matrix);
  }
  gL.add(saltHeaps);

  const quartzGeometry = new THREE.CylinderGeometry(0.13, 0.26, 0.85, 5);
  const quartzTip = quartzGeometry.attributes.position;
  for (let i = 0; i < quartzTip.count; i++) if (quartzTip.getY(i) > 0) {
    quartzTip.setXYZ(i, quartzTip.getX(i) * 0.12, 0.68, quartzTip.getZ(i) * 0.12);
  }
  quartzGeometry.computeVertexNormals();
  const quartzMaterial = new THREE.MeshPhysicalMaterial({
    flatShading: true, roughness: 0.33, clearcoat: 0.55,
    emissive: 0x332448, emissiveIntensity: 0.6
  });
  const quartzSounds=[];
  function addQuartzClusters(name, centers, palette) {
    quartzSounds.push(...centers);
    const shards = new THREE.InstancedMesh(quartzGeometry, quartzMaterial, centers.length * 7);
    const shard = new THREE.Object3D();
    centers.forEach(([x, z, size], cluster) => {
      for (let i = 0; i < 7; i++) {
        const t = i * 2.4 + cluster;
        const height = size * (i === 0 ? 1 : 0.35 + (i % 3) * 0.14);
        const spread = i === 0 ? 0 : size * (0.25 + 0.045 * i);
        shard.position.set(x + Math.cos(t) * spread, height * 0.27, z + Math.sin(t) * spread);
        shard.rotation.set(Math.sin(t) * 0.38, t, Math.cos(t) * 0.34);
        shard.scale.set(height * 0.8, height, height * 0.8);
        shard.updateMatrix();
        shards.setMatrixAt(cluster * 7 + i, shard.matrix);
        shards.setColorAt(cluster * 7 + i, palette[(cluster + i) % palette.length]);
      }
    });
    shards.name = name;
    shards.userData.noShadow = true;
    gL.add(shards);
  }
  addQuartzClusters('Cristalli sulla spiaggia di sale',
    [[LX - 9, -5, 0.84], [LX - 3, -6.5, 0.65], [LX + 5.2, -6.7, 0.95],
      [LX + 12.5, -4.5, 1.05], [LX + 7, 8.6, 0.85], [LX - 3, 9.6, 0.74]],
    [0xdde8fd, 0xafd9ef, 0xe9c5e5].map(hex => new THREE.Color(hex)));
  const under = mesh(ledgeGeometry(seeds[1]), ledgeMat, LX, -2.35, 2, gL);
  under.scale.set(15.3, 14.8, 9.5); under.userData.noShadow = true;
  {
    const sp2 = []; for (let i = 0; i < 700; i++) { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * 18; sp2.push(LX + Math.cos(a) * r, 0.03, 2 + Math.sin(a) * r * 0.6); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp2, 3));
    const glints = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xfff6d8, size: 0.09, transparent: true })); gL.add(glints);
    glints.material.map = haloTex; glints.material.depthWrite = false;
    glints.material.opacity = 0.66;
  }
  edge(LX, 2, 18.2, 11.2, [0, -Math.PI / 2]); // varchi: il ponte di luce (est) e il ponte sospeso (sud)
  // la fila delle ceste vuote e le vecchie rocce con le rune, piantate nel sale
  for (let x = LX - 10; x <= LX + 10; x += 2.2) { mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.45, 8), lam(0xb08a52), x, 0.22, -3.6, gL); solidR(x, -3.6, 0.35); }
  const runeRocks = [[LX - 12, 5], [LX - 7, 7.5], [LX + 6, 7.2], [LX + 11, 4.5], [LX - 13, -1], [LX + 12.5, -2.4]];
  runeRocks.forEach(([x, z], i) => {
    const r = mesh(new THREE.DodecahedronGeometry(0.75, 0), lam(0x9a948a), x, 0.4, z, gL); r.scale.y = 1.5; solidR(x, z, 0.7);
    const t = canvasTex(128, 128, (g) => { g.clearRect(0, 0, 128, 128); drawRune(g, ['vento', 'roccia', 'acqua', 'luce'][i % 4], 20, 20, 88, '#ffe6a8', 7); });
    const s = sign(0.55, 0.55, t, x, 0.7, z + (z > 2 ? -0.72 : 0.72), z > 2 ? Math.PI : 0, gL); s.material.blending = THREE.AdditiveBlending;
  });
  add({ id: 'rocce', name: 'Le rocce con le rune', pos: [LX - 7, 0.8, 6.8], radius: 2, markerY: 2.0, desc: 'Segnano fin dove arriva la marea di luce.',
    open: () => [h('h2', {}, 'Le rocce con le rune'), h('p', {}, 'Tra una cesta e l\'altra spuntano vecchie rocce piantate nel sale, segnate da rune. Segnano fin dove arriva ogni marea. Il sale le ha in parte consumate.')] });
  // le raccoglitrici del sale, e l'anziana
  npc('raccoglitrice', LX - 4, -1.6, Math.PI * 0.1, { parent: gL }); npc('raccoglitrice', LX + 3.5, -1.2, -Math.PI * 0.2, { parent: gL, lines: ['♪ «C\'era una riva sola e una sola marea: di là le reti, di qua le ceste, e a tutti buona marea.» ♪'] }); npc('raccoglitrice', LX + 8, -1.4, -Math.PI * 0.6, { parent: gL });
  solidR(LX - 4, -1.6, 0.4); solidR(LX + 3.5, -1.2, 0.4); solidR(LX + 8, -1.4, 0.4);
  npc('anziana', LX + 1, 5.6, Math.PI * 0.95, { parent: gL, lines: ['«Buona marea.»', '«Le chiamiamo maree di luce.»', '«Domani vado al mercato di Solaria, da mia figlia. Volevo portarle il sale buono.»'] }); solidR(LX + 1, 5.6, 0.45);
  add({ id: 'anziana', name: "L'anziana del sale", pos: [LX + 1, 1, 5.6], radius: 2.2, markerY: 2.6, desc: 'Raccoglie il sale a manciate, senza fretta.', secret: 'canzone',
    open: () => [h('h2', {}, "L'anziana del sale"), h('p', { class: 'quote' }, '«Buona marea.»'),
      h('p', {}, 'Ha le mani screpolate come quelle dei pescatori di Marechiaro. Spiega che due volte al giorno la luce aumenta, come da voi sale la marea. Poi si ritira, e dove è passata lascia il sale di luce: sulle terrazze, sui tetti, sui rami degli alberi.'),
      h('p', { class: 'quote' }, '«Le chiamiamo maree di luce.»'),
      h('p', { class: 'quote' }, '«Domani vado al mercato di Solaria, da mia figlia. Volevo portarle il sale buono.»'),
      h('p', {}, 'Poco più in là, le raccoglitrici cantano mentre riempiono le ceste, con le stesse parole che tornano a ogni giro:'),
      h('p', { class: 'quote' }, 'C\'era una riva sola e una sola marea: di là le reti, di qua le ceste, e a tutti buona marea.'),
      h('p', { class: 'muted' }, `La prossima marea di luce arriva tra ${Math.ceil(tideState().next / 60)} minuti. Restate sulla spiaggia per vederla.`)] });
  // l'arco di luce per tornare alla Grotta dei Sussurri
  const backArch = new THREE.Group(); backArch.position.set(LX - 14, 0, 2); backArch.rotation.y = Math.PI / 2; gL.add(backArch);
  mesh(new THREE.TorusGeometry(1.9, 0.1, 8, 36, Math.PI), glow(0xfff4d8, { k: 1.5 }), 0, 0, 0, backArch);
  const backPortal = mesh(new THREE.CircleGeometry(1.8, 30, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x7ab8e0, transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 0, 0, 0, backArch);
  animated.push(t => { if (gL.visible) backPortal.material.opacity = 0.4 + Math.sin(t * 2) * 0.15; });
  add({ id: 'arco-ritorno', name: "L'arco di luce", pos: [LX - 13.6, 1, 2], radius: 2, markerY: 2.6, desc: 'Riporta alla Grotta dei Sussurri.',
    open: () => [h('h2', {}, "L'arco di luce"), h('p', {}, 'Il portale conosce una sola strada: quella che riporta alla Grotta dei Sussurri.'), h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.travel('grottaDaLuminos') }, 'Torna nella grotta'))] });

  // --- la marea di luce: ogni 4 minuti risale la spiaggia e lascia il sale ---
  const tideMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const tide = mesh(new THREE.PlaneGeometry(6, 14), tideMat, LX - 18, 0.6, 2, gL); tide.rotation.y = Math.PI / 2;
  const tideFloor = mesh(new THREE.PlaneGeometry(1, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), LX - 18, 0.05, 2, gL);
  const saltPatches = [[-11, -1.6], [-8, 2.2], [-4.3, 4], [-0.5, 1.3], [3.8, 3.7], [8, 0.8], [11, -0.5]];
  const saltGrains = saltPatches.flatMap(([x, z]) => Array.from({ length: 60 }, () => {
    const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random());
    return [LX + x + Math.cos(a) * r * 2, 0.035 + Math.random() * 0.045, z + Math.sin(a) * r * 1.05];
  })).sort((a, b) => a[0] - b[0]);
  const NS = saltGrains.length, saltP = Float32Array.from(saltGrains.flat());
  const newSalt = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(saltP, 3)), new THREE.PointsMaterial({ color: 0xffe08a, size: 0.14, transparent: true, opacity: 0 })); gL.add(newSalt);
  let lastTide = false, tideFront = LX - 18, localTide = null;
  animated.push(() => {
    const st = localTide ?? tideState();
    if (st.on) {
      const f = st.t / 9, front = LX - 18 + f * 34;
      tide.position.x = front; tideMat.opacity = Math.sin(f * Math.PI) * 0.55; tide.scale.y = 1 + Math.sin(f * Math.PI) * 0.4;
      tideFloor.position.x = (LX - 18 + front) / 2; tideFloor.scale.x = Math.max(0.01, front - (LX - 18)); tideFloor.material.opacity = Math.sin(f * Math.PI) * 0.35;
      tideFront = front; newSalt.material.opacity = 0.9;
      if (!lastTide && !localTide) hooks.tide?.();
    } else { tideMat.opacity = 0; tideFloor.material.opacity = 0; newSalt.material.opacity = st.t < 0 ? 0.18 + (st.t + 3) * 0.14 : Math.max(0, 0.9 - (st.t - 9) / 60); }
    // il sale nuovo compare solo dove la marea è già passata
    newSalt.geometry.setDrawRange(0, st.on ? Math.floor(NS * Math.min(1, (tideFront - (LX - 18)) / 34)) : NS);
    lastTide = st.on;
  });

  // --- ponti di luce: sotto i passi si allarga una piccola onda di colore ---
  // I ponti «comparivano sotto i piedi solo quando servivano»: da lontano se ne intuisce appena la traccia,
  // vicino al giocatore le lastre di luce si accendono una dopo l'altra.
  // Cavo, montanti e gemme in un solo elemento per lato.
  const cableProfile=[0.94, 0.813, 0.723, 0.668, 0.65, 0.668, 0.723, 0.813, 0.94];
  const railMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,emissive:0x201c24});
  // Una lieve oscillazione in alto lascia fermi il piano e i piedi dei montanti.
  const railClock={value:0};
  railMat.onBeforeCompile=shader=>{
    shader.uniforms.railClock=railClock;
    shader.vertexShader='uniform float railClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.x+=.018*smoothstep(.03,.85,position.y)*sin(railClock*1.35+position.z*.72);
    `);
  };
  animated.push(t=>{if(gL.visible)railClock.value=t;});
  function lightRail(length,spans){
    const pts=[],rgb=[],idx=[];
    const tint=new THREE.Color();
    function point(x,y,z,hex){
      pts.push(x,y,z);
      tint.setHex(hex);
      rgb.push(tint.r,tint.g,tint.b);
    }
    function ring(x,y,z,vertical,size,hex,join){
      const offset=pts.length/3, sides=3;
      for(let j=0;j<sides;j++){
        const a=j*Math.PI*2/sides+(vertical?Math.PI/4:0);
        const u=Math.cos(a)*size,v=Math.sin(a)*size;
        point(x+u,y+(vertical?0:v),z+(vertical?-v:0),hex);
        if(join){
          const b=offset+j,c=offset+(j+1)%sides;
          idx.push(b-sides,c-sides,b,c-sides,c,b);
        }
      }
    }
    const step=length/spans;
    for(let i=0;i<=spans;i++){
      const z=step*i-length/2;
      // Zoccolo in bronzo, fusto smaltato e terminale di cristallo.
      ring(0,-.08,z,true,.137,0x714833,false);
      ring(0,.13,z,true,.119,0xffd17c,true);
      ring(0,.18,z,true,.069,0x367580,true);
      ring(0,.81,z,true,.065,0x285065,true);
      ring(0,.95,z,true,.124,0xffe6a1,true);
      ring(0,1.04,z,true,.092,0x53e8ff,true);
      ring(0,1.21,z,true,.004,0xeaffff,true);
      if(i===spans)continue;
      // La corda dorata e quella di sostegno condividono i montanti.
      cableProfile.forEach((y,j)=>{
        if(j%2===0)ring(0,y,z+j*step/8,false,.038,j%4?0xd29352:0xffe6a1,j>0);
      });
      for(let j=0;j<=4;j++){
        const u=j/4;
        ring(0,.61-.34*4*u*(1-u),z+u*step,false,.023,0x638269,j>0);
      }
      // Piccole foglie a coppie alterne concentrate vicino agli attacchi.
      for(let j=0;j<6;j++){
        const side=j%2?1:-1, u=j<3?.055+j*.073:.938-(j-3)*.07;
        const h=.61-1.02*Math.min(u,1-u),p=z+step*u;
        const size=.105+.034*Math.sin(i*2.7+j*3.8);
        const k=pts.length/3;
        point(0,h,p,0x315c51);
        point(side*size*.5,h-.05,p-.068,0x639e69);
        point(side*size,h-size*1.48,p+.047,0xc0e893);
        point(side*size*.43,h-.098,p+.074,0x52947a);
        idx.push(k,k+1,k+2,k,k+2,k+3);
      }
    }
    const geo=new THREE.BufferGeometry().setIndex(idx);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    return geo;
  }
  const slab=new THREE.Shape();
  const corners=[[-.42,-.38],[.42,-.38],[.5,-.29],[.5,.29],[.42,.38],[-.42,.38],[-.5,.29],[-.5,-.29]];
  corners.forEach(([x,y],i)=>i?slab.lineTo(x,y):slab.moveTo(x,y));
  slab.closePath();
  const tileGeo = new THREE.ExtrudeGeometry(slab,{depth:.06,bevelEnabled:false}).translate(0,0,-.03).rotateX(-Math.PI/2), tileMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const bridgeTiles = [], tileCol = new THREE.Color(), tileBase = new THREE.Color(0xffdf9f);
  const lightBridge = (x0, z0, x1, z1, w, trace = 0) => {
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz), ry = Math.atan2(dx, dz);
    const b = mesh(new THREE.BoxGeometry(w, 0.1, len), new THREE.MeshBasicMaterial({ color: 0xffdfad, transparent: true, opacity: 0.20, depthWrite: false }), (x0 + x1) / 2, -0.06, (z0 + z1) / 2, gL); b.rotation.y = ry; b.userData.noShadow = true;
    const rail=lightRail(len,Math.ceil(len/3.5));
    for (const s of [-1, 1]) { const r = mesh(rail, railMat, (x0 + x1) / 2 + Math.cos(ry) * s * w / 2, 0, (z0 + z1) / 2 - Math.sin(ry) * s * w / 2, gL); r.rotation.y = ry; }
    const n = Math.ceil(len / 0.82), im = new THREE.InstancedMesh(tileGeo, tileMat, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), sc = new THREE.Vector3(w * 0.96, 1, 1), pos = [];
    for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, p = new THREE.Vector3(x0 + dx * k, 0.0, z0 + dz * k); pos.push(p); im.setMatrixAt(i, m4.compose(p, q, sc)); im.setColorAt(i, tileCol.setScalar(0)); }
    im.frustumCulled = false; gL.add(im); bridgeTiles.push({ im, pos, trace, lv: new Float32Array(n).fill(trace) });
    return b;
  };
  animated.push((t, dt, ctx) => {
    if (!gL.visible || !ctx?.me) return;
    for (const B of bridgeTiles) {
      for (let i = 0; i < B.pos.length; i++) {
        const d = Math.hypot(B.pos[i].x - ctx.me.x, B.pos[i].z - ctx.me.z), want = d < 4.5 ? 1 : d < 7 ? (7 - d) / 2.5 : 0;
        B.lv[i] += (want - B.lv[i]) * Math.min(1, dt * (want > B.lv[i] ? 9 : 2.5));
        const shimmer = 0.85 + Math.sin(t * 3 + i * 0.7) * 0.15;
        B.im.setColorAt(i, tileCol.copy(tileBase).multiplyScalar(Math.max(B.trace, B.lv[i]) * (B.trace ? 1.12 : 0.75) * shimmer));
      }
      B.im.instanceColor.needsUpdate = true;
    }
  });
  lightBridge(LX + 13.5, 2, LX + 28.5, 2, 2, 0.26);
  lightBridge(LX + 39, -7.5, LX + 39, -22, 2);
  lightBridge(LX + 39, 12.4, LX + 39, 20.2, 2);
  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.25, 0.34, 24).rotateX(-Math.PI / 2);
  function footRing(x, z, color) {
    let r = rings.find(o => o.t <= 0);
    if (!r) { if (rings.length > 24) return; r = { m: new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), t: 0 }; scene.add(r.m); rings.push(r); }
    r.m.material.color.set(color); r.m.position.set(x, 0.07, z); r.t = 1.1; r.m.visible = true;
  }
  animated.push((t, dt) => { for (const r of rings) { if (r.t <= 0) continue; r.t -= dt; const k = 1 - r.t / 1.1; r.m.scale.setScalar(1 + k * 4); r.m.material.opacity = (1 - k) * 0.8; if (r.t <= 0) r.m.visible = false; } });

  // --- i Giardini Sospesi: terrazze di cristallo a diverse altezze ---
  const GXL = LX + 39, GZ = 2.2;
  // Tessere periodiche esportate dal campione Blender su un quadrato di 9 metri.
  const pavingCells=[
    [[67,51],[16,55],[0,36],[-9,5],[66,-20],[90,26],[90,31]],
    [[65,123],[23,122],[16,56],[67,51]],
    [[72,216],[3,164],[0,140],[23,124],[65,125],[75,128],[97,176]],
    [[3,164],[71,216],[67,246],[7,261],[-4,253],[-16,223]],
    [[65,333],[5,335],[8,263],[68,248],[81,260],[90,296]],
    [[77,407],[10,359],[2,340],[5,336],[65,334],[89,379]],
    [[10,360],[76,408],[76,435],[3,425]],
    [[65,491],[-9,515],[-10,515],[-14,435],[3,427],[76,436],[83,449]],
    [[137,80],[92,31],[92,26],[160,-4],[171,12],[173,60]],
    [[76,126],[66,123],[68,52],[91,32],[136,81],[134,84]],
    [[147,179],[99,175],[77,127],[135,85],[166,150]],
    [[164,243],[82,258],[69,246],[74,217],[99,177],[147,181],[154,195]],
    [[129,316],[92,295],[83,259],[165,244],[166,245]],
    [[90,378],[66,334],[91,296],[129,318],[148,342],[145,353]],
    [[116,450],[85,448],[78,435],[78,408],[91,380],[145,354],[169,399]],
    [[160,507],[92,537],[67,492],[85,450],[116,452],[158,485]],
    [[229,77],[175,60],[172,12],[232,-1],[240,7],[236,72]],
    [[207,142],[167,150],[136,85],[138,82],[174,62],[228,79],[226,108]],
    [[216,191],[156,194],[149,180],[167,151],[207,143],[225,174]],
    [[211,263],[167,243],[166,242],[156,194],[216,191],[216,260]],
    [[149,341],[130,317],[166,245],[210,265],[206,311]],
    [[216,412],[170,399],[147,354],[150,342],[207,312],[235,344],[235,388]],
    [[159,484],[117,451],[170,400],[216,414],[221,443],[216,451]],
    [[231,510],[172,523],[162,507],[160,485],[217,452]],
    [[304,71],[237,72],[242,7],[292,-9],[317,5]],
    [[283,152],[228,108],[230,79],[237,74],[304,73],[308,76],[310,116]],
    [[227,173],[208,143],[228,109],[282,153],[281,183]],
    [[259,250],[217,260],[217,191],[226,175],[280,184],[288,197]],
    [[284,328],[237,343],[208,311],[213,265],[218,262],[260,252],[303,290]],
    [[301,397],[237,388],[237,344],[284,329],[313,367]],
    [[277,458],[223,442],[218,414],[237,390],[301,398],[313,422]],
    [[292,502],[241,517],[233,510],[218,452],[222,444],[277,459]],
    [[348,77],[309,75],[306,71],[318,5],[355,-12],[375,8],[390,41]],
    [[349,144],[311,116],[309,76],[348,79],[388,117]],
    [[346,201],[290,196],[282,183],[284,153],[311,117],[348,145]],
    [[304,289],[261,251],[290,198],[346,203],[359,213],[365,241],[309,288]],
    [[351,325],[310,289],[366,242],[385,260]],
    [[314,366],[285,329],[304,291],[309,290],[350,326],[361,349]],
    [[359,438],[314,421],[302,397],[315,367],[361,350],[365,352],[380,387]],
    [[354,498],[317,515],[293,502],[278,459],[314,423],[358,440],[367,459]],
    [[467,5],[424,57],[391,40],[376,8],[451,-7]],
    [[438,121],[389,117],[349,78],[390,42],[424,58],[438,121]],
    [[422,175],[361,211],[347,201],[349,145],[389,118],[438,123],[438,123]],
    [[419,276],[386,259],[367,241],[362,213],[423,176],[444,206]],
    [[366,350],[362,348],[351,325],[385,261],[418,278],[423,283],[423,291],[414,318]],
    [[447,390],[382,386],[367,351],[415,319],[452,377]],
    [[423,456],[369,458],[360,439],[382,387],[447,391],[454,417]],
    [[451,504],[376,519],[356,499],[370,460],[423,458]],
    [[500,5],[501,6],[510,36],[440,120],[426,58],[468,6]],
    [[511,37],[526,56],[534,122],[511,138],[441,122],[440,121],[440,121]],
    [[510,140],[513,164],[495,222],[446,205],[424,176],[440,124]],
    [[495,224],[506,254],[425,281],[420,276],[445,206]],
    [[507,256],[518,263],[515,335],[512,339],[501,341],[425,290],[425,283]],
    [[453,377],[416,319],[425,291],[501,342]],
    [[513,341],[521,360],[514,425],[497,434],[456,417],[449,391],[454,378],[502,343]],
    [[496,435],[500,515],[468,516],[452,503],[424,457],[456,418]]
  ];
  const crystalTex=canvasTex(512,512,(g,w,h)=>{
    g.fillStyle='#817e93';
    g.fillRect(0,0,w,h);
    const stone=['#e3d8c6','#c1ccda','#d5d4de','#b9ccd1','#ded4da','#e5ddcf','#cfc8d7'];
    pavingCells.forEach((cell,i)=>{
      const path=new Path2D();
      const last=cell[cell.length-1];
      path.moveTo((last[0]+cell[0][0])/2,(last[1]+cell[0][1])/2);
      cell.forEach(([x,y],j)=>{
        const [u,v]=cell[(j+1)%cell.length];
        const [px,py]=cell[(j+cell.length-1)%cell.length];
        path.lineTo(.86*x+.14*px,.86*y+.14*py);
        path.quadraticCurveTo(x,y,.86*x+.14*u,.86*y+.14*v);
      });
      path.closePath();
      const xs=cell.map(p=>p[0]),ys=cell.map(p=>p[1]);
      const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
      const wash=g.createLinearGradient(left,top,right,bottom);
      wash.addColorStop(0,'#f5eede');
      wash.addColorStop(.38,stone[(i*3+Math.floor(i/7))%stone.length]);
      wash.addColorStop(1,'#aaaac0');
      for(const dx of [-w,0,w])for(const dy of [-h,0,h]){
        if(right+dx<0||left+dx>w||bottom+dy<0||top+dy>h)continue;
        g.save();
        g.translate(dx,dy);
        g.fillStyle=wash; g.fill(path);
        g.clip(path);
        g.strokeStyle='#77718388';g.lineWidth=4;g.stroke(path);
        g.translate(1.3,1.3);
        g.strokeStyle='#fffbecaa';g.lineWidth=2;g.stroke(path);
        g.restore();
      }
    });
  });
  crystalTex.wrapS=crystalTex.wrapT=THREE.RepeatWrapping;
  function pave(geo){
    const {position,normal,uv}=geo.attributes;
    const circular=geo.type==='CylinderGeometry';
    const tint=new THREE.Color(),colors=[];
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i);
      if(Math.abs(normal.getY(i))>.9)uv.setXY(i,x/9,-z/9);
      else uv.setXY(i,uv.getX(i)*3,position.getY(i)/9);
      const angle=Math.atan2(z,x);
      tint.setHex(0xffffff);
      if(circular && Math.hypot(x,z)>.1){
        const moss=.76+.13*Math.cos(5*angle)+.09*Math.sin(3*angle);
        tint.lerp(new THREE.Color(0x578544),normal.getY(i)>.9?moss:moss*.68);
      }
      colors.push(tint.r,tint.g,tint.b);
    }
    // Un anello interno limita il muschio al bordo, senza altre texture.
    if(circular){
      const attrs=[position,normal,uv],data=attrs.map(attr=>Array.from(attr.array));
      const indices=[],inner=new Map();
      function inset(i){
        if(inner.has(i))return inner.get(i);
        const t=Math.atan2(position.getZ(i),position.getX(i));
        const factor=(geo.parameters.radiusTop>9 ? .81 : .59)+.08*Math.sin(4*t+1);
        const k=data[0].length/3;
        const x=position.getX(i)*factor,z=position.getZ(i)*factor;
        data[0].push(x,position.getY(i),z);
        data[1].push(0,1,0);data[2].push(x/9,-z/9);
        colors.push(1,1,1);
        inner.set(i,k);
        return k;
      }
      const f=geo.index.array;
      for(let j=0;j<f.length;j+=3){
        const a=f[j],b=f[j+1],c=f[j+2];
        if(normal.getY(a)<.9){indices.push(a,b,c);continue;}
        const u=inset(a),v=inset(b);
        indices.push(u,v,c,a,b,v,a,v,u);
      }
      geo.clearGroups();
      geo.setIndex(indices);
      ['position','normal','uv'].forEach((key,i)=>geo.setAttribute(key,new THREE.Float32BufferAttribute(data[i],attrs[i].itemSize)));
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    return geo;
  }
  const terraceMat=new THREE.MeshStandardMaterial({
    vertexColors:true,map:crystalTex,bumpMap:crystalTex,bumpScale:.036,roughness:.72,
    emissive:0x382d50,emissiveIntensity:.42
  });
  addQuartzClusters('Cristalli dei Giardini Sospesi',
    [[GXL - 5, GZ - 7, 0.87], [GXL + 2, GZ - 8, 0.91],
      [GXL + 6, GZ + 6.7, 0.92], [GXL - 6, GZ + 6.3, 0.72]],
    [0xbde9d5, 0xb2c2f4, 0xe2c1fa].map(hex => new THREE.Color(hex)));
  // La fascia superiore entra nel bordo esistente. La parte inferiore si
  // spezza in speroni decentrati senza alterare la quota dei percorsi.
  function gardenRock(radius,height,seed,depth=1,n=18) {
    const vertices=[], shades=[], faces=[];
    const layers=[[.96,0,0x5d9561],[1.04,.055,0x396b58],[1,.11,0xd3aa8c],
      [.95,.23,0x99828c],[.76,.29,0x827693],[.83,.34,0xbcabc5],
      [.65,.55,0x857997],[.46,.63,0x615c81],[.22,.84,0x514c71]];
    const color=new THREE.Color();
    for(const [j,[width,d,c]] of layers.entries())for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      const crag=Math.sin(5*a+seed)+.56*Math.cos(3*a-seed);
      const ragged=Math.min(1,d*5);
      const r=width*(1+(.034+.078*ragged)*crag+.053*ragged*Math.sin(7*a+j));
      const fall=d*(1+.14*Math.sin(3*a+seed)+.085*crag);
      vertices.push(radius*(r*Math.cos(a)+d*.24*Math.cos(seed)),height*(.5-fall),
        depth*radius*(r*Math.sin(a)+d*.23*Math.sin(seed)));
      color.setHex(c).multiplyScalar(.88+.125*crag);
      shades.push(color.r,color.g,color.b);
      if(j){
        const b=(j-1)*n+i, next=(j-1)*n+(i+1)%n;
        faces.push(b,next,b+n,next,next+n,b+n);
      }
    }
    const last=vertices.length/3, ring=last-n;
    vertices.push(0,height*.5,0,radius*.29*Math.cos(seed),-height*.49,depth*radius*.26*Math.sin(seed));
    shades.push(.29,.34,.19,.075,.06,.14);
    for(let i=0;i<n;i++){
      const next=(i+1)%n;
      faces.push(last,next,i,last+1,ring+i,ring+next);
    }
    // Speroni di Blender nello stesso disegno del nucleo. Il bordo calpestabile resta invariato.
    const crags=n>=18 && artGeometry('Scogli');
    if(crags){
      const offset=vertices.length/3, p=crags.attributes.position,c=crags.attributes.color;
      const cs=Math.cos(seed),sn=Math.sin(seed);
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),y=p.getY(i);
        const scale=1+.054*Math.sin(seed+6*x-4*z);
        vertices.push(radius*(cs*x-sn*z)*scale,height*(y+.047*(.5-y)*Math.sin(7*z+seed)),depth*radius*(sn*x+cs*z)*scale);
        shades.push(c.getX(i),c.getY(i),c.getZ(i));
      }
      for(const i of crags.index.array)faces.push(offset+i);
    }
    const geo=new THREE.BufferGeometry().setIndex(faces);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
    geo.computeVertexNormals();
    return geo.rotateX(Math.PI);
  }
  mesh(pave(new THREE.CylinderGeometry(12.5, 11, 1.2, 12).scale(1, 1, 0.9)), terraceMat, GXL, -0.6, GZ, gL);
  mesh(gardenRock(11,18,1.3,.9), ledgeMat, GXL, -10, GZ, gL).rotation.x = Math.PI;
  // Rosetta modellata in Blender. Assi Z verticale e Y verso il fondo.
  const rosetteVerts=[
    [0.0,0.0,-0.014],[0.365,-0.15,0.255],[0.324,0.0,0.313],[0.365,0.15,0.255],
    [0.83,0.0,0.34],[-0.0,0.0,-0.018],[-0.116,0.31,0.335],[-0.193,0.176,0.411],
    [-0.319,0.089,0.335],[-0.494,0.453,0.447],[0.0,0.0,-0.022],[-0.13,-0.237,0.415],
    [0.017,-0.198,0.509],[0.169,-0.21,0.415],[0.045,-0.508,0.553],[0.0,0.0,-0.026],
    [0.213,0.031,0.495],[0.083,0.108,0.607],[-0.025,0.213,0.495],[0.213,0.278,0.66],
    [0.0,-0.0,-0.014],[-0.386,0.084,0.255],[-0.319,-0.056,0.313],[-0.333,-0.211,0.255],
    [-0.817,-0.145,0.34],[0.0,0.0,-0.018],[0.168,-0.285,0.335],[0.22,-0.14,0.411],
    [0.329,-0.032,0.335],[0.565,-0.36,0.447],[0.17,0.18,0.33],[0.065,0.18,0.61],
    [0.17,0.075,0.61],[0.275,0.18,0.61],[0.17,0.285,0.61],[0.17,0.18,0.79],
    [-0.19,0.13,0.41],[-0.295,0.13,0.69],[-0.19,0.025,0.69],[-0.085,0.13,0.69],
    [-0.19,0.235,0.69],[-0.19,0.13,0.87]
  ];
  const sprigFaces=[
    [0,1,2,0],[0,2,3,0],[1,4,2,0],[2,4,3,0],
    [5,6,7,1],[5,7,8,1],[6,9,7,1],[7,9,8,1],
    [10,11,12,2],[10,12,13,2],[11,14,12,2],[12,14,13,2],
    [15,16,17,0],[15,17,18,0],[16,19,17,0],[17,19,18,0],
    [20,21,22,1],[20,22,23,1],[21,24,22,1],[22,24,23,1],
    [25,26,27,2],[25,27,28,2],[26,29,27,2],[27,29,28,2],
    [30,32,31,3],[35,31,32,4],[30,33,32,3],[35,32,33,4],
    [30,34,33,3],[35,33,34,4],[30,31,34,3],[35,34,31,4],
    [36,38,37,3],[41,37,38,4],[36,39,38,3],[41,38,39,4],
    [36,40,39,3],[41,39,40,4],[36,37,40,3],[41,40,37,4]
  ];
  const rosettePalette=[0x287562,0x82ad54,0x45a183,0xe67b96,0xffdb83].map(c=>new THREE.Color(c));
  const shrubPos=[],shrubColors=[];
  // Nei gruppi folti bastano sei foglie e due boccioli per rosetta.
  for(const [a,b,c,shade] of sprigFaces)for(const i of [a,b,c]){
    const [x,y,z]=rosetteVerts[i];
    shrubPos.push(x,z,-y);
    const tint=rosettePalette[shade].clone().multiplyScalar(.62+z*.87);
    shrubColors.push(tint.r,tint.g,tint.b);
  }
  const shrubGeo=new THREE.BufferGeometry();
  shrubGeo.setAttribute('position',new THREE.Float32BufferAttribute(shrubPos,3));
  shrubGeo.setAttribute('color',new THREE.Float32BufferAttribute(shrubColors,3));
  shrubGeo.computeVertexNormals();
  const shrubMat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,emissive:0x0b1214});
  // Cuscini bassi e tralci seguono la stessa trasformazione delle terrazze.
  const [myrtle,facets]=[[[1.0,0.0,-0.045],[0.651,0.628,-0.045],[-0.205,0.692,-0.045],[-0.989,0.367,-0.045],[-0.813,-0.302,-0.045],[-0.24,-0.809,-0.045],[0.596,-0.576,-0.045],[0.754,0.131,0.52],[0.313,0.467,0.288],[-0.363,0.451,0.559],[-0.766,0.096,0.302],[-0.592,-0.332,0.494],[0.028,-0.51,0.405],[0.627,-0.304,0.373],[0.13,-0.08,0.69]],[[0,1,7],[1,8,7],[7,8,14],[1,2,8],[2,9,8],[8,9,14],[2,3,9],[3,10,9],[9,10,14],[3,4,10],[4,11,10],[10,11,14],[4,5,11],[5,12,11],[11,12,14],[5,6,12],[6,13,12],[12,13,14],[6,0,13],[0,7,13],[13,7,14]]];
  const greensL=[0x21775d,0x77b767,0x379b83,0x9aca57].map(c=>new THREE.Color(c));
  function gardenBorder(parent,patches){
    let rootY=0;
    const flex=[],vertices=[],tints=[],faces=[];
    const shade=new THREE.Color();
    function point(x,y,z,color,light){
      vertices.push(x,y,z);
      flex.push(Math.min(.16,Math.abs(y-rootY)*.11));
      shade.copy(color).multiplyScalar(light);
      tints.push(shade.r,shade.g,shade.b);
    }
    patches.forEach(([x,y,z,t,size,drop],i)=>{
      rootY=y;
      const cs=Math.cos(t),sn=Math.sin(t);
      for(let j=0;j<3;j++){
        const color=greensL[(i+j)%4],base=vertices.length/3;
        const width=size*[1,.61,.48][j],offset=size*[0,.76,-.81][j];
        const rise=.72+.35*Math.sin(5*t+j);
        for(const [a,b,h] of myrtle){
          const u=offset+a*width,v=b*width+.19*j*size;
          point(x+cs*v-sn*u,y+h*width*rise,z+sn*v+cs*u,color,.51+h*.99);
        }
        for(const [a,b,c] of facets)faces.push(base+a,base+b,base+c);
      }
      // Foglie piegate attorno ai cuscini, con variazioni regolari e ripetibili.
      for(let j=0;j<13;j++){
        const a=t+2.4*j,reach=size*(.39+.29*Math.sin(j*4+t)),h=size*(.58+.29*Math.cos(3*a));
        const dx=Math.cos(a),dz=Math.sin(a),b=vertices.length/3,c=greensL[j%4];
        const px=x+dx*reach,pz=z+dz*reach;
        point(px,y,pz,c,.42);
        for(const k of [-1,1])point(px+.21*dx-.084*k*dz,y+h*.81,pz+.21*dz+.084*k*dx,c,1.14);
        point(px+.42*dx,y+h,pz+.42*dz,c,1.39);
        faces.push(b,b+1,b+2,b+1,b+3,b+2);
      }
      if(!drop)return;
      for(let j=-1;j<=1;j++){
        const color=greensL[(i+2+j)%4];
        const length=size*(1.86-.68*Math.abs(j)+.51*Math.sin(t*7+j));
        for(let k=0;k<=5;k++){
          const q=k/5, w=size*(1-q*.79)*.035;
          const outward=drop+(k===0?-.44*size:.18+.12*Math.sin(k*.8));
          const center=size*(.29*j+.072*Math.sin(3*k+t));
          for(const side of [-1,1]){
            const u=center+side*w;
            point(x+cs*outward-sn*u,y+.105-q*length,z+sn*outward+cs*u,color,1.08-.48*q);
          }
          if(k){
            const b=vertices.length/3-2,prev=b-(k===1?2:4);
            faces.push(prev,prev+1,b,prev+1,b+1,b);
            const sign=k%2?1:-1, reach=size*(.28-.14*q)*sign;
            const tx=x+cs*outward-sn*center,tz=z+sn*outward+cs*center;
            const ty=y+.105-q*length;
            point(tx-sn*reach+cs*.084,ty+.143,tz+cs*reach+sn*.084,color,1.43);
            point(tx-sn*reach*.81,ty-.088,tz+cs*reach*.81,color,.88);
            faces.push(prev,b+2,b,b,b+2,b+3);
          }
        }
      }
    });
    const geo=new THREE.BufferGeometry().setIndex(faces);
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(tints,3));
    geo.setAttribute('flex',new THREE.Float32BufferAttribute(flex,1));
    geo.computeVertexNormals();
    mesh(geo,shrubMat,0,0,0,parent).userData.noShadow=true;
  }
  const mainBorder=[];
  const gardenBeds=[];
  function plantBed(parent,spots){
    const bed=new THREE.InstancedMesh(artGeometry('Fioriture')||shrubGeo,shrubMat,spots.length);
    const sprig=new THREE.Object3D();
    spots.forEach(([x,y,z,size],i)=>{
      sprig.position.set(x,y,z);
      sprig.rotation.y=i*2.4+x;
      sprig.scale.set(size,size*(1.09+.24*Math.sin(i*3.7+x)),size);
      sprig.updateMatrix();
      bed.setMatrixAt(i,sprig.matrix);
      bed.setColorAt(i,new THREE.Color(i%3===0?0xc7e6ff:i%3===1?0xffead0:0xffffff));
    });
    bed.userData.noShadow=true;
    parent.add(bed);
  }
  function plantRim(x,z,rx,rz,angles,height=0){
    for(const a of angles){
      const size=Math.min(1.13,rx*.122)*(.92+.17*Math.sin(a*7));
      mainBorder.push([x+rx*Math.cos(a),height+.008,z+rz*Math.sin(a),a,size,0]);
    }
    for(const a of angles)for(let k=0;k<=1;k++){
      const t=a+k*.68/rx;
      gardenBeds.push([x+rx*Math.cos(t),height+.012,z+rz*Math.sin(t),k===0?1.47:.86]);
    }
  }
  plantRim(GXL,GZ,10.94,9.78,[1.04,1.26,1.91,2.09,2.76,3.37,3.95,4.27,5.12,5.31]);
  // Bordo interno della terrazza centrale, interrotto agli sbocchi dei ponti.
  for(const a of [1.04,1.26,1.91,2.09,2.76,3.37,3.95,4.27,5.12,5.31]){
    mainBorder.push([GXL+11.59*Math.cos(a),.008,GZ+10.38*Math.sin(a),a,1.34,.92]);
  }
  // Campate decorative di Blender. L'ultima parte dalla seconda terrazza.
  const terraces = [];
  const terraceLayout = [
    // x, quota, z, raggio, distanza iniziale, luce, freccia laterale, origine
    [-19, 2, -10, 4, 11.5983, 6.1987, 0.49],
    [19, 3.8, -15, 3.5, 11.6114, 9.4347, -0.55],
    [-16, -1.7, 14, 3.2, 11.6854, 6.689, -0.58],
    [17, 2.65, 15, 3.5, 11.6929, 7.805, 0.65],
    [0, 9, -16, 3, 3.1633, 13.1759, 1.08, 1]
  ];
  // Una lastra ripetuta lungo la campata. I bordi seguono la curvatura.
  const opalTile=canvasTex(128,96,(ctx,w,h)=>{
    ctx.fillStyle='#885c3c';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#ffda87';ctx.fillRect(1,0,w-2,h);
    ctx.fillStyle='#50638b';ctx.fillRect(6,0,w-12,h);
    const glass=ctx.createLinearGradient(0,0,w,h);
    glass.addColorStop(0,'#83adc7');
    glass.addColorStop(.54,'#eae5da');
    glass.addColorStop(1,'#93b7ca');
    ctx.fillStyle=glass;
    ctx.beginPath();ctx.roundRect(7,2,w-14,h-4,9);ctx.fill();
    ctx.strokeStyle='#fff7da';ctx.lineWidth=2;ctx.stroke();
    ctx.fillStyle='#ffffff45';
    ctx.beginPath();ctx.moveTo(12,6);ctx.lineTo(78,6);ctx.lineTo(31,h-6);ctx.lineTo(12,h-6);ctx.fill();
  });
  opalTile.wrapT=THREE.RepeatWrapping;
  const opalDeck=glow(0xffffff,{map:opalTile,k:.96,transparent:true,opacity:.85,depthWrite:false});
  for (const [dx,y,dz,r,start,length,bow,source] of terraceLayout) {
    const g = new THREE.Group(); g.position.set(GXL + dx, y, GZ + dz); gL.add(g);
    mesh(pave(new THREE.CylinderGeometry(r, r * 0.85, 0.5, 10)), terraceMat, 0, 0, 0, g); mesh(gardenRock(r*.87,r*1.4,dx+dz), ledgeMat, 0, -r * 0.8, 0, g).rotation.x = Math.PI;
    for (let k = 0; k < 4; k++) { const a = k * 1.6; mesh(new THREE.OctahedronGeometry(0.15, 0), glow(0xbfe8ff), Math.cos(a) * r * 0.6, 0.35, Math.sin(a) * r * 0.6, g); }
    const fringe=[],rim=[];
    for(const a of [.16,1.07,1.94,3.92,4.75,5.49]) {
      const t=a+Math.atan2(dz,dx);
      // Lascia liberi i due imbocchi del collegamento superiore.
      if ((source!==undefined && Math.cos(t)>.84) ||
          (terraces.length===1 && Math.cos(t)<-.87)) continue;
      // Il bordo del decagono varia con la direzione del raggio.
      const sector=Math.PI/5;
      const edgeRadius=r*Math.cos(sector/2)/Math.cos(t-Math.round(t/sector)*sector);
      const setback=.47;
      rim.push([Math.cos(t)*(edgeRadius-setback),.253,Math.sin(t)*(edgeRadius-setback),
        t,.85+.21*Math.cos(3*t),setback]);
      fringe.push([Math.cos(t)*r*.74,.26,Math.sin(t)*r*.74,1.16+.38*Math.cos(3*t)],
        [Math.cos(t+.22)*r*.76,.26,Math.sin(t+.22)*r*.76,.76]);
    }
    plantBed(g,fringe);
    gardenBorder(g,rim);
    const phase=rnd(0,6);
    const origin=terraces[source]?.g;
    const ax=origin?.position.x ?? GXL, az=origin?.position.z ?? GZ;
    const direction=Math.atan2(g.position.z-az,g.position.x-ax);
    const cx=ax+(start+length/2)*Math.cos(direction);
    const cz=az+(start+length/2)*Math.sin(direction);
    // La curva è statica. Solo il dislivello segue il moto delle isole.
    function curvedPart(geo,mat,side){
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const u=THREE.MathUtils.clamp(p.getZ(i)/length+.5,0,1);
        const arc=Math.sin(Math.PI*u);
        if(!side)geo.attributes.uv.setXY(i,p.getX(i)/1.12+.5,u*Math.round(length/.74));
        p.setX(i,p.getX(i)+side*.56-bow*arc);
        p.setY(i,(side ? .69*p.getY(i) : p.getY(i)-.055)+.16*arc);
      }
      geo.computeVertexNormals();
      const part=mesh(geo,mat,cx,0,cz,gL);
      part.rotation.y=Math.PI/2-direction;
      part.matrixAutoUpdate=false;
      part.updateMatrix();
      return part;
    }
    const deck=curvedPart(new THREE.BoxGeometry(1.12,.11,length,1,1,18),opalDeck,0);
    const span=lightRail(length,Math.ceil(length/3.2));
    const left=curvedPart(span.clone(),railMat,-1);
    const right=curvedPart(span,railMat,1);
    terraces.push({g,y,s:phase,origin,length,parts:[deck,left,right]});
  }
  // Una sola trama scorrevole per tutti i salti d'acqua di Luminos.
  const flowMap = canvasTex(128,256,(ctx,w,h)=>{
    const sheet=ctx.createLinearGradient(0,0,w,0);
    for(const [x,c] of [[0,'#83ecff00'],[.09,'#dbffffb8'],[.21,'#73e4f9da'],
      [.47,'#4fc7edbd'],[.76,'#98f8ffe3'],[.94,'#edffffbc'],[1,'#93dfff00']])
      sheet.addColorStop(x,c);
    ctx.fillStyle=sheet;
    ctx.fillRect(0,0,w,h);
    for(let i=0;i<82;i++){
      const x=7+(i*47)%114, y=(i*89)%h, len=12+(i*19)%89;
      for(const start of [y,y-h]){
        const stripe=ctx.createLinearGradient(0,start,0,start+len);
        stripe.addColorStop(0,'#ffffff00');
        stripe.addColorStop(.76,i%4?'#ffffff66':'#ffffffdd');
        stripe.addColorStop(1,'#ffffff00');
        ctx.fillStyle=stripe;
        ctx.fillRect(x,start,1+i%4,len);
      }
    }
    ctx.globalCompositeOperation='destination-out';
    for(const [x,r] of [[17,4],[32,2],[86,5],[109,2]]){
      const gap=ctx.createLinearGradient(x-r,0,x+r,0);
      gap.addColorStop(0,'#0000');
      gap.addColorStop(.5,'#000c');
      gap.addColorStop(1,'#0000');
      ctx.fillStyle=gap;
      ctx.fillRect(x-r,0,r*2,h);
    }
  });
  flowMap.wrapT=THREE.RepeatWrapping;
  const streamMat=new THREE.MeshBasicMaterial({map:flowMap,vertexColors:true,
    transparent:true,depthWrite:false,side:THREE.DoubleSide});
  streamMat.forceSinglePass=true;
  const sprayMat=new THREE.SpriteMaterial({map:haloTex,transparent:true,depthWrite:false});
  const sprays=[], fallSounds=[];
  function waterfall(parent,r,angle,width,drop,depth,phase){
    const pos=[],uv=[],rgba=[],faces=[];
    // La distanza cresce col quadrato del tempo. I filamenti accelerano e si disperdono.
    for(let j=0;j<=16;j++){
      const u=j/16, foam=Math.exp(-((u-.17)**2)*74);
      for(let i=0;i<=4;i++){
        const s=i/4, lateral=s-.5;
        const outward=r*(.68+.46*(1-Math.exp(-9*u)))+u*width*.85;
        const x=outward-width*(lateral*lateral*.64+.07*Math.sin(13*u+i+phase));
        const z=width*lateral*(1-.64*u+1.85*u*u)+width*.24*u*Math.sin(8*u+phase+i*.42);
        pos.push(x,-depth-drop*u*u*(1+.09*Math.sin(i*4+phase)),z);
        uv.push(s,phase-2.8*u+.05*Math.sin(i+phase));
        const fade=1-THREE.MathUtils.smoothstep(u,.39,.96);
        rgba.push(.58+2.6*foam,.91+.56*foam,1,fade*(.78+.21*Math.sin(i+phase)));
        const k=j*5+i;
        if(i&&j) faces.push(k-6,k-5,k,k-6,k,k-1);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setIndex(faces);
    for(const [name,data,size] of [['position',pos,3],['uv',uv,2],['color',rgba,4]])
      geo.setAttribute(name,new THREE.Float32BufferAttribute(data,size));
    const fall=mesh(geo,streamMat,0,0,0,parent);
    fall.rotation.y=-angle;
    const lip=r*1.03;
    fallSounds.push({x:parent.position.x+lip*Math.cos(angle),
      z:parent.position.z+lip*Math.sin(angle),range:23+width*4});
    fall.userData.noShadow=true;
    const spray=new THREE.Sprite(sprayMat);
    spray.position.set(r*1.14+width*.62,-depth-drop*.55,0);
    const froth=new THREE.Sprite(sprayMat);
    froth.position.set(r*1.03,-depth-drop*.033,0);
    froth.scale.set(width*1.85,width*.85,1);
    fall.add(spray,froth);
    sprays.push({spray,width,phase});
  }
  waterfall(terraces[0].g,4,-2.46,1.42,16,.55,.13);
  waterfall(terraces[2].g,3.2,2.38,1.04,13,.46,.54);
  waterfall(terraces[4].g,3,.36,1.16,18,.44,.85);
  waterfall(silhouettes[0],8,2.42,2.1,24,.75,.32);
  waterfall(silhouettes[1],10,-2.72,2.6,22,.86,.75);
  animated.push(t=>{
    if(!gL.visible)return;
    const darkness=1-luminosDay().k;
    flowMap.offset.y=(t*1.34)%1;
    streamMat.color.setHex(0xffffff).lerp(_a.setHex(0x719ce0),darkness);
    sprayMat.color.copy(streamMat.color);
    sprayMat.opacity=.61-darkness*.21;
    for(const {spray,width,phase} of sprays){
      const size=width*(4.4+.42*Math.sin(t*1.7+phase*6));
      spray.scale.set(size,size*1.45,1);
    }
  });

  const gardenBranches = [
    { id: 'uccelli', z: -3.2, color: 0xb9edba, visible: true },
    { id: 'incisioni', z: 8, color: 0xe9d1ff, visible: false },
  ];
  for (const branch of gardenBranches) {
    const { id, z, color } = branch;
    const crossing = new THREE.Group();
    crossing.name = 'Collegamento ' + id; gL.add(crossing); branch.crossing = crossing;
    branch.area = { id: 'ponte-' + id, x0: GXL + 8.5, x1: GXL + 16.3, z0: z - 1.1, z1: z + 1.1, off: !branch.visible };
    areas.push(branch.area, { id: 'terrazza-' + id, x0: GXL + 15.4, x1: GXL + 20.6, z0: z - 2.45, z1: z + 2.45 });
    for (let i = 0; i < 10; i++) {
      const tile = mesh(tileGeo, glow(color, { k: 1.35 }), GXL + 8.8 + i * 0.79, -0.035, z, crossing);
      tile.rotation.y = Math.PI / 2; tile.scale.set(1.95, 1, 0.96);
    }
    const handrail=lightRail(7.43,3);
    for(const side of [-1,1]) mesh(handrail,railMat,GXL+12.02,0,z+side*1.04,crossing).rotation.y=Math.PI/2;
    crossing.visible = branch.visible;
    mesh(pave(new THREE.BoxGeometry(5.3, 0.54, 4.95)), terraceMat, GXL + 18, -0.27, z, gL);
    const under = mesh(gardenRock(2.84,5.6,z,.94), ledgeMat, GXL + 18, -3.1, z, gL);
    under.rotation.x = Math.PI;
    for(const side of [-1,1])for(const x of [16.76,19.41])
      mainBorder.push([GXL+x,.01,z+side*2.03,side*Math.PI/2,.77,.445]);
    for(const side of [-1,1])for(const x of [16.76,19.41])
      gardenBeds.push([GXL+x,.01,z+side*1.93,.79]);
    const seat = mesh(new THREE.DodecahedronGeometry(0.52, 0), lam(0xbab5d2), GXL + 18.5, 0.29, z - 0.8, gL);
    seat.scale.set(1.22, 0.62, 0.90); solidR(GXL + 18.5, z - 0.8, 0.48);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const leaf = mesh(new THREE.OctahedronGeometry(0.17, 0), glow(color, { k: 1.65 }), GXL + 16.3 + i * 1.05, 0.13 + (i % 2) * 0.08, z + side * 2.18, gL);
      leaf.scale.y = 1.8;
    }
  }
  function revealGardenCrossing() {
    const branch = gardenBranches[1];
    branch.area.off = false; branch.crossing.visible = true;
  }
  edge(GXL, GZ, 12.0, 10.9, [Math.PI, -Math.PI / 2, Math.PI / 2, -0.52, 0.56, 0]);
  animated.push(t=>{
    if(!gL.visible)return;
    for(const o of terraces)o.g.position.y=o.y+Math.sin(t*.5+o.s)*.25;
    for(const o of terraces){
      const startY=o.origin ? o.origin.position.y+.29 : .04;
      const endY=o.g.position.y+.29;
      for(const part of o.parts){
        // Y dipende dalla Z locale. I montanti rimangono verticali.
        part.matrix.elements[9]=(endY-startY)/o.length;
        part.matrix.elements[13]=(startY+endY)/2;
        part.matrixWorldNeedsUpdate=true;
      }
    }
  });
  // fiori luminosi
  { const fl = []; for (let i = 0; i < 70; i++) { const a = rnd(0, 6.28), r = rnd(3, 10.5); const x = GXL + Math.cos(a) * r, z = GZ + Math.sin(a) * r * 0.9; fl.push([x, z]); }
    const im = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.08, 0), glow(0xfff2c0), fl.length), m = new THREE.Matrix4(); fl.forEach(([x, z], i) => im.setMatrixAt(i, m.makeTranslation(x, 0.12, z))); gL.add(im); }
  // l'albero che cambia il colore delle foglie al ritmo di un respiro
  const treeX = GXL - 6, treeZ = GZ + 5;
  solidR(treeX, treeZ, 0.6);
  const barkL = new THREE.MeshStandardMaterial({color:0x89b6d2,emissive:0x22284b,roughness:.36,metalness:.18});
  const iridescence=artGeometry('AlberoIride');
  if(iridescence){
    const facetsMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.19,metalness:.17,
      emissive:0x193e59,flatShading:true});
    mesh(iridescence,facetsMat,treeX,0,treeZ,gL);
    animated.push(t=>{if(gL.visible)facetsMat.emissiveIntensity=.61+.34*Math.sin(t*.9)+night*.79;});
  }
  for(let i=0;i<14;i++){
    const a=2.4*i,r=1.2+.49*Math.cos(i*3.9);
    gardenBeds.push([treeX+r*Math.cos(a),.015,treeZ+r*Math.sin(a),.55+.21*Math.sin(i*3.4)]);
  }
  function branch(from, to, start, end) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), axis = b.clone().sub(a);
    const middle = a.addScaledVector(axis, 0.5);
    const trunk=start>.15, length=axis.length();
    const span=length+(trunk ? .26 : .09);
    const woodGeo=new THREE.CylinderGeometry(end,start,span,trunk?10:6,4,false);
    const points=woodGeo.attributes.position;
    for(let i=0;i<points.count;i++){
      const u=points.getY(i)/span+.5, bend=Math.sin(Math.PI*u);
      const angle=Math.atan2(points.getZ(i),points.getX(i));
      const flare=1+.09*Math.sin(3*angle+u*2)+(start>.4 ? .52*(1-u)**5:0);
      points.setXYZ(i,points.getX(i)*flare+bend*(trunk ? .093 : .042),points.getY(i),
        points.getZ(i)*flare+bend*(trunk ? -.08 : .087));
    }
    woodGeo.computeVertexNormals();
    const wood=mesh(woodGeo,barkL,treeX+middle.x,middle.y,treeZ+middle.z,gL);
    wood.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  }
  branch([0,-0.05,0],[-0.13,1.35,0.07],0.48,0.28);
  branch([-0.13,1.35,0.07],[0.12,2.77,-0.12],0.29,0.16);
  branch([0.12,2.77,-0.12],[0.08,4.52,-0.31],0.16,0.025);
  const crownsL = [[0.08,4.52,-0.31,1.02]];
  for (let i = 0; i < 7; i++) {
    const t = i * 2.4, radius = 1.29 + i % 3 * 0.27;
    const x = Math.cos(t) * radius, z = Math.sin(t) * radius, y = 3.09 + i % 4 * 0.34;
    const joint = [x * 0.59, y - 0.61, z * 0.57];
    branch([-0.07,1.65 + i % 3 * 0.33,0],joint,0.125,0.07);
    branch(joint,[x,y,z],0.072,0.022);
    crownsL.push([x,y,z,0.82 + i % 3 * 0.16]);
  }
  const roots=new THREE.InstancedMesh(new THREE.CylinderGeometry(.017,.19,1,7,1,true),barkL,9);
  const rootPose=new THREE.Object3D();
  for(let i=0;i<9;i++){
    const angle=i*2.4, reach=.93+.32*Math.cos(4*angle);
    const delta=new THREE.Vector3(Math.cos(angle)*reach,-.41,Math.sin(angle)*reach);
    rootPose.position.set(treeX,.36,treeZ).addScaledVector(delta,.5);
    rootPose.scale.y=delta.length();
    rootPose.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    rootPose.updateMatrix();
    roots.setMatrixAt(i,rootPose.matrix);
  }
  gL.add(roots);
  // Nervatura centrale in rilievo, facce con riflessi differenti.
  const leafMat=new THREE.MeshStandardMaterial({color:0x9fe0b8,roughness:.22,metalness:.18,
    emissive:0x204030,side:THREE.DoubleSide,vertexColors:true,flatShading:true});
  const leafGeo=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(
    [0.0, -0.96, -0.0, -0.38, -0.27, -0.0, -0.29, 0.45, -0.04, 0.0, 1.0, -0.03, 0.29, 0.45, -0.04, 0.38, -0.27, -0.0, 0.02, 0.06, 0.21],3)).setIndex([0, 6, 1, 1, 6, 2, 2, 6, 3, 3, 6, 4, 4, 6, 5, 5, 6, 0]);
  leafGeo.setAttribute('color',new THREE.Float32BufferAttribute([
    .34,.57,.72, .57,.85,1, .84,1,1, 1,1,1, .58,.75,1, .46,.58,.84, 1,.98,.93
  ],3));
  leafGeo.computeVertexNormals();
  // La luce interna segue la tinta delle singole facce anche di notte.
  leafMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n totalEmissiveRadiance *= vColor.rgb * vColor.rgb;');
  };
  const leaves = new THREE.InstancedMesh(leafGeo, leafMat, crownsL.length * 60);
  leaves.name = 'Foglie del respiro';
  leaves.userData.noShadow = true;
  const leaf = new THREE.Object3D();
  const leafColor = new THREE.Color();
  crownsL.forEach(([x,y,z,r], group) => {
    for (let i = 0; i < 60; i++) {
      const a = i * 2.39996, h = (i / 59) * 2 - 1;
      const rad = r * (.52 + ((i * 13 + group) % 23) / 32);
      const ring = Math.sqrt(1 - h * h) * rad;
      leaf.position.set(treeX + x + Math.cos(a) * ring, y + h * rad * .82 - .34*ring*ring, treeZ + z + Math.sin(a) * ring);
      leaf.rotation.set(0,-a,Math.PI*.52+.86*h+.17*Math.sin(a*7),'YXZ');
      const size = .17 + i % 9 * .024;
      leaf.scale.set(size*1.36,size*1.26,size);
      leaf.updateMatrix();
      const index = group * 60 + i;
      leaves.setMatrixAt(index, leaf.matrix);
      leaves.setColorAt(index, leafColor.setHSL(.43+(i%8)*.046,.66,.48+(i%5)*.11));
    }
  });
  gL.add(leaves);
  let aurora=0;
  function illuminate(){aurora=7;}
  animated.push((t,dt)=>{aurora=Math.max(0,aurora-dt)});
  animated.push(t => { if (!gL.visible) return; const b = (Math.sin(t * 0.9) + 1) / 2; leafMat.color.setHSL(0.35 + b * 0.45, 0.48, 0.78); leafMat.emissive.setHSL(.35+b*.45,.68,.32); leafMat.emissiveIntensity=.85+1.15*night+3*Math.sin(Math.PI*aurora/7); });
  add({ id: 's-albero', name: "L'albero", pos: [treeX, 1.2, treeZ], radius: 2.2, secret: 'albero', markerY: 5.4, desc: "Cambia colore al ritmo di un respiro.",
    open: () => [h('h2', {}, 'I Giardini Sospesi'), h('p', {}, 'Terrazze di cristallo che fluttuano a diverse altezze, collegate da ponti di luce. Questo albero cambia il colore delle foglie al ritmo di un respiro.'), h('p', {}, 'Giulia è rimasta ferma a guardarlo a lungo, e lo ha descritto sul taccuino nuovo che le ha regalato la Regina.')] });
  // gli uccelli con la coda lunga come quella degli aquiloni
  const kites = [];
  // Remiganti a ventaglio innestate sul profilo alare, senza altri oggetti.
  const kiteVertices=wingPositions.slice(), kiteFaces=wingIndices.slice(0,18);
  for(let j=0;j<6;j++){
    const u=j/5, k=kiteVertices.length/3;
    const x=.53-.29*u,z=-.072+.18*u;
    const dx=.23-.15*u,dz=.091+.083*u;
    kiteVertices.push(x,.018,z, x+dx*.74,.003,z+dz*.47,
      x+dx,-.02,z+dz, x+dx*.49,-.014,z+dz*.95, x-.085,-.009,z+.094);
    kiteFaces.push(k,k+1,k+3,k+3,k+4,k);
  }
  const coverCount=kiteFaces.length;
  for(let j=0;j<6;j++){
    const k=9+j*5;
    kiteFaces.push(k+1,k+2,k+3);
  }
  const kiteWing=new THREE.BufferGeometry().setIndex(kiteFaces);
  kiteWing.setAttribute('position',new THREE.Float32BufferAttribute(kiteVertices,3));
  kiteWing.addGroup(0,coverCount,0);
  kiteWing.addGroup(coverCount,18,1);
  kiteWing.computeVertexNormals();
  const tailFeather = new THREE.SphereGeometry(1,7,5).rotateX(Math.PI/2);
  const quill=tailFeather.attributes.position;
  for(let i=0;i<quill.count;i++){
    const u=(quill.getZ(i)+1)*.5;
    quill.setXYZ(i,quill.getX(i)*(1.22-.68*u),quill.getY(i)-2.4*u*u,quill.getZ(i));
  }
  tailFeather.computeVertexNormals();
  const gardenPlumes=[0xb96c7c,0x6da4b6,0xc09851,0x83a789].map(color=>
    new THREE.MeshStandardMaterial({color,roughness:.7,side:THREE.DoubleSide}));
  for (let i = 0; i < 7; i++) {
    const g=createGull(gL);
    g.name='Uccello dalla coda lunga';
    const plumage=gardenPlumes[i%4];
    g.children[1].material=plumage;
    g.children[3].material=plumage;
    for(const wing of g.userData.wings){
      wing.children[0].geometry=kiteWing;
      wing.children[0].material=[plumage,wingMats[1]];
    }
    const tail=new THREE.Group();tail.position.z=.19;g.add(tail);
    for(const side of [-1,1]) for(let j=0;j<3;j++){
      const feather=mesh(tailFeather,j===2?wingMats[1]:plumage,side*(.021+j*.017),-.017-j*.009,.13+j*.068,tail);
      feather.scale.set(.043,.013,.205+j*.089);
      feather.rotation.y=side*(.06+j*.075);
    }
    kites.push({g,tail,r:rnd(3,7),s:rnd(0,6),y:rnd(3.5,6),v:rnd(.25,.45)});
  }
  let chiamata = null;
  function callGardenBirds(x, z) { chiamata = { x, z, remaining: 9 }; }
  animated.push((t, dt) => {
    if (chiamata) { chiamata.remaining -= dt; if (chiamata.remaining <= 0) chiamata = null; }
    if (!gL.visible) return;
    const near = chiamata ? Math.min(1, (9 - chiamata.remaining) / 2.5, chiamata.remaining / 2) : 0;
    for (const [i, o] of kites.entries()) {
      const a = t * o.v + o.s, radius = THREE.MathUtils.lerp(o.r, 0.8 + i * 0.23, near);
      const x = THREE.MathUtils.lerp(GXL + 3, chiamata?.x ?? GXL + 3, near);
      const z = THREE.MathUtils.lerp(GZ + 3, chiamata?.z ?? GZ + 3, near);
      const y = THREE.MathUtils.lerp(o.y, 1.65 + i * 0.15, near);
      o.g.position.set(x + Math.cos(a) * radius, y + Math.sin(t * 1.4 + o.s) * 0.25, z + Math.sin(a) * radius);
      o.g.rotation.set(Math.sin(t*1.05+i)*.075,Math.atan2(Math.sin(a),-Math.cos(a)),-.19,'YXZ');
      const beat=.5+.5*Math.sin(t*1.65+o.s);
      flapGull(o.g,t*(10.3+o.v*3)+i,.045+.36*beat*beat+near*.28);
      o.tail.rotation.x=.16+Math.sin(t*3+i)*.09;
      o.tail.rotation.y=Math.sin(t*2.7+i)*.17;
    }
  });
  add({ id: 's-aquiloni', name: 'Uccelli dalla coda lunga', pos: [GXL + 3, 0.8, GZ + 3], radius: 1.5, hidden: true, secret: 'aquiloni', proximity: 2.2, markerY: 2.5, desc: 'Code lunghe come aquiloni.',
    use: () => hooks.toast('🪁 Uno stormo di uccelli con la coda lunga come quella degli aquiloni. A Luca si sono posati sulle spalle e sulle braccia, senza che lui dicesse una parola.') });
  // i cerchi dei primi Guardiani: incisi nel cristallo, quasi cancellati, con quattro incavi come i punti di una bussola
  function circle(x, z, parent) {
    const t = canvasTex(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.strokeStyle = 'rgba(120,100,170,.55)'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 100, 0, 7); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 80, 0, 7); g.stroke(); g.fillStyle = 'rgba(90,70,140,.6)'; for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; g.beginPath(); g.arc(128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90, 13, 0, 7); g.fill(); } });
    const m = mesh(new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }), x, 0.03, z, parent); return m;
  }
  const circleTxt = () => [h('h2', {}, 'Un cerchio dei primi Guardiani'), h('p', {}, 'Un cerchio inciso, quasi cancellato, con quattro piccoli incavi disposti come i punti di una bussola.'),
    h('p', { class: 'quote' }, '«Sono i cerchi dei primi Guardiani. Ce ne sono in tutto il palazzo. Proteggono chi li sa usare.»'), h('p', { class: 'muted' }, 'Giulia li cerca e li copia sul taccuino, uno per uno.')];
  circle(GXL + 6.5, GZ + 7.5, gL); add({ id: 's-cerchio1', name: 'Un cerchio inciso', pos: [GXL + 6.5, 0.1, GZ + 7.5], radius: 1.6, hidden: true, secret: 'cerchio-1', markerY: 0.9, desc: 'Quattro incavi.', open: circleTxt });
  circle(LX + 39, -21, gL); add({ id: 's-cerchio2', name: 'Un cerchio inciso', pos: [LX + 39, 0.1, -21], radius: 1.4, hidden: true, secret: 'cerchio-2', markerY: 0.9, desc: 'Quattro incavi.', open: circleTxt });
  circle(LX + 12, 6.8, gL); add({ id: 's-cerchio3', name: 'Un cerchio inciso', pos: [LX + 12, 0.1, 6.8], radius: 1.5, hidden: true, secret: 'cerchio-3', markerY: 0.9, desc: 'Quattro incavi.', open: circleTxt });

  // farfalle tra i fiori dei Giardini
  // Due lobi, margine scuro e piccoli ocelli, sullo stesso perno di ogni ala.
  {
    const points=[], colors=[], faces=[], bf=[];
    function vertex(x,y,z,tint){
      points.push(x,y,z);
      const c=new THREE.Color(tint);
      colors.push(c.r,c.g,c.b);
      return points.length/3-1;
    }
    function lobe(cx,cy,outline){
      const middle=vertex(cx,cy,.012,0xfffcdd);
      const rim=outline.map(([x,y])=>vertex(x,y,0,0x30294b));
      const inner=outline.map(([x,y],j)=>vertex(x*.81+cx*.19,y*.81+cy*.19,.003,j%3?0xfffbff:0xb8c3ff));
      for(let j=0;j<rim.length;j++){
        const k=(j+1)%rim.length;
        faces.push(middle,inner[j],inner[k],inner[j],rim[j],rim[k],inner[j],rim[k],inner[k]);
      }
    }
    lobe(.066,.043,[[0,0],[.09,-.014],[.158,.048],[.176,.108],[.153,.125],[.072,.107],[.015,.044]]);
    lobe(.052,-.04,[[0,-.014],[.036,-.104],[.086,-.113],[.13,-.084],[.132,-.037],[.09,.002]]);
    for(const [x,y,r] of [[.128,.074,.016],[.087,-.071,.014],[.103,.091,.007]]){
      const a=vertex(x,y,.014,0x392859);
      for(let j=0;j<7;j++){
        const t=j*Math.PI*2/7;
        vertex(x+r*Math.cos(t),y+r*Math.sin(t),.013,0xfff9d1);
        faces.push(a,a+j+1,a+(j+1)%7+1);
      }
    }
    const base=vertex(0,-.084,.005,0x28203f);
    vertex(.011,.026,.008,0x413755);
    vertex(0,.068,.011,0x181329);
    faces.push(base,base+1,base+2);
    const wingG=new THREE.BufferGeometry().setIndex(faces);
    wingG.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    wingG.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const pigments=[0xffbb46,0x69daff,0xff91bc,0xfff6df,0xaff386].map(color=>
      new THREE.MeshBasicMaterial({color,vertexColors:true,side:THREE.DoubleSide}));
    for(let i=0;i<16;i++){
      const g=new THREE.Group(); gL.add(g);
      const m=pigments[i%5];
      const L=mesh(wingG,m,0,0,0,g), R=mesh(wingG,m,0,0,0,g);
      R.scale.x=-1;
      bf.push({g,L,R,cx:GXL+srnd(-9,9),cz:GZ+srnd(-8,8),r:srnd(.6,2.2),s:srnd(0,6),v:srnd(.4,.9),y:srnd(.5,1.8)});
    }
    animated.push(t=>{
      if(!gL.visible)return;
      for(const b of bf){
        const a=t*b.v+b.s, glide=.5+.5*Math.sin(2.3*a);
        b.g.position.set(b.cx+Math.cos(a)*b.r+Math.sin(a*2.3)*.3,b.y+Math.sin(a*3.1)*.25,b.cz+Math.sin(a)*b.r);
        b.g.rotation.set(-1.28+.18*Math.cos(3.1*a),Math.PI-a,.19*Math.sin(2*a),'YXZ');
        const f=.48+(.34+.37*glide)*Math.sin(t*(18+b.v*6)+b.s);
        b.L.rotation.y=-f; b.R.rotation.y=f;
      }
    });
  }
  // il sale di luce resta «sulle terrazze, sui tetti, sui rami degli alberi»: si riaccende a ogni marea e poi si spegne piano
  { const sp = [];
    for (let i = 0; i < 160; i++) { const a = rnd(0, 6.28), r = rnd(0.4, 3.2); sp.push(treeX + Math.cos(a) * r, rnd(2.6, 5.4), treeZ + Math.sin(a) * r); }
    for (let i = 0; i < 260; i++) { const a = rnd(0, 6.28), r = rnd(10.6, 12.2); sp.push(GXL + Math.cos(a) * r, 0.05, GZ + Math.sin(a) * r * 0.9); }
    const saltLeft = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)), new THREE.PointsMaterial({ map: haloTex, color: new THREE.Color(0xffe6a0).multiplyScalar(3.2), size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    gL.add(saltLeft);
    animated.push(t => { if (!gL.visible) return; const st = tideState(), since = st.on ? 0 : st.t - 9; saltLeft.material.opacity = st.on ? Math.min(1, st.t / 4) : Math.max(0.15, 1 - since / 120) * (0.85 + Math.sin(t * 2.2) * 0.15); }); }
  // --- il palazzo di sale e la sua porta altissima ---
  const PX = LX + 64;
  const saltWhite = new THREE.MeshStandardMaterial({ color:0xf8f2e6, map:saltTex, bumpMap:saltBump,
    bumpScale:.047,roughness:.72,emissive:0x352c2c,emissiveIntensity:.31 });
  const palace = new THREE.Group(); palace.name='Palazzo di Alithea'; gL.add(palace);
  const goldTrim = new THREE.MeshStandardMaterial({color:0xd9a34e,emissive:0x482809,roughness:.42,metalness:.39});
  const roofTile = new THREE.MeshStandardMaterial({color:0x405385,emissive:0x0e1831,roughness:.49,metalness:.18,bumpMap:saltBump,bumpScale:.036});
  const courtStone = new THREE.MeshStandardMaterial({color:0xd9cbb9, map:streetTex,bumpMap:streetTex,bumpScale:.059,roughness:.86});
  const alcove = new THREE.MeshStandardMaterial({color:0x493b5e,roughness:.43,emissive:0x9c6e8f,emissiveIntensity:.24});
  const frontX = PX-.46;
  const archGeo = (() => {
    const path=new THREE.Shape();
    path.moveTo(-.5,0);path.lineTo(.5,0);path.lineTo(.5,.72); path.absarc(0,.72,.5,0,Math.PI,false);
    path.lineTo(-.5,0);
    return new THREE.ShapeGeometry(path);
  })();
  // Una vetrata condivisa fra logge, lanterne e navate laterali.
  const mosaic=canvasTex(256,512,(c,w,h)=>{
    const base=c.createLinearGradient(0,0,90,h);
    base.addColorStop(0,'#2d327a'); base.addColorStop(.58,'#207f99'); base.addColorStop(1,'#302f73');
    c.fillStyle=base; c.fillRect(0,0,w,h);
    function gem(x,y,a,b,fill){
      c.beginPath(); c.moveTo(x,y-b); c.lineTo(x+a,y); c.lineTo(x,y+b); c.lineTo(x-a,y);
      c.closePath(); c.fillStyle=fill; c.fill(); c.stroke();
    }
    c.strokeStyle='#242348'; c.lineWidth=5;
    const shards=['#75dadc','#608ccf','#365eac','#986eba','#44b7d1'];
    for(let i=0;i<5;i++)for(let j=0;j<7;j++){
      gem(i*64,j*94+(i%2)*47,32,47,shards[(i*3+j)%5]);
    }
    c.strokeStyle='#ffd782'; c.lineWidth=6;
    for(const x of [18,238])c.strokeRect(x,0,2,h);
    for(const x of [68,188]){
      gem(x,336,43,127,'#164d78');
      gem(x,336,24,79,'#89f4e3');
    }
    c.translate(128,144);
    for(let i=0;i<8;i++){
      c.rotate(Math.PI/4);
      gem(0,51,17,40,i%2?'#ffbf63':'#bdf9fc');
    }
    c.beginPath(); c.arc(0,0,24,0,Math.PI*2); c.fillStyle='#fff0ac'; c.fill(); c.stroke();
  });
  const archUV=archGeo.attributes.uv;
  for(let i=0;i<archUV.count;i++)archUV.setXY(i,archUV.getX(i)+.5,archUV.getY(i)/1.22);
  const lanternGlass=new THREE.MeshStandardMaterial({map:mosaic,emissiveMap:mosaic,
    emissive:0xffffff,emissiveIntensity:.65,roughness:.19});
  // Le finestre laterali confluiscono in una sola mesh.
  const glassPoints=[],glassUV=[],glassFaces=[];
  function glassPanel(x,y,z,w,h,turn){
    const base=glassPoints.length/3, p=archGeo.attributes.position;
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)*w;
      glassPoints.push(x+Math.cos(turn)*u,y+p.getY(i)*h,z-Math.sin(turn)*u);
      glassUV.push(archUV.getX(i),archUV.getY(i));
    }
    for(const id of archGeo.index.array)glassFaces.push(base+id);
  }
  const archTrim = new THREE.TorusGeometry(.5,.035,4,14,Math.PI);
  function arcade(x,y,z,w,h,panes){
    const dark=mesh(archGeo,lanternGlass,x,y,z,palace);
    dark.rotation.y=-Math.PI/2;dark.scale.set(w,h,1);
    const outer=mesh(archTrim,goldTrim,x-.052,y+.72*h,z,palace);
    outer.rotation.y=-Math.PI/2;outer.scale.set(w,h,1);
    for(const side of [-1,1])box(.13,.74*h,.095,saltWhite,x-.053,y+.36*h,z+side*w*.5,palace);
    box(.26,.12,w+.22,saltWhite,x-.095,y-.025,z,palace);
    if(panes) {
      box(.08,.72*h,.039,goldTrim,x-.08,y+.41*h,z,palace);
      box(.08,.045,w*.94,goldTrim,x-.08,y+.68*h,z,palace);
    }
  }
  const rearX=PX+18.65, hallStart=PX-1.42, hallHalf=10.95;
  const palaceWalls=[];
  const palaceWall=(w,h,d,x,y,z,collides=true)=>{
    const wall=box(w,h,d,saltWhite,x,y,z,palace);
    palaceWalls.push(wall);
    if(collides)solid(x,z,w,d);
    return wall;
  };
  // Corpo cavo: il vano di ingresso tra le due spalle corrisponde al portone.
  const entranceHalf=2.61;
  for(const side of [-1,1]){
    const width=hallHalf-entranceHalf;
    palaceWall(1.47,13.7,width,frontX+.69,6.85,GZ+side*(entranceHalf+width/2));
    palaceWall(rearX-frontX,13.7,.58,(rearX+frontX)/2,6.85,GZ+side*hallHalf);
  }
  palaceWall(1.47,5.04,2*entranceHalf,frontX+.69,11.18,GZ,false);
  palaceWall(2.42,4.87,10.1,PX+.65,16.135,GZ,false);
  palaceWall(.65,13.7,hallHalf*2,rearX,6.85,GZ);
  palaceWall(rearX-hallStart+.31,.55,hallHalf*2,(rearX+hallStart)/2,13.74,GZ,false);
  areas.push({id:'ponte-del-palazzo',x0:448.85,x1:PX-.25,z0:GZ-2.27,z1:GZ+2.27},
    {id:'interno-palazzo',x0:PX-1.11,x1:rearX-.27,z0:GZ-hallHalf+.29,z1:GZ+hallHalf-.29});
  // Il tavolato emerge di 4 cm e termina sotto la prima alzata.
  const bridgeStart=448.85,bridgeEnd=frontX-1.42-.215;
  const courtBridge=box(bridgeEnd-bridgeStart,.48,4.54,courtStone,(bridgeEnd+bridgeStart)/2,-.20,GZ,palace);
  courtBridge.name='Ponte lastricato verso il palazzo';courtBridge.userData.ground=true;
  for(const z of [GZ-2.28,GZ+2.28]){
    box(bridgeEnd-bridgeStart,.14,.12,goldTrim,(bridgeEnd+bridgeStart)/2,.055,z,palace);
    for(let i=0;i<5;i++){
      const x=450.4+i*2.35;
      box(.29,.50,.29,saltWhite,x,.24,z,palace);
      mesh(new THREE.OctahedronGeometry(.15,0),glow(0xffdcad,{k:1.55}),x,.61,z,palace);
    }
  }
  const courtRail=lightRail(bridgeEnd-bridgeStart,5);
  for(const side of [-1,1])mesh(courtRail,railMat,(bridgeEnd+bridgeStart)/2,0,GZ+side*2.28,palace).rotation.y=Math.PI/2;
  const base=box(rearX-hallStart+.3,1.3,hallHalf*2,courtStone,(rearX+hallStart)/2,-.65,GZ,palace);
  base.name='Terrazza che sostiene il palazzo';base.userData.ground=true;
  for (const [wide,height,z] of [[22.95,.27,12.76],[22.75,.28,9.82],[22.98,.32,.27]]) {
    // Lo zoccolo termina ai lati del pianerottolo.
    const gap=z<1?5.2:0;
    for(const side of gap?[-1,1]:[0]){
      const span=gap?(wide-gap)/2:wide;
      const center=GZ+side*(gap+span)/2;
      box(.57,height,span,saltWhite,frontX-.07,z,center,palace);
      box(.32,.058,span-.18,goldTrim,frontX-.29,z-height*.24,center,palace);
    }
  }
  for(const dz of [-9.94,-6.8,6.8,9.94]){
    const z=GZ+dz;
    box(1,.32,.94,saltWhite,frontX-.20,.23,z,palace);
    mesh(new THREE.CylinderGeometry(.31,.44,8.0,12),saltWhite,frontX-.35,4.38,z,palace);
    box(.91,.27,.87,saltWhite,frontX-.35,8.55,z,palace);
    for(const y of [.48,8.32])mesh(new THREE.CylinderGeometry(.47,.47,.12,16),goldTrim,frontX-.35,y,z,palace);
  }
  for(const dz of [-8.32,-5.7,5.7,8.32]){
    arcade(frontX-.084,2.1,GZ+dz,1.08,2.43,true);
    arcade(frontX-.084,10.45,GZ+dz,.91,1.52,true);
  }
  // Profilo della guglia di Blender, condiviso dalle cinque torri.
  const spire = new THREE.LatheGeometry([[1.19,0.0],[1.2,0.09],[1.02,0.21],[0.79,0.52],[0.53,1.05],[0.39,1.42],[0.43,1.49],[0.35,1.54],[0.14,2.38],[0.1,2.7],[0.0,3.06]].map(([r,y])=>new THREE.Vector2(r,y)),16);
  const palaceMetal=new THREE.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.43,emissive:0x100e18});
  const towerRoof=palaceMetal.clone();
  const towerGold=goldTrim.clone();
  towerGold.roughness=.26;
  towerGold.metalness=.54;
  const reliefPoints=[], reliefColors=[], reliefFaces=[];
  function reliefPart(geo,x,y,z,hex,rx=0,ry=0) {
    const start=reliefPoints.length/3, tint=new THREE.Color(hex);
    geo.rotateX(rx).rotateY(ry).translate(x,y,z);
    const pos=geo.attributes.position;
    for(let i=0;i<pos.count;i++){
      reliefPoints.push(pos.getX(i),pos.getY(i),pos.getZ(i));
      const pigments=geo.attributes.color;
      if(pigments)reliefColors.push(pigments.getX(i),pigments.getY(i),pigments.getZ(i));
      else reliefColors.push(tint.r,tint.g,tint.b);
    }
    for(let i=0;i<(geo.index?.count??pos.count);i++)reliefFaces.push(start+(geo.index?geo.index.getX(i):i));
    geo.dispose();
  }
  const ivory=0xffedd3, brass=0xe7ad50, slate=0x465482;
  const molding=(x,y,z,w,h,d,c)=>reliefPart(new THREE.BoxGeometry(w,h,d),x,y,z,c);
  // Rosone arretrato fra due pilastri e fregio a gradoni.
  const roseX=PX-.62;
  reliefPart(new THREE.CircleGeometry(1.95,32),roseX,16.05,GZ,0x263957,0,-Math.PI/2);
  // Vetro radiale dietro alle nervature del rosone.
  const rosePane=canvasTex(256,256,(c,w,h)=>{
    c.translate(w/2,h/2);
    c.fillStyle='#192e59'; c.fillRect(-128,-128,256,256);
    c.strokeStyle='#26365a'; c.lineWidth=3;
    for(let i=0;i<12;i++){
      c.rotate(Math.PI/6);
      for(const [a,b,tint] of [[29,64,'#51bfd6'],[64,96,i%2?'#8977dc':'#30a3c6'],[96,128,'#ffd582']]){
        c.fillStyle=tint;
        c.beginPath(); c.arc(0,0,b,0,Math.PI/6);
        c.arc(0,0,a,Math.PI/6,0,true); c.closePath(); c.fill(); c.stroke();
      }
    }
  });
  const roseLight=new THREE.MeshBasicMaterial({map:rosePane});
  mesh(new THREE.CircleGeometry(1.81,36),roseLight,roseX-.029,16.05,GZ,palace).rotation.y=-Math.PI/2;
  for(const [r,w,c] of [[2.03,.15,ivory],[1.82,.065,brass],[.47,.085,brass]]){
    reliefPart(new THREE.TorusGeometry(r,w,5,32),roseX-.09,16.05,GZ,c,0,-Math.PI/2);
  }
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, y=16.05+Math.cos(a)*1.12,z=GZ+Math.sin(a)*1.12;
    reliefPart(new THREE.OctahedronGeometry(1).scale(.065,.61,.235),roseX-.08,y,z,i%2?0x79c4cf:0x9ca5e5,a);
  }
  reliefPart(new THREE.OctahedronGeometry(1).scale(.22,.43,.43),roseX-.1,16.05,GZ,brass);
  for(const side of [-1,1]){
    for(const dz of [2.77,4.76]){
      const z=GZ+side*dz;
      molding(roseX,16,z,.57,4.85,.47,ivory);
      molding(roseX-.29,16,z,.07,4.56,.087,brass);
      molding(roseX,18.55,z,.83,.33,.79,brass);
      reliefPart(new THREE.ConeGeometry(.54,1.56,8),roseX,19.46,z,slate);
    }
    for(let j=0;j<5;j++)molding(frontX+.22,14.31,GZ+side*(5.6+j*1.28),1.04,.8,.69,ivory);
    for(const dz of [5.66,8.35]){
      const z=GZ+side*dz;
      molding(frontX-.15,7.36,z,.3,2.95,1.17,slate);
      molding(frontX-.32,7.38,z,.065,2.87,.09,brass);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.16,.62,.56),frontX-.34,7.45,z,brass);
    }
  }
  for(const [x,y,w,d,c] of [[frontX,13.43,23,.32,slate],[frontX,13.69,23.3,.16,brass],
    [roseX,18.58,10.64,.35,ivory],[roseX,18.82,10.3,.13,brass]]){
    molding(x,y,GZ,1.15,d,w,c);
  }
  // Torri affusolate, cornici aggettanti, tetti e finestre nelle lanterne.
  for(const [dz,h,r] of [[-10.25,22,1.72],[10.45,22.6,1.71],[-5.65,26.8,1.55],[5.7,28.2,1.57],[0,31.8,1.39]]){
    const x=PX+4.0+(Math.abs(dz)<.1?1.4:0),z=GZ+dz;
    mesh(new THREE.CylinderGeometry(r*.88,r*1.07,h-13.35,16),saltWhite,x,(h+13.35)/2,z,palace);
    for(const y of [h-7.5,h-3.6,h-.46]){
      const w=r*(1.02+.11*(h-y)/h);
      mesh(new THREE.CylinderGeometry(w,w,.24,16),y>h-1?towerGold:saltWhite,x,y,z,palace);
    }
    const crown=mesh(new THREE.CylinderGeometry(r*.94,r*1.14,.68,16),saltWhite,x,h+.13,z,palace);
    crown.name='Cornice della torre';
    arcade(x-r*1.04,h-6.3,z,.96,1.74,true);
    arcade(x-r*.98,h-3.22,z,.91,1.82,true);
    const peak=artGeometry('Guglie');
    mesh(peak||spire,peak?towerRoof:roofTile,x,h+.43,z,palace).scale.setScalar(r);
    // Finestrature laterali delle lanterne e mensole della cornice.
    for(const sign of [-1,1]){
      for(const level of [h-6.3,h-3.22]){
        const face=z+sign*r*(level<h-4?1.008:.946);
        const turn=sign>0?0:Math.PI;
        glassPanel(x,level,face,.89,1.76,turn);
        reliefPart(new THREE.RingGeometry(.467,.533,12,1,0,Math.PI).scale(.89,1.76,1),x,level+1.267,face+sign*.026,brass,0,turn);
        molding(x,level+.76,face+sign*.019,.057,1.57,.066,brass);
        molding(x,level,face,.99,.102,.21,ivory);
      }
    }
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      reliefPart(new THREE.OctahedronGeometry(1).scale(.174,.463,.174),
        x+r*Math.cos(a),h-.344,z+r*Math.sin(a),brass);
    }
    for(const [dy,w,c] of [[.45,1.21,brass],[-.66,1.04,slate],[-3.82,1.05,slate],[.43+1.49*r,.443,brass]]){
      reliefPart(new THREE.CylinderGeometry(w*r,w*r,.14,16,1,true),x,h+dy,z,c);
    }
    for(const side of [-1,1]){
      molding(x-r*.68,h-3.58,z+side*r*.68,.28,5.87,.24,ivory);
    }
    if(h>25){
      const baseY=h-7.5;
      const length=baseY-14.15;
      const face=x-r*1.07;
      glassPanel(face,14,z,1.3,length*.79,-Math.PI/2);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.142,length*.32,.412),face-.049,14+length*.456,z,0x67c7d7);
      for(const sign of [-1,1])molding(face,14+length*.353,z+sign*.655,.129,length*.69,.09,brass);
    }
    mesh(new THREE.SphereGeometry(r*.106,8,5),towerGold,x,h+r*3.08+.48,z,palace);
  }
  // Cornici e logge condividono la geometria statica del prospetto.
  const loggia=artGeometry('Logge');
  for(const sign of [-1,1]){
    for(const offset of [5.7,8.32]){
      const z=GZ+sign*offset;
      if(loggia)reliefPart(loggia.clone(),frontX,2.1,z,ivory);
      for(const k of [-1,1])molding(frontX-.362,7.36,z+k*.578,.061,2.97,.048,brass);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.088,.302,.23),frontX-.511,7.45,z,0x65d4e5);
      reliefPart(new THREE.TorusGeometry(.704,.076,4,14,Math.PI).scale(1,1.52,1),
        frontX-.22,11.38,z,ivory,0,-Math.PI/2);
    }
    for(let i=0;i<5;i++){
      const x=PX+1.6+i*3.86,z=GZ+sign*11.31,turn=sign>0?0:Math.PI;
      molding(x-1.91,6.6,z,.39,13.21,.46,ivory);
      for(const y of [2.4,8.34]){
        glassPanel(x,y,z,1.67,3.15,turn);
        reliefPart(new THREE.RingGeometry(.467,.533,12,1,0,Math.PI).scale(1.67,3.15,1),x,y+2.268,z+sign*.052,brass,0,turn);
        molding(x,y+1.37,z+sign*.052,.097,2.81,.123,ivory);
        molding(x,y+1.87,z+sign*.052,1.65,.083,.123,ivory);
        molding(x,y,z,2.064,.19,.56,ivory);
      }
    }
    for(const y of [.36,7.12,12.96])molding(PX+9.34,y,GZ+sign*11.32,18.62,.22,.46,brass);
    for(let i=0;i<5;i++){
      const z=GZ+sign*(5.6+i*1.28);
      molding(frontX+.22,14.74,z,1.136,.14,.818,brass);
    }
  }
  for(const z of [-3.76,3.76]){
    glassPanel(roseX-.345,14.14,GZ+z,1.32,2.94,-Math.PI/2);
    reliefPart(new THREE.RingGeometry(.467,.533,12,1,0,Math.PI).scale(1.32,2.94,1),roseX-.41,16.257,GZ+z,brass,0,-Math.PI/2);
    reliefPart(new THREE.OctahedronGeometry(1).scale(.134,1.19,.385),roseX-.413,15.85,GZ+z,0x74d9de);
  }
  // Richiamo ai due soli del timpano. Le punte sono nello stesso gruppo dei fregi.
  for(const [offset,height,r] of [[-.73,9.88,.41],[.74,9.93,.61]]){
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8, reach=r+(i%2?.13:.215);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.045,i%2?.088:.166,.047),
        frontX-1.355,height+Math.cos(a)*reach,GZ+offset+Math.sin(a)*reach,brass,a);
    }
  }
  const panes=new THREE.BufferGeometry().setIndex(glassFaces);
  panes.setAttribute('position',new THREE.Float32BufferAttribute(glassPoints,3));
  panes.setAttribute('uv',new THREE.Float32BufferAttribute(glassUV,2));
  panes.computeVertexNormals();
  mesh(panes,lanternGlass,0,0,0,palace).userData.noShadow=true;

  // Orli ricamati e due soli sul tessuto, con la stessa tavolozza del portale.
  const brocade=canvasTex(192,384,(c,w,h)=>{
    const dye=c.createLinearGradient(0,0,w,h);
    dye.addColorStop(0,'#113966'); dye.addColorStop(.54,'#126585'); dye.addColorStop(1,'#29205f');
    c.fillStyle=dye; c.fillRect(0,0,w,h);
    c.strokeStyle='#ffcf70'; c.lineWidth=6;
    c.strokeRect(8,7,w-16,h-15);
    c.lineWidth=2; c.strokeRect(16,16,w-32,h-32);
    for(const [x,y,r,color] of [[74,128,26,'#d7faff'],[116,198,33,'#ffcd66']]){
      c.save(); c.translate(x,y);
      c.fillStyle=color; c.beginPath(); c.arc(0,0,r*.75,0,2*Math.PI); c.fill();
      for(let j=0;j<12;j++){
        c.rotate(Math.PI/6); c.beginPath(); c.moveTo(-4,r*.91);
        c.lineTo(0,r*1.38); c.lineTo(4,r*.91); c.fill();
      }
      c.restore();
    }
    for(const y of [51,286,319]){
      c.save(); c.translate(96,y); c.rotate(Math.PI/4); c.fillStyle='#ffe199';
      c.fillRect(-8,-8,16,16); c.restore();
    }
  });
  const silk=new THREE.MeshLambertMaterial({map:brocade,emissiveMap:brocade,emissive:0x9898a5,side:THREE.DoubleSide});
  const flags=[];
  for(const dz of [-8.35,-5.66,5.66,8.35]){
    const z=GZ+dz;
    molding(frontX-.73,8.99,z,.095,.105,1.88,brass);
    for(const side of [-1,1]){
      molding(frontX-.37,8.99,z+side*.78,.75,.091,.092,brass);
      reliefPart(new THREE.OctahedronGeometry(.13),frontX-.73,8.99,z+side*.98,brass);
    }
    const cloth=new THREE.PlaneGeometry(1.47,3.15,6,10);
    const flag=mesh(cloth,silk,frontX-.73,8.96,z,palace);
    cloth.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,-1.76,.2),2.08);
    flag.rotation.y=-Math.PI/2;
    flag.userData.noShadow=true;
    const p=cloth.attributes.position;
    p.setUsage(THREE.DynamicDrawUsage);
    flags.push({cloth,p,phase:dz*.53});
  }
  animated.push(t=>{
    if(!gL.visible)return;
    for(const {cloth,p,phase} of flags){
      for(let i=0;i<p.count;i++){
        const u=cloth.attributes.uv.getX(i)-.5,v=1-cloth.attributes.uv.getY(i);
        const wave=Math.sin(t*2.35+phase-5*v+u*2);
        const fold=Math.sin(11*u+v*1.9+wave*.58);
        p.setXYZ(i,1.47*u+.105*v*v*wave,-3.04*v-.48*(1-2*Math.abs(u))*v**5+.05*v*fold,
          v*(.21+.095*wave+.095*fold));
      }
      p.needsUpdate=true;
      cloth.computeVertexNormals();
    }
  });
  // Cornice a losanghe e petali intorno al rosone.
  for(const side of [-1,1]){
    for(let i=0;i<9;i++){
      const z=GZ+side*(4.67+i*.77);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.117,.19,.29),
        frontX-.394,9.34,z,i%2?brass:0x398795);
      molding(frontX-.22,9.56,z,.32,.068,.77,ivory);
    }
    for(let j=0;j<5;j++){
      const x=PX+1.6+j*3.86,z=GZ+side*11.52;
      molding(x,6.65,z,2.65,.084,.085,brass);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.47,.35,.13),x,6.65,z,brass);
      reliefPart(new THREE.OctahedronGeometry(1).scale(.33,.25,.135),x,6.65,z+side*.055,0x358a97);
    }
  }
  for(let j=0;j<12;j++){
    const a=(j+.5)*Math.PI/6;
    reliefPart(new THREE.OctahedronGeometry(1).scale(.074,.41,.145),
      roseX-.13,16.05+1.38*Math.cos(a),GZ+1.38*Math.sin(a),brass,a);
  }
  // Il riflesso si sposta con l'osservatore. Solo le superfici dorate reagiscono.
  const gilding={value:1};
  function polish(mat,mask){
    mat.customProgramCacheKey=()=> 'luminos-gold-'+mask;
    mat.onBeforeCompile=shader=>{
      shader.uniforms.gilding=gilding;
      shader.fragmentShader='uniform float gilding;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
        #include <emissivemap_fragment>
        vec3 ray=reflect(-normalize(vViewPosition),normal);
        float glint=pow(max(0.,dot(ray,normalize(vec3(.44,.52,.73)))),12.);
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        totalEmissiveRadiance+=vec3(1.,.61,.17)*gilding*(.19+glint*1.6+rim*.47)*(${mask});
      `);
    };
  }
  const filigree=new THREE.MeshLambertMaterial({vertexColors:true,emissive:0x150f14});
  const goldMask='smoothstep(.16,.42,vColor.r-vColor.b)';
  polish(filigree,goldMask);
  polish(towerRoof,goldMask);
  polish(towerGold,'1.');
  const carving=new THREE.BufferGeometry().setIndex(reliefFaces);
  carving.setAttribute('position',new THREE.Float32BufferAttribute(reliefPoints,3));
  carving.setAttribute('color',new THREE.Float32BufferAttribute(reliefColors,3));
  carving.computeVertexNormals();
  mesh(carving,filigree,0,0,0,palace);
  // Le stesse misure guidano il terreno e i gradini visibili.
  const steps=[];
  function tread(left,right,top,width,mat){
    const height=top+.03;
    box(right-left,height,width,mat,(left+right)/2,top-height/2,GZ,palace);
    steps.push({left,right,top,half:width/2});
  }
  for(let i=0;i<5;i++){
    const left=bridgeEnd+i*.24;
    tread(left,left+.24,.105+i*.065,7.85-i*.74,courtStone);
  }
  tread(bridgeEnd+5*.24,frontX+.215,.43,5.2,courtStone);
  for(let i=0;i<4;i++){
    const left=frontX+.215+i*.3;
    tread(left,left+.30,.35-.08*i,5.18,courtStone);
  }
  const doorTex = canvasTex(768,1024,(g,w,h)=>{
    const stone=g.createLinearGradient(0,0,w,h);
    stone.addColorStop(0,'#bd8061');stone.addColorStop(.47,'#864538');stone.addColorStop(1,'#452736');
    g.fillStyle=stone;g.fillRect(0,0,w,h);
    for(let j=0;j<w;j+=3){
      g.strokeStyle=j%4?'#ffd18d16':'#26172938';g.lineWidth=.85;
      g.beginPath();g.moveTo(j,0);
      g.bezierCurveTo(j+11*Math.sin(j),302,j-13*Math.cos(j),611,j,1024);g.stroke();
    }
    for(let i=0;i<3300;i++){
      const x=(i*67+i*i*13)%w,y=(i*41+i*i*7)%h;
      g.fillStyle=i%2?'#f4dfb32c':'#3e2e2933';g.fillRect(x,y,1+i%5,1+i%3);
    }
    g.strokeStyle='#daa15a';g.lineWidth=7;
    for(const off of [19,42,60])g.strokeRect(off,off,w-2*off,h-2*off);
    for(const bx of [192,576]){
      const carve = draw => {
        g.save();g.translate(-1,2.8);g.strokeStyle='#33192b';g.lineWidth=7.2;g.beginPath();draw();g.stroke();g.restore();
        g.save();g.translate(1,-.8);g.strokeStyle='#ffcf80';g.lineWidth=3.7;g.beginPath();draw();g.stroke();g.restore();
      };
      for(const row of [298,574,842]){
        carve(()=>g.roundRect(bx-117,row-122,234,244,27));
        for(const z of [-1,1]) {
          carve(()=>{g.moveTo(bx+z*85,row-108);g.quadraticCurveTo(bx+z*55,row-66,bx+z*92,row-65);g.quadraticCurveTo(bx+z*105,row-68,bx+z*94,row-83);});
        }
      }
      carve(()=>{
        g.moveTo(bx-88,322);g.quadraticCurveTo(bx,347,bx+87,314);g.quadraticCurveTo(bx+63,359,bx+19,365);
        g.quadraticCurveTo(bx-46,379,bx-88,322);
        g.moveTo(bx-6,330);g.lineTo(bx-6,219);
        g.quadraticCurveTo(bx+22,221,bx+62,298);g.quadraticCurveTo(bx+25,293,bx-6,315);
        g.moveTo(bx-15,240);g.quadraticCurveTo(bx-58,272,bx-73,307);g.lineTo(bx-15,312);
      });
      for(let j=0;j<3;j++)carve(()=>{for(let k=0;k<8;k++){const x=bx-94+k*23,y=373+j*10;g.moveTo(x,y);g.quadraticCurveTo(x+10,y-6,x+22,y);}});
      for(let j=0;j<10;j++)carve(()=>{
        const x=bx-90+j*19;
        g.moveTo(x,499+Math.abs(j-4)*4);g.quadraticCurveTo(bx+(j-4)*11,566,bx+(j-4)*8,647);
        if(j<7){const y=515+j*19;g.moveTo(bx-94+j*7,y);g.quadraticCurveTo(bx,y+34,bx+85-j*6,y);}
      });
      for(const off of [-42,45])carve(()=>{
        const x=bx+off;
        g.ellipse(x,786,15,20,-.16,0,Math.PI*2);
        g.moveTo(x-15,810);g.bezierCurveTo(x-28,824,x-24,872,x-33,895);
        g.lineTo(x+23,895);g.bezierCurveTo(x+16,864,x+23,827,x+12,810);
        g.moveTo(x-13,820);g.quadraticCurveTo(x+12,847,x+33,840);
        g.moveTo(x+12,824);g.quadraticCurveTo(x+19,834,x+41,832);
        g.moveTo(x+18,840);g.quadraticCurveTo(x+38,819,x+56,838);
        g.lineTo(x+49,866);g.lineTo(x+29,866);g.lineTo(x+18,840);
        g.moveTo(x-14,895);g.lineTo(x-20,913);g.moveTo(x+13,895);g.lineTo(x+18,913);
      });
    }
  });
  const doorX=frontX-1.29;
  const hinges=[];
  for(const side of [-1,1]){
    const z=GZ+side*1.284;
    const relief=doorTex.clone();
    relief.repeat.x=.5; relief.offset.x=side<0?.5:0;
    const doorMat=new THREE.MeshStandardMaterial({map:relief,bumpMap:relief,bumpScale:.085,roughness:.59,metalness:.17});
    const hinge=new THREE.Group();
    hinge.position.set(doorX,0,GZ+side*2.568);palace.add(hinge);
    hinges.push({hinge,side});
    const localZ=-side*1.284;
    const leaf=box(.22,8.55,2.54,doorMat,0,4.31,localZ,hinge);
    leaf.name='Battente con bassorilievi';
    const inlay=artGeometry('Battenti');
    if(inlay)mesh(inlay,palaceMetal,0,0,localZ,hinge).scale.z=-side;
    box(.37,.32,2.59,goldTrim,-.055,.26,localZ,hinge);
    for(const inz of [-1,1])box(.23,8.47,.085,goldTrim,-.12,4.29,localZ+inz*1.21,hinge);
    const handle=mesh(new THREE.TorusGeometry(.214,.046,6,18),goldTrim,-.29,3.98,localZ-side*.84,hinge);
    handle.rotation.y=-Math.PI/2;
    mesh(new THREE.SphereGeometry(.082,12,8),goldTrim,-.16,4.19,localZ-side*.84,hinge);
  }
  for(const side of [-1,1]){
    const z=GZ+side*2.99;
    box(1.34,.38,1.12,courtStone,doorX+.12,.26,z,palace);
    for(let i=0;i<13;i++)box(.83,.732,.68,saltWhite,doorX+.18,.73+i*.60,z,palace);
    box(1.15,.22,.93,courtStone,doorX+.08,8.75,z,palace);
  }
  for(let i=0;i<=26;i++){
    const a=i/26*Math.PI;
    const block=box(.78,.70,.48,i%6===0?goldTrim:saltWhite,doorX+.13,8.70+Math.sin(a)*2.96,GZ+Math.cos(a)*2.96,palace);
    block.rotation.x=-a;
  }
  const tympanum=mesh(new THREE.CircleGeometry(2.58,44,0,Math.PI),roofTile,doorX+.08,8.58,GZ,palace);
  tympanum.rotation.y=-Math.PI/2;
  for(const [z,y,r,mat] of [[-.73,9.88,.41,saltWhite],[.74,9.93,.61,goldTrim]]){
    const sun=mesh(new THREE.CylinderGeometry(r,r,.13,24),mat,doorX-.064,y,GZ+z,palace);
    sun.rotation.z=Math.PI/2;
  }
  // Doppia ghiera di conci profondi, fregio e chiave scolpita.
  const carvedStone=new THREE.MeshStandardMaterial({color:0xffe6c6,bumpMap:saltBump,bumpScale:.032,roughness:.72});
  for(const side of [-1,1]){
    const z=GZ+3.68*side;
    box(1.38,.29,1.03,carvedStone,doorX+.03,.20,z,palace);
    mesh(new THREE.CylinderGeometry(.31,.41,7.67,16),carvedStone,doorX-.03,4.15,z,palace);
    for(const y of [.48,8.02,8.30]) box(1.03,.22,.97,saltWhite,doorX-.035,y,z,palace);
    box(.12,7.60,.084,goldTrim,doorX-.405,4.22,z,palace);
  }
  for(let i=0;i<33;i++){
    const a=i/32*Math.PI,r=3.54;
    const block=box(i===16?1.09:.78,i===16?.76:.56,i===16?.46:.337,
      i===16?goldTrim:carvedStone,doorX-.117,8.64+Math.sin(a)*r,GZ+Math.cos(a)*r,palace);
    block.rotation.x=-a;
  }
  const fillet=mesh(new THREE.TorusGeometry(3.83,.062,5,40,Math.PI),goldTrim,doorX-.438,8.64,GZ,palace);
  fillet.rotation.y=-Math.PI/2;
  const entranceBarrier={x:doorX,z:GZ,w:.46,d:5.16,off:false};
  solids.push(entranceBarrier);
  let palaceOpening=0, palaceOpened=false;
  function openPalace(){
    if(palaceOpened)return;
    palaceOpened=true;
    hooks.closePanel?.();
  }
  animated.push((t,dt)=>{
    if(!palaceOpened || palaceOpening>=1)return;
    palaceOpening=Math.min(1,palaceOpening+dt/1.65);
    const ease=THREE.MathUtils.smoothstep(palaceOpening,0,1);
    for(const {hinge,side} of hinges)hinge.rotation.y=-side*1.48*ease;
    entranceBarrier.off=palaceOpening>=.88;
  });
  add({ id: 'porta', name: 'La porta del palazzo', pos: [PX - 1.4, 1.4, GZ], radius: 2.8, markerY: 4.4, desc: 'Incisa con barche, reti e ceste.',
    open: () => [h('h2', {}, 'La porta del palazzo'),
      h('p', {}, 'Una porta altissima. Sulla superficie sono incise barche, reti gettate in mare, uomini e donne che raccolgono qualcosa con grandi ceste.'),
      h('p', {}, 'Oltre questa porta c\'è la Regina Alithea. Dal soffitto della sala pendono migliaia di cristalli di sale, e la luce che danno è morbida come quella delle candele.'),
      h('p', { class: 'quote' }, '«Siate voi stessi. Il resto lo vedrà da sola.»'),
      palaceOpened ? null : h('p', {}, h('button', {class:'btn',type:'button',onclick:openPalace},'Apri il portone'))] });

  // Sala della profezia del capitolo 4 e stanze degli ospiti descritte nel capitolo 5.
  const carvedThrone = ['Base','Arco','BraccioSx','BraccioDx','GugliaSx','GugliaDx']
    .every(key => artGeometry('Trono'+key));
  const interior=palaceInterior(palace,PX,GZ,canvasTex,carvedThrone,artGeometry('SalaManti'),artGeometry('LampadaSale'));
  const aisleStone=interior.runnerMat;
  const marble=mesh(marbleFloor(rearX-hallStart,12.33),
    interior.marbleMat,(rearX+hallStart)/2,.012,GZ,palace);
  marble.name='Pavimento della sala della profezia';
  const aisle=box(15.7,.026,2.56,aisleStone,doorX+8.28,.019,GZ,palace);
  aisle.name='Corsia intarsiata';
  for(const side of [-1,1]) box(15.8,.027,.059,goldTrim,doorX+8.28,.025,GZ+side*1.32,palace);
  // Riflessi sulle otto facce, senza luci aggiuntive per i singoli pendenti.
  const pendantShape=new THREE.OctahedronGeometry(1,0);
  const pendantFacets=[];
  for(let i=0;i<pendantShape.attributes.position.count;i++){
    const f=[1.43,.68,1.15,.84,.83,1.33,.63,1.08][Math.floor(i/3)];
    const glow=pendantShape.attributes.position.getY(i)===0?1.1:.77;
    pendantFacets.push(f*glow,f*glow,f*glow);
  }
  pendantShape.setAttribute('color',new THREE.Float32BufferAttribute(pendantFacets,3));
  const ceilingCrystals=new THREE.InstancedMesh(pendantShape,
    new THREE.MeshBasicMaterial({vertexColors:true}),820);
  ceilingCrystals.name='Cristalli di sale sospesi';
  const crystal=new THREE.Object3D(), color=new THREE.Color();
  // 205 pendenti per lampadario, in quattro corone e una goccia centrale.
  const pendantTiers=[[72,1.52,12.32],[60,1.15,11.98],[44,.786,11.63],[28,.445,11.27],[1,0,10.96]];
  let pendant=0;
  for(let bay=0;bay<4;bay++)for(const [count,radius,y] of pendantTiers){
    for(let j=0;j<count;j++){
      const a=j*2*Math.PI/count;
      const length=radius===0?1.06:.34+.35*(.5+.5*Math.cos(a*(count===72?8:4)))+.16*(j%2);
      crystal.position.set(PX+3.46+bay*4.24+radius*Math.cos(a),y-length*.47,GZ+radius*Math.sin(a));
      crystal.rotation.set(0,j*.72,0);
      const width=radius===0?.146:.046+.011*(j%3);
      crystal.scale.set(width,length*.55,width);
      crystal.updateMatrix();
      ceilingCrystals.setMatrixAt(pendant,crystal.matrix);
      ceilingCrystals.setColorAt(pendant++,color.setHex([0xffce81,0x7edaff,0xffefd0,0xc0eaff][j%4]));
    }
  }
  ceilingCrystals.userData.noShadow=true;
  palace.add(ceilingCrystals);
  for(const x of [PX+4,PX+12.6]){
    const light=new THREE.PointLight(0xffd5a5,26,15,1.75);
    light.position.set(x,5.9,GZ);palace.add(light);
  }

  const daisStone=new THREE.MeshStandardMaterial({color:0xe6e1d6,bumpMap:saltBump,bumpScale:.035,roughness:.76});
  // Il trono si alza su tre gradini percorribili.
  const daisX=PX+11.5,daisDepth=5.56;
  for(let i=0;i<3;i++){
    const x=daisX+.55*i,len=daisX+daisDepth-x;
    box(len,.17,5.06-i*.38,daisStone,x+len/2,.085+.17*i,GZ,palace);
    box(.056,.068,5.05-i*.38,goldTrim,x+.027,.14+.17*i,GZ,palace);
  }
  function palaceGround(x,z){
    if(x<bridgeStart || x>rearX)return null;
    const dz=Math.abs(z-GZ);
    for(const step of steps)if(x>=step.left && x<step.right && dz<=step.half)return step.top;
    if(x<=bridgeEnd && dz<=2.27)return .04;
    if(x<daisX||x>daisX+daisDepth)return x>=hallStart && dz<hallHalf ? (dz<1.45?.032:.012) : null;
    for(let i=2;i>=0;i--)if(x>=daisX+i*.55&&Math.abs(z-GZ)<(5.06-i*.38)/2)return .17*(i+1);
    return null;
  }
  const ice=new THREE.MeshPhysicalMaterial({color:0xa6ecff,emissive:0x327cac,emissiveIntensity:.48,
    roughness:.23,clearcoat:.65,metalness:.1,bumpMap:saltBump,bumpScale:.036});
  const throneX=PX+16.01;
  const throne=box(.89,.27,1.42,ice,throneX,.98,GZ,palace);
  throne.name='Trono di ghiaccio luminoso';
  const throneBack=box(.29,1.99,1.47,ice,throneX+.41,1.63,GZ,palace);
  solid(throneX,GZ,1.02,1.57);
  const throneParts = [[throne,'TronoBase'], [throneBack,'TronoArco']];
  for(const side of [-1,1]){
    const armrest=box(.97,.168,.26,ice,throneX,1.26,GZ+side*.71,palace);
    const spire=mesh(new THREE.OctahedronGeometry(.19,0),ice,throneX+.36,2.33,GZ+side*.78,palace);
    spire.scale.y=2.57;
    const suffix = side < 0 ? 'Sx' : 'Dx';
    throneParts.push([armrest,'TronoBraccio'+suffix], [spire,'TronoGuglia'+suffix]);
  }
  // Le sei parti scolpite condividono il centro della seduta e il materiale.
  if (carvedThrone) {
    ice.vertexColors=true;
    ice.roughness=.41;
    ice.clearcoat=.22;
    ice.clearcoatRoughness=.36;
    ice.color.setHex(0xffffff);
    ice.emissive.setHex(0x14385b);
    ice.bumpMap=null;
    for (const [piece,key] of throneParts) {
      piece.geometry=artGeometry(key);
      piece.position.set(throneX,0,GZ);
      piece.scale.setScalar(1);
    }
  }
  halo(0x9de6ff,3.1,throneX+.3,1.91,GZ,palace,.27);
  const queen=npc('alithea',throneX+.02,GZ,Math.PI/2,{parent:gL,y:.80,seated:'seat'});
  queen.g.name='Regina Alithea';
  const queenBody={x:queen.g.position.x,z:GZ,r:.39};
  solids.push(queenBody);
  let queenMoving=0,queenComing=false;
  const court=npc('aldor',PX+2.5,GZ+2.25,Math.PI/2,{parent:gL});
  court.g.name='Aldor nel palazzo';solidR(PX+2.5,GZ+2.25,.25);
  add({id:'aldor-palazzo',name:'Aldor',pos:[PX+2.5,1.17,GZ+2.25],radius:2,markerY:2.33,
    open:()=>[h('h2',{},'Aldor'),h('p',{},'La regina vi aspetta in fondo alla sala. Potete avvicinarvi al trono.')]});
  const audience=add({id:'alithea-palazzo',name:'La regina Alithea',pos:[throneX-1.63,1.44,GZ],radius:2.15,markerY:2.47,
    open:()=>[h('h2',{},'La regina Alithea'),h('p',{},'Le stesse pietre che avete raccolto appartennero ai primi Guardiani. Furono loro a rinchiudere l’Oscurità in un sigillo.'),h('p',{},'Ora il sigillo sta cedendo. È per questo che le pietre si sono risvegliate.')]});
  animated.push((t,dt,ctx)=>{
    if(!gL.visible)return;
    const visitor=ctx?.me;
    if(visitor && visitor.x>daisX-1.7 && visitor.x<rearX && Math.abs(visitor.z-GZ)<3.15 && !queenComing){
      queenComing=true;queen.setSeated(false);
    }
    if(!queenComing || queenMoving>=1)return;
    const next=Math.min(1,queenMoving+dt/2.5);
    const nextX=THREE.MathUtils.lerp(throneX+.02,daisX-.24,next);
    if(visitor && Math.hypot(visitor.x-nextX,visitor.z-GZ)<.78)return;
    queenMoving=next;
    queenBody.x=nextX;
    queen.g.position.x=nextX;
    queen.g.position.y=palaceGround(queen.g.position.x,GZ)??0;
    queen.update(dt,queenMoving<1?1.8:0,t);
    audience.pos.x=queen.g.position.x;
    audience.pos.y=queen.g.position.y+1.15;
    audience.markerY=queen.g.position.y+2.14;
  });

  // Quattro camere, con porte vere nelle pareti laterali della sala.
  const roomNames=['Marco','Giulia','Sophia','Luca'],roomColor=[0x427bb9,0xac6441,0xa499cd,0x498970];
  const furnished=['Piumone','Testata','CuscinoSeta','TendaCamera'].every(key=>artGeometry(key));
  const cream=new THREE.MeshLambertMaterial({color:0xfff1de});
  const bedTones=[0x478cc8,0xc37847,0xb4a1db,0x569b70];
  function textile(piece,key,index){
    const geometry=artGeometry(key).clone(),c=geometry.attributes.color;
    const tint=new THREE.Color(bedTones[index]);
    for(let i=0;i<c.count;i++){
      if(c.getX(i)>.91 && c.getY(i)>.95 && c.getZ(i)>.96)
        c.setXYZ(i,tint.r,tint.g,tint.b);
    }
    piece.geometry=geometry;
    piece.material=lam(0xffffff,{vertexColors:true,flatShading:false,side:THREE.DoubleSide});
  }
  for(const side of [-1,1]){
    const partition=GZ+side*6.28,roomZ=GZ+side*8.34;
    const cells=[[PX+1.49,PX+9.7],[PX+9.7,rearX-.2]];
    cells.forEach(([a,b],i)=>{
      const index=(side<0?0:2)+i, mid=(a+b)/2,doorW=1.52;
      for(const [x0,x1] of [[a,mid-doorW/2],[mid+doorW/2,b]]){
        palaceWall(x1-x0,3.82,.31,(x0+x1)/2,1.91,partition);
      }
      palaceWall(doorW,1.53,.31,mid,3.06,partition,false);
      for(const sx of [-1,1])box(.13,2.29,.40,goldTrim,mid+sx*doorW/2,1.145,partition,palace);
      const ceiling=box(b-a,0.21,4.51,alcove,mid,3.85,roomZ,palace);
      ceiling.material=interior.skyMat;
      palaceWalls.push(ceiling);
      const bedX=b-1.68,bedZ=GZ+side*9.39;
      interior.guestRoom(mid-PX,side,bedX-PX,roomColor[index],index,furnished?artGeometry('TendaCamera'):null);
      box(2.05,.34,1.37,goldTrim,bedX,.17,bedZ,palace);
      box(2.05,.19,1.35,saltWhite,bedX,.438,bedZ,palace);
      const quilt=box(1.40,.11,1.34,lam(roomColor[index]),bedX-.30,.58,bedZ,palace);
      const pillow=mesh(new THREE.SphereGeometry(1,12,7),saltWhite,bedX+.71,.62,bedZ,palace);
      pillow.scale.set(.29,.146,.59);pillow.rotation.z=.21;
      const headboard=box(.11,1.12,1.42,courtStone,bedX+1.06,.56,bedZ,palace);
      if(furnished){
        textile(quilt,'Piumone',index);
        textile(headboard,'Testata',index);
        quilt.position.set(bedX,0,bedZ);
        headboard.position.set(bedX,0,bedZ);
        pillow.geometry=artGeometry('CuscinoSeta');
        pillow.material=cream;
        pillow.scale.setScalar(1);
        pillow.position.y=.69;
      }
      solid(bedX,bedZ,2.08,1.39);
      box(.48,.62,.56,courtStone,bedX+.69,.31,bedZ-side*.99,palace);
      if(index===0){
        // Capitolo 5. La pietra sul comodino è solo decorativa.
        const blueStone=new THREE.MeshStandardMaterial({color:0x249df9,emissive:0x0075ff,flatShading:true});
        const stone=mesh(new THREE.IcosahedronGeometry(.098,0),blueStone,bedX+.519,.7,bedZ-side*1.107,palace);
        stone.scale.set(1.07,.81,.94);
        animated.push(t=>{
          if(gL.visible)blueStone.emissiveIntensity=.68+.48*Math.pow(.5+.5*Math.sin(t*4.8),4);
        });
      }
      const starPoints=[];
      for(let j=0;j<90;j++)starPoints.push(a+.20+(j*67%193)/193*(b-a-.39),3.72,roomZ-2.05+(j*101%181)/181*4.1);
      const starDots=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(starPoints,3)),
        new THREE.PointsMaterial({color:0xe9dcff,size:.071,transparent:true,opacity:.83,depthWrite:false}));
      palace.add(starDots);
      add({id:'stanza-'+roomNames[index].toLowerCase(),name:'La stanza di '+roomNames[index],
        pos:[mid,1.05,partition+side*.78],radius:1.57,markerY:1.83,
        open:()=>[h('h2',{},'La stanza di '+roomNames[index]),h('p',{},'Sopra il letto, il soffitto sembra un cielo stellato. La luce di Luminos filtra nella stanza.')]});
    });
    for(const x of [PX+1.47,PX+9.7])palaceWall(.25,3.83,4.65,x,1.915,GZ+side*8.66);
  }
  interior.finish();
  animated.push((t,dt,ctx)=>{
    if(gL.visible)interior.decor.visible=!ctx?.me || (ctx.me.x>hallStart-(palaceOpened?18:2)
      && ctx.me.x<rearX+4 && Math.abs(ctx.me.z-GZ)<16);
  });
  // La direzione positiva corrisponde alla destra della camera.
  function soundscape(p,yaw,zone) {
    const rightX=Math.cos(yaw), rightZ=-Math.sin(yaw);
    const mix={indoor:inPalace(p.x,p.z),exposed:zone==='ponte'||zone==='belvedere',
      night,falls:0,fallsPan:0,birds:0,birdsPan:0,crystals:0,crystalsPan:0};
    function listen(key,x,z,range,power=1) {
      const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
      const level=power*(1-THREE.MathUtils.smoothstep(d,1,range));
      if(level<=mix[key])return;
      mix[key]=level;
      mix[key+'Pan']=.78*(dx*rightX+dz*rightZ)/Math.max(2,d);
    }
    for(const f of fallSounds)listen('falls',f.x,f.z,f.range);
    for(const {g} of kites)listen('birds',g.position.x,g.position.z,23);
    for(const [x,z] of quartzSounds)listen('crystals',x,z,8,.68);
    listen('crystals',treeX,treeZ,12);
    return mix;
  }
  function inPalace(x,z){return x>hallStart && x<rearX && Math.abs(z-GZ)<hallHalf;}

  // --- il Giardino dell'Equilibrio: un'arena a cielo aperto, divisa in quattro ---
  const AX = LX + 39, AZ = -30;
  // Travertino chiaro con giunti sfalsati e profili in ottone.
  const stoneMap=canvasTex(512,512,(c,w,h)=>{
    c.fillStyle='#b9a998'; c.fillRect(0,0,w,h);
    for(let j=0;j<8;j++)for(let i=-1;i<4;i++){
      const x=i*128+(j%2)*64,y=j*64;
      c.fillStyle=['#fff5df','#f5e7d2','#f8eedc','#fff9ec'][(i+1+j*3)%4];
      c.fillRect(x+1,y+1,126,62);
      c.fillStyle='#ffffff99'; c.fillRect(x+1,y+1,126,2);
    }
  });
  stoneMap.wrapS=stoneMap.wrapT=THREE.RepeatWrapping;
  const limestone=new THREE.MeshLambertMaterial({map:stoneMap,side:THREE.DoubleSide});
  const arenaBrass=new THREE.MeshStandardMaterial({color:0xe9b567,roughness:.45,metalness:.28,emissive:0x432909});
  function inlay(r,w,y,material,arc=Math.PI*2){
    return mesh(new THREE.RingGeometry(r,r+w,80,1,Math.PI*1.5+(Math.PI*2-arc)/2,arc).rotateX(-Math.PI/2),material,AX,y,AZ,gL);
  }
  mesh(pave(new THREE.CylinderGeometry(15,12,1.4,64)),terraceMat,AX,-.7,AZ,gL);
  mesh(gardenRock(12,20,2.7),ledgeMat,AX,-11,AZ,gL).rotation.x=Math.PI;
  // Il bordo circolare è gestito dall'area percorribile e dal ponte in sovrapposizione.
  for(let k=0;k<4;k++){
    const r=10.6+k*1.1,y=.5+k*.55,arc=Math.PI*1.88;
    const wall=new THREE.CylinderGeometry(r,r,.55,80,1,true,Math.PI*.06,arc);
    const top=new THREE.RingGeometry(r,r+1.1,80,1,Math.PI*1.56,arc).rotateX(-Math.PI/2);
    for(let i=0;i<wall.attributes.uv.count;i++){
      wall.attributes.uv.setXY(i,(i%81)/5,Math.floor(i/81)*.125);
      top.attributes.uv.setXY(i,(i%81)/5,Math.floor(i/81)*.25);
    }
    mesh(wall,limestone,AX,y-.275,AZ,gL);
    mesh(top,limestone,AX,y,AZ,gL);
    inlay(r,.085,y+.011,arenaBrass,arc);
  }
  inlay(9.54,.12,.025,arenaBrass);
  inlay(9.81,.045,.025,arenaBrass);
  inlay(0,1.28,.046,limestone);
  inlay(1.19,.1,.055,arenaBrass);
  inlay(.68,.045,.055,arenaBrass);
  // i quattro settori
  const sectors = [
    { id: 'acqua', dx: 3.5, dz: -4, col: 0x5aa8e8, txt: 'una coperta d\'acqua' },
    { id: 'terra', dx: -3.5, dz: -4, col: 0x8a6a4a, txt: 'una di terra e rocce' },
    { id: 'piante', dx: -3.5, dz: 4, col: 0x4a9a5a, txt: 'una di piante rigogliose' },
    { id: 'sale', dx: 3.5, dz: 4, col: 0xf6f0e2, txt: 'e l\'ultima di sale, come la spiaggia dove erano arrivati' },
  ];
  const poolMap=canvasTex(256,256,(c,w,h)=>{
    c.fillStyle='#2398bc'; c.fillRect(0,0,w,h);
    for(let i=0;i<38;i++){
      c.strokeStyle=i%4?'#aafaff75':'#eaffffcf'; c.lineWidth=1+i%3;
      c.beginPath();
      for(let x=0;x<=w;x+=2)c.lineTo(x,i*7-4+4*Math.sin(x*Math.PI/32+i)+3*Math.cos(x*Math.PI/64+i*.4));
      c.stroke();
    }
  });
  poolMap.wrapS=THREE.RepeatWrapping;
  const soilMap=canvasTex(256,256,(c,w,h)=>{
    c.fillStyle='#bb855f'; c.fillRect(0,0,w,h);
    for(let i=0;i<1800;i++){
      c.fillStyle=i%2?'#e4b78280':'#774b3966';
      c.fillRect((i*71)%256,(i*113+Math.sin(i)*75+80)%256,2+i%7,1+i%3);
    }
  });
  const fieldMats=[
    new THREE.MeshLambertMaterial({map:poolMap,emissive:0x155579}),
    new THREE.MeshLambertMaterial({map:soilMap}),
    new THREE.MeshLambertMaterial({map:soilMap,color:0x75df8d}),
    saltWhite
  ];
  const fields=sectors.map(({dx,dz},i)=>{
    const start=[0,.5,1,1.5][i]*Math.PI;
    const geo=new THREE.RingGeometry(1.04,9.12,32,1,start,Math.PI/2).rotateX(-Math.PI/2);
    geo.translate(Math.sign(dx)*.24-dx,0,Math.sign(dz)*.24-dz);
    return mesh(geo,fieldMats[i],AX+dx,.03,AZ+dz,gL);
  });
  const stone=lam(0x926749);
  for(const [x,z] of [[-5.5,-6.5],[-2,-6],[-5,-2.2]]){
    const rock=mesh(new THREE.DodecahedronGeometry(.7,1),stone,AX+x,.32,AZ+z,gL);
    rock.scale.set(1,.83,.94); rock.rotation.y=x;
    solidR(AX+x,AZ+z,.7);
  }
  const sprouts=[];
  const turf=lam(0x57985c);
  for(let i=0;i<26;i++){
    const a=rnd(.16,1.41),r=rnd(2,8.75),size=rnd(.25,.55);
    const x=AX-r*Math.cos(a),z=AZ+r*Math.sin(a);
    const plant=mesh(new THREE.IcosahedronGeometry(size,0),turf,x,.09,z,gL);
    plant.scale.y=.39;
    sprouts.push([x,.07,z,size*1.52]);
  }
  plantBed(gL,sprouts);
  animated.push(t=>{
    if(!gL.visible)return;
    poolMap.offset.x=(t*.037)%1;
    fields[0].material.emissive.setHSL(.54,.65,.16+.035*Math.sin(t*1.8));
  });
  add({ id: 'arena', name: "Il Giardino dell'Equilibrio", pos: [AX, 1, AZ + 8.5], radius: 2.4, markerY: 2.4, desc: 'Qui i Guardiani imparano a usare i loro doni.',
    open: () => [h('h2', {}, "Il Giardino dell'Equilibrio"),
      h('p', {}, 'Del giardino ha solo il nome: è un\'immensa arena circolare a cielo aperto, circondata da gradinate di pietra bianca. Il terreno al centro è diviso in quattro parti, una per ciascuno dei Guardiani: una coperta d\'acqua, una di terra e rocce, una di piante rigogliose, e l\'ultima di sale.'),
      h('p', { class: 'quote' }, '«Perché si chiama Giardino dell\'Equilibrio», chiese Luca, «se non c\'è nemmeno un fiore?»'),
      h('p', {}, 'Qui Aldor insegna ai Guardiani a usare i loro doni: il Flusso, la Natura, la Memoria, la Luce. Le pietre fanno solo metà del lavoro. L\'altra metà la fanno loro.')] });

  // --- il belvedere dei quattro cammini: i luoghi del viaggio, ancora chiusi ---
  const BX = LX + 39, BZ = 23;
  mesh(pave(new THREE.CylinderGeometry(8, 6, 1, 12).scale(1, 1, 0.5)), terraceMat, BX, -0.5, BZ, gL);
  mesh(gardenRock(6,10,5.4,.5), ledgeMat, BX, -6, BZ, gL).rotation.x = Math.PI;
  plantRim(AX,AZ,14.4,14.4,[.3,.81,2.47,3.27,4.04,5.72],2.15);
  plantRim(BX,BZ,6.65,3.26,[.3,.86,2.45,3.15,3.72,5.76]);
  plantBed(gL,gardenBeds);
  gardenBorder(gL,mainBorder);
  // Una raffica attraversa i gruppi di piante con una fase legata alla posizione.
  const windTime={value:0};
  function breeze(mat,kind,weight){
    const original=mat.onBeforeCompile;
    mat.customProgramCacheKey=()=> 'luminos-wind-'+kind;
    mat.onBeforeCompile=(shader,renderer)=>{
      original.call(mat,shader,renderer);
      shader.uniforms.windTime=windTime;
      shader.vertexShader='uniform float windTime;\n#ifndef USE_INSTANCING\nattribute float flex;\n#endif\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 anchor=instanceMatrix[3].xyz;
          float bend=${weight};
        #else
          vec3 anchor=position;
          float bend=flex;
        #endif
        vec3 gardenPos=(modelMatrix*vec4(anchor,1.)).xyz;
        float phase=dot(gardenPos.xz,vec2(.63,.39));
        float gust=sin(phase-windTime*1.52)+.34*sin(phase*2.7-windTime*3.1);
        vec3 drift=vec3(gust,.12*gust,.42*sin(phase-windTime*1.34))*bend;
        #ifdef USE_INSTANCING
          // Riporta il vento negli assi locali delle singole piante.
          mat3 basis=mat3(instanceMatrix);
          transformed+=vec3(dot(drift,basis[0]),dot(drift,basis[1]),dot(drift,basis[2])) /
            max(vec3(.0001),vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2])));
        #else
          transformed+=drift;
        #endif
      `);
    };
  }
  breeze(shrubMat,'fiori','smoothstep(.01,.65,position.y)*.105');
  breeze(pineMat,'pini','smoothstep(.28,2.4,anchor.y)*.105');
  breeze(leafMat,'iride','.065+.025*position.y');
  // Foglie portate dal vento, tutte in una singola chiamata di disegno.
  const blade=new THREE.BufferGeometry();
  blade.setAttribute('position',new THREE.Float32BufferAttribute([-.11,0,0,0,.026,-.055,.14,0,0,0,.026,.055,0,.057,0],3));
  blade.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);
  blade.computeVertexNormals();
  const drifters=new THREE.InstancedMesh(blade,new THREE.MeshLambertMaterial({side:THREE.DoubleSide}),32);
  drifters.userData.noShadow=true;
  drifters.boundingSphere=new THREE.Sphere(new THREE.Vector3(GXL,2,GZ-14),28);
  const driftingLeaf=new THREE.Object3D();
  for(let i=0;i<drifters.count;i++)drifters.setColorAt(i,new THREE.Color([0x83c987,0xf3cb72,0xade89d][i%3]));
  gL.add(drifters);
  animated.push(t=>{
    if(!gL.visible)return;
    windTime.value=t;
    for(let i=0;i<drifters.count;i++){
      const u=(i*.618+t*(.047+.004*(i%4)))%1;
      const a=i*2.4+t*1.32;
      driftingLeaf.position.set(GXL-9+u*16, .15+3.6*(1-u)+.28*Math.sin(a), (i%4?GZ:AZ)+6*Math.sin(i*3.7)+Math.cos(a));
      driftingLeaf.rotation.set(a,.5*Math.sin(a),.53*Math.cos(a));
      driftingLeaf.scale.setScalar(Math.min(1,u*7,(1-u)*7));
      driftingLeaf.updateMatrix();
      drifters.setMatrixAt(i,driftingLeaf.matrix);
    }
    drifters.instanceMatrix.needsUpdate=true;
  });
  // Un unico gruppo di scintille, senza sorgenti luminose aggiuntive.
  const moteMap=canvasTex(64,64,(ctx,w,h)=>{
    const glow=ctx.createRadialGradient(32,32,0,32,32,32);
    glow.addColorStop(0,'#ffffffff');
    glow.addColorStop(.12,'#fffffff2');
    glow.addColorStop(.24,'#ffffff70');
    glow.addColorStop(1,'#ffffff00');
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,w,h);
  });
  const motes=new THREE.BufferGeometry();
  const motePos=new THREE.BufferAttribute(new Float32Array(144*3),3).setUsage(THREE.DynamicDrawUsage);
  const moteRGB=new THREE.BufferAttribute(new Float32Array(motePos.array.length),3).setUsage(THREE.DynamicDrawUsage);
  motes.setAttribute('position',motePos);
  motes.setAttribute('color',moteRGB);
  motes.boundingSphere=new THREE.Sphere(new THREE.Vector3(GXL,2,-12),32);
  const sparkle=new THREE.PointsMaterial({map:moteMap,size:.22,transparent:true,
    vertexColors:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const dust=new THREE.Points(motes,sparkle);
  dust.userData.noShadow=true;
  gL.add(dust);
  const tints=[0x92fdff,0xffdb78,0xa9ffcd,0xeccaff].map(c=>new THREE.Color(c));
  animated.push(t=>{
    if(!gL.visible)return;
    const pulse=.5+.5*Math.sin(t*.9);
    const dark=1-luminosDay().k;
    quartzMaterial.emissiveIntensity=.58+(.47+dark)*pulse;
    sparkle.opacity=.65+.26*dark;
    for(let i=0;i<motePos.count;i++){
      const garden=i<96, tree=i<52;
      const life=(i*.618034+t*(.065+.006*(i%7)))%1;
      const a=i*2.4+t*(tree ? .27 : .08);
      const r=tree?1.15+1.62*life:garden?3+(i%17)*.41:2+(i%13)*.53;
      const x=(tree?treeX:GXL)+r*Math.cos(a);
      const z=(tree?treeZ:garden?GZ:AZ)+r*Math.sin(a);
      motePos.setXYZ(i,x,.13+life*(tree?5.25:1.88)+.1*Math.sin(a*4),z);
      const col=tints[garden?i%4:(x>AX?0:1)+(z>AZ?2:0)];
      const light=Math.sin(life*Math.PI)*(.95+.62*Math.sin(3*t+i)+.48*pulse);
      moteRGB.setXYZ(i,col.r*light,col.g*light,col.b*light);
    }
    motePos.needsUpdate=moteRGB.needsUpdate=true;
  });
  edge(BX, BZ, 7.4, 3.6, [-Math.PI / 2]);
  const CAMMINI = [
    { id: 'selva', nome: 'La Selva di Maestrale', dir: -0.75, dist: 110, col: 0xb8d8c8 },
    { id: 'monte', nome: 'Il Monte Zavorra', dir: -0.25, dist: 135, col: 0x2a2630 },
    { id: 'risacca', nome: 'La Risacca', dir: 0.25, dist: 125, col: 0x9fd8ff },
    { id: 'solaria', nome: 'Solaria, la Città di Luce', dir: 0.75, dist: 150, col: 0xffe0a0 },
  ];
  CAMMINI.forEach((c, i) => {
    const ex = BX + Math.sin(c.dir) * 3.5, ez = BZ + 3 + Math.cos(c.dir) * 0.6, tx = BX + Math.sin(c.dir) * c.dist, tz = BZ + Math.cos(c.dir) * c.dist;
    // un tratto di ponte di luce che si interrompe, e un cancello di luce chiuso
    const len = 5, mx = ex + Math.sin(c.dir) * len / 2, mz = ez + Math.cos(c.dir) * len / 2;
    const b = mesh(new THREE.BoxGeometry(1.4, 0.08, len), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0c8).multiplyScalar(1.7), transparent: true, opacity: 0.35 }), mx, -0.05, mz, gL); b.rotation.y = c.dir;
    const gx = ex + Math.sin(c.dir) * 1.2, gz = ez + Math.cos(c.dir) * 1.2;
    const gate = mesh(new THREE.TorusGeometry(1.1, 0.06, 6, 24, Math.PI), glow(0xfff4d8), gx, 0, gz, gL); gate.rotation.y = c.dir;
    const veil = mesh(new THREE.CircleGeometry(1.05, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.35, side: THREE.DoubleSide }), gx, 0, gz, gL); veil.rotation.y = c.dir;
    const t = canvasTex(400, 160, () => {});
    const s = sign(1.6, 0.64, t, gx - Math.sin(c.dir) * 0.15, 1.75, gz - Math.cos(c.dir) * 0.15, c.dir + Math.PI, gL);
    c.draw = () => { const { g } = t.userData, a = apertura(c.id); g.clearRect(0, 0, 400, 160); g.fillStyle = 'rgba(30,24,60,.88)'; g.beginPath(); g.roundRect(0, 0, 400, 160, 18); g.fill(); g.textAlign = 'center'; g.fillStyle = '#f5c56b'; g.font = 'bold 30px Georgia'; g.fillText(c.nome, 200, 62); g.fillStyle = '#efeaf8'; g.font = '24px Georgia'; g.fillText(a.testo, 200, 112); t.needsUpdate = true; };
    c.draw();
    solidR(gx, gz, 0.9);
    add({ id: 'cammino-' + c.id, name: c.nome, pos: [gx - Math.sin(c.dir) * 0.6, 1, gz - Math.cos(c.dir) * 0.6], radius: 1.9, markerY: 2.5, desc: 'Uno dei quattro cammini, ancora chiuso.',
      open: () => apertura(c.id).aperto
        ? [h('h2', {}, 'I quattro cammini'), h('h3', {}, c.nome), h('p', {}, 'Il ponte di luce si allunga oltre il cancello. Il cammino è aperto.'),
          h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.travel('cammino-' + c.id) }, 'Attraversa il cammino'))]
        : [h('h2', {}, 'I quattro cammini'), h('h3', {}, c.nome),
        h('p', {}, 'Laggiù, lontano, oltre il ponte di luce che si interrompe. Il cammino è ancora chiuso.'), h('p', { style: 'color:#f5c56b' }, apertura(c.id).lungo),
        h('p', { class: 'muted' }, 'I quattro cammini si aprono uno alla volta. Che cosa c\'è laggiù lo scoprirai camminandoci, o leggendo.')] });
    c.veil = veil;
    // il luogo, lontano, sopra il mare di nubi
    const g = new THREE.Group(); g.position.set(tx, 4 + i * 3, tz); gL.add(g);
    mesh(new THREE.CylinderGeometry(14, 12, 3, 12), islandMat, 0, 0, 0, g); mesh(new THREE.ConeGeometry(12, 22, 12), islandUnder, 0, -12, 0, g).rotation.x = Math.PI;
    panorama(g,c.id,animated);
    if (c.id === 'selva') for (let k = 0; k < 12; k++) { const a = k * 0.55, r = 3 + (k % 4) * 2.4; mesh(new THREE.CylinderGeometry(0.7, 1.1, 22, 7), lam(0xb8b0a0), Math.cos(a) * r, 11, Math.sin(a) * r, g); mesh(new THREE.IcosahedronGeometry(5, 0), lam(0xc8e0d8), Math.cos(a) * r, 24, Math.sin(a) * r, g); }
    if (c.id === 'monte') { mesh(new THREE.ConeGeometry(11, 30, 7), lam(0x2a2630), 0, 16, 0, g); for (let k = 0; k < 6; k++) { const v = mesh(new THREE.BoxGeometry(0.3, 18, 0.3), glow(0xd8b04a, { k: 1 }), Math.cos(k) * 4, 12, Math.sin(k) * 4, g); v.rotation.z = Math.cos(k * 2) * 0.4; } }
    if (c.id === 'risacca') { for (let k = 0; k < 5; k++) { const f = mesh(new THREE.PlaneGeometry(2.5, 16), new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide }), -6 + k * 3, 6 + (k % 2) * 4, 0, g); f.rotation.z = (k - 2) * 0.35; } }
    if (c.id === 'solaria') { for (let k = 0; k < 9; k++) { const a = k * 0.7, r = 2 + (k % 3) * 3.5, hh = 10 + (k % 4) * 6; mesh(new THREE.CylinderGeometry(0.9, 1.3, hh, 8), saltWhite, Math.cos(a) * r, hh / 2, Math.sin(a) * r, g); mesh(new THREE.ConeGeometry(1.4, 4, 8), lam(0xe8c070), Math.cos(a) * r, hh + 2, Math.sin(a) * r, g); }
      mesh(new THREE.CylinderGeometry(1.4, 1.8, 34, 10), saltWhite, 0, 17, 0, g); const beam = mesh(new THREE.ConeGeometry(4, 60, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), 0, 35, 0, g); beam.rotation.z = Math.PI / 2; beam.geometry.translate(0, -30, 0);
      const pivot = new THREE.Group(); pivot.position.set(0, 35, 0); g.add(pivot); beam.position.set(0, 0, 0); pivot.add(beam); faro(beam,pivot,halo(0xffe0a0, 14, 0, 35, 0, g, 0.7),60); animated.push(t => { if (gL.visible) pivot.rotation.y = t * 0.38; }); }
  });
  add({ id: 's-lampare', name: "L'orizzonte", pos: [BX, 0.6, BZ + 2.6], radius: 1.4, hidden: true, secret: 'lampare', markerY: 1.8, desc: 'Le lampare.',
    use: () => hooks.toast(night > 0.5 ? '🏮 Le lampare: luci calde, gialle, perfettamente immobili, basse sull\'orizzonte. «Il mare dall\'altra parte non dimentica niente. Trattiene la luce di ogni barca che l\'ha attraversato. E noi la vediamo da qui.»' : '🌅 Adesso c\'è la luce dei due soli. Torna qui quando tramontano: sull\'orizzonte compaiono altre luci.'), canDiscover: () => night > 0.5 });

  // --- giorno e notte di Luminos ---
  let night = 0, skyAcc = 99, lastK = -1;
  animated.push((t, dt) => {
    if (!gL.visible) return;
    const { k, p } = luminosDay(); night = 1 - k;
    skyAcc += dt; if (skyAcc > 0.5 || Math.abs(k - lastK) > 0.02) { skyAcc = 0; lastK = k; paintSky(k, 1); }
    hemiL.intensity = 0.62 + k * 0.92; sunL.intensity = 0.24 + k * 1.94;
    hemiL.color.setHex(0x929fe9).lerp(_a.setHex(0xd9edff),k);
    hemiL.groundColor.setHex(0x665180).lerp(_a.setHex(0xd6acaa),k);
    sunL.color.setHex(0xabcaff).lerp(_a.setHex(0xffe1ae),k).lerp(amberSky,4*k*night*.76);
    sunL.position.set(170,55+98*k,108);
    // i soli scendono uno dietro l'altro
    const set = p < 0.62 ? 0 : p < 0.75 ? (p - 0.62) / 0.13 : p < 0.92 ? 1 : 1 - (p - 0.92) / 0.08;
    sunA.position.y = 73 - set * 90; sunB.position.y = 79 - Math.min(1, set * 1.15) * 98; sunHA.position.y = sunA.position.y; sunHB.position.y = sunB.position.y;
    const dusk = 4*k*night;
    wisps.forEach((mat,i)=>{
      mat.color.copy(nightMist).lerp(dayMist,k).lerp(amberSky,dusk*0.78);
      mat.opacity = (.74+.08*i)*(.38+.62*k);
    });
    highClouds.forEach(({bank,z},i)=>{ bank.position.z=z+(5+i%3*3)*Math.sin(t*(.012+.003*(i%3))+i); });
    clouds.position.x = 3*Math.sin(t*0.026);
    sunA.material.opacity = THREE.MathUtils.smoothstep(sunA.position.y,-7.5,12);
    sunB.material.opacity = THREE.MathUtils.smoothstep(sunB.position.y,-10.3,15);
    sunHA.material.opacity = 0.53*sunA.material.opacity;
    sunHB.material.opacity = 0.53*sunB.material.opacity;
    sunA.visible = sunHA.visible = sunA.position.y > -7.5;
    sunB.visible = sunHB.visible = sunB.position.y > -10.3;
    lanternGlass.emissive.setHex(0xffffff).lerp(_a.setHex(0xffcc98),night);
    roseLight.color.setScalar(.78+.7*night);
    gilding.value=.2+.8*k+.76*dusk;
    lanternGlass.emissiveIntensity=.64+1.75*night+2*Math.sin(Math.PI*aurora/7);
    stars.material.opacity = night * 0.95; lampare.material.opacity = night;
  });
  // la luce di Luminos (di notte resta un blu profondo: a Luminos il buio vero non arriva mai)
  const FOG_L_DAY = new THREE.Color(0xffdece), FOG_L_NIGHT = new THREE.Color(0x332c5e), TIDE_GOLD = new THREE.Color(0xffd890);

  // ---------- pannelli condivisi ----------
  function countdown() {
    const u = data.uscita && /^\d{4}-\d{2}-\d{2}$/.test(data.uscita) ? new Date(data.uscita + 'T00:00:00') : null;
    if (!u) return { giorni: null, periodo: data.periodo };
    const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { giorni: Math.max(0, Math.round((u - today) / 86400000)), data: u.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) };
  }
  function apertura(id) {
    const d = data.aperture?.[id], u = d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T00:00:00') : null;
    if (!u) return { testo: 'si apre più avanti', lungo: 'Si apre più avanti.' };
    const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), g = Math.round((u - today) / 86400000);
    if (g <= 0) return { testo: 'aperto', lungo: 'Il cammino è aperto.', aperto: true };
    return { testo: `si apre tra ${g} ${g === 1 ? 'giorno' : 'giorni'}`, lungo: `Si apre il ${u.toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}.` };
  }
  setInterval(() => CAMMINI.forEach(c => c.draw()), 3600000);
  function bookPanel() {
    const c = countdown();
    return [h('h2', {}, 'Il libro'), h('img', { src: data.copertina || 'img/copertina.jpg', alt: 'Copertina de «I quattro Guardiani e il regno perduto della Luce»', style: 'width:150px;float:right;margin:0 0 10px 14px;border-radius:4px' }),
      h('h3', {}, 'I quattro Guardiani e il regno perduto della Luce'),
      h('p', {}, 'Di Nicola Gobbini. Il primo volume della serie «I Quattro Guardiani», per ragazzi dai 9 ai 12 anni.'),
      h('p', { class: 'quote' }, 'Il mare ricorda ogni luce. Anche quelle che credevi spente.'),
      data.cartaceo ? h('p', { style: 'color:#f5c56b;clear:both' }, 'Disponibile su Amazon in cartaceo (copertina flessibile, 196 pagine) e in ebook (formato Kindle).') : data.acquisto ? h('p', { style: 'color:#f5c56b;clear:both' }, 'L\'ebook è disponibile su Amazon (formato Kindle). La versione cartacea arriva presto.') : c.giorni != null ? h('div', { class: 'big', style: 'font-size:32px;clear:both' }, c.giorni === 0 ? 'Esce oggi!' : `${c.giorni} ${c.giorni === 1 ? 'giorno' : 'giorni'} all'uscita`) : h('p', { style: 'color:#f5c56b;clear:both' }, `Uscita: ${c.periodo || 'presto'}. La data esatta arriva qui appena c'è.`),
      data.cartaceo ? h('p', {}, h('a', { class: 'btn', href: data.cartaceo, target: '_blank', rel: 'noopener' }, 'Compra il libro cartaceo su Amazon'), ' ', data.acquisto ? h('a', { class: 'btn', href: data.acquisto, target: '_blank', rel: 'noopener' }, 'Compra l\'ebook') : null, ' ', h('button', { class: 'btn', type: 'button', onclick: () => hooks.openPanel(signupPanel(), 'Prossime uscite') }, 'Avvisami delle prossime uscite')) : h('p', {}, h('button', { class: 'btn', type: 'button', onclick: () => hooks.openPanel(signupPanel(), 'Avvisami quando esce') }, data.acquisto ? 'Avvisami quando esce il cartaceo' : 'Avvisami all\'uscita'))];
  }
  function signupPanel() {
    return [h('h2', {}, data.cartaceo ? 'Avvisami delle prossime uscite della serie' : data.acquisto ? 'Avvisami quando esce il cartaceo' : 'Avvisami quando esce'),
      h('p', {}, data.cartaceo ? 'Il primo libro è disponibile su Amazon, in cartaceo e in ebook. Lascia la tua email: ti scriviamo quando esce un nuovo libro della serie. Nessuna pubblicità.' : data.acquisto ? 'L\'ebook è già disponibile. Lascia la tua email: ti scriviamo quando esce la versione cartacea. Nessuna pubblicità.' : 'Lascia la tua email e ricevi un messaggio il giorno in cui il libro esce. Niente altro.'),
      h('p', { class: 'muted' }, 'Il modulo è per adulti: genitori, insegnanti, bibliotecari e lettori grandi. Se hai meno di 14 anni, chiedi a un genitore di iscriversi per te.'),
      data.modulo ? h('p', {}, h('a', { class: 'btn', href: data.modulo, target: '_blank', rel: 'noopener' }, 'Apri il modulo di iscrizione')) : h('p', { style: 'color:#f5c56b' }, 'Il modulo arriva a breve.')];
  }

  // ---------- regioni ----------
  function setRegion(region, z) {
    gM.visible = region === 'M';
    gG.visible = region === 'G';
    gL.visible = region === 'L';
  }
  function fogFor(zona, z) {
    if (zona === 'marechiaro' || zona === 'scogli') return { c: evening.mist.getHex(), near: 36, far: 195 };
    if (zona === 'grotta') {
      const t = THREE.MathUtils.smoothstep(z, 8.5, 17.5);
      const c = _c.setHex(0x05070e).lerp(_a.setHex(0xcfe4f4), t).getHex();
      return { c, near: 5 + t * 55, far: 22 + t * 298 };
    }
    if (zona === 'lago' || zona === 'sala') return { c: 0x05070e, near: 5, far: 42 };
    // durante la marea di luce il cielo di Luminos si scalda verso l'oro
    const st = tideState(), glowK = st.on ? Math.sin(st.t / 9 * Math.PI) : 0;
    return { c: FOG_L_NIGHT.clone().lerp(FOG_L_DAY, 1 - night).lerp(TIDE_GOLD, glowK * 0.6).getHex(), near: 46, far: 208 };
  }

  if (artGeometry('RivaDistanza')) {
    for (const [x, y, z, angle] of [[-16.2,.19,18.3,.3],[16.4,.15,18.3,2.1],[-25.2,.3,16.9,-1.2],[27.2,.25,17.4,.8]]) {
      const scrub = mesh(artGeometry('RivaDistanza'), null, 0, 0, 0, gM);
      assignArt(scrub, 'RivaDistanza');
      scrub.name = 'Macchia costiera';
      scrub.position.set(x,y,z);
      scrub.scale.setScalar(1.35);
      scrub.rotation.y = angle;
      scrub.userData.noShadow = true;
    }
  }

  // Le increspature del porto restano separate dalle normali del lago e della costa della Grotta.
  const harborSize = 96;
  const harborPixels = new Uint8Array(harborSize * harborSize * 4);
  function harborHeight(u, v) {
    const drift = 0.55 * Math.sin(u - 2 * v) + 0.28 * Math.sin(2 * u + v);
    return 0.42 * Math.sin(3 * u + 2 * v + drift) + 0.25 * Math.sin(7 * u - 5 * v + drift * 1.3)
      + 0.15 * Math.sin(11 * u + 8 * v - drift) + 0.09 * Math.cos(13 * u - 9 * v + 1.2);
  }
  const step = Math.PI * 2 / harborSize;
  for (let y = 0; y < harborSize; y++) for (let x = 0; x < harborSize; x++) {
    const u = x * step, v = y * step;
    const dx = (harborHeight(u + step, v) - harborHeight(u - step, v)) * 0.29;
    const dy = (harborHeight(u, v + step) - harborHeight(u, v - step)) * 0.29;
    const normal = 1 / Math.hypot(dx, dy, 1);
    harborPixels.set([128 - 127 * dx * normal, 128 - 127 * dy * normal, 128 + 127 * normal, 255],
      (y * harborSize + x) * 4);
  }
  const harborRipples = new THREE.DataTexture(harborPixels, harborSize, harborSize);
  harborRipples.wrapS = harborRipples.wrapT = THREE.RepeatWrapping;
  harborRipples.repeat.set(28, 17);
  harborRipples.generateMipmaps = true;
  harborRipples.minFilter = THREE.LinearMipmapLinearFilter;
  harborRipples.magFilter = THREE.LinearFilter;
  harborRipples.needsUpdate = true;

  // Un campo di distanza dalla linea in cui le rocce intersecano il mare.
  const shoreBounds = { value: new THREE.Vector4(-68, -21, 126, 46) };
  const shoreWidth = 448, shoreHeight = 192, foamReach = 1.65;
  const shorePixels = new Uint8Array(shoreWidth * shoreHeight).fill(255);
  const shoreStepX = shoreBounds.value.z / shoreWidth;
  const shoreStepZ = shoreBounds.value.w / shoreHeight;
  const shoreX = shoreBounds.value.x, shoreZ = shoreBounds.value.y;

  function markShore(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, lengthSquared = dx * dx + dz * dz;
    if (lengthSquared < 1e-8) return;
    const minX = Math.max(0, Math.floor((Math.min(a.x, b.x) - foamReach - shoreX) / shoreStepX));
    const maxX = Math.min(shoreWidth - 1, Math.ceil((Math.max(a.x, b.x) + foamReach - shoreX) / shoreStepX));
    const minZ = Math.max(0, Math.floor((Math.min(a.z, b.z) - foamReach - shoreZ) / shoreStepZ));
    const maxZ = Math.min(shoreHeight - 1, Math.ceil((Math.max(a.z, b.z) + foamReach - shoreZ) / shoreStepZ));
    for (let iz = minZ; iz <= maxZ; iz++) for (let ix = minX; ix <= maxX; ix++) {
      const px = shoreX + (ix + 0.5) * shoreStepX - a.x;
      const pz = shoreZ + (iz + 0.5) * shoreStepZ - a.z;
      const u = THREE.MathUtils.clamp((px * dx + pz * dz) / lengthSquared, 0, 1);
      const distance = Math.hypot(px - dx * u, pz - dz * u);
      const index = iz * shoreWidth + ix;
      if (distance < foamReach) shorePixels[index] = Math.min(shorePixels[index], Math.round(distance / foamReach * 255));
    }
  }

  const waterline = -0.385;
  for (const rock of shorelineRocks) {
    rock.updateWorldMatrix(true, false);
    const positions = rock.geometry.attributes.position;
    const indices = rock.geometry.index.array;
    const points = Array.from({ length: positions.count }, (_, i) =>
      new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(rock.matrixWorld));
    for (let i = 0; i < indices.length; i += 3) {
      const triangle = [points[indices[i]], points[indices[i + 1]], points[indices[i + 2]]];
      const contact = [];
      for (let j = 0; j < 3; j++) {
        const a = triangle[j], b = triangle[(j + 1) % 3];
        if ((a.y > waterline) !== (b.y > waterline)) {
          contact.push(a.clone().lerp(b, (waterline - a.y) / (b.y - a.y)));
        }
      }
      if (contact.length === 2) markShore(contact[0], contact[1]);
    }
  }
  const shoreTexture = new THREE.DataTexture(shorePixels, shoreWidth, shoreHeight, THREE.RedFormat);
  shoreTexture.minFilter = shoreTexture.magFilter = THREE.LinearFilter;
  shoreTexture.needsUpdate = true;
  const shoreMap = { value: shoreTexture };
  const coastFoam = `
    uniform vec4 harborWakePose;
    uniform float harborWakeStrength;
    uniform sampler2D harborShoreMap;
    uniform vec4 harborShoreBounds;

    float shoreFoam(vec2 p, float t) {
      vec2 uv = (p - harborShoreBounds.xy) / harborShoreBounds.zw;
      if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
      float d = texture2D(harborShoreMap, uv).r;
      if (d > 0.98) return 0.0;
      float crest = 0.27 + 0.15 * sin(dot(p, vec2(0.42, 0.69)) - t * 1.6);
      float breaks = 0.44 + 0.56 * smoothstep(-0.74, 0.66,
        sin(p.x * 2.8 + p.y * 1.9 - t * 0.83) + 0.27 * sin(p.x * 7.3 - p.y * 8.2));
      float contact = 1.0 - smoothstep(0.025, 0.20, d);
      float wash = (1.0 - smoothstep(0.022, 0.125, abs(d - crest))) * (1.0 - 0.56 * crest);
      float fringe = 1.0 - smoothstep(0.15, 0.7, d);
      return breaks * (contact * 0.51 + wash * 0.34 + fringe * 0.12);
    }

    float boatFoam(vec2 p, float t) {
      if (harborWakeStrength < 0.01) return 0.0;
      vec2 delta = p - harborWakePose.xy;
      vec2 forward = harborWakePose.zw;
      float behind = -dot(delta, forward) - 1.62;
      float width = abs(dot(delta, vec2(-forward.y, forward.x)));
      float end = 5.2 + 8.0 * harborWakeStrength;
      if (behind < -0.15 || behind > end || width > 4.5) return 0.0;
      float tail = 1.0 - smoothstep(end * 0.39, end, behind);
      float open = 0.39 + 0.24 * behind;
      float wave = sin(behind * 2.3 - t * 5.9) * (0.075 + behind * 0.008);
      float crest = 1.0 - smoothstep(0.035, 0.22, abs(width - open - wave));
      float ripple = 1.0 - smoothstep(0.02, 0.14, abs(width - open * 1.33 - wave));
      float churn = (1.0 - smoothstep(0.07, 0.36 + behind * 0.055, width))
        * (1.0 - smoothstep(1.0, end * 0.62, behind));
      float streak = 0.63 + 0.37 * sin(behind * 7.3 - t * 7.0 + width * 19.0);
      float start = smoothstep(-0.15, 0.38, behind);
      return harborWakeStrength * start * tail * (crest * 0.63 + ripple * 0.26 + churn * 0.40) * streak;
    }
    float harborFoam(vec2 p, float t) {
      return min(0.86, shoreFoam(p, t) + boatFoam(p, t));
    }
  `;
  const foamTime = { value: 0 };
  const wakePose = { value: new THREE.Vector4(0, 0, 0, -1) };
  const wakeStrength = { value: 0 };
  sea.userData.coastFoam = coastFoam;
  sea.userData.harborShoreMap = shoreMap;
  sea.userData.harborShoreBounds = shoreBounds;
  sea.userData.harborWakePose = wakePose;
  sea.userData.harborWakeStrength = wakeStrength;
  const wakePrevious = new THREE.Vector2();
  let wakeTracking = false;
  animated.push((t, dt) => {
    if (!gM.visible || !marcoBoat.riding) {
      wakeStrength.value = 0;
      wakeTracking = false;
      return;
    }
    const { x, z } = marcoBoat.g.position;
    const distance = wakeTracking ? Math.hypot(x - wakePrevious.x, z - wakePrevious.y) : 0;
    const speed = distance < 5 ? distance / Math.max(dt, 0.001) : 0;
    wakePrevious.set(x, z);
    wakeTracking = true;
    const yaw = marcoBoat.g.rotation.y;
    wakePose.value.set(x, z, -Math.sin(yaw), -Math.cos(yaw));
    const intensity = THREE.MathUtils.smoothstep(speed, 0.35, 7.8);
    wakeStrength.value = THREE.MathUtils.lerp(wakeStrength.value, intensity, 1 - Math.exp(-dt * 6));
  });
  const harborMaterial = sea.material.clone();
  harborMaterial.normalMap = harborRipples;
  harborMaterial.normalScale.set(0.78, 0.78);
  harborMaterial.specular.setHex(0x6190a0);
  harborMaterial.shininess = 36;
  harborMaterial.onBeforeCompile = shader => {
    shader.uniforms.harborTime = foamTime;
    shader.uniforms.harborShoreMap = shoreMap;
    shader.uniforms.harborShoreBounds = shoreBounds;
    shader.uniforms.harborWakePose = wakePose;
    shader.uniforms.harborWakeStrength = wakeStrength;
    shader.vertexShader = 'varying vec2 harborPosition;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nharborPosition = (modelMatrix * vec4(transformed, 1.0)).xz;'
    );
    shader.fragmentShader = 'varying vec2 harborPosition;\nuniform float harborTime;\n' + coastFoam + shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight = mix(outgoingLight, vec3(0.69, 0.84, 0.81), harborFoam(harborPosition, harborTime));\n#include <opaque_fragment>'
    );
  };
  sea.material = harborMaterial;
  animated.push(t => {
    if (!gM.visible || !sea.visible) return;
    foamTime.value = t;
    harborRipples.offset.set((t * 0.018) % 1, -(t * 0.027) % 1);
  });

  return {
    illuminate, objects, solids, animated, areas, villageStreets, villageGround, villageWaypoints, villageCameraBlockers, palaceGround, inPalace, palaceWalls,
    spawn: { x: 0, z: 16.6, yaw: 0 },
    points: {
      grotta: { x: GX, z: 19.5, yaw: 0 }, lago: { x: GX, z: -2.7, yaw: 0 }, luminos: { x: LX - 8, z: 2, yaw: -Math.PI / 2 }, grottaDaLuminos: { x: GX, z: CZ - 3.5, yaw: Math.PI }, marechiaro: { x: 0, z: 7, yaw: Math.PI },
    },
    marcoBoat, dolphins, stones, sea, caveExteriorSea, CAMMINI, apertura,
    // attrezzi per costruire le attività e i nuovi luoghi negli altri moduli
    kit: { createGull, flapGull, mesh, lam, glow, box, canvasTex, sign, halo, haloTex, add, npc, solid, solidR, edge, animated, gM, gG, gL, islandMat, islandUnder, gardenRock, ledgeMat, saltWhite, LX, GX, CZ, GXL, GZ, BX, BZ, PX, AX, AZ },
    get archOpen() { return stoneCollected(); },
    footRing, setRegion, fogFor, bookPanel, signupPanel,
    revealGardenCrossing, callGardenBirds,
    setLocalTide(state) { localTide = state; },
    harbor, soundscape,
    get night() { return gM.visible ? evening.night.value : night; },
    groupOf(region) { return region === 'M' ? gM : region === 'G' ? gG : gL; },
    update(t, dt, ctx) { for (const f of animated) f(t, dt, ctx); },
  };
}
