import { equilibrio } from "./equilibrio.js?v=20261218c";
// Luminos · il mondo del libro. Punto di ingresso: collega mondo, personaggi, rete e interfaccia.
import * as THREE from 'three';
import { createFX } from './fx.js?v=20261218c';
import { EMOTES, FRASI, AVATARS, NET, ZONES } from './config.js?v=202612151133';
import { h } from './util.js?v=202612151133';
import { audio } from './audio.js?v=20261218c';
import { Avatar, previewRenderer } from './avatars.js?v=20261218z';
import { buildWorld, zoneOf, regionOf } from './world.js?v=20261218r';
import { createDiario } from './diario.js?v=202612151133';
import { createPowers } from './powers.js?v=20261218c';
import { createAttivita } from './attivita.js?v=20261218r';
import { createLuoghi } from './luoghi.js?v=20261218r';
import { RUNE_CACCIA } from './rune.js?v=202612151133';
import { testo } from './testi.js?v=202612151133';
import { createCollider, createPlayer, interactionApproach, cameraClearance, distanceToTap } from './player.js?v=20261218c';
import { createNet } from './net.js?v=202612151133';
import { createUI } from './ui.js?v=202612151133';

const isTouch = matchMedia('(pointer: coarse)').matches;
if (new URLSearchParams(location.search).has('rec')) document.documentElement.classList.add('rec'); // riprese: senza interfaccia
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { const v = localStorage.getItem('lu_' + k); return v == null ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('lu_' + k, v); } catch (e) {} },
};
const safeUrl = u => (typeof u === 'string' && /^https:\/\//.test(u)) ? u : null;

// Dati pubblici (data di uscita, modulo, social): solo da data.json nel repository.
const data = { uscita: null, periodo: null, modulo: null, copertina: null, aperture: {}, instagram: null, facebook: null, tiktok: null, threads: null, acquisto: null, cartaceo: null, estratto: null, kit: null, parole: [] };
try { const r = await fetch('data.json', { cache: 'no-store' }); if (r.ok) Object.assign(data, await r.json()); } catch (e) {}
for (const k of ['modulo', 'instagram', 'facebook', 'tiktok', 'threads', 'acquisto', 'cartaceo', 'estratto', 'kit']) data[k] = safeUrl(data[k]);
data.parole = Array.isArray(data.parole) ? data.parole.filter(x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)) : [];
if (data.copertina && !/^[a-z0-9/_.-]+\.(jpg|jpeg|png|webp)$/i.test(data.copertina)) data.copertina = null;

const ui = createUI();
$('help').textContent = isTouch
  ? 'Joystick per camminare · trascina per girarti · tocca un punto o un oggetto per andarci'
  : 'WASD per camminare · trascina per girarti · clic su un punto per andarci · E per aprire · V cambia vista';

// ---------- Rendering ----------
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
let pixelRatio = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe4f4, 60, 320);
scene.background = new THREE.Color(0xcfe4f4);
const camera = new THREE.PerspectiveCamera(isTouch ? 70 : 64, innerWidth / innerHeight, 0.05, 800);
camera.rotation.order = 'YXZ';
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight, false); });

// ---------- Mondo ----------
const hooks = {
  toast: t => ui.toast(t),
  openPanel: (nodes, label) => ui.openPanel(nodes, { label }),
  becomeGuardian: id => { ui.closePanel(); setGuardian(id); },
  takeStone: id => takeStone(id),
  closePanel: () => ui.closePanel(),
  hasStone: () => secrets.hasBadge('pietra'),
  travel: where => travel(where),
  race: () => attivita.raceUse(),
  rotta: () => attivita.rotta(),
  parlaTonino: () => secrets.parlaConTonino(),
  tide: () => { if (entered && zoneOf(player.pos.x, player.pos.z) === 'spiaggia') ui.toast('✨ Arriva la marea di luce! Dove passa, lascia il sale.'); },
};
const world = buildWorld(scene, data, hooks);

const fx = createFX(renderer, scene, camera, { isTouch, quality: store.get('grafica', null) });
fx.makeWater(world.sea);
fx.makeWater(world.caveExteriorSea);

// ---------- Sicurezza: nascondere, silenziare, segnalare (solo su questo dispositivo, tranne la segnalazione) ----------
const safety = { hidden: new Set(), hideAll: store.get('nascondi', '0') === '1', mute: store.get('muto', '0') === '1' };
let tutorial = { refresh() {}, tick() {} };
let diaryReady = false;

// ---------- Taccuino, poteri, attività e i quattro cammini ----------
const secrets = createDiario({ scene, ui, audio, rune: RUNE_CACCIA, riprendi: checkpointViaggio, onChange: () => {
  if (!diaryReady) return;
  $('secretsN').textContent = `${secrets.count}/${secrets.total}`;
  tutorial.refresh();
  refreshViaggio();
} });
const powers = createPowers({ scene, ui, audio, diario: secrets });
const meInfo = () => ({ x: player.pos.x, z: player.pos.z, y: player.y, av: myChoice.av, nick: myChoice.nick });
const actHooks = {
  greet: () => me?.play('meet'),
  toast: t => ui.toast(t), others: () => others, walkTo: (x, z) => routeTo(x, z), party: () => me.play('party'),
  discover: (id, at) => secrets.discover(id, tmp.set(at.x, at.y, at.z)), store, fadeTo: (f, c) => fadeTo(f, c),
  teleport: (x, z, yaw) => player.teleport(x, z, yaw), travel: w => travel(w),
};
const attivita = createAttivita({ world, scene, ui, audio, diario: secrets, powers, net: { get online() { return net.online; }, act: (k, d) => net.act(k, d) }, me: meInfo, hooks: actHooks });
const luoghi = createLuoghi({ world, scene, ui, audio, diario: secrets, powers, me: meInfo, hooks: actHooks });

const collider = createCollider(0.3);
collider.areas.push(...world.areas);
collider.solids.push(...world.solids);

let viewMode = store.get('vista', 'terza');
const player = createPlayer(canvas, collider, {
  isTouch, spawn: world.spawn, joy: $('joy'), knob: $('knob'),
  pitchMin: -0.9, pitchMax: 1.0,
  onStep: () => { if (!reduceMotion) audio.step(); },
  onTap: (x, y) => onTap(x, y),
  groundAt: (x, z) => attivita.groundAt(x, z),
  onFall: () => attivita.onFall(),
  onJump: () => audio.tone(520),
  followGround: (x,z) => world.riverGround?.(x,z)!=null || world.palaceGround(x,z)!=null || (regionOf(x)==='M' && world.villageGround(x,z)!=null),
  stepDrop: (x,z) => world.riverGround?.(x,z)!=null || world.palaceGround(x,z)!=null ? .18 : 0,
});
function routeTo(x, z, then) {
  const waypoints = regionOf(player.pos.x) === 'M' && regionOf(x) === 'M'
    ? world.villageWaypoints(player.pos, { x, z }) : world.riverWaypoints(player.pos,{x,z});
  function next() {
    const point = waypoints.shift();
    if (point) player.walkTo(point.x, point.z, () => {
      if (Math.hypot(player.pos.x - point.x, player.pos.z - point.z) <= 0.2) next();
    });
    else player.walkTo(x, z, then);
  }
  next();
}

