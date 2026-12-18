// Suoni discreti generati al volo (nessun file da scaricare). Disattivabili.
let ctx = null, master = null, hum = null;
let enabled = true, musicOn = true;
try { enabled = localStorage.getItem('lu_audio') !== 'off'; musicOn = localStorage.getItem('lu_musica') !== 'off'; } catch (e) {}

function ensure() {
  if (ctx) return true;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = enabled ? 0.5 : 0; master.connect(ctx.destination);
    // Rumore di fondo della stanza: brusio bassissimo filtrato.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    hum = ctx.createGain(); hum.gain.value = 0.05;
    src.connect(lp).connect(hum).connect(master); src.start();
    return true;
  } catch (e) { return false; }
}

function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0) {
  if (!enabled || !ensure()) return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}

// Ambiente: mare e fiume, uccelli nella foresta, silenzio nel tunnel e campanelli nella piazza.
let noiseBuffer = null, water = null, waterFilter = null, ambT = 0;
function ensureWater() {
  if (water || !ensure()) return;
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  noiseBuffer = buf;
  waterFilter = ctx.createBiquadFilter(); waterFilter.type = 'bandpass'; waterFilter.frequency.value = 1400; waterFilter.Q.value = 0.6;
  water = ctx.createGain(); water.gain.value = 0;
  src.connect(waterFilter).connect(water).connect(master); src.start();
}


// Musica generata al momento, piano e senza ritornelli: una per luogo.
// Marechiaro: re maggiore pentatonico, come una chitarra sul molo. Grotta: poche note lunghe, quasi silenzio.
// Luminos: modo lidio, campane di cristallo; di notte più rade.
const SCALES = {
  marechiaro: { root: 62, steps: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [-3, 0, 4]], wave: 'triangle', every: 0.55, density: 0.55, vol: 0.05, oct: 12 },
  grotta: { root: 57, steps: [0, 3, 7, 10], chords: [[0, 7, 12], [-2, 5, 10]], wave: 'sine', every: 1.6, density: 0.35, vol: 0.035, oct: 12 },
  luminos: { root: 65, steps: [0, 2, 4, 6, 7, 9, 11], chords: [[0, 4, 7, 11], [2, 6, 9, 14], [-5, 2, 7, 11], [7, 11, 14, 18]], wave: 'sine', every: 0.42, density: 0.5, vol: 0.045, oct: 24 },
};
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
let mus = null, musRegion = null, nextNote = 0, nextChord = 0, chordI = 0, musGain = null, lastStep = 0;
function pad(freqs, t, dur, vol) {
  for (const f of freqs) for (const det of [-4, 4]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; o.detune.value = det;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(musGain); o.start(t); o.stop(t + dur + 0.05);
  }
}
function bell(f, t, wave, vol, dur = 1.6) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = wave; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musGain); o.start(t); o.stop(t + dur + 0.05);
}
function musicTick(region, night) {
  if (!ctx || !enabled) return;
  if (!musGain) { musGain = ctx.createGain(); musGain.gain.value = 0; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; musGain.connect(lp).connect(master); }
  const now = ctx.currentTime, S = SCALES[region];
  musGain.gain.setTargetAtTime(musicOn && S ? 1 : 0, now, region !== musRegion ? 1.2 : 0.4);
  if (region !== musRegion) { musRegion = region; nextNote = now + 1.5; nextChord = now + 0.5; chordI = 0; }
  if (!S || !musicOn) return;
  const quiet = region === 'luminos' && night > 0.5 ? 0.55 : 1;
  while (nextChord < now + 1) { const c = S.chords[chordI++ % S.chords.length]; pad(c.map(n => mtof(S.root - 12 + n)), nextChord, 9, 0.012 * quiet); nextChord += 8; }
  while (nextNote < now + 1) {
    if (Math.random() < S.density * quiet) { lastStep = Math.max(0, Math.min(S.steps.length * 2 - 1, lastStep + Math.floor(Math.random() * 5) - 2));
      const n = S.root + S.steps[lastStep % S.steps.length] + Math.floor(lastStep / S.steps.length) * 12;
      bell(mtof(n), nextNote, S.wave, S.vol * quiet, region === 'grotta' ? 3.5 : 1.8); if (region === 'luminos' && Math.random() < 0.3) bell(mtof(n + S.oct), nextNote + 0.02, 'sine', S.vol * 0.35 * quiet, 2.4); }
    nextNote += S.every * (Math.random() < 0.2 ? 2 : 1);
  }
}

