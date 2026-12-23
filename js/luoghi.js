import { faro } from './orizzonte.js?v=20261218c';
import { paesaggio } from './cammini.js?v=20261218f';
// I quattro cammini del belvedere: Selva di Maestrale, Monte Zavorra, Risacca, Solaria.
// Sono luoghi da esplorare SENZA la trama del libro (scelta di Nicola): paesaggi, creature, un enigma
// per il dono di un Guardiano, un oggetto speciale, una runa. Presenze ambientali senza dialoghi o eventi narrativi.
// Ogni luogo è un'isola sopra il mare di nubi, lontana dalle altre (si vede solo quella in cui ti trovi).
import * as THREE from 'three';
import { h } from './util.js?v=202612151133';
import { testo } from './testi.js?v=202612151133';

export const LUOGHI_X = { selva: 600, monte: 700, risacca: 800, solaria: 900 };
const REG = { V: 'selva', Z: 'monte', R: 'risacca', S: 'solaria' };

export function createLuoghi({ world, scene, ui, audio, diario, powers, me, hooks }) {
  const K = world.kit, { mesh, lam, glow, canvasTex, sign, halo, add, animated } = K;
  const groups = {}, info = {};
  const solid = (s) => { world.solids.push(s); return s; };
  const near = (x, z, r) => { const p = me(); return Math.hypot(p.x - x, p.z - z) <= r; };
  const serve = (g, n) => `Qui servirebbe il dono di ${n}. Puoi cambiare Guardiano dal menu, o aspettare un amico che lo sia.`;

  // Le risposte ripetibili precedono gli enigmi, che hanno priorità nella sincronizzazione.
  function response(id,who,x,z,r,seconds,contains){
    let left=0;
    const source=new THREE.Vector2();
    powers.spot({id,who:[who],x,z,r,contains,shared:true,ambientGift:true,
      act(g,local,by,pos){source.set(pos.x,pos.z);left=seconds;return true;}});
    animated.push((t,dt)=>{left=Math.max(0,left-dt)});
    return {source, strength:()=>Math.min(1,left/1.35,(seconds-left)/.85)};
  }

  function base(id, opt) {
    const CX = LUOGHI_X[id], g = new THREE.Group(); g.visible = false; scene.add(g); groups[id] = g;
    // cielo
    const sky = new THREE.SphereGeometry(280, 24, 12), col = new Float32Array(sky.attributes.position.count * 3), top = new THREE.Color(opt.skyTop), hor = new THREE.Color(opt.skyHor), c = new THREE.Color();
    for (let i = 0; i < sky.attributes.position.count; i++) { c.copy(hor).lerp(top, Math.min(1, Math.max(0, sky.attributes.position.getY(i) / 280) * 2)); c.toArray(col, i * 3); }
    sky.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sk = mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }), CX, 0, 0, g); sk.renderOrder = -1;
    // i due soli di Luminos, come nel libro
    mesh(new THREE.CircleGeometry(8, 24), glow(0xf2f6ff, { fog: false }), CX - 60, 40, -240, g).lookAt(CX, 0, 0);
    mesh(new THREE.CircleGeometry(10, 24), glow(0xffcc66, { fog: false }), CX - 20, 30, -250, g).lookAt(CX, 0, 0);
    // isola e mare di nubi
    const ground = mesh(new THREE.CylinderGeometry(16, 15, 1.2, 28), lam(opt.ground), CX, -0.6, 0, g);
    mesh(new THREE.ConeGeometry(15, 26, 14), lam(opt.under), CX, -14, 0, g).rotation.x = Math.PI;
    mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: opt.clouds, fog: true }), CX, -40, 0, g);
    for (let i = 0; i < 16; i++) { const cl = mesh(new THREE.IcosahedronGeometry(6 + Math.random() * 8, 0), new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), CX - 150 + Math.random() * 300, -34 + Math.random() * 4, -150 + Math.random() * 300, g); cl.scale.y = 0.4; }
    g.add(new THREE.HemisphereLight(opt.hemiSky, opt.hemiGround, opt.hemiIntensity ?? 1.4));
    const sun = new THREE.DirectionalLight(opt.sun ?? 0xfff0d8, opt.sunIntensity ?? 1.5);
    const [sx, sy, sz] = opt.sunOffset ?? [-30, 40, -50];
    sun.position.set(CX + sx, sy, sz);
    sun.target.position.set(CX, 0, 0);
    g.add(sun, sun.target);
    // area percorribile e bordo
    world.areas.push({ id, x0: CX - 15, x1: CX + 15, z0: -15, z1: 15 });
    for (let a = 0; a < Math.PI * 2; a += 0.06) solid({ x: CX + Math.cos(a) * 15.3, z: Math.sin(a) * 15.3, r: 0.6 });
    // il cancello di ritorno
    const gate = mesh(new THREE.TorusGeometry(1.4, 0.08, 6, 28, Math.PI), glow(0xfff4d8, { k: 1.6 }), CX, 0, 13.6, g);
    const veil = mesh(new THREE.CircleGeometry(1.35, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0xfff0d0, transparent: true, opacity: 0.4, side: THREE.DoubleSide }), CX, 0, 13.6, g);
    solid({ x: CX, z: 13.9, r: 1.0 });
    add({ id: 'ritorno-' + id, name: 'Il ponte di luce', pos: [CX, 1, 12.8], radius: 2, markerY: 2.8, desc: 'Torna al belvedere.', use: () => hooks.travel('belvedere') });
    info[id] = { CX, fog: opt.fog };
    return { CX, g, ground };
  }
  // un oggetto speciale che compare quando l'enigma è risolto
  function premio(id, oggId, x, y, z, g, col) {
    const m = mesh(new THREE.OctahedronGeometry(0.16, 1), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 2.6, roughness: 0.2 }), x, y, z, g); m.visible = false;
    const o = add({ id: 'premio-' + id, name: 'Qualcosa che brilla', pos: [x, y, z], radius: 1.8, markerY: y + 0.6, hidden: true, desc: 'Un oggetto speciale.',
      enabled: () => m.visible, use: () => { if (diario.oggetto(oggId, m.position)) m.visible = false; } });
    animated.push(t => { if (m.visible) { m.rotation.y = t; m.position.y = y + Math.sin(t * 2) * 0.08; } });
    return { show() { if (!diario.hasOggetto(oggId)) m.visible = true; }, m, o };
  }

  // ---------------------------------------------------------------- Selva di Maestrale
  // Dal libro (cap. 9): «un oceano verde e argento»; alberi enormi, tronchi larghi come case, chiome che spariscono
  // tra le nuvole, foglie argentate sempre in movimento; gli alberi (gli Antichi) camminano piano: le radici si
  // sollevano, fanno un passo e riaffondano. Aria densa che sa di muschio; un sussurro continuo, il vento.
  // Prima della Selva una collina di fiori blu; tutto intorno l'erba di corallo; un sentiero di luce che dentro si perde.
  {
    const { CX, g, ground } = base('selva', {
      skyTop: 0x568b91, skyHor: 0xd5e7d9, ground: 0x536b42, under: 0x584d43, clouds: 0xc8ded7,
      hemiSky: 0xd1ebeb, hemiGround: 0x46553a, hemiIntensity: 1.1, sun: 0xffe7be, sunIntensity: 1.82, sunOffset: [46, 40, 23],
      fog: { c: 0xc0d9ce, near: 15, far: 100 }
    });
    const call=response('selva-branco','luca',CX,0,16,8);
    const positions = ground.geometry.attributes.position;
    const moss = new THREE.Color(0x536b42), track = new THREE.Color(0x867752), tint = new THREE.Color();
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), z = positions.getZ(i);
      const scuff = Math.exp(-((x + 0.6 * Math.sin(z * 0.4)) ** 2) / 14);
      const patch = Math.sin(x * 0.6 + Math.cos(z * 0.38)) * Math.cos(z * 0.46 - x * 0.17);
      tint.copy(moss).lerp(track, 0.58 * scuff).multiplyScalar(0.94 + 0.14 * patch).toArray(colors, i * 3);
    }
    ground.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    ground.material.color.setScalar(1);
    ground.material.vertexColors = true;
    ground.userData.ground = true;
    const bark = lam(0x664f3f), barkD = lam(0x504237);
    const silver = [new THREE.MeshStandardMaterial({ color: 0xb9cfd0, metalness: 0.14, roughness: 0.62, flatShading: true }), new THREE.MeshStandardMaterial({ color: 0x87aca0, metalness: 0.10, roughness: 0.68, flatShading: true }), new THREE.MeshStandardMaterial({ color: 0xdce5df, metalness: 0.16, roughness: 0.55, flatShading: true })];
    // nuvole basse dentro cui spariscono le chiome
    for (let i = 0; i < 14; i++) { const c = mesh(new THREE.IcosahedronGeometry(5 + Math.random() * 4, 1), new THREE.MeshLambertMaterial({ color: 0xdcece4, transparent: true, opacity: 0.71, flatShading: true }), CX - 18 + Math.random() * 36, 27 + Math.random() * 3, -18 + Math.random() * 30, g); c.scale.y = 0.35; c.userData.noShadow = true; }
    // gli Antichi: tronchi enormi, radici che ogni tanto si sollevano
    const antichi = [];
    const posA = [[-11, -9], [-6, -12.5], [1, -13.5], [8, -11.5], [12, -6], [-13, -2], [13, 2], [-12, 6], [11, 8.5], [-7, 10.5], [6, 11.5]];
    posA.forEach(([dx, dz], i) => {
      const x = CX + dx, z = dz, r = 1.3 + (i % 3) * 0.45, hh = 26 + (i % 4) * 3, tg = new THREE.Group(); tg.position.set(x, 0, z); g.add(tg);
      mesh(new THREE.CylinderGeometry(r * 0.75, r * 1.15, hh, 10), i % 2 ? bark : barkD, 0, hh / 2, 0, tg);
      const crown = new THREE.Group(); crown.position.y = hh - 2; tg.add(crown);
      for (let k = 0; k < 7; k++) { const c = mesh(new THREE.IcosahedronGeometry(3 + Math.random() * 2, 0), silver[k % 3], (Math.random() - 0.5) * 7, Math.random() * 4, (Math.random() - 0.5) * 7, crown); c.scale.y = 0.6; }
      const roots = []; for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + i, rt = mesh(new THREE.TorusGeometry(r * 0.9, r * 0.22, 5, 10, Math.PI), i % 2 ? bark : barkD, Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9, tg); rt.rotation.y = -a; roots.push(rt); }
      antichi.push({ tg, crown, roots, s: i * 1.7 }); solid({ x, z, r: r + 0.5 });
    });
    // erba di corallo, e la collina di fiori blu vicino al cancello
    const coral = new THREE.MeshLambertMaterial({ color: 0xca796c, flatShading: true }), coral2 = new THREE.MeshLambertMaterial({ color: 0xd5a67c, flatShading: true });
    const bladeG = new THREE.ConeGeometry(0.05, 0.45, 3);
    for (let i = 0; i < 160; i++) { const a = Math.random() * 6.28, rr = 2 + Math.random() * 12.5, b = mesh(bladeG, i % 3 ? coral : coral2, CX + Math.cos(a) * rr, 0.22, Math.sin(a) * rr, g); b.rotation.z = (Math.random() - 0.5) * 0.5; }
    mesh(new THREE.SphereGeometry(4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), lam(0x557a4a), CX - 8, -1.6, 12, g).scale.y = 0.6;
    const blu = glow(0x7aa8ff, { k: 1.3 });
    for (let i = 0; i < 70; i++) { const a = Math.random() * 6.28, rr = Math.random() * 3.6; mesh(new THREE.SphereGeometry(0.07, 6, 4), blu, CX - 8 + Math.cos(a) * rr, 0.25 + Math.max(0, 0.6 - rr * 0.15), 12 + Math.sin(a) * rr, g); }
    solid({ x: CX - 8, z: 12, r: 3.2 });
    // il sentiero di luce: dal cancello entra nella Selva e poco a poco sparisce
    const pathM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffe3af).multiplyScalar(1.75), transparent: true, depthWrite: false });
    for (let k = 0; k < 14; k++) { const z = 12.4 - k * 0.9, m = mesh(new THREE.CircleGeometry(0.32, 12), pathM.clone(), CX + Math.sin(k * 0.6) * 0.5, 0.03, z, g); m.rotation.x = -Math.PI / 2; m.material.opacity = 0.86 * (1 - THREE.MathUtils.smoothstep(k, 0, 13)); }
    // l'Antico più vecchio, e le radici che chiudono la radura a nord
    const oldX = CX - 4, oldZ = -2.5;
    mesh(new THREE.CylinderGeometry(1.6, 2.4, 30, 12), barkD, oldX, 15, oldZ, g); solid({ x: oldX, z: oldZ, r: 2.4 });
    for (let k = 0; k < 8; k++) { const c = mesh(new THREE.IcosahedronGeometry(4, 0), silver[k % 3], oldX + Math.cos(k) * 4, 29 + Math.sin(k * 2) * 1.5, oldZ + Math.sin(k) * 4, g); c.scale.y = 0.6; }
    const roots = new THREE.Group(); g.add(roots); const rootSolids = [];
    for (let x = CX - 14; x <= CX + 14; x += 1.1) { const r = mesh(new THREE.TorusGeometry(0.6 + Math.random() * 0.4, 0.14, 5, 10, Math.PI), lam(0x5a4228), x, 0, -5.2 + Math.random() * 0.4, roots); r.rotation.y = Math.random(); rootSolids.push(solid({ x, z: -5.2, r: 0.75 })); }
    let open = false;
    const apri = (local) => { if (open) return false; open = true; rootSolids.forEach(s => { s.off = true; }); if (local || near(CX, -4, 12)) hooks.toast('🌿 Le radici si sollevano, fanno un passo indietro e riaffondano più in là. A nord si apre una radura.'); premioS.show(); return true; };
    powers.spot({ id: 'selva-albero', x: oldX, z: oldZ, r: 4.2, who: ['luca'], shared: true, act: (gg, l) => apri(l), hint: () => serve('luca', 'Luca') });
    add({ id: 'selva-vecchio', name: 'Un Antico', pos: [oldX + 1.8, 1, oldZ + 2], radius: 2.6, markerY: 2.4, desc: 'L\'albero più vecchio. Le sue radici chiudono la radura.',
      open: () => [h('h2', {}, 'Un Antico'), h('p', {}, 'Gli alberi della Selva si chiamano Antichi, e non stanno mai fermi. Questo è il più vecchio: non toccarlo.'), h('p', {}, open ? 'Le sue radici si sono spostate. La radura a nord è aperta.' : 'Le sue radici si intrecciano fino a chiudere il passaggio verso nord.'), h('p', { class: 'muted' }, open ? '' : 'Il dono della Natura saprebbe parlare con lui. (Luca: tasto F o pulsante della pietra)')] });
    const premioS = premio('selva', 'piuma', CX - 6, 0.8, -11, g, 0xd8ffe8);
    // un banco di pesci d'aria passa basso sopra il sentiero
    const fishG = new THREE.Group(); g.add(fishG); const fishM = new THREE.MeshStandardMaterial({ color: 0xbcd8e8, metalness: 0.5, roughness: 0.3 });
    for (let i = 0; i < 14; i++) { const f = new THREE.Group(); f.position.set((Math.random() - 0.5) * 3, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 2); fishG.add(f); mesh(new THREE.SphereGeometry(0.12, 8, 6), fishM, 0, 0, 0, f).scale.set(0.6, 0.8, 2); const tl = mesh(new THREE.ConeGeometry(0.08, 0.16, 4), fishM, 0, 0, 0.28, f); tl.rotation.x = Math.PI / 2; f.userData.s = Math.random() * 6; }
    add({ id: 'selva-pesci', name: 'I pesci d\'aria', pos: [CX + 3, 1, 4], radius: 3, markerY: 2.6, desc: 'Nuotano nell\'aria, in banco.', use: () => { diario.creatura('pesci'); hooks.toast('🐟 Il banco di pesci d\'aria ti passa sopra la testa: si sente il fruscio delle pinne.'); } });
    // foglie argentate portate dal maestrale (da nord-ovest)
    const NL = 140, lp = new Float32Array(NL * 3); for (let i = 0; i < NL; i++) { lp[i * 3] = CX - 15 + Math.random() * 30; lp[i * 3 + 1] = Math.random() * 9; lp[i * 3 + 2] = -15 + Math.random() * 30; }
    const leaves = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(lp, 3)), new THREE.PointsMaterial({ color: 0xd5e8e4, size: 0.105 })); g.add(leaves);
    animated.push((t, dt) => { if (!g.visible) return;
      for (let i = 0; i < NL; i++) { lp[i * 3] += dt * (2.0 + (i % 5) * 0.4); lp[i * 3 + 2] += dt * (1.2 + (i % 3) * 0.3); lp[i * 3 + 1] += Math.sin(t * 2 + i) * dt * 0.4; if (lp[i * 3] > CX + 15) lp[i * 3] = CX - 15; if (lp[i * 3 + 2] > 15) lp[i * 3 + 2] = -15; }
      leaves.geometry.attributes.position.needsUpdate = true;
      for (const a of antichi) { a.crown.rotation.z = Math.sin(t * 0.9 + a.s) * 0.04; a.crown.rotation.x = Math.sin(t * 1.3 + a.s) * 0.03;
        // ogni tanto una radice si solleva, fa un passo e riaffonda
        a.roots.forEach((r, k) => { const ph = ((t * 0.25 + a.s + k * 0.37) % 6); r.position.y = ph < 1 ? Math.sin(ph * Math.PI) * 0.5 : 0; }); }
      roots.children.forEach(r => { r.scale.setScalar(Math.max(0.01, r.scale.x + ((open ? 0.01 : 1) - r.scale.x) * dt * 1.5)); });
      const u = (t * 0.06) % 1; fishG.position.set(CX - 16 + u * 32, 3.2 + Math.sin(t * 0.7) * 0.4, 4 - u * 6); fishG.rotation.y = -Math.PI / 2 + 0.2;
      const blend=call.strength();
      if(blend){
        const angle=t*1.35;
        fishG.position.lerp(new THREE.Vector3(call.source.x+2.25*Math.cos(angle),1.75+.34*Math.sin(2*t),call.source.y+2.25*Math.sin(angle)),blend);
        fishG.rotation.y+=Math.atan2(Math.sin(-angle+Math.PI-fishG.rotation.y),Math.cos(-angle+Math.PI-fishG.rotation.y))*blend;
      }
      fishG.children.forEach(f => { f.rotation.y = Math.sin(t * 6 + f.userData.s) * 0.2; }); });
  }

  // ---------------------------------------------------------------- Monte Zavorra
  // Dal libro (cap. 10): colline di roccia nuda, aria più fredda e densa; una montagna enorme di roccia nera con
  // venature dorate da cima a fondo; sui fianchi nemmeno un granello di sale; la cima tra nuvole basse e ferme;
  // alla base una bocca di caverna buia. Nessun animale, nessuna pianta. Dentro, pareti coperte di incisioni.
  {
    const { CX, g } = base('monte', {
      skyTop: 0x3e4966, skyHor: 0xb5b8c2, ground: 0x33343d, under: 0x3b3a4b, clouds: 0xb6b8c3,
      hemiSky: 0xc9d9f0, hemiGround: 0x353544, hemiIntensity: 1.05,
      sun: 0xffdfae, sunIntensity: 2.0, sunOffset: [-43, 26, 34],
      fog: { c: 0xa5adbd, near: 27, far: 135 }
    });
    const rock = lam(0x414453), rock2 = lam(0x353540), gold = glow(0xe2a63e, { k: 1.34 });
    // la montagna, con le venature dorate che la attraversano da cima a fondo
    const memory=response('monte-memoria','giulia',CX,0,16,6);
    const ore=gold.color.clone();
    const MZ = -26, MH = 46, MR = 20, sides = 9;
    mesh(new THREE.ConeGeometry(MR, MH, sides), rock, CX + 2, MH / 2 - 2, MZ, g);
    const sector = Math.PI * 2 / sides;
    for (let i = 0; i < sides; i++) {
      const azimuth = i * sector + 0.2, points = [];
      for (let k = 0; k <= 14; k++) {
        const height = k / 14;
        const angle = azimuth + Math.sin(height * 9 + i) * 0.12;
        // Project the vein onto the polygonal face instead of the circumscribed circle.
        const faceAngle = THREE.MathUtils.euclideanModulo(Math.PI / 2 - angle, sector) - sector / 2;
        const radius = MR * (1 - height) * Math.cos(sector / 2) / Math.cos(faceAngle) + 0.065;
        points.push(new THREE.Vector3(CX + 2 + Math.cos(angle) * radius, -2 + height * MH, MZ + Math.sin(angle) * radius));
      }
      mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 40, 0.12, 4), gold, 0, 0, 0, g);
    }
    // nuvole basse e ferme intorno alla cima
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, c = mesh(new THREE.IcosahedronGeometry(6, 1), new THREE.MeshLambertMaterial({ color: 0xc5c9d4, flatShading: true }), CX + 2 + Math.cos(a) * 7, MH - 12, MZ + Math.sin(a) * 7, g); c.scale.y = 0.4; }
    // la bocca della caverna, così buia che sembra assorbire la luce
    const mouth = mesh(new THREE.CircleGeometry(3, 24, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x000000 }), CX, 0, -13.9, g);
    // colline di roccia nuda (senza sale, senza piante)
    for (let i = 0; i < 18; i++) { const a = Math.random() * 6.28, r = 7 + Math.random() * 6, x = CX + Math.cos(a) * r, z = Math.sin(a) * r * 0.9; if (z > 9 && Math.abs(x - CX) < 4) continue; if (z < -9 && Math.abs(x - CX) < 5) continue; const m = mesh(new THREE.DodecahedronGeometry(0.8 + Math.random() * 1.2, 0), i % 2 ? rock : rock2, x, 0.4, z, g); m.scale.y = 0.8 + Math.random(); solid({ x, z, r: 1.1 }); }
    // la parete ai piedi del monte, con la nicchia chiusa e le incisioni
    mesh(new THREE.BoxGeometry(14, 7, 2), rock, CX, 3.5, -15, g); solid({ x: CX, z: -14.6, w: 14, d: 1.8 });
    const slab = mesh(new THREE.BoxGeometry(1.8, 2.4, 0.4), rock2, CX - 4.5, 1.2, -13.9, g);
    const incTex = canvasTex(512, 256, c => { c.strokeStyle = 'rgba(210,186,133,.62)'; c.lineWidth = 3; for (let i = 0; i < 40; i++) { const x = Math.random() * 480 + 16, y = Math.random() * 220 + 18, s = 10 + Math.random() * 16; c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * Math.cos(i), y + s * Math.sin(i * 1.3)); c.lineTo(x + s, y + s * 0.6); c.stroke(); } });
    sign(10, 5, incTex, CX, 3.2, -13.98, 0, g);
    // tre pietre incise con le rune spezzate: Giulia le legge e le rune tornano intere
    const pietre = [[-6, -4], [0, -7], [6, -4]].map(([dx, dz], i) => {
      const x = CX + dx, z = dz; mesh(new THREE.BoxGeometry(1.4, 1.6, 0.5), rock2, x, 0.8, z, g); solid({ x, z, r: 0.9 });
      const half = canvasTex(128, 128, c => { c.strokeStyle = '#b4a07b'; c.lineWidth = 8; c.lineCap = 'round'; c.beginPath(); c.moveTo(30, 20 + i * 8); c.lineTo(64, 64); c.lineTo(40, 108); c.stroke(); });
      const full = canvasTex(128, 128, c => { c.strokeStyle = '#ffe0a2'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(30, 20 + i * 8); c.lineTo(64, 64); c.lineTo(40, 108); c.moveTo(64, 64); c.lineTo(98, 30 - i * 4); c.moveTo(64, 64); c.lineTo(96, 104); c.stroke(); });
      const face = sign(0.9, 0.9, half, x, 0.95, z + 0.26, 0, g);
      return { x, z, face, full, done: false };
    });
    let aperta = false;
    const fatto = (p, local) => { if (p.done) return false; p.done = true; p.face.material.map = p.full; p.face.material.color.setScalar(2.2); p.face.material.needsUpdate = true; if (local || near(p.x, p.z, 8)) hooks.toast(testo('monte-giulia', 'monte-g'));
      if (pietre.every(q => q.done) && !aperta) { aperta = true; if (near(CX, -8, 14)) hooks.toast('⛰️ Le venature dorate della parete si accendono. La lastra di pietra scivola giù e si apre una nicchia.'); premioZ.show(); } return true; };
    pietre.forEach((p, i) => powers.spot({ id: 'monte-pietra-' + i, x: p.x, z: p.z, r: 2.8, who: ['giulia'], shared: true, act: (gg, l) => fatto(p, l), hint: () => serve('giulia', 'Giulia') }));
    pietre.forEach((p, i) => add({ id: 'monte-segno-' + i, name: 'Una pietra incisa', pos: [p.x, 1, p.z + 0.9], radius: 2.2, markerY: 2, desc: 'Una runa spezzata.',
      open: () => [h('h2', {}, 'Una pietra incisa'), h('p', {}, p.done ? 'La runa è di nuovo intera e brilla d\'oro.' : 'Una runa incisa a metà, come se il resto si fosse consumato.'), p.done ? null : h('p', { class: 'muted' }, 'Il dono della Memoria saprebbe leggerla. (Giulia: tasto F o pulsante della pietra)')] }));
    animated.push(t=>{
      if(!g.visible)return;
      const k=memory.strength();
      gold.color.copy(ore).multiplyScalar(1+k*(2.5+Math.sin(4*t)));
      pietre.forEach((stone,i)=>{
        const glow=k*(.55+.45*Math.sin(5*t-i*1.9));
        stone.face.material.color.setScalar((stone.done?2.2:1)+glow*2);
      });
    });
    const premioZ = premio('monte', 'scaglia', CX - 4.5, 1.1, -13.6, g, 0xffd060);
    animated.push((t, dt) => { if (!g.visible) return; slab.position.y += ((aperta ? -1.3 : 1.2) - slab.position.y) * Math.min(1, dt * 1.2); });
  }

  // ---------------------------------------------------------------- Risacca
  // Dal libro (cap. 11): il fiume scorre in tutte le direzioni: verso nord, verso sud, alcune correnti salgono verso
  // il cielo, altre scendono sottoterra. Le più forti tornano indietro, verso la sorgente, come l'onda che si ritira
  // dalla spiaggia (da qui il nome). L'acqua è trasparente e fredda.
  {
    const { CX, g } = base('risacca', {
      skyTop: 0x3873a7, skyHor: 0xd4eaf3, ground: 0x668278, under: 0x566976, clouds: 0xd7e9f4,
      hemiSky: 0xd5edf9, hemiGround: 0x485d69, hemiIntensity: 1.16,
      sun: 0xffeacb, sunIntensity: 1.74, sunOffset: [-37, 39, 28],
      fog: { c: 0xc3deed, near: 27, far: 145 }
    });
    const rv = canvasTex(256, 64, (ctx, width, height) => {
      const banks = ctx.createLinearGradient(0, 0, 0, height);
      banks.addColorStop(0, 'rgba(63,142,191,0)');
      banks.addColorStop(0.18, 'rgba(55,151,205,.57)');
      banks.addColorStop(0.54, 'rgba(119,205,224,.8)');
      banks.addColorStop(0.84, 'rgba(57,146,193,.54)');
      banks.addColorStop(1, 'rgba(63,142,191,0)');
      ctx.fillStyle = banks;
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < 40; i++) {
        const x = Math.random() * width, y = Math.random() * height;
        const length = 11 + i % 4 * 8;
        const edge = Math.sin(Math.PI * y / height);
        ctx.strokeStyle = `rgba(216,250,255,${(0.14 + i % 3 * 0.13) * edge})`;
        ctx.lineWidth = i % 4 === 0 ? 1.7 : 0.85;
        for (const start of [x, x - width]) {
          ctx.beginPath();
          ctx.moveTo(start, y);
          ctx.quadraticCurveTo(start + length * 0.45, y + 1.3, start + length, y - 0.5);
          ctx.stroke();
        }
      }
    });
    rv.wrapS = rv.wrapT = THREE.RepeatWrapping;
    const tide=response('risacca-flusso','marco',CX,-2,18,6,(x,z)=>Math.abs(z+2)<=7);
    const ripples=Array.from({length:3},()=>mesh(new THREE.RingGeometry(.925,1,48).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:0xd9ffff,transparent:true,depthWrite:false}),CX,.14,-2,g));
    const flows = [];
    function flow(geo, x, y, z, speed, rotY = 0, rotX = -Math.PI / 2, k = 1.4, op = 0.85, tint = 0xffffff) {
      const tex = rv.clone();
      tex.needsUpdate = true;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(geo.parameters.width / 4, 1);
      const material = new THREE.MeshBasicMaterial({
        map: tex, color: new THREE.Color(tint).multiplyScalar(k), transparent: true,
        opacity: op, side: THREE.DoubleSide, depthWrite: false
      });
      const current = mesh(geo, material, x, y, z, g);
      current.rotation.set(rotX, rotY, 0, 'YXZ');
      flows.push({ tex, speed });
      return current;
    }
    // il letto del fiume, con correnti in direzioni diverse: la più forte torna indietro, verso la sorgente
    flow(new THREE.PlaneGeometry(32, 5), CX, 0.05, -2, -0.5, 0, -Math.PI / 2, 1.15, 0.87, 0x8dd4e5);
    flow(new THREE.PlaneGeometry(30, 1.6), CX, 0.07, -3.2, 0.18, 0, -Math.PI / 2, 1.3, 0.72, 0xd5fcff);
    flow(new THREE.PlaneGeometry(6, 1.4), CX - 7, 0.08, -2, 0.25, Math.PI / 2, -Math.PI / 2, 1.22, 0.76, 0xbbe8ff);
    flow(new THREE.PlaneGeometry(6, 1.4), CX + 9, 0.08, -2, -0.25, Math.PI / 2, -Math.PI / 2, 1.22, 0.76, 0x9fe5dc);
    // la sorgente, a ovest, dove tornano le correnti più forti
    mesh(new THREE.CylinderGeometry(1.4, 1.8, 1.2, 12), lam(0x8a9aa0), CX - 14.2, 0.2, -2, g); solid({ x: CX - 14.2, z: -2, r: 1.6 });
    // correnti che salgono verso il cielo, e altre che scendono sottoterra
    const colonne = [[-9, -1.4], [-2, -3.0], [5, -1.2], [11, -2.6]].map(([dx, dz], i) => { const c = mesh(new THREE.CylinderGeometry(0.22, 0.4, 30, 10, 1, true), new THREE.MeshBasicMaterial({ map: (() => { const t = rv.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 6); flows.push({ tex: t, speed: 0, up: 0.6 + i * 0.1 }); return t; })(), color: new THREE.Color(i % 2 ? 0xc5efff : 0x97e7ed).multiplyScalar(1.38), transparent: true, opacity: 0.64, side: THREE.DoubleSide, depthWrite: false }), CX + dx, 15, dz, g); c.userData.noShadow = true; return c; });
    const gorghi = [[-4, -1.6], [8, -2.4]].map(([dx, dz]) => { const m = mesh(new THREE.RingGeometry(0.2, 1.1, 24, 1, 0, Math.PI * 1.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x337f9f).multiplyScalar(1.1), transparent: true, opacity: 0.62, side: THREE.DoubleSide }), CX + dx, 0.09, dz, g); m.rotation.x = -Math.PI / 2; return m; });
    const ford=CX+3;
    const riverSolids=[-1,1].map(side=>{
      const edge=CX+16*side, inner=ford+1.35*side;
      solid({x:(edge+inner)/2,z:-2,w:Math.abs(edge-inner),d:4.5});
      return solid({x:ford+side*1.15,z:-2,w:.4,d:4.5});
    });
    world.riverWaypoints=(from,to)=>{
      if([from,to].some(p=>Math.abs(p.x-CX)>16)|| (from.z+2)*(to.z+2)>=0)return [];
      const route=[];
      for(const p of [from,to])if(Math.abs(p.z+2)>2.55)
        route.push({x:ford,z:-2+Math.sign(p.z+2)*3.3});
      return route;
    };
    // cascate che cadono dal bordo dell'isola, una verso il basso e una verso l'alto
    const falls = [[-1, -12, 1], [1, 12, -1]].map(([s, y, dir]) => { const f = flow(new THREE.PlaneGeometry(4, 24), CX + s * 15.6, y, -2, 0, Math.PI / 2, 0, 1.3, 0.7); flows[flows.length - 1].up = 0.5 * dir; flows[flows.length - 1].tex.repeat.set(1, 5); return f; });
    // Le stesse ellissi definiscono la quota dei piedi e il bordo dei massi.
    const stones=[],basalt=lam(0x9caeb1);
    for(let i=0;i<7;i++){
      const top=[.09,.16,.21,.17,.23,.15,.1][i];
      const stone=mesh(new THREE.CylinderGeometry(1,1.18,.34,16),basalt,
        ford+.07*Math.sin(i*4),top-.17,.7-i*.9,g);
      stone.scale.set(1.09,1,.69);
      stones.push(stone);
    }
    world.riverGround=(x,z)=>{
      if(Math.abs(x-ford)>1.6||Math.abs(z+2)>3.45)return null;
      let height=0;
      for(const s of stones)if(((x-s.position.x)/s.scale.x)**2+((z-s.position.z)/s.scale.z)**2<=1)
        height=Math.max(height,s.position.y+.17);
      return height;
    };
    let guado = false;
    const calma = (local) => { if (guado) return false; guado = true; riverSolids.forEach(s => { s.off = true; }); if (local || near(CX, 0, 12)) hooks.toast('🌊 Le correnti si girano tutte da una parte.'); premioR.show(); return true; };
    mesh(new THREE.DodecahedronGeometry(0.7, 0), lam(0x5a7a8a), CX + 4.8, 0.4, 2.4, g); solid({ x: CX + 4.8, z: 2.4, r: 0.6 });
    powers.spot({ id: 'risacca-corrente', contains:(x,z)=>!closerToSpirit(x,z), x: CX + 3.6, z: 2.6, r: 3.4, who: ['marco'], shared: true, act: (gg, l) => calma(l), hint: () => serve('marco', 'Marco') });
    add({ id: 'risacca-riva', name: 'La riva della Risacca', pos: [CX + 4.2, 1, 3.4], radius: 2.4, markerY: 2.2, desc: 'Le correnti vanno in tutte le direzioni.',
      open: () => [h('h2', {}, 'La Risacca'), h('p', {}, guado ? 'Le pietre del guado sono fuori dall\'acqua: si può attraversare.' : 'L\'acqua è trasparente e fredda, e corre da tutte le parti: di lato, all\'indietro, verso il cielo. Le pietre del guado sono fuori dall\'acqua: si può attraversare.'), guado ? null : h('p', { class: 'muted' }, 'Il dono del Flusso saprebbe mettere d\'accordo le correnti. (Marco: tasto F o pulsante della pietra)')] });
    // Capitolo 11. La prova è personale, separata dall'enigma condiviso del guado.
    const fx=CX-.7, fz=-1.9, radius=3.55;
    function closerToSpirit(x,z){
      const d=Math.hypot(x-fx,z-fz);
      return d<=radius && d<Math.hypot(x-CX-3.6,z-2.6);
    }
    const sphere=mesh(new THREE.SphereGeometry(.21,20,14),new THREE.MeshPhongMaterial({
      color:0x78edff,emissive:0x2588bf,specular:0xffffff,shininess:62,transparent:true,opacity:.88
    }),fx,0,fz,g);
    const core=mesh(new THREE.SphereGeometry(.105,12,8),glow(0xddffff,{k:2}),0,0,0,sphere);
    sphere.visible=false;
    let stage='idle',age=0;
    const available=()=>g.visible && me()?.av==='marco';
    const closeEnough=()=>available() && near(fx,fz,radius+.05);
    function phase(next){stage=next;age=0;}
    function approach(){
      if(stage!=='idle'||!closeEnough()||ui.panelOpen)return false;
      phase('talk');
      hooks.greet?.();
      audio.power?.('marco');
      // Le risposte sono battute di Marco. Nessuna diramazione cambia il finale.
      const pages={
        question:['Il Fiume','Sono il Fiume. Sono il Tempo.',
          'Se potessi tornare indietro nel tempo, e salvare tuo padre… lo faresti?',
          [['Potrei davvero farlo?','power'],['Non so cosa fare.','father']]],
        power:['Il Fiume','Sì. È nel tuo potere. Ma la domanda non è se puoi.',
          'La domanda è se dovresti.',[['Perché non dovrei? Se potessi salvarlo…','cost']]],
        cost:['Il Fiume','Allora non saresti mai diventato un Guardiano.',
          'Luminos sarebbe caduto. E il tuo mondo sarebbe stato divorato dall’Oscurità.',
          [['Non so cosa fare.','father']]],
        father:['Papà','Marco, stai cercando di salvarmi?',null,
          [['Sì, voglio salvarti. Voglio che tu sia qui.','memory']]],
        memory:['Papà','Quando è arrivato il momento di scegliere tra la mia vita e il futuro del mondo… ho scelto il futuro.',
          null,[['Ma mi manchi!','goodbye']]],
        goodbye:['Papà','E tu manchi a me. Ogni giorno.',
          'Ma lasciarmi andare non significa dimenticarmi.',[['Ti lascio andare, papà.','choice']]],
        choice:['Il Fiume','Hai fatto la tua scelta.',null,
          [['Non tornerò indietro. Non cambierò il passato. Accetto ciò che è successo e vado avanti.','heart']]],
        heart:['Il Fiume','Anche se significa perdere tuo padre per sempre?',null,
          [['Non lo perderò mai per sempre. È qui. Sarà sempre qui.','gift']]]
      };
      function page(key){
        const [speaker,line,extra,replies]=pages[key];
        ui.openPanel([h('h2',{class:'voce-flusso'},speaker),h('p',{},'«'+line+'»'),extra?h('p',{},'«'+extra+'»'):null,
          ...replies.map(([label,next],i)=>h('button',{class:'btn',type:'button',autofocus:i===0,
            onclick:()=>{
              if(next!=='gift')return page(next);
              phase('offer');ui.closePanel();
              audio.power?.('marco');
              hooks.toast('«Prendilo, Guardiano. Te lo sei guadagnato.»');
            }},label))],{label:speaker,onClose:()=>{if(stage==='talk')phase('idle');}});
      }
      page('question');
      return true;
    }
    add({id:'risacca-fiume',name:'Il Fiume',pos:[fx,1.05,fz],radius,markerY:2.55,
      enabled:()=>stage==='idle'&&available(),use:approach});
    powers.spot({id:'risacca-incontro',contains:closerToSpirit,who:['marco'],x:fx,z:fz,r:radius,shared:false,
      act:(_,local)=>local&&approach()});
    const gift=add({id:'risacca-frammento',name:'Frammento del Flusso',pos:[fx,1,fz],
      radius,markerY:1.55,enabled:()=>stage==='offer'&&age>=.85&&closeEnough(),
      use(){
        if(!gift.enabled())return;
        phase('return');
        hooks.store.set('frammento-flusso','1');
        hooks.greet?.();audio.power?.('marco');
        hooks.toast('«Il tempo è il dono più prezioso e il più pericoloso. Non dimenticarlo mai.»');
      }});
    animated.push((t,dt)=>{
      const root=g.userData.riverRoot;
      if(!root || stage==='idle')return;
      age+=dt;
      if(!closeEnough() || (stage==='return'&&age>3)){
        phase('idle');sphere.visible=false;root.position.set(fx,0,fz);g.userData.riverSize=1;return;
      }
      const p=me(),angle=Math.atan2(p.x-fx,p.z-fz);
      const dx=Math.sin(angle),dz=Math.cos(angle);
      const back=stage==='return', u=Math.min(1,age/.85);
      const swing=stage==='talk'?Math.sin(age*1.1)*.52:0;
      const reach=stage==='talk'?u*.7:.7*(1-u);
      root.position.set(fx+dx*reach+dz*swing,0,fz+dz*reach-dx*swing);
      g.userData.riverSize=back?Math.max(1-u,Math.min(1,age-2)):1;
      sphere.visible=stage==='offer'||(back&&u<1);
      const k=back?u*u:0;
      sphere.position.set(THREE.MathUtils.lerp(fx+dx*1.38,p.x,k),
        (back?1:u)+.075*Math.sin(t*3),THREE.MathUtils.lerp(fz+dz*1.38,p.z,k));
      sphere.scale.setScalar(1-k);
      core.scale.setScalar(1+.14*Math.sin(t*4));
      gift.pos.copy(sphere.position);
    });
    const premioR = premio('risacca', 'goccia', CX + 6, 0.8, -9, g, 0x9fe0ff);
    animated.push((t, dt) => { if (!g.visible) return;
      const surge=tide.strength(),direction=stage==='talk'?-.24:stage==='offer'?.08:1-3.1*surge;
      ripples.forEach((m,i)=>{
        m.visible=surge>0;
        const u=(t*.68+i/3)%1;
        m.position.x=tide.source.x;
        m.position.z=THREE.MathUtils.clamp(tide.source.y,-3.18,-.82);
        m.scale.set(3.2*u,1,1.26*u);m.material.opacity=(1-u)*surge;
      });
      flows.forEach(f => { if (f.up != null) f.tex.offset.y = (f.tex.offset.y - dt * f.up * direction * (guado ? 0.4 : 1)) % 1; else f.tex.offset.x = (f.tex.offset.x + dt * f.speed * direction * (guado ? 0.3 : 1)) % 1; });
      gorghi.forEach((m, i) => { m.rotation.z += dt * direction * (i ? 1.6 : -1.9); });
      colonne.forEach((c, i) => { c.scale.x = c.scale.z = 1 + Math.sin(t * 2 + i) * 0.1 + surge*.85; });
      stones.forEach((s, k) => { s.scale.x += ((guado ? 1.5 : 1.09) - s.scale.x) * Math.min(1, dt * (1 + k * 0.3)); }); });
  }

  // ---------------------------------------------------------------- Solaria
  {
    const { CX, g } = base('solaria', {
      skyTop: 0x6276bd, skyHor: 0xfbe9d2, ground: 0xe6d4ae, under: 0xb9a892, clouds: 0xf2e5df,
      hemiSky: 0xe6eaff, hemiGround: 0x99805e, hemiIntensity: 1.12,
      sun: 0xffdfa8, sunIntensity: 1.83, sunOffset: [-32, 38, 29],
      fog: { c: 0xf1dfd3, near: 35, far: 160 }
    });
    const gold = lam(0xe8c070), salt = K.saltWhite;
    // torri dorate e cupole di sale tutt'intorno alla piazza
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.26, r = 12.5, x = CX + Math.cos(a) * r, z = Math.sin(a) * r; if (z > 10 && Math.abs(x - CX) < 4) continue;
      const hh = 6 + (i % 4) * 3; mesh(new THREE.CylinderGeometry(0.9, 1.2, hh, 8), i % 2 ? salt : gold, x, hh / 2, z, g); mesh(new THREE.ConeGeometry(1.3, 3, 8), gold, x, hh + 1.5, z, g);
      if (i % 3 === 0) { mesh(new THREE.SphereGeometry(2.2, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xfff2e4, roughness: 0.37, metalness: 0.10 }), x + Math.cos(a) * 2.5, 0, z + Math.sin(a) * 2.5, g); }
      solid({ x, z, r: 1.4 }); }
    // dal libro (cap. 11-12): guglie dorate, cupole di sale che riflettono la luce, ponti sospesi tra torri fluttuanti;
    // al centro una torre più alta di tutte, con in cima una luce dorata che gira; prati dorati e fiori che brillano di luce propria
    const domeSalt = new THREE.MeshStandardMaterial({ color: 0xfff2e4, roughness: 0.37, metalness: 0.10 });
    const fl = []; [[-9, -9, 12], [9, -9, 14], [-11, 2, 10], [11, 3, 13]].forEach(([dx, dz, y], i) => { const tg = new THREE.Group(); tg.position.set(CX + dx, y, dz); g.add(tg);
      mesh(new THREE.CylinderGeometry(1.1, 0.5, 6, 8), gold, 0, 0, 0, tg); mesh(new THREE.ConeGeometry(1.3, 3.4, 8), gold, 0, 4.7, 0, tg); mesh(new THREE.SphereGeometry(1.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), domeSalt, 0, 3, 0, tg);
      mesh(new THREE.ConeGeometry(0.9, 2.6, 8), salt, 0, -4.2, 0, tg).rotation.x = Math.PI; fl.push({ tg, y, s: i }); });
    const ponteM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdfaa).multiplyScalar(1.44), transparent: true, opacity: 0.61 });
    const ponti = [[0, 1], [0, 2], [1, 3]].map(([a, b]) => { const m = mesh(new THREE.BoxGeometry(0.5, 0.08, 1), ponteM, 0, 0, 0, g); return { m, a, b }; });
    const tower = new THREE.Group(); tower.position.set(CX, 0, -13.6); g.add(tower);
    mesh(new THREE.CylinderGeometry(1.6, 2.2, 30, 10), salt, 0, 15, 0, tower); mesh(new THREE.CylinderGeometry(2.0, 2.0, 1.6, 10), gold, 0, 30.6, 0, tower); mesh(new THREE.ConeGeometry(2.2, 4, 10), gold, 0, 33.4, 0, tower);
    const towerBeam = new THREE.Group(); towerBeam.position.y = 30.6; tower.add(towerBeam);
    const beamM = mesh(new THREE.ConeGeometry(3, 34, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd697, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), 17, 0, 0, towerBeam); beamM.rotation.z = Math.PI / 2;
    towerBeam.position.y=32.12;
    faro(beamM,towerBeam,halo(0xffdfa0,4,0,32.12,0,tower,.48),34);
    halo(0xffe0a0, 8, 0, 30.6, 0, tower, 0.68); solid({ x: CX, z: -13.6, r: 2.4 });
    // prati dorati e fiori che brillano
    const flor = [glow(0xffe680, { k: 2.2 }), glow(0xffb0d0, { k: 2 }), glow(0xbfe8ff, { k: 2 })];
    for (let i = 0; i < 90; i++) { const a = Math.random() * 6.28, r = 9.4 + Math.random() * 4.6, x = CX + Math.cos(a) * r, z = Math.sin(a) * r; mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 3), lam(0xc8a848), x, 0.17, z, g); mesh(new THREE.SphereGeometry(0.07, 6, 4), flor[i % 3], x, 0.37, z, g); }
    // il mercato di Solaria: banchi con le tende, ceste di sale, lanterne
    [[-6.5, -2.5], [6.5, -2.8], [-3.5, 4.5]].forEach(([dx, dz], i) => { const x = CX + dx, z = dz, tg = new THREE.Group(); tg.position.set(x, 0, z); tg.rotation.y = Math.atan2(-dx, -dz); g.add(tg);
      mesh(new THREE.BoxGeometry(2.2, 0.9, 0.9), lam(0xb08a52), 0, 0.45, 0, tg); for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 4), lam(0x8a6a3a), s * 1.05, 1.1, 0.4, tg);
      mesh(new THREE.BoxGeometry(2.4, 0.06, 1.3), lam([0xbe6554, 0x5c80aa, 0xc5a246][i]), 0, 2.2, 0.2, tg).rotation.x = 0.15;
      for (let k = 0; k < 3; k++) { mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.24, 10), lam(0xb08a52), -0.7 + k * 0.7, 1.02, 0, tg); mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10), glow(0xfff1c8, { k: 1.6 }), -0.7 + k * 0.7, 1.15, 0, tg); }
      mesh(new THREE.SphereGeometry(0.12, 8, 6), glow(0xffd88a, { k: 2.6 }), 1.0, 1.9, 0.5, tg); solid({ x, z, r: 1.3 }); });
    add({ id: 'solaria-mercato', name: 'Il mercato di Solaria', pos: [CX - 6.5, 1, -1.2], radius: 2.4, markerY: 2.8, desc: 'Banchi, ceste di sale, lanterne.',
      open: () => [h('h2', {}, 'Il mercato di Solaria'), h('p', {}, 'Banchi con le tende colorate, ceste di sale di luce, lanterne accese anche di giorno.'), h('p', { class: 'muted' }, 'È qui che l\'anziana del sale porta il sale buono a sua figlia.')] });
    animated.push((t, dt) => { if (!g.visible) return; towerBeam.rotation.y = t * 0.38;
      fl.forEach(f => { f.tg.position.y = f.y + Math.sin(t * 0.5 + f.s) * 0.6; });
      ponti.forEach(p => { const A = fl[p.a].tg.position, B = fl[p.b].tg.position; p.m.position.set((A.x + B.x) / 2, (A.y + B.y) / 2 + 0.2, (A.z + B.z) / 2); p.m.scale.z = A.distanceTo(B); p.m.lookAt(B.x, B.y + 0.2, B.z); }); });
    // la piazza: lastre chiare, e al centro la cupola chiusa
    const plaza = mesh(new THREE.CylinderGeometry(9, 9, 0.06, 32), lam(0xf6edd9), CX, 0.03, 0, g);
    const points = plaza.geometry.attributes.position, colors = new Float32Array(points.count * 3);
    const center = new THREE.Color(0xf8f0e2), edge = new THREE.Color(0xdac6a9), stone = new THREE.Color();
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i);
      stone.copy(center).lerp(edge, Math.hypot(x, z) / 9)
        .multiplyScalar(0.98 + 0.025 * Math.cos(x * 2.3 + z * 1.8)).toArray(colors, i * 3);
    }
    plaza.geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    plaza.material.vertexColors = true;
    plaza.material.color.setScalar(1);
    plaza.userData.ground = true;
    const dome = mesh(new THREE.SphereGeometry(2.4, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), salt, CX, 0, -6, g); solid({ x: CX, z: -6, r: 2.6 });
    const domeGlow = halo(0xffe8a0, 8, CX, 2.2, -6, g, 0), domeLit = glow(0xfff4d8, { k: 1.4 });
    // tre specchi di luce: Sophia li accende, e i raggi vanno alla cupola
    const specchi = [[-6, 1], [6, 1], [0, 6]].map(([dx, dz], i) => {
      const x = CX + dx, z = dz; mesh(new THREE.CylinderGeometry(0.3, 0.4, 1.2, 8), gold, x, 0.6, z, g); solid({ x, z, r: 0.6 });
      const disc = mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.8, roughness: 0.15, emissive: 0xfff0c0, emissiveIntensity: 0 }), x, 1.6, z, g); disc.lookAt(CX, 1.6, -6);
      const len = Math.hypot(CX - x, -6 - z), ray = mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 6, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0c0).multiplyScalar(3), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }), (x + CX) / 2, 1.6, (z - 6) / 2, g);
      ray.lookAt(CX, 1.6, -6); ray.rotateX(Math.PI / 2);
      return { x, z, disc, ray, on: false };
    });
    let accesa = false;
    const accendi = (s, local) => { if (s.on) return false; s.on = true; if (local || near(s.x, s.z, 10)) hooks.toast('🔆 Lo specchio raccoglie la luce e la manda verso la cupola.');
      if (specchi.every(q => q.on) && !accesa) { accesa = true; if (near(CX, 0, 14)) hooks.toast('🏛️ La cupola di sale si accende da dentro, come una lampada. Sulla piazza cade una piccola tessera dorata.'); premioSo.show(); } return true; };
    specchi.forEach((s, i) => powers.spot({ id: 'solaria-specchio-' + i, x: s.x, z: s.z, r: 2.8, who: ['sophia'], shared: true, act: (gg, l) => accendi(s, l), hint: () => serve('sophia', 'Sophia') }));
    specchi.forEach((s, i) => add({ id: 'solaria-sp-' + i, name: 'Uno specchio di luce', pos: [s.x, 1, s.z + 0.8], radius: 2.2, markerY: 2.4, desc: 'Guarda verso la cupola.',
      open: () => [h('h2', {}, 'Uno specchio di luce'), h('p', {}, s.on ? 'Lo specchio è acceso: il suo raggio arriva alla cupola.' : 'Un disco lucido su un pilastro dorato, rivolto verso la cupola al centro della piazza. È spento.'), s.on ? null : h('p', { class: 'muted' }, 'Il dono della Luce saprebbe accenderlo. (Sophia: tasto F o pulsante della pietra)')] }));
    const premioSo = premio('solaria', 'tessera', CX, 0.7, -2.6, g, 0xffe080);
    // colombe di sale sulle cupole
    const doves = []; for (let i = 0; i < 6; i++) { const d = new THREE.Group(); g.add(d); const dm = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }); mesh(new THREE.SphereGeometry(0.12, 8, 6), dm, 0, 0, 0, d).scale.set(1, 0.8, 1.8); for (const s of [-1, 1]) { const w = mesh(new THREE.PlaneGeometry(0.4, 0.14), dm, s * 0.22, 0.02, 0, d); w.rotation.x = -Math.PI / 2; w.userData.s = s; } doves.push({ d, s: i * 1.1 }); }
    add({ id: 'solaria-colombe', name: 'Le colombe di sale', pos: [CX + 4, 1, -3], radius: 2.6, markerY: 2.6, desc: 'Volano intorno alla cupola.', use: () => { diario.creatura('colombe'); hooks.toast('🕊 Le colombe girano intorno alla cupola e si posano tutte insieme sulla cima.'); } });
    animated.push((t) => { if (!g.visible) return;
      specchi.forEach(s => { s.ray.material.opacity = s.on ? 0.6 + Math.sin(t * 4) * 0.15 : 0; s.disc.material.emissiveIntensity = s.on ? 2.2 : 0; });
      domeGlow.material.opacity = accesa ? 0.8 + Math.sin(t * 2) * 0.1 : 0; dome.material = accesa ? domeLit : salt;
      doves.forEach(o => { const a = t * 0.6 + o.s; o.d.position.set(CX + Math.cos(a) * 4, 4 + Math.sin(t + o.s) * 0.5, -6 + Math.sin(a) * 4); o.d.rotation.y = -a; o.d.children.forEach(c => { if (c.userData.s) c.rotation.z = c.userData.s * Math.sin(t * 12 + o.s) * 0.5; }); }); });
    const brushedGold = new THREE.MeshStandardMaterial({
      color: 0xd8a656, metalness: 0.18, roughness: 0.48, flatShading: true
    });
    g.traverse(object => {
      if (object.material === gold) object.material = brushedGold;
    });
  }

  for(const [id,g] of Object.entries(groups)) paesaggio(id,g,LUOGHI_X[id],world,meetZeffira);

  // Un incontro facoltativo, disponibile anche prima di raccogliere le pietre.
  function meetZeffira(av){
    const place=av.g.position, forest=groups.selva;
    const colors={marco:0x68cfff,luca:0xbaed8c,giulia:0xffbc62,sophia:0xfff6b2};
    const gust=new THREE.InstancedMesh(new THREE.OctahedronGeometry(1),
      new THREE.MeshBasicMaterial({transparent:true,depthWrite:false}),36);
    gust.visible=false;gust.frustumCulled=false;forest.add(gust);
    const leaf=new THREE.Object3D();
    let elapsed=5,who;
    add({id:'selva-zeffira',name:'Zeffira',pos:[place.x,1.1,place.z],radius:2.8,markerY:1.75,
      use(){
        const p=me();
        if(!forest.visible || elapsed<1.6 || Math.hypot(p.x-place.x,p.z-place.z)>2.86)return;
        who=p.av;elapsed=0;
        av.play('wave');hooks.greet?.();
        audio.power(who);
        gust.material.color.setHex(colors[who]);
        gust.visible=true;
      }
    });
    animated.push((t,dt,ctx)=>{
      const p=ctx?.me;
      if(!forest.visible || !p){
        elapsed=5;gust.visible=false;av.windStrength=0;return;
      }
      const dx=p.x-place.x,dz=p.z-place.z,distance=Math.hypot(dx,dz);
      const yaw=distance<5?Math.atan2(-dx,-dz):-2.58;
      const turn=yaw-av.g.rotation.y;
      av.g.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-dt*5));
      av.lookOverride=distance<5?0:null;
      if(!gust.visible)return;
      elapsed+=dt;
      if(elapsed>=4.5 || distance>5.5){gust.visible=false;av.windStrength=0;return;}
      const k=Math.min(1,elapsed*3,4.5-elapsed);
      gust.material.opacity=.93*k;av.windStrength=k;
      for(let i=0;i<gust.count;i++){
        const u=(i/gust.count+elapsed*.39)%1, a=6.283*u, swirl=elapsed*3+i*2.4;
        let x=dx*u,z=dz*u,y=.9;
        if(who==='marco'){
          // Due correnti che si rincorrono fra le mani e il sentiero.
          x+=.24*Math.cos(swirl);z+=.24*Math.sin(swirl);
          y+=.5*Math.sin(a*2+elapsed*2);
        }else if(who==='luca'){
          x+=.75*Math.cos(swirl);z+=.75*Math.sin(swirl);y=.2+u*1.9;
        }else if(who==='giulia'){
          const r=.82+.17*Math.cos(a*4+elapsed);
          x=dx*.5+r*Math.cos(a);z=dz*.5+r*Math.sin(a);y=.12+.21*Math.sin(a*3+elapsed)**2;
        }else{
          x=dx*.5+.67*Math.cos(a);z=dz*.5+.67*Math.sin(a);y=1.84+.22*Math.sin(3*a+elapsed);
        }
        leaf.position.set(place.x+x,y,place.z+z);
        leaf.rotation.set(a,swirl,swirl*.44);
        leaf.scale.set(.025,.079,.014).multiplyScalar(k);
        leaf.updateMatrix();gust.setMatrixAt(i,leaf.matrix);
      }
      gust.instanceMatrix.needsUpdate=true;
    });
  }

  // i cancelli del belvedere: quando un cammino è aperto, il velo si dirada
  world.CAMMINI?.forEach(c => { if (world.apertura(c.id).aperto && c.veil) c.veil.material.opacity = 0.08; });

  return {
    groups,
    spawn: id => ({ x: LUOGHI_X[id], z: 10.5, yaw: 0 }),
    setRegion(region,quality) {
      for (const [id,g] of Object.entries(groups)) {
        g.visible=REG[region]===id;
        if(g.visible && g.userData.quality!==quality){
          g.userData.quality=quality;
          g.userData.setDetail(quality==='bassa');
        }
      }
    },
    groupOf: region => groups[REG[region]] || null,
    fogFor(zona) { return info[zona]?.fog || null; },
    arrivo(id) {
      const t = testo(id + '-1');
      hooks.toast(t || { selva: 'La Selva di Maestrale: qui il vento non smette mai.', monte: 'Il Monte Zavorra: roccia scura, venature dorate.', risacca: 'La Risacca: un fiume di luce attraversa l\'isola.', solaria: 'Solaria, la Città di Luce: torri dorate e cupole di sale.' }[id]);
    },
  };
}