// ---------- Il mio personaggio ----------
let myChoice = { nick: store.get('nick', ''), av: store.get('av', 'marco') };
if (!AVATARS.some(a => a.id === myChoice.av)) myChoice.av = 'marco';
const priorStones = store.get('pietreRaccolte', null);
const collectedStones = new Set((priorStones ?? (secrets.hasBadge('pietra') ? myChoice.av : '')).split(',').filter(id=>AVATARS.some(a=>a.id===id)));
if (priorStones == null && collectedStones.size) store.set('pietreRaccolte', [...collectedStones].join(','));
const hasCurrentStone = () => collectedStones.has(myChoice.av);
const colOf = id => AVATARS.find(a => a.id === id)?.col || '#f5c56b';
let me = null;
function buildMe() {
  if (me) { scene.remove(me.g); me.dispose(); }
  me = new Avatar(myChoice.av, colOf(myChoice.av), null);
  me.stone.visible = hasCurrentStone();
  scene.add(me.g); fx.cast(me.g);
}
buildMe();
function setGuardian(id) {
  myChoice.av = id; store.set('av', id); buildMe(); me.play('party'); paintPower?.();
  net.updateMe({ av: id, stone: hasCurrentStone() });
  ui.toast(`Adesso sei ${AVATARS.find(a => a.id === id).nome}. ${hasCurrentStone() ? testo('potere-' + id) : 'Trova la sua pietra nella Grotta dei Sussurri.'}`);
}

// ---------- Altri visitatori ----------
const others = new Map(); // id -> { meta, av, x, z, r, has, seen, metT }
function addOther(id, meta) {
  const av = new Avatar(meta.av, meta.col, meta.nick);
  av.stone.visible = meta.stone;
  av.g.visible = false; scene.add(av.g); fx.cast(av.g);
  others.set(id, { meta, av, x: 0, z: 0, r: 0, has: false, seen: performance.now(), metT: -1e9 });
}
function removeOther(id) { const o = others.get(id); if (!o) return; scene.remove(o.av.g); o.av.dispose(); others.delete(id); }

$('secretsN').textContent = `${secrets.count}/${secrets.total}`;
{ const disc = secrets.discover; secrets.discover = (id, at) => { const r = disc(id, at); if (r && id === 'aquiloni') secrets.creatura('coda-lunga'); if (r && id === 'delfini') secrets.creatura('tursiope'); return r; }; }

const net = createNet({
  onStatus: (mode, msg) => { ui.setStatus(mode, mode === 'online' || mode === 'online-pubblico' ? '' : msg); if (mode === 'solo') ui.setCount(1); if (mode.startsWith('online')) setTimeout(() => attivita.requestState(), 1800); },
  onCount: (n, guest) => {
    if (!guest) { ui.setCount(n); return; }
    const el = $('introOnline'); if (!el || entered) return;
    el.textContent = n === 0 ? 'In questo momento non c\'è nessuno a Luminos: entra per primo!' : n === 1 ? 'In questo momento a Luminos c\'è 1 viaggiatore.' : `In questo momento a Luminos ci sono ${n} viaggiatori.`;
    el.hidden = false;
  },
  onPeerJoin: (id, meta, notify) => { addOther(id, meta); if (notify && entered) { ui.toast(`${meta.nick} è arrivato a Luminos`, 'join'); audio.join(); } },
  onPeerUpdate: (id, meta) => {
    const o = others.get(id); if (!o) return;
    if (o.meta.av !== meta.av) {
      const vis = o.av.g.visible, pos = o.av.g.position.clone(), rot = o.av.g.rotation.y, keep = { x: o.x, y: o.y, z: o.z, r: o.r, pose: o.pose, has: o.has, seen: o.seen, metT: o.metT };
      removeOther(id); addOther(id, meta);
      const n = others.get(id); Object.assign(n, keep); n.av.g.position.copy(pos); n.av.g.rotation.y = rot; n.av.g.visible = vis;
    } else { if (o.meta.nick !== meta.nick) o.av.setNick(meta.nick); o.av.stone.visible = meta.stone; o.meta = meta; }
  },
  onPeerLeave: (id, meta, silent) => { removeOther(id); if (!silent && entered) { ui.toast(`${meta.nick} è tornato a Marechiaro`, 'leave'); audio.leave(); } },
  onPos: (id, x, z, r, y, pose) => {
    const o = others.get(id); if (!o) return;
    if (!o.has || Math.hypot(x - o.av.g.position.x, z - o.av.g.position.z) > 4) { o.av.g.position.set(x, y, z); o.av.g.rotation.y = r; }
    o.x = x; o.z = z; o.r = r; o.y = y; o.pose = pose; o.has = true; o.seen = performance.now(); o.av.g.visible = !safety.hidden.has(id) && !safety.hideAll;
  },
  onAct: (id, k, d) => {
    const o = others.get(id); if (!o) return;
    if (k === 'pw') { if (!o.meta.stone || o.meta.av !== d.g) return; const quiet = safety.hideAll || safety.hidden.has(id); powers.remote(d.g, o.x, o.y || 0, o.z, d.s, id, quiet); return; }
    if ((safety.mute || safety.hidden.has(id)) && (k === 'gara' && d.c === 'call')) return;
    attivita.onAct(id, k, d, o);
  },
  onSay: (id, e, target) => {
    const o = others.get(id); if (!o || safety.mute || safety.hideAll || safety.hidden.has(id)) return;
    showSay(o.av, e); audio.pop();
    if (target === net.myId) ui.toast(`${o.meta.nick} ti saluta 👋`, 'join');
  },
});

// reazione (emoji) o frase pronta, mostrata sopra un personaggio
function showSay(av, id) {
  const em = EMOTES.find(x => x.id === id);
  if (em) { av.showEmote(em.glyph); if (em.anim) av.play(em.anim); return; }
  const f = FRASI.find(x => x.id === id);
  if (f) { av.say(f.testo, 4500); av.play('hop'); }
}
function say(id, target) {
  audio.unlock();
  if (!net.say(id, target)) return;
  if (viewMode === 'terza') showSay(me, id);
  else { const em = EMOTES.find(x => x.id === id), f = FRASI.find(x => x.id === id); const b = h('div', { class: 'selfemo' + (f ? ' frase' : ''), 'aria-hidden': 'true' }, em ? em.glyph : f.testo); document.body.append(b); setTimeout(() => b.remove(), 1800); }
  audio.pop();
}
ui.emoteBar(say);

// ---------- Interazione con gli oggetti ----------
const promptBtn = $('prompt');
let current = null;
const tmp = new THREE.Vector3();
function use(o) {
  if (!o || (o.enabled && !o.enabled())) return;
  audio.unlock();
  if (o.secret && (!o.canDiscover || o.canDiscover())) secrets.discover(o.secret, tmp.copy(o.pos).setY(o.markerY ?? o.pos.y + 0.4));
  if (o.use) { o.use(); return; }
  audio.open();
  ui.openPanel(o.open(), { label: o.name, onClose: () => audio.close() });
}
promptBtn.onclick = () => use(current);

function pickTarget() {
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), px = player.pos.x, pz = player.pos.z;
  let best = null, bestS = -Infinity;
  for (const o of world.objects) {
    const dx = o.pos.x - px, dz = o.pos.z - pz, dist = Math.hypot(dx, dz);
    const r = o.hidden ? o.radius * 0.8 : o.radius;
    o._near = dist <= r && (!o.enabled || o.enabled());
    if (o.proximity && dist < o.proximity && o.secret && !secrets.has(o.secret) && !riding) use(o);
    if (!o._near) continue;
    const dot = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
    const close = !o.hidden && dist <= Math.min(1.05, r * 0.8);
    const s = dot - dist * 0.21 + (close ? 0.5 : 0) + (o.hidden ? -0.1 : 0);
    if ((dot > 0.15 || close || (isTouch && !o.hidden && dist <= r * 0.8)) && s > bestS) { best = o; bestS = s; }
  }
  return best;
}