// Marechiaro e Luminos riutilizzano il rumore del mare a velocità diverse.
// I nodi continui esistono solo durante la visita.
let realm = null;
function startRealm(now,coast) {
  const bus = ctx.createGain();
  bus.gain.value = 0;
  bus.connect(master);
  bus.gain.setTargetAtTime(1, now, .36);
  function stereo() {
    const node = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    node.connect(bus);
    return node;
  }
  const sources = [];
  function layer(out, rate, type, hz, q) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), level = ctx.createGain();
    src.buffer = noiseBuffer;
    src.playbackRate.value = rate;
    src.loop = true;
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    level.gain.value = 0;
    src.connect(filter).connect(level).connect(out);
    src.start(now, Math.random()*1.8);
    sources.push(src);
    return { level: level.gain, hz: filter.frequency };
  }
  const breeze = stereo(), spray = stereo();
  const extras=coast ? {wood:stereo(),fire:stereo(),tower:stereo(),
    dock:now+2.7,cups:now+1.6,bell:now+5.8} : {};
  return { ...extras, coast, bus, sources, breeze, spray, birds: stereo(), glass: stereo(),
    air: layer(breeze,.713,'lowpass',390,.82),
    rush: layer(spray,.887,'bandpass',540,.6),
    foam: layer(spray,.979,'bandpass',2700,.78),
    call: now+1.15, ring: now+2.55, phrase: 0 };
}
function leaveRealm() {
  if (!realm) return;
  const now = ctx.currentTime;
  realm.bus.gain.setTargetAtTime(0,now,.14);
  for (const src of realm.sources) src.stop(now+1);
  realm = null;
}

// L'inviluppo e le variazioni di intonazione seguono l'orologio audio.
function voice(out,t,dur,hz,vol,attack,curve) {
  const osc=ctx.createOscillator(), amp=ctx.createGain();
  osc.frequency.value=hz;
  if(curve) osc.frequency.setValueCurveAtTime(curve,t,dur);
  amp.gain.setValueAtTime(0,t);
  amp.gain.linearRampToValueAtTime(vol,t+attack);
  amp.gain.exponentialRampToValueAtTime(.00001,t+dur);
  osc.connect(amp).connect(out);
  osc.start(t);
  osc.stop(t+dur+.01);
}
function birdsong(out,now,volume) {
  const f=1680+Math.random()*580;
  const answer=Math.random()<.5;
  const notes=answer ? [[0,.23,1,.82,1.22],[.2,.19,1.11,1.27,.91]] :
    [[0,.19,.82,1.16,1.03],[.18,.16,1,1.3,1.12],[.36,.29,1.15,1.33,.79]];
  for(const [delay,dur,a,b,c] of notes){
    const curve=new Float32Array(32);
    for(let i=0;i<curve.length;i++){
      const u=i/31;
      curve[i]=f*(a*(1-u)**2+2*b*u*(1-u)+c*u*u+.018*Math.sin(29*u));
    }
    voice(out,now+delay,dur,f,volume*(.8+Math.random()*.2),dur*.27,curve);
  }
}
// Il richiamo ha una salita breve, una nota sostenuta e una coda discendente.
function gullCry(out,t,level) {
  const pitch=680+Math.random()*165;
  const count=Math.random()<.54?2:1;
  for(let n=0;n<count;n++){
    const length=n ? .38 : .63, start=t+n*.71;
    for(const [harmonic,gain] of [[1,.66],[2,1],[3,.31],[4,.11]]){
      const shape=new Float32Array(64);
      for(let i=0;i<shape.length;i++){
        const u=i/63;
        const bend=.8+.36*Math.min(1,u*7)-.56*u*u+.018*Math.sin(36*u)+.022*(Math.random()-.5);
        shape[i]=pitch*(1-.12*n)*harmonic*bend;
      }
      voice(out,start,length,pitch,level*gain*(1-.32*n),length*.33,shape);
    }
  }
}