// Clic/tocco: su un oggetto → ci vai e lo apri; su un visitatore → ci vai e lo saluti; sul terreno → ci vai.
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function onTap(x, y) {
  if (!entered || ui.panelOpen || riding) return;
  audio.unlock();
  let best = null, bestD = isTouch ? 32 : 29;
  const rect = canvas.getBoundingClientRect();
  const project = (px, py, pz) => {
    tmp.set(px, py, pz).project(camera);
    if (tmp.z < -1 || tmp.z > 1) return null;
    return { x: rect.left + (tmp.x + 1) * rect.width / 2, y: rect.top + (1 - tmp.y) * rect.height / 2 };
  };
  const pos = player.pos;
  for (const o of world.objects) {
    if ((o.hidden && !o._near && !(o.revealUntil > performance.now() / 1000)) || (o.enabled && !o.enabled())) continue;
    const d = Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z);
    if (d > 18 || regionOf(o.pos.x) !== regionOf(pos.x)) continue;
    const top = project(o.pos.x, o.markerY ?? o.pos.y + 0.4, o.pos.z);
    if (!top) continue;
    const body = project(o.pos.x, o.pos.y - 0.20, o.pos.z) || top;
    const score = distanceToTap(x, y, top, body) + Math.min(10, d * 0.6) + (o.hidden && o !== current ? 6 : 0);
    if (score >= bestD) continue;
    const radius = o.hidden ? o.radius * 0.8 : o.radius;
    const spot = d <= radius ? null : interactionApproach(collider, pos, o.pos, radius);
    if (d > radius && !spot) continue;
    bestD = score; best = { o, radius, spot };
  }
  for (const [id, o] of others) {
    if (!o.av.g.visible) continue;
    const p = o.av.g.position, d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (d > 18) continue;
    const top = project(p.x, p.y + 1.5, p.z), body = project(p.x, p.y + 0.25, p.z);
    if (!top || !body) continue;
    const score = distanceToTap(x, y, top, body) + Math.min(10, d * 0.6);
    if (score < bestD) { bestD = score; best = { id }; }
  }
  if (best?.o) {
    const { o, radius, spot } = best;
    const apri = () => {
      if (Math.hypot(o.pos.x - player.pos.x, o.pos.z - player.pos.z) > radius + 0.04) return;
      player.lookAt(o.pos.x, o.pos.z); use(o);
    };
    if (spot) { routeTo(spot.x, spot.z, apri); showTapMark(spot); }
    else { player.stop(); apri(); }
    return;
  }
  if (best?.id) { const o = others.get(best.id); if (o) routeTo(o.av.g.position.x + 0.9, o.av.g.position.z + 0.9, () => { player.lookAt(o.av.g.position.x, o.av.g.position.z); say('wave', best.id); }); return; }
  ndc.set((x - rect.left) / rect.width * 2 - 1, -(y - rect.top) / rect.height * 2 + 1); ray.setFromCamera(ndc, camera);
  ground.constant = -(attivita.groundAt(player.pos.x, player.pos.z) ?? 0);
  const street = regionOf(pos.x) === 'M' ? ray.intersectObjects(world.villageStreets, false)[0] : null;
  if (street) tmp.copy(street.point);
  if (street || ray.ray.intersectPlane(ground, tmp)) {
    if (Math.hypot(tmp.x - player.pos.x, tmp.z - player.pos.z) > 40) return;
    if (!collider.blocked(tmp.x, tmp.z)) { routeTo(tmp.x, tmp.z); showTapMark(tmp); }
  }
}
const tapMark = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.24, 20), new THREE.MeshBasicMaterial({ color: 0xf5c56b, transparent: true, depthWrite: false }));
tapMark.rotation.x = -Math.PI / 2; tapMark.visible = false; scene.add(tapMark);
let tapT = 0;
function showTapMark(p) { tapMark.position.set(p.x, 0.05 + (attivita.groundAt(p.x, p.z) ?? 0), p.z); tapMark.visible = true; tapT = 0.8; }

addEventListener('keydown', e => {
  if (!entered || e.target.tagName === 'INPUT' || ui.panelOpen) return;
  if (!e.repeat && (e.code === 'KeyE' || e.code === 'Enter') && current) { e.preventDefault(); use(current); return; }
  if (e.code === 'KeyV') { setView(viewMode === 'terza' ? 'prima' : 'terza'); return; }
  if (e.code === 'KeyM') { toggleAudio(); return; }
  const em = EMOTES.find(x => x.key === e.key); if (em) say(em.id);
});

// ---------- Vista: terza persona (predefinita) o prima persona ----------
function setView(v) {
  viewMode = v; store.set('vista', v);
  $('cross').classList.toggle('third', v === 'terza');
  ui.toast(v === 'terza' ? 'Vista da dietro il personaggio.' : 'Vista in prima persona.');
}
$('cross').classList.toggle('third', viewMode === 'terza');
const camTarget = new THREE.Vector3(), camWant = new THREE.Vector3();
const cameraRay = new THREE.Raycaster();
let camDist = 1, camFloor = 0;
function updateCamera(dt, zona) {
  const p = player.pos, yaw = player.yaw;
  const floor = riding ? riding.b.g.position.y + 0.30 : player.y;
  camFloor = Math.abs(floor - camFloor) > 2.5 ? floor : camFloor + (floor - camFloor) * (1 - Math.exp(-dt * 14));
  const firstPerson = () => {
    camera.position.set(p.x, camFloor + (riding ? 1.12 : 1.45) + (reduceMotion ? 0 : player.bob), p.z);
    camera.rotation.set(player.pitch, yaw, 0);
    me.g.visible = false;
  };
  if (viewMode === 'prima' || !entered) { firstPerson(); return; }
  const portrait = camera.aspect < 0.85;
  const inTunnel = !riding && zona === 'grotta' && p.z < 16;
  const inCrevice = !riding && (zona === 'grotta' || zona === 'lago') && p.z > 0.6 && p.z < 4.7;
  if (inCrevice) { camDist = 0; firstPerson(); return; }
  const pitch = THREE.MathUtils.clamp((portrait ? 0.38 : 0.28) - player.pitch * 0.7, -0.15, 1.05);
  const dist = inTunnel ? 2 : portrait ? 4.35 : 3.8;
  camTarget.set(p.x, camFloor + (riding ? 0.9 : 1.25), p.z);
  camWant.set(p.x + Math.sin(yaw) * Math.cos(pitch) * dist, camTarget.y + Math.sin(pitch) * dist, p.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  let f = inTunnel ? cameraClearance(camTarget, camWant, (x, y, z) => y < 2.22 && collider.open(x, z, 0.12)) : 1;
  if (zona === 'grotta' && p.z >= 18 && camWant.z < 17.93) {
    f = Math.min(f, (camTarget.z - 17.93) / (camTarget.z - camWant.z));
  }
  const cameraWalls=world.inPalace(p.x,p.z) ? world.palaceWalls : zona==='marechiaro' && p.z>18 && p.z<57 ? world.villageCameraBlockers : null;
  if (!riding && cameraWalls) {
    const direction = cameraRay.ray.direction.subVectors(camWant, camTarget);
    const length = direction.length();
    cameraRay.ray.origin.copy(camTarget);
    direction.normalize();
    cameraRay.far = length;
    const [barrier] = cameraRay.intersectObjects(cameraWalls, false);
    if (barrier) f = Math.max(0, (barrier.distance - 0.19) / length);
  }
  camDist = Math.min(f, camDist + (f - camDist) * Math.min(1, dt * 10));
  if (camDist * dist < 0.66) { firstPerson(); return; }
  me.g.visible = true;
  camera.position.lerpVectors(camTarget, camWant, camDist);
  camera.lookAt(camTarget.x - Math.sin(yaw) * 1.4, camTarget.y + (portrait ? 0.45 : 0.3), camTarget.z - Math.cos(yaw) * 1.4);
}

// ---------- Luoghi: nome, nebbia, suoni ----------
let myZone = 'marechiaro', areaT = 0, ambT = 0, ringT = 0;
const fogCol = new THREE.Color();
function paintRegion(zone) {
  document.body.dataset.region = ['marechiaro', 'scogli'].includes(zone) ? 'costa' : ['grotta', 'lago', 'sala'].includes(zone) ? 'grotta' : 'luminos';
}
function onZoneChange(z, prev) {
  paintRegion(z);
  const tag = $('areaTag'); tag.textContent = ZONES[z].nome.toUpperCase(); tag.classList.add('show'); clearTimeout(areaT); areaT = setTimeout(() => tag.classList.remove('show'), 2600);
  if (z === 'lago' && !secrets.data.luoghi.lago) ui.toast('La fessura si apre su un lago immobile. Quattro luci brillano sull’isolotto.');
  if (z === 'spiaggia') attivita.primaMarea();
  if (z === 'ponte' && prev === 'spiaggia') ui.toast('Il ponte di luce non è solido come pietra, eppure regge. Guarda sotto i tuoi passi.');
  net.updateMe({ zona: z });
  secrets.setDove(ZONES[z].nome); secrets.luogo(z);
  if (z === 'percorso' && prev === 'spiaggia' && !secrets.hasBadge('ponte')) ui.toast('Il ponte sospeso: salta da una piattaforma all\'altra (barra spaziatrice o ⤒).');
}


// ---------- Viaggi: la barca, l'arco di luce ----------
let riding = null;
const fade = h('div', { id: 'fade', 'aria-hidden': 'true' }); document.body.append(fade);
function fadeTo(mid, color = '#ffffff') {
  fade.style.background = color; fade.classList.add('on');
  setTimeout(() => { mid(); setTimeout(() => fade.classList.remove('on'), 120); }, 650);
}
function takeStone(id) {
  const guardian = AVATARS.find(a => a.id === id);
  if (!guardian) return;
  ui.closePanel();
  collectedStones.add(id);
  store.set('pietreRaccolte', [...collectedStones].join(','));
  const firstStone = secrets.badge('pietra');
  if (myChoice.av !== id) setGuardian(id);
  else { me.stone.visible = true; paintPower(); net.updateMe({ stone: true }); }
  me.play('party');
  audio.light();
  world.footRing(player.pos.x, player.pos.z, guardian.col);
  ui.toast(firstStone
    ? `Pietra ${guardian.pietra} raccolta. L’arco di luce verso Luminos è aperto.`
    : `Pietra ${guardian.pietra} raccolta. Il tuo dono è ${guardian.dono}.`, 'found');
}
// la traversata: da Marechiaro si esce in barca, si gira al largo e si doppia il promontorio
const RIDE = new THREE.CatmullRomCurve3(
  [[2.75, 3.2], [3.5, -8], [9, -24], [24, -40], [44, -50], [64, -52]].map(([x, z]) => new THREE.Vector3(x, 0, z)),
);
const ridePosition = new THREE.Vector3(), rideTangent = new THREE.Vector3(), seatPosition = new THREE.Vector3();
function travel(where) {
  ui.closePanel();
  if (where === 'grotta') {
    const b = world.marcoBoat; b.riding = true;
    riding = { t: 0, dur: 12, b };
    ui.toast('Prendete il mare. Marco segue la costa: le correnti le sente nei remi.');
    return;
  }
  if (where === 'luminos') {
    if (!world.archOpen) { ui.toast('Prima raccogli una delle quattro pietre sul lago.'); return; }
    audio.light();
    fadeTo(() => { const q = world.points.luminos; player.teleport(q.x, q.z, q.yaw); setTimeout(() => ui.toast('Il sale scricchiola sotto i piedi. Alza lo sguardo: nel cielo ci sono due soli.'), 400); }, '#fff6e0');
    return;
  }
  if (where === 'grottaDaLuminos') { fadeTo(() => { const q = world.points.grottaDaLuminos; player.teleport(q.x, q.z, q.yaw); }, '#fff6e0'); return; }
  if (where.startsWith('cammino-')) { const id = where.slice(8), q = luoghi.spawn(id); audio.light(); fadeTo(() => { player.teleport(q.x, q.z, q.yaw); setTimeout(() => luoghi.arrivo(id), 500); }, '#fff6e0'); return; }
  if (where === 'belvedere') { fadeTo(() => player.teleport(439, 21.8, Math.PI), '#fff6e0'); return; }
  if (where === 'marechiaro') { fadeTo(() => { const q = world.points.marechiaro; player.teleport(q.x, q.z, q.yaw); ui.toast('«Buona marea», dice Tonino, come dice a chiunque torni dal mare.'); }, '#e8f4ff'); }
}
function rideStep(dt, time) {
  const r = riding; r.t += dt;
  const k = Math.min(1, r.t / r.dur), e = k * k * (3 - 2 * k);
  RIDE.getPointAt(e, ridePosition); RIDE.getTangentAt(e, rideTangent);
  const yaw = Math.atan2(-rideTangent.x, -rideTangent.z);
  r.b.g.position.set(ridePosition.x, -0.3 + Math.sin(time * 2) * 0.06, ridePosition.z);
  r.b.g.rotation.set(Math.sin(time * 1.1) * 0.018, yaw, Math.sin(time * 1.6) * 0.05, 'YXZ');
  player.teleport(ridePosition.x, ridePosition.z, yaw); player.look(yaw, -0.15);
  // Il branco raggiunge subito la fiancata al largo, con salti sfalsati.
  world.dolphins.forEach((d, i) => {
    const elapsed = r.t - i * 0.31;
    const phase = (elapsed % 2.45) / 0.88;
    d.visible = elapsed >= 0 && phase < 1 && k < 0.94;
    if (!d.visible) return;
    const side = i < 2 || k < 0.22 ? 1 : -1;
    const lateral = side * (1.85 + (i % 2) * 0.75 + phase * 0.48);
    const ahead = 2.55 + (i % 2) * 2.2 + phase * 1.65;
    d.position.set(
      ridePosition.x + rideTangent.x * ahead - rideTangent.z * lateral,
      -0.47 + Math.sin(phase * Math.PI) * 1.38,
      ridePosition.z + rideTangent.z * ahead + rideTangent.x * lateral);
    d.rotation.set(-Math.cos(phase * Math.PI) * 0.95, yaw, 0);
    d.userData.flukes.rotation.x = Math.PI / 2 + Math.sin(phase * Math.PI * 2) * 0.18;
  });
  if (r.t > 1.05 && !r.dol) {
    r.dol = true;
    secrets.discover('delfini', tmp.set(ridePosition.x, 1, ridePosition.z));
    ui.toast('«Tursiopi», dice Giulia. Luca chiude gli occhi e sorride: «Sono felici. Dicono che oggi è un giorno speciale.»');
  }
  if (k >= 1 && !r.done) {
    r.done = true;
    fadeTo(() => {
      world.dolphins.forEach(d => { d.visible = false; });
      r.b.riding = false; r.b.g.position.set(2.75, -0.3, 3.2); r.b.g.rotation.set(0, 0, 0);
      riding = null;
      const q = world.points.grotta; player.teleport(q.x, q.z, q.yaw);
      ui.toast('Doppiato il promontorio, la Grotta dei Sussurri compare alla base della scogliera: un\'apertura bassa e nera nella roccia.');
    }, '#e8f4ff');
  }
}
// ---------- Pannelli dal menu ----------
function toggleAudio() { const on = audio.toggle(); audio.unlock(); ui.toast(on ? 'Suoni attivi.' : 'Suoni disattivati.'); return on; }
function teleportNear(o) {
  const dirs = [[player.pos.x - o.pos.x, player.pos.z - o.pos.z], [0, 1], [1, 0], [-1, 0], [0, -1]];
  for (const [dx, dz] of dirs) {
    const l = Math.hypot(dx, dz) || 1;
    for (const r of [1.2, 1.6, 2.0]) { const x = o.pos.x + dx / l * r, z = o.pos.z + dz / l * r; if (!collider.blocked(x, z)) { player.teleport(x, z); player.lookAt(o.pos.x, o.pos.z); return; } }
  }
}
const LUOGHI = ['marechiaro', 'grotta', 'lago', 'spiaggia', 'giardini', 'arena', 'belvedere'];
function listPanel() {
  const reachedLuminos = secrets.tappa().done;
  const items = world.objects.filter(o =>
    (reachedLuminos || o.pos.x < 300) &&
    (!o.enabled || o.enabled()) &&
    (!o.hidden || (o.secret && secrets.has(o.secret))));
  const group = (z) => { const arr = items.filter(o => zoneOf(o.pos.x, o.pos.z) === z); return arr.length ? [h('h3', { style: 'margin-top:14px' }, ZONES[z].nome), h('ul', { class: 'list' }, ...arr.map(o => h('li', {}, h('button', { type: 'button', onclick: () => { ui.closePanel(); teleportNear(o); use(o); } }, h('b', {}, o.name), o.desc))))] : []; };
  ui.openPanel([h('h2', {}, 'Elenco dei luoghi'),
    h('p', { class: 'muted' }, 'Una versione senza 3D: scegli un oggetto e lo apro per te (e ti porto lì davanti).'),
    ...LUOGHI.flatMap(group)], { label: 'Elenco dei luoghi' });
}
function whoPanel() {
  const zn = z => ZONES[z]?.nome || '';
  const rows = [h('div', { class: 'who' }, h('i', { style: `background:${colOf(myChoice.av)}` }), `${myChoice.nick} (tu)`, h('span', { class: 'muted', style: 'margin-left:auto' }, zn(myZone)))];
  for (const [id, o] of others) {
    const hid = safety.hidden.has(id);
    rows.push(h('div', { class: 'who' }, h('i', { style: `background:${o.meta.col}` }), h('span', {}, o.meta.nick, h('br'), h('small', { class: 'muted' }, `${AVATARS.find(a => a.id === o.meta.av)?.nome || ''} · ${zn(o.meta.zona)}`)),
      h('span', { class: 'acts' },
        hid ? null : h('button', { type: 'button', 'aria-label': `Saluta ${o.meta.nick}`, onclick: () => { say('wave', id); ui.toast(`Hai salutato ${o.meta.nick} 👋`); } }, '👋'),
        hid ? null : h('button', { type: 'button', onclick: () => { ui.closePanel(); routeTo(o.x + 0.9, o.z + 0.9, () => player.lookAt(o.x, o.z)); } }, 'Raggiungi'),
        h('button', { type: 'button', onclick: () => { if (hid) safety.hidden.delete(id); else safety.hidden.add(id); whoPanel(); } }, hid ? 'Mostra' : 'Nascondi'),
        h('button', { type: 'button', class: 'warn', onclick: () => reportPanel(id) }, 'Segnala'))));
  }
  const m = net.mode;
  ui.openPanel([h('h2', {}, 'Chi è a Luminos'),
    h('p', { class: 'muted' }, m === 'online' || m === 'online-pubblico' ? `${others.size + 1} ${others.size ? 'Guardiani' : 'Guardiano'} nel mondo in questo momento.` : 'Il multiplayer non è attivo: vedi solo te stesso.'),
    ...rows,
    h('p', { class: 'muted', style: 'margin-top:12px;font-size:14px' }, 'A Luminos non c\'è una chat: ci si parla con reazioni e frasi già pronte. Nessuno può scriverti messaggi. "Nascondi" vale solo per te: quel Guardiano sparisce dal tuo schermo.'),
    h('div', { class: 'menu', style: 'margin-top:8px' },
      h('button', { type: 'button', onclick: () => { safety.hideAll = !safety.hideAll; store.set('nascondi', safety.hideAll ? '1' : '0'); ui.toast(safety.hideAll ? 'Gli altri Guardiani sono nascosti.' : 'Vedi di nuovo gli altri Guardiani.'); whoPanel(); } }, safety.hideAll ? '🙈 Altri Guardiani: nascosti' : '👀 Altri Guardiani: visibili', h('small', {}, 'tocca per cambiare')),
      h('button', { type: 'button', onclick: () => { safety.mute = !safety.mute; attivita.mute = safety.mute; store.set('muto', safety.mute ? '1' : '0'); ui.toast(safety.mute ? 'Reazioni e inviti degli altri: spenti.' : 'Reazioni e inviti degli altri: accesi.'); whoPanel(); } }, safety.mute ? '🔕 Reazioni e inviti: spenti' : '🔔 Reazioni e inviti: accesi', h('small', {}, 'saluti, frasi e inviti alle gare')),
      h('button', { type: 'button', onclick: exitNow }, '🚪 Esci subito', h('small', {}, 'nessuno ti vede più')))], { label: 'Chi è online' });
}
// segnalazione: un motivo da un elenco, niente testo libero. Il Guardiano segnalato sparisce subito dal tuo schermo.
function reportPanel(id) {
  const o = others.get(id); if (!o) return;
  const send = async motivo => {
    safety.hidden.add(id); ui.closePanel();
    const ok = await net.report(o.meta.nick, motivo, myZone);
    ui.toast(ok ? `Segnalazione inviata. Non vedrai più ${o.meta.nick}.` : `Non è stato possibile inviare la segnalazione, ma ${o.meta.nick} è nascosto per te.`);
  };
  ui.openPanel([h('h2', {}, `Segnala ${o.meta.nick}`), h('p', {}, 'Che cosa è successo?'),
    h('div', { class: 'menu' }, ...[['gesti', 'Reazioni o frasi usate per dare fastidio'], ['disturbo', 'Mi segue o mi blocca la strada'], ['nome', 'Il comportamento non va bene per questo mondo'], ['altro', 'Altro']].map(([k, t]) => h('button', { type: 'button', onclick: () => send(k) }, t))),
    h('p', { class: 'muted', style: 'margin-top:10px' }, 'La segnalazione è anonima: contiene solo il nome di Luminos del Guardiano, il motivo e il luogo. Se qualcosa ti ha fatto stare male, parlane con un adulto.')], { label: 'Segnala' });
}
// uscita rapida: si chiude la connessione e nessuno ti vede più
async function exitNow() {
  ui.closePanel(); entered = false; document.body.classList.remove('in-game'); $('viaggioBtn').hidden = true; player.enabled = false;
  try { await net.close(); } catch (e) {}
  document.body.append(h('div', { id: 'uscita' }, h('div', {}, h('h2', {}, 'Sei uscito da Luminos'), h('p', {}, 'Nessuno ti vede più. Il tuo taccuino resta salvato in questo browser.'),
    h('button', { class: 'go', type: 'button', onclick: () => location.reload() }, 'Rientra'))));
}
function guardianPanel() {
  ui.openPanel([h('h2', {}, 'Il tuo Guardiano'),
    h('p', {}, `Il tuo nome a Luminos è ${myChoice.nick}.`),
    h('div', { class: 'menu' }, ...AVATARS.map(a => h('button', { type: 'button', onclick: () => { ui.closePanel(); setGuardian(a.id); } },
      h('span', { style: `color:${a.col}` }, '● '), a.nome, h('small', {}, `pietra ${a.pietra} · ${a.dono}`)))),
    h('p', {}, { marco: '💧 ', sophia: '☀️ ', giulia: '📜 ', luca: '🌿 ' }[myChoice.av], testo('potere-' + myChoice.av)),
    h('p', { class: 'muted', style: 'margin-top:12px' }, 'Puoi cambiare Guardiano quando vuoi: serve anche per gli enigmi che chiedono più doni. La scelta resta salvata solo in questo browser.')], { label: 'Il tuo Guardiano' });
}
// Il taccuino propone un luogo noto dove riprendere, senza memorizzare coordinate del visitatore.
function checkpointViaggio(tappa) {
  if (riding || regionOf(player.pos.x) !== 'M' || tappa.index < 3) return null;
  const luogo = tappa.done ? 'luminos' : tappa.index >= 5 ? 'lago' : 'grotta';
  const label = { grotta: 'Riprendi dall’approdo', lago: 'Riprendi dal lago', luminos: 'Torna alla spiaggia di sale' }[luogo];
  const go = () => {
    ui.closePanel();
    const q = world.points[luogo];
    fadeTo(() => player.teleport(q.x, q.z, q.yaw), luogo === 'luminos' ? '#fff6e0' : '#101425');
  };
  return { label, go };
}
let lastTappa = -1;
function refreshViaggio() {
  const button = $('viaggioBtn'), tappa = secrets.tappa();
  button.hidden = !entered || tappa.done;
  if (lastTappa === tappa.index) return;
  lastTappa = tappa.index;
  button.replaceChildren(h('span', {}, h('small', {}, 'Prossimo passo'), h('strong', {}, tappa.title)));
}
$('viaggioBtn').onclick = () => openTaccuino();
function openTaccuino() { secrets.tut('taccuino'); tutorial.refresh(); ui.openPanel(secrets.panel(), { label: 'Taccuino' }); }
// il libro: copertina, presentazione, età, acquisto, estratto, social e parola segreta del libro
function libroPanel() {
  const social = [['Instagram', data.instagram], ['Facebook', data.facebook], ['TikTok', data.tiktok], ['Threads', data.threads]].filter(x => x[1]);
  const inp = h('input', { type: 'text', maxlength: '24', autocomplete: 'off', placeholder: 'una parola', 'aria-label': 'Parola segreta del libro' });
  return [...world.bookPanel(),
    !data.cartaceo && data.acquisto ? h('p', {}, h('a', { class: 'btn', href: data.acquisto, target: '_blank', rel: 'noopener' }, 'Compra l\'ebook su Amazon')) : null,
    data.estratto ? h('p', {}, h('a', { href: data.estratto, target: '_blank', rel: 'noopener', style: 'color:#f5c56b' }, 'Leggi un estratto gratuito')) : null,
    data.kit ? h('p', {}, h('a', { href: data.kit, target: '_blank', rel: 'noopener', style: 'color:#f5c56b' }, 'Kit gratuito per insegnanti e bibliotecari')) : null,
    social.length ? h('p', { class: 'muted' }, 'Canali ufficiali (per adulti): ', ...social.flatMap(([n, u], i) => [i ? ' · ' : '', h('a', { href: u, target: '_blank', rel: 'noopener', style: 'color:#f5c56b' }, n)])) : null,
    Array.isArray(data.parole) && data.parole.length ? h('div', { class: 'parola' }, h('h3', {}, 'Hai il libro?'), h('p', { class: 'muted' }, 'Tra le pagine ci sono parole che aprono sorprese qui a Luminos. La parola non lascia il tuo dispositivo.'),
      h('form', { onsubmit: async e => { e.preventDefault(); const ok = await secrets.parola(inp.value, data.parole); inp.value = ''; if (ok) { secrets.badge('lettore'); ui.toast('📖 Parola giusta! Il taccuino ha un nuovo distintivo.'); } else ui.toast('Non è una delle parole nascoste. Riprova.'); } }, inp, h('button', { class: 'btn', type: 'submit' }, 'Prova'))) : null];
}
function menuPanel() {
  const b = (label, sub, fn) => h('button', { type: 'button', onclick: fn }, label, h('small', {}, sub));
  ui.openPanel([h('h2', {}, 'Menu'),
    h('div', { class: 'menu' },
      b('🧍 Il tuo Guardiano', 'Marco, Sophia, Giulia o Luca', guardianPanel),
      b('📓 Taccuino', `${secrets.count}/${secrets.total} segreti · mappa, rune, creature`, openTaccuino),
      b('📖 Il libro', data.cartaceo ? 'presentazione, cartaceo ed ebook' : data.acquisto ? 'presentazione, ebook e avviso per il cartaceo' : 'presentazione, uscita e iscrizione', () => ui.openPanel(libroPanel(), { label: 'Il libro' })),
      b('👥 Chi è a Luminos', 'saluta, nascondi, segnala', whoPanel),
      b('☰ Elenco dei luoghi', 'tutto il mondo, senza 3D', listPanel),
      b('🧭 Primi passi', 'rivedi la guida iniziale', () => { ui.closePanel(); tutorial.show(true); }),
      b(viewMode === 'terza' ? '🎥 Vista: da dietro' : '👁 Vista: prima persona', 'tocca per cambiare (tasto V)', () => { setView(viewMode === 'terza' ? 'prima' : 'terza'); ui.closePanel(); }),
      b(audio.enabled ? '🔊 Suoni: attivi' : '🔇 Suoni: spenti', 'molto discreti (tasto M)', () => { toggleAudio(); ui.closePanel(); }),
      b(audio.musicOn ? '🎵 Musica: attiva' : '🎵 Musica: spenta', 'sottofondo leggero, diverso in ogni luogo', () => { const on = audio.toggleMusic(); audio.unlock(); ui.toast(on ? 'Musica attiva.' : 'Musica spenta.'); ui.closePanel(); }),
      b(fx.quality === 'bassa' ? '🪶 Grafica: leggera' : '✨ Grafica: ' + fx.quality, 'per telefoni più lenti scegli leggera', () => { const q = fx.quality === 'alta' ? 'media' : fx.quality === 'media' ? 'bassa' : (isTouch ? 'media' : 'alta'); fx.setQuality(q); store.set('grafica', q); ui.toast('Grafica: ' + q + '.'); ui.closePanel(); }),
      b('⚓ Torna al molo', 'riparti da Marechiaro', () => { ui.closePanel(); fadeTo(() => player.teleport(world.spawn.x, world.spawn.z, world.spawn.yaw)); }),
      b('🚪 Esci', 'chiudi la connessione: nessuno ti vede più', exitNow)),
    h('p', { class: 'muted', style: 'margin-top:14px' }, isTouch
      ? 'Comandi: joystick per camminare, trascina per girarti, tocca un punto o un oggetto per andarci, pulsante dorato per aprire, pulsante colorato per usare la pietra, ⤒ per saltare.'
      : 'Comandi: WASD per camminare (Maiusc per correre), trascina o frecce per girarti, clic su un punto per andarci, E per aprire, F per usare la pietra, Spazio per saltare, 1–5 reazioni, V vista, M suoni, Esc chiude.')], { label: 'Menu' });
}
$('menuBtn').onclick = menuPanel;
$('countBtn').onclick = whoPanel;
$('secretsBtn').onclick = openTaccuino;

// ---------- La pietra (potere) e il salto ----------
const powerBtn = $('powerBtn'), jumpBtn = $('jumpBtn');
function usePower() { if (!entered || riding || ui.panelOpen) return; if (!hasCurrentStone()) { ui.toast('Prima raccogli la pietra di questo Guardiano nella Grotta dei Sussurri.'); return; } audio.unlock(); me.play('hop'); powers.use(myChoice.av, player.pos, player.y, (g, s) => net.act('pw', s ? { g, s } : { g })); }
function paintPower() { powerBtn.hidden = !hasCurrentStone(); const a = AVATARS.find(x => x.id === myChoice.av); powerBtn.style.setProperty('--c', a.col); powerBtn.setAttribute('aria-label', `Usa la pietra ${a.pietra}: ${a.dono}`); powerBtn.title = `${a.dono} (F)`; }
powerBtn.onclick = usePower;
equilibrio(world,powers,powerBtn,()=>myChoice.av);
jumpBtn.onclick = () => { if (entered && !ui.panelOpen) player.jump(); };
if (isTouch) jumpBtn.hidden = false;
addEventListener('keydown', e => { if (!e.repeat && e.code === 'KeyF' && entered && !ui.panelOpen && e.target.tagName !== 'INPUT') usePower(); });
paintPower();

// ---------- Primi passi: cinque azioni, senza muri di testo ----------
tutorial = (() => {
  const box = $('tut'), steps = [
    ['guardiano', 'Scegli il tuo Guardiano', 'Fatto!'],
    ['muovi', 'Impara a muoverti', isTouch ? 'Usa il joystick in basso a sinistra, o tocca un punto per andarci.' : 'Usa WASD o le frecce, oppure fai clic su un punto. Spazio per saltare.'],
    ['segreto', 'Scopri il primo segreto', 'Cerca il rombo dorato: c\'è qualcosa vicino al molo.'],
    ['abitante', 'Incontra un abitante', 'Avvicinati a qualcuno sulla banchina: Tonino, Donna Rosa, il pescatore…'],
    ['taccuino', 'Apri il taccuino', 'Il pulsante 📓 in alto a sinistra: lì trovi la mappa e il prossimo indizio.'],
  ];
  let moved = 0, start = null, forced = false;
  function refresh() {
    if (secrets.count > 0) secrets.tut('segreto');
    const done = steps.filter(s => secrets.hasTut(s[0])).length;
    if (done >= steps.length && !forced) { box.hidden = true; return; }
    const cur = steps.find(s => !secrets.hasTut(s[0])) || steps[steps.length - 1];
    box.replaceChildren(h('button', { type: 'button', class: 'x', 'aria-label': 'Chiudi la guida', onclick: () => { box.hidden = true; forced = false; store.set('tutChiuso', '1'); } }, '✕'),
      h('small', {}, `PRIMI PASSI · ${done}/${steps.length}`), h('b', {}, cur[1]), h('span', {}, cur[2]),
      h('div', { class: 'dots' }, ...steps.map(s => h('i', { class: secrets.hasTut(s[0]) ? 'ok' : '' }))));
    box.hidden = !forced;
  }
  return {
    refresh,
    show(f) { forced = !!f; store.set('tutChiuso', '0'); refresh(); box.hidden = false; },
    tick(dt, zona) {
      if (!start) { start = { x: player.pos.x, z: player.pos.z }; secrets.tut('guardiano'); refresh(); }
      if (!secrets.hasTut('muovi')) { moved = Math.hypot(player.pos.x - start.x, player.pos.z - start.z); if (moved > 3) { secrets.tut('muovi'); refresh(); } }
      if (!secrets.hasTut('abitante') && attivita.nearAbitante(player.pos.x, player.pos.z)) { secrets.tut('abitante'); refresh(); }
    },
  };
})();

// ---------- Ciclo principale ----------
let entered = false;
let last = performance.now(), slowFrames = 0, manual = false, manualTime = 0;
function frame(t) {
  if (manual) { requestAnimationFrame(frame); return; }
  const elapsed = (t - last) / 1000; last = t;
  tick(Math.min(elapsed, 0.05), t / 1000, elapsed);
  requestAnimationFrame(frame);
}
function tick(dt, time, frameTime = dt) {
  player.enabled = entered && !ui.panelOpen && !riding;
  if (riding) rideStep(dt, time);
  const mySpeed = player.update(dt);
  const p = player.pos;
  const zona = zoneOf(p.x, p.z);
  if (zona !== myZone) { const prev = myZone; myZone = zona; if (entered) onZoneChange(zona, prev); }
  const pose = riding || player.seated ? 'seat' : player.grounded ? '' : 'air';
  const heading = Math.atan2(Math.sin(player.heading), Math.cos(player.heading));
  if (riding) {
    seatPosition.set(0, 0.078, -0.16);
    me.g.position.copy(riding.b.g.localToWorld(seatPosition));
    me.g.rotation.copy(riding.b.g.rotation);
  } else {
    me.g.position.set(p.x, player.y, p.z);
    me.g.rotation.set(0, heading, 0);
  }
  if (entered) net.sendPos(me.g.position.x, me.g.position.z, heading, false, me.g.position.y, pose);
  me.setSeated(pose === 'seat');
  me.update(dt, mySpeed, time, pose === 'air');
  me.setShadow(player.y - (attivita.groundAt(p.x, p.z) ?? player.y), !!riding);

  const k = 1 - Math.exp(-dt * 10);
  for (const [id, o] of others) {
    const g = o.av.g;
    if (!o.has) continue;
    const px = g.position.x, pz = g.position.z;
    g.position.x += (o.x - px) * k; g.position.z += (o.z - pz) * k; g.position.y += ((o.y || 0) - g.position.y) * k;
    let dr = o.r - g.rotation.y; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); g.rotation.y += dr * k;
    const dMe = Math.hypot(g.position.x - p.x, g.position.z - p.z);
    g.visible = dMe < 50 && !safety.hideAll && !safety.hidden.has(id);
    if (g.visible) {
      o.av.setSeated(o.pose === 'seat');
      o.av.update(dt, Math.hypot(g.position.x - px, g.position.z - pz) / Math.max(dt, 1e-3), time, o.pose === 'air');
      const surface = attivita.groundAt(g.position.x, g.position.z);
      o.av.setShadow(g.position.y - (surface ?? g.position.y), o.pose === 'seat' && g.position.y < -0.05);
    }
    if (entered && g.visible && dMe < 1.7 && time - o.metT > 40) { o.metT = time; o.av.play('meet'); if (viewMode === 'terza') me.play('meet'); }
    if (performance.now() - o.seen > NET.staleMs * 5 && !net.peers.has(id)) removeOther(id);
  }

  const canInteract = entered && !ui.panelOpen && !riding;
  const target = canInteract ? pickTarget() : null;
  const tappa = secrets.tappa(), guida = tappa.target === 'pietra' ? `pietra-${myChoice.av}` : tappa.target;
  for (const o of world.objects) {
    const revealed = o.revealUntil > time && (!o.secret || !secrets.has(o.secret));
    const vicino = o.id === guida && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 12;
    const show = canInteract && (vicino || (o._near && (!o.hidden || o === target)) || revealed) && (!o.enabled || o.enabled());
    o.marker.visible = show;
    if (show) { o.marker.position.set(o.pos.x, (o.markerY ?? o.pos.y + 0.55) + Math.sin(time * 3) * 0.04, o.pos.z); o.marker.rotation.y = time * 1.5; o.marker.scale.setScalar(o === target ? 1.4 : vicino ? 1.65 : 0.8); }
  }
  if (target !== current) { current = target; promptBtn.hidden = !target; if (target) promptBtn.textContent = (isTouch ? 'Tocca: ' : 'E · ') + target.name; }

  const reg = regionOf(p.x);
  world.setRegion(reg, p.z); luoghi.setRegion(reg,fx.quality);
  world.update(time, dt, { zona, me: p });
  attivita.update(time, dt); powers.update(dt);
  if (entered) tutorial.tick(dt, zona);
  // ponti di luce e lago: sotto i passi si allarga una piccola onda di colore
  ringT -= dt;
  if ((zona === 'ponte' || zona === 'lago') && mySpeed > 0.3 && ringT <= 0 && !riding) { ringT = 0.32; world.footRing(p.x, p.z, colOf(myChoice.av)); }
  secrets.update(dt);
  if (tapT > 0) { tapT -= dt; tapMark.scale.setScalar(1 + (0.8 - tapT)); tapMark.material.opacity = tapT; if (tapT <= 0) tapMark.visible = false; }

  // nebbia secondo il luogo
  const F = luoghi.fogFor(zona) || world.fogFor(zona, p.z), a = Math.min(1, dt * 2.5);
  scene.fog.color.lerp(fogCol.setHex(F.c), a); scene.fog.near += (F.near - scene.fog.near) * a; scene.fog.far += (F.far - scene.fog.far) * a; scene.background.copy(scene.fog.color);
  ambT -= dt;
  if (ambT <= 0) {
    ambT = 0.25;
    const porto = zona === 'marechiaro' || zona === 'scogli' || (zona === 'grotta' && p.z > 17.5);
    const tunnel = zona === 'grotta' && !porto;
    const caverna = zona === 'lago' || zona === 'sala';
    const amb = porto ? 'molo' : tunnel ? 'tunnel' : caverna ? 'caverne' : zona === 'selva' || zona === 'monte' || zona === 'risacca' || zona === 'solaria' ? zona : 'piazza';
    const mare = porto ? 1 : tunnel ? THREE.MathUtils.smoothstep(p.z, 7.5, 17.5) : 0;
    const luminos = reg==='L' && (entered || cinema) ? world.soundscape(p,camera.rotation.y,zona) : null;
    const harbor = reg==='M' && (entered || cinema) ? world.harbor(p,camera.rotation.y) : null;
    const area = reg==='M' ? 'marechiaro' : reg==='L' ? 'luminos' : amb;
    const cave = reg==='G' && (entered || cinema) && (tunnel || caverna) ? {
      depth: 1-mare, space: THREE.MathUtils.smoothstep(3-p.z,0,6),
      stones: zona==='lago' ? world.stones : null, x:p.x, z:p.z, yaw:camera.rotation.y
    } : null;
    audio.ambient(0.25, { area, cave, harbor, luminos, acqua: Math.max(0,1-Math.abs(p.z+2)/11), mare: reg==='M' ? 0 : mare, t: time });
    if (entered || cinema) audio.music(porto ? 'marechiaro' : tunnel ? null : caverna ? 'grotta' : 'luminos', world.night);
  }

  if (cinema) cinema(dt); else updateCamera(dt, zona);
  if (window.__lu?.camHook) window.__lu.camHook(camera, time, dt); // riprese dei video
  if (!manual && frameTime > 0.038) { if (++slowFrames > 90 && pixelRatio > 0.75) { pixelRatio = Math.max(0.75, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight, false); fx.resize(); slowFrames = 0; } }
  else slowFrames = Math.max(0, slowFrames - 1);
  fx.render(dt, p, luoghi.groupOf(reg) || world.groupOf(reg), manual ? 0 : frameTime);
}
requestAnimationFrame(frame);