function crackle(out,t,volume,hz,duration) {
  const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),amp=ctx.createGain();
  src.buffer=noiseBuffer;
  filter.type='bandpass'; filter.frequency.value=hz; filter.Q.value=1.3;
  amp.gain.setValueAtTime(0,t);
  amp.gain.linearRampToValueAtTime(volume,t+.003);
  amp.gain.exponentialRampToValueAtTime(.00001,t+duration);
  src.connect(filter).connect(amp).connect(out);
  src.start(t,Math.random());src.stop(t+duration);
}

function harborSound(r,s,t,now) {
  // La risacca e la schiuma arrivano sfasate, con onde di ampiezza diversa.
  const phase=1.12*t+.51*Math.sin(t*.38);
  const swell=(.5+.5*Math.sin(phase))**2;
  const wash=(.5+.5*Math.sin(phase-.85))**3;
  const tide=s.sea*(.86+.14*Math.sin(.53*t));
  r.breeze.pan?.setTargetAtTime(s.seaPan*.45,now,.55);
  r.spray.pan?.setTargetAtTime(s.seaPan+.13*Math.sin(.7*t),now,.46);
  r.air.hz.setTargetAtTime(240+260*swell,now,.48);
  r.air.level.setTargetAtTime(.013+tide*(.043+.083*swell),now,.38);
  r.rush.hz.setTargetAtTime(350+550*swell,now,.27);
  r.rush.level.setTargetAtTime(tide*(.022+.059*swell),now,.39);
  r.foam.hz.setTargetAtTime(1200+2050*wash,now,.32);
  r.foam.level.setTargetAtTime(tide*(.007+.030*wash),now,.41);
  if(now>=r.call && s.gull>.15 && wash<.42){
    r.birds.pan?.setTargetAtTime(s.gullPan,now,.045);
    gullCry(r.birds,now+.08,.024*s.gull);
    r.call=now+4.4+Math.random()*5.5;
  }
  if(now>=r.dock && s.boat>.12){
    r.wood.pan?.setTargetAtTime(s.boatPan,now,.04);
    const f=235+Math.random()*60;
    voice(r.wood,now+.06,.57,f,.021*s.boat,.118,new Float32Array([f,f*.91,f*1.04,f*1.21,f*1.17,f*1.27,f*.96]));
    crackle(r.wood,now+.48,.05*s.boat,325,.19);
    r.dock=now+4+Math.random()*6;
  }
  if(now>=r.cups && s.cafe>.12){
    r.glass.pan?.setTargetAtTime(s.cafePan,now,.04);
    for(const delay of [.04,.18+Math.random()*.15]){
      const f=1250+Math.random()*410;
      crackle(r.glass,now+delay,.029*s.cafe,1900,.05);
      voice(r.glass,now+delay,.31,f,.014*s.cafe,.004);
      voice(r.glass,now+delay,.18,f*1.59,.004*s.cafe,.003);
    }
    r.cups=now+4.6+Math.random()*5;
  }
  if(s.oven>.1 && Math.random()<.51){
    r.fire.pan?.setTargetAtTime(s.ovenPan,now,.03);
    crackle(r.fire,now+Math.random()*.245,s.oven*(.016+Math.random()*.046),700+Math.random()*2400,.065+Math.random()*.15);
  }
  if(now>=r.bell && s.church>.59){
    r.tower.pan?.setTargetAtTime(s.churchPan,now,.045);
    // Campana in re, accordata alla musica del borgo.
    for(const [ratio,gain,decay] of [[.5,.42,4.6],[1,1,5.4],[1.19,.23,3.8],[1.5,.31,3],[2.01,.36,2.1],[2.74,.19,1.3]])
      voice(r.tower,now+.08,decay,587.33*ratio,.028*gain*s.church,.011);
    r.bell=now+36+Math.random()*32;
  }
}