// ---------- Conto alla rovescia nell'intro ----------
{
  const u = data.uscita && /^\d{4}-\d{2}-\d{2}$/.test(data.uscita) ? new Date(data.uscita + 'T00:00:00') : null;
  const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const g = u ? Math.max(0, Math.round((u - today) / 86400000)) : null;
  $('introCount').textContent = data.cartaceo ? 'Il libro è disponibile su Amazon, in cartaceo e in ebook.' : data.acquisto ? 'L\'ebook è disponibile su Amazon. Il cartaceo arriva presto.' : g != null ? (g === 0 ? 'Il libro esce oggi!' : `Mancano ${g} ${g === 1 ? 'giorno' : 'giorni'} all'uscita del libro.`) : `Uscita: ${data.periodo || 'presto'}.`;
  $('introSignupRow').hidden = false;
  $('introSignup').onclick = () => ui.openPanel(world.signupPanel(), { label: data.cartaceo ? 'Prossime uscite' : 'Avvisami quando esce' });
  if (data.cartaceo) {
    $('introSignup').textContent = 'Avvisami delle prossime uscite';
    $('introCount').append(' ', h('a', { href: data.cartaceo, target: '_blank', rel: 'noopener', style: 'color:#f5c56b' }, 'Cartaceo'), ' · ', h('a', { href: data.acquisto || data.cartaceo, target: '_blank', rel: 'noopener', style: 'color:#f5c56b' }, 'Ebook'));
  } else if (data.acquisto) {
    $('introSignup').textContent = 'Avvisami quando esce il cartaceo';
    $('introCount').append(' ', h('a', { href: data.acquisto, target: '_blank', rel: 'noopener', style: 'color:#f5c56b' }, 'Vai all\'ebook'));
  }
  if (data.kit) $('introSignupRow').append(h('a', { class: 'link', href: data.kit, target: '_blank', rel: 'noopener' }, 'Kit didattico'));
}

// ---------- Volo d'apertura su Marechiaro (si salta toccando lo schermo) ----------
let cinema = null;
function flyover() {
  if (reduceMotion || secrets.tappa().index > 0 || new URLSearchParams(location.search).has('nofly')) return Promise.resolve();
  return new Promise(done => {
    const P = [[-26, 16, -46], [-6, 9, -22], [9, 5.5, -4], [4, 3.6, 8.5], [0, 2.9, 20.4]].map(a => new THREE.Vector3(...a));
    const L = [[0, 10, 34], [0, 6, 26], [2, 2, 12], [0, 1.4, 14], [0, 1.3, 14]].map(a => new THREE.Vector3(...a));
    const cp = new THREE.CatmullRomCurve3(P), cl = new THREE.CatmullRomCurve3(L), look = new THREE.Vector3(), D = 8.5;
    const card = h('div', { class: 'cine' }, h('div', { class: 'cine-t' }, 'Marechiaro'), h('div', { class: 'cine-s' }, 'A Marechiaro, ad agosto, il mare brilla così forte che bisogna guardarlo con gli occhi socchiusi.'), h('div', { class: 'cine-k' }, isTouch ? 'tocca per saltare' : 'clic o spazio per saltare'));
    document.body.appendChild(card); requestAnimationFrame(() => card.classList.add('on'));
    let t = 0;
    const end = () => { if (!cinema) return; cinema = null; card.classList.remove('on'); setTimeout(() => card.remove(), 900); removeEventListener('pointerdown', end, true); removeEventListener('keydown', end, true); done(); };
    addEventListener('pointerdown', end, true); addEventListener('keydown', end, true);
    me.g.visible = false;
    cinema = dt => { t += dt; const u = Math.min(1, t / D), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      camera.position.copy(cp.getPoint(e)); camera.lookAt(look.copy(cl.getPoint(e))); if (u > 0.82) card.classList.remove('on'); if (u >= 1) end(); };
  });
}