function landscapeSound(s,coast,t,now) {
  if(realm && realm.coast!==coast)leaveRealm();
  if(!s){ leaveRealm(); return; }
  const r=realm ??= startRealm(now,coast);
  if(coast)return harborSound(r,s,t,now);
  const gust=.5+.3*Math.sin(.57*t)+.2*Math.sin(1.13*t+.8);
  const outside=s.indoor ? .09 : 1;
  const wind=outside*(s.exposed ? 1.28 : .84);
  const waterLevel=outside*s.falls;
  r.air.hz.setTargetAtTime(280+410*gust,now,.65);
  r.air.level.setTargetAtTime((.052+.059*gust)*wind,now,.52);
  r.breeze.pan?.setTargetAtTime(.36*Math.sin(t*.32),now,.7);
  r.spray.pan?.setTargetAtTime(s.fallsPan,now,.29);
  r.rush.level.setTargetAtTime(.123*waterLevel,now,.42);
  r.foam.level.setTargetAtTime(.044*waterLevel**1.5*(1+.11*Math.sin(2.2*t)),now,.32);
  r.foam.hz.setTargetAtTime(1300+2350*waterLevel,now,.45);
  if(s.indoor)return;
  if(now>=r.call && s.birds>.07 && s.night<.78){
    r.birds.pan?.setTargetAtTime(s.birdsPan,now,.032);
    birdsong(r.birds,now+.05,.018*s.birds*(1-s.night));
    r.call=now+3.4+Math.random()*5+6*s.night;
  }
  if(now>=r.ring && s.crystals>.12){
    r.glass.pan?.setTargetAtTime(s.crystalsPan,now,.04);
    // Fa lidio, come la musica del regno. Armonici leggermente inarmonici.
    const f=mtof([77,84,81,88,83,84][r.phrase++%6]);
    const v=.033*s.crystals*(.77+.34*s.night);
    voice(r.glass,now+.04,4.35,f,v,.023);
    voice(r.glass,now+.04,2.05,f*2.013,v*.34,.009);
    voice(r.glass,now+.05,.7,f*3.47,v*.13,.006);
    voice(r.glass,now+.32,3.05,f*1.5,v*.28,.032);
    r.ring=now+4.4+Math.random()*3.8;
  }
}

// Riflessi brevi sulla roccia, più distanti nella sala del lago.
let cave = null;
function caveSound(s,now) {
  if (!s) {
    if (cave) cave.bus.gain.setTargetAtTime(0,now,.08);
    cave=null;
    return;
  }
  if (!cave) {
    const bus=ctx.createGain();
    bus.connect(master);
    cave={bus,breath:now+2,ring:now+.6,side:1,index:0};
  }
  const r=cave;
  r.space=s.space;
  r.bus.gain.setTargetAtTime(s.depth,now,.25);
  if (s.depth<.25) return;
  if (now>=r.breath) {
    // Due soffi filtrati con formanti mobili, senza parole.
    const pan=ctx.createStereoPanner();
    pan.pan.setValueAtTime(.72*r.side,now);
    pan.pan.linearRampToValueAtTime(-.36*r.side,now+2.2);
    pan.connect(r.bus);
    for (const [offset,dur,hz,end,level] of [[0,1.3,3300,1450,.047],[.16,1,920,610,.066],[.83,1.45,1750,3850,.036]]) {
      const t=now+offset, src=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),amp=ctx.createGain();
      src.buffer=noiseBuffer;
      bp.type='bandpass'; bp.Q.value=4;
      bp.frequency.setValueAtTime(hz,t);
      bp.frequency.exponentialRampToValueAtTime(end,t+dur);
      amp.gain.setValueCurveAtTime([0,.27,1,.62,.44,.17,0].map(v=>v*level*(1-.5*s.space)),t,dur);
      src.connect(bp).connect(amp).connect(pan);
      src.start(t,.4*Math.random()); src.stop(t+dur);
    }
    r.side*=-1;
    r.breath=now+7+Math.random()*6;
  }
  if (!s.stones || now<r.ring) return;
  const stones=Object.values(s.stones);
  if (!stones.length) return;
  const i=r.index++%stones.length, pos=stones[i].st.position;
  const dx=pos.x-s.x,dz=pos.z-s.z,d=Math.hypot(dx,dz);
  const pan=ctx.createStereoPanner();
  pan.pan.value=.85*(dx*Math.cos(s.yaw)-dz*Math.sin(s.yaw))/Math.max(1,d);
  pan.connect(r.bus);
  const f=[660,880,1046.5,784][i%4], v=.021/(1+d*.17);
  voice(pan,now,4.6,f,v,.035);
  voice(pan,now+.03,3.8,f+1.6,v*.46,.1);
  voice(pan,now,1.55,f*2.52,v*.21,.008);
  voice(pan,now+.31,3,f*.5,v*.32,.08);
  r.ring=now+3+Math.random()*2+Math.min(3,d*.2);
}
function caveStep(r) {
  const now=ctx.currentTime, delay=.074+.125*r.space;
  const hz=135+Math.random()*28;
  for (const [lag,level,side] of [[0,1,0],[1,.39,-.55],[1.84,.18,.64]]) {
    const out=ctx.createStereoPanner(), t=now+lag*delay;
    out.pan.value=side;
    out.connect(r.bus);
    crackle(out,t,.064*level,1750/(1+lag),.105+.065*lag);
    voice(out,t,.16+.1*lag,hz,.026*level,.006);
  }
}

// Il passaggio a un altro cammino smorza anche le code già programmate.
let trail=null;
function trailSound(area,now){
  if(trail && trail.area!==area){
    trail.out.gain.setTargetAtTime(0,now,.14);
    trail=null;
  }
  if(!['selva','monte','risacca','solaria'].includes(area))return;
  if(!trail){
    const out=ctx.createGain();out.connect(master);
    trail={area,out,next:now+.55};
  }
  if(now<trail.next)return;
  const pan=ctx.createStereoPanner();
  pan.pan.value=Math.random()*1.4-.7;pan.connect(trail.out);
  trail.next=now+4+Math.random()*5;
  if(area==='selva'){
    birdsong(pan,now,.009);
    for(let i=0;i<5;i++)crackle(pan,now+.65+i*.18,.023,3100-i*270,.6);
  }else if(area==='monte'){
    const f=72+Math.random()*13;
    voice(pan,now,4.7,f,.017,.54);
    for(let i=0;i<3;i++){
      crackle(pan,now+.43+i*.24,.056/(i+1),530,.42);
      voice(pan,now+.42+i*.24,1.3,2*f,.01/(i+1),.012);
    }
  }else if(area==='risacca'){
    for(let i=0;i<8;i++){
      const hz=520+Math.random()*650;
      voice(pan,now+i*.09,.24,hz,.006,.02,new Float32Array([hz,hz*1.35,hz*1.6]));
    }
    trail.next=now+2+Math.random()*3;
  }else{
    const f=Math.random()<.5?698.46:1046.5;
    voice(pan,now,4,f,.011,.035);
    voice(pan,now+.08,2,f*2.013,.003,.012);
    for(const delay of [.66,1.01])voice(pan,now+delay,.48,415,.009,.1,new Float32Array([390,448,363]));
  }
}