net.watch(); // conta chi è a Luminos già dalla schermata iniziale
// ---------- Entrata ----------
const selection = ui.intro(myChoice, previewRenderer);
$('introStatus').hidden = true;
$('go1').hidden = false;
const choice = await selection;
myChoice = choice;
store.set('nick', choice.nick); store.set('av', choice.av);
buildMe();
audio.unlock();
await flyover();
entered = true;
document.body.classList.add('in-game'); paintRegion(myZone);
diaryReady = true;
$('secretsBtn').hidden = false; paintPower();
attivita.mute = safety.mute;
secrets.setDove(ZONES[myZone]?.nome || ''); secrets.luogo(myZone);
refreshViaggio(); tutorial.refresh();
// arrivo dal QR code stampato nel libro: un piccolo benvenuto e un distintivo (nessun dato raccolto)
if (new URLSearchParams(location.search).get('da') === 'libro') setTimeout(() => { secrets.badge('lettore'); ui.toast('📖 Benvenuto dal libro! Le pagine continuano qui.'); }, 2500);
audio.unlock();
net.start({ nick: choice.nick, av: choice.av, zona: myZone, stone: hasCurrentStone() });
ui.toast(`Benvenuto a Marechiaro, ${choice.nick}. Il rombo dorato indica che puoi interagire. La barca di Marco è legata al molo.`);
setTimeout(() => { $('help').style.opacity = 0; }, 14000);

// Per i test automatici e le riprese dei video (nessun dato sensibile).
window.__lu = { fx, camera, player, world, net, others, ui, use, secrets, collider, setView, routeTo, onTap, scene, renderer, me: () => me, travel, takeStone, attivita, powers, luoghi, get riding() { return riding; },
  enter() { entered = true; }, step(dt) { manual = true; manualTime += dt; tick(dt, manualTime); } };