export const audio = {
  // chiamato ~4 volte al secondo: suoni d'ambiente secondo il luogo (molto discreti)
  // state: { area, acqua, mare (0..1, quanto si sente il mare), t }
  ambient(dt, state) {
    if (!enabled || !ctx) return;
    ensureWater();
    const a = state.area, now = ctx.currentTime;
    caveSound(state.cave,now);
    trailSound(a,now);
    landscapeSound(state.harbor || state.luminos,!!state.harbor,state.t,now);
    // mare e fiume: rumore filtrato che "respira" come le onde
    // il mare respira; nella Selva il vento sussurra senza sosta; alla Risacca l'acqua corre
    const mare = state.mare ?? (a === 'molo' ? 1 : 0);
    const battigia = (0.035 + 0.03 * Math.max(0, Math.sin(state.t * 0.9))) * mare;
    const ambiente = a === 'selva' ? 0.045 + 0.035 * Math.max(0, Math.sin(state.t * 0.6) * Math.sin(state.t * 1.7)) : a === 'risacca' ? .016+.052*(state.acqua ?? 0) : a === 'ponte' ? 0.04 : 0;
    waterFilter.frequency.setTargetAtTime(a === 'tunnel' ? 300 + 1100 * mare : 1400, now, 0.4);
    const fiume = a === 'fiume' ? 0.07 * state.acqua : 0;
    water.gain.setTargetAtTime(Math.max(battigia, ambiente, fiume), now, 0.5);
    hum.gain.setTargetAtTime(a === 'tunnel' ? 0.009 * mare : a === 'caverne' ? .019 : a === 'monte' ? 0.08 : a === 'foresta' || a === 'selva' ? 0.06 : 0.025, now, 0.6);
    ambT -= dt;
    if (ambT > 0) return;
    if (a === 'foresta') { ambT = 1.2 + Math.random() * 3; const f = 2400 + Math.random() * 1400; tone(f, 0.09, 'sine', 0.016, 1.3); setTimeout(() => tone(f * 1.25, 0.08, 'sine', 0.013, 0.9), 130); }
    // nella grotta: «non si sentiva cadere nemmeno una goccia»
    else if (a === 'caverne') { ambT = 1; }
    else if (a === 'molo') { ambT = 4 + Math.random() * 6; tone(1900, 0.18, 'triangle', 0.012, 0.7); setTimeout(() => tone(1700, 0.22, 'triangle', 0.01, 0.6), 260); }
    else if (a === 'piazza') { ambT = 3 + Math.random() * 4; const n = [523, 659, 784, 1047][Math.floor(Math.random() * 4)]; tone(n, 1.4, 'sine', 0.012); }
    else ambT = 1;
  },
  music(region, night = 0) { musicTick(region, night); },
  get musicOn() { return musicOn; },
  toggleMusic() { musicOn = !musicOn; try { localStorage.setItem('lu_musica', musicOn ? 'on' : 'off'); } catch (e) {} return musicOn; },
  tone(f) { tone(f, 0.5, 'sine', 0.06); },
  // il suono di ogni pietra
  power(g) { const n = { marco: [294, 440, 587], sophia: [784, 1047, 1319], giulia: [196, 262, 330], luca: [392, 494, 659] }[g] || [440]; n.forEach((f, i) => setTimeout(() => tone(f, 0.5, g === 'giulia' ? 'triangle' : 'sine', 0.05, g === 'marco' ? 1.12 : 1), i * 90)); },
  light() { [392, 523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.6, 'sine', 0.05), i * 110)); },
  sparkle() { [1047, 1319, 1568, 2093].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'sine', 0.05), i * 70)); },
  context() { return ensure() ? ctx : null; },
  output() { return master; },
  unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
  get enabled() { return enabled; },
  toggle() {
    enabled = !enabled;
    if (!enabled) { leaveRealm(); caveSound(null,ctx?.currentTime); trailSound(null,ctx?.currentTime); }
    try { localStorage.setItem('lu_audio', enabled ? 'on' : 'off'); } catch (e) {}
    if (ensure()) master.gain.setTargetAtTime(enabled ? 0.5 : 0, ctx.currentTime, 0.05);
    return enabled;
  },
  step() { if (cave) caveStep(cave); tone(90 + Math.random() * 20, 0.06, 'triangle', 0.05); },
  open() { tone(520, 0.12, 'sine', 0.08, 1.5); },
  close() { tone(600, 0.1, 'sine', 0.06, 0.6); },
  join() { tone(660, 0.15, 'sine', 0.07); setTimeout(() => tone(880, 0.2, 'sine', 0.07), 120); },
  leave() { tone(660, 0.15, 'sine', 0.05); setTimeout(() => tone(440, 0.2, 'sine', 0.05), 120); },
  pop() { tone(700, 0.08, 'square', 0.04, 1.8); },
  coin() { tone(988, 0.08, 'square', 0.05); setTimeout(() => tone(1319, 0.25, 'square', 0.05), 80); },
  clunk() { tone(110, 0.25, 'sawtooth', 0.06, 0.5); },
};
