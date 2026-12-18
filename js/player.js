// Movimento del visitatore: WASD/frecce + mouse su desktop, joystick + trascinamento su touch,
// e "tocca per andare" (clic o tocco su un punto o su un oggetto). Le collisioni arrivano dal mondo
// come aree percorribili + ostacoli: per aggiungere una zona basta aggiungere le sue aree.

// Collisioni: un punto è libero se cade in almeno un'area (ristretta del raggio) e in nessun ostacolo.
export function createCollider(R = 0.3) {
  const areas = [], solids = [];
  function contains(a,x,z,m) {
    if(a.off || !(x>=a.x0+m && x<=a.x1-m && z>=a.z0+m && z<=a.z1-m)) return false;
    if(a.radius==null) return true;
    const dx=x-(a.x0+a.x1)/2, dz=z-(a.z0+a.z1)/2;
    return dx*dx+dz*dz <= (a.radius-m)**2;
  }
  function blocked(x, z) {
    let inside = false;
    for (const a of areas) if (contains(a,x,z,R)) { inside = true; break; }
    if (!inside) return true;
    for (const s of solids) {
      if (s.off) continue; // ostacoli rimossi (radici ritirate, guado emerso…)
      if (s.r != null) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz < (s.r + R) * (s.r + R)) return true; }
      else if (x > s.x - s.w / 2 - R && x < s.x + s.w / 2 + R && z > s.z - s.d / 2 - R && z < s.z + s.d / 2 + R) return true;
    }
    return false;
  }
  // per la camera in terza persona: dentro un'area (senza considerare gli ostacoli bassi)
  function open(x, z, m = 0.12) { return areas.some(a => contains(a,x,z,m)); }
  return { areas, solids, blocked, open, R };
}

// Accorcia la visuale al primo ostacolo, anche se oltre torna spazio libero.
export function cameraClearance(from, to, clear) {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const samples = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.095));
  for (let i = 1; i <= samples; i++) {
    const t = i / samples;
    if (!clear(from.x + dx * t, from.y + dy * t, from.z + dz * t)) return (i - 1) / samples;
  }
  return 1;
}

// La sagoma proiettata comprende l'oggetto e il suo indicatore.
export function distanceToTap(x, y, top, bottom) {
  const dx = bottom.x - top.x, dy = bottom.y - top.y;
  const t = Math.max(0, Math.min(1, ((x - top.x) * dx + (y - top.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - top.x - dx * t, y - top.y - dy * t);
}

// Cerca un punto raggiungibile attorno all'oggetto, senza attraversare una parete.
export function interactionApproach(collider, from, to, radius) {
  const approach = Math.atan2(from.z - to.z, from.x - to.x);
  for (const angularOffset of [0, 0.35, -0.35, 0.75, -0.75, 1.3, -1.3]) {
    const angle = approach + angularOffset;
    for (const scale of [0.83, 0.95, 0.61]) {
      const x = to.x + Math.cos(angle) * radius * scale, z = to.z + Math.sin(angle) * radius * scale;
      if (collider.blocked(x, z)) continue;
      const dx = x - from.x, dz = z - from.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.22));
      let clear = true;
      for (let i = 1; i < n; i++) {
        if (collider.blocked(from.x + dx * i / n, from.z + dz * i / n)) { clear = false; break; }
      }
      if (clear) return { x, z };
    }
  }
  return null;
}

export function createPlayer(canvas, collider, opts) {
  const isTouch = opts.isTouch;
  const pos = { x: opts.spawn.x, z: opts.spawn.z };
  let yaw = opts.spawn.yaw, heading = yaw, pitch = -0.05, enabled = false, stepAcc = 0, bob = 0;
  let auto = null;   // camminata automatica { x, z, then }
  let seated = null; // panchina su cui sei seduto
  // salto e piattaforme: groundAt(x, z) dà l'altezza del terreno (null = vuoto, si cade)
  let y = 0, vy = 0, grounded = true;
  const groundAt = (x, z) => opts.groundAt ? opts.groundAt(x, z) : 0;

  const keys = {};
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'); };
  addEventListener('keydown', e => { if (typing()) return; keys[e.code] = true; if (e.code === 'Space' && enabled) { e.preventDefault(); if (!e.repeat) jump(); } });
  function jump() { if (!grounded || seated) return false; vy = 5.4; grounded = false; opts.onJump?.(); return true; }
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  // trascinare = guardarsi intorno; un tocco breve senza trascinare = "vai lì"
  let lookId = null, lx = 0, ly = 0, downX = 0, downY = 0, downT = 0, dragged = false;
  canvas.addEventListener('pointerdown', e => {
    if (!enabled || lookId !== null) return;
    lookId = e.pointerId; lx = downX = e.clientX; ly = downY = e.clientY; downT = performance.now(); dragged = false;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    if (!dragged && Math.hypot(e.clientX - downX, e.clientY - downY) > 8) { dragged = true; lx = e.clientX; ly = e.clientY; }
    if (!dragged) return;
    const k = isTouch ? 0.007 : 0.005;
    yaw -= (e.clientX - lx) * k; pitch -= (e.clientY - ly) * k * 0.8;
    pitch = Math.max(opts.pitchMin ?? -1.1, Math.min(opts.pitchMax ?? 1.1, pitch)); lx = e.clientX; ly = e.clientY;
  });
  const endLook = e => {
    if (e.pointerId !== lookId) return;
    lookId = null;
    if (!dragged && e.type === 'pointerup' && performance.now() - downT < 450) opts.onTap?.(e.clientX, e.clientY);
  };
  canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);
  canvas.addEventListener('lostpointercapture', endLook);

  // joystick virtuale
  const joy = opts.joy, knob = opts.knob;
  let jv = { x: 0, y: 0 }, joyId = null;
  if (isTouch) joy.hidden = false;
  function joyMove(e) {
    const r = joy.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, max = r.width * 0.38;
    let dx = e.clientX - cx, dy = e.clientY - cy; const m = Math.hypot(dx, dy);
    if (m > max) { dx *= max / m; dy *= max / m; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`; jv = { x: dx / max, y: dy / max };
  }
  joy.addEventListener('pointerdown', e => { if (!enabled || joyId != null) return; e.preventDefault(); joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
  joy.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
  const endJoy = e => { if (e && e.pointerId !== joyId) return; joyId = null; jv = { x: 0, y: 0 }; knob.style.transform = ''; };
  joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
  joy.addEventListener('lostpointercapture', endJoy);
  addEventListener('blur', () => { endJoy(); lookId = null; });

  // un gradino più alto di 45 cm si supera solo saltando
  const tooHigh = (x, z) => { const g = groundAt(x, z); return g != null && g > y + 0.45; };
  function tryMove(sx, sz) {
    const x = pos.x, z = pos.z;
    const steps = Math.max(1, Math.ceil(Math.hypot(sx, sz) / (collider.R * 0.5)));
    const dx = sx / steps, dz = sz / steps;
    const canMove = (x, z) => !collider.blocked(x, z) && !tooHigh(x, z);
    for (let i = 0; i < steps; i++) {
      if (canMove(pos.x + dx, pos.z + dz)) { pos.x += dx; pos.z += dz; continue; }
      // When blocked diagonally, follow the wall in the dominant input direction.
      if (Math.abs(dx) >= Math.abs(dz)) {
        if (dx && canMove(pos.x + dx, pos.z)) pos.x += dx;
        else if (dz && canMove(pos.x, pos.z + dz)) pos.z += dz;
      } else {
        if (dz && canMove(pos.x, pos.z + dz)) pos.z += dz;
        else if (dx && canMove(pos.x + dx, pos.z)) pos.x += dx;
      }
    }
    return Math.hypot(pos.x - x, pos.z - z);
  }

  return {
    pos, bob: 0,
    get y() { return y; }, get grounded() { return grounded; },
    jump,
    get yaw() { return yaw; }, get heading() { return heading; }, get pitch() { return pitch; },
    get seated() { return seated; },
    set enabled(v) { if (enabled === v) return; enabled = v; if (!v) { for (const k in keys) keys[k] = false; endJoy(); lookId = null; } },
    get enabled() { return enabled; },
    get autoWalking() { return !!auto; },
    teleport(x, z, ry) { pos.x = x; pos.z = z; if (ry != null) heading = yaw = ry; auto = null; seated = null; y = Math.max(0, groundAt(x, z) ?? 0); vy = 0; grounded = true; },
    standUp() { if (seated) { pos.x = seated.sx; pos.z = seated.sz; seated = null; } },
    look(y, p) { yaw = y; pitch = p; },
    lookAt(x, z) { yaw = Math.atan2(-(x - pos.x), -(z - pos.z)); pitch = -0.05; },
    walkTo(x, z, then) { if (seated) { pos.x = seated.sx; pos.z = seated.sz; seated = null; } auto = { x, z, then, stuck: 0 }; },
    stop() { auto = null; },
    sit(s) { seated = s; auto = null; pos.x = s.x; pos.z = s.z; yaw = s.yaw; },
    update(dt) {
      let mx = 0, mz = 0, turn = 0;
      if (enabled) {
        if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1;
        if (keys.KeyA) mx -= 1; if (keys.KeyD) mx += 1;
        if (keys.ArrowLeft || keys.KeyQ) turn += 1; if (keys.ArrowRight || keys.KeyR) turn -= 1;
        mx += jv.x; mz += jv.y;
      }
      yaw += turn * 1.8 * dt;
      const len = Math.hypot(mx, mz);
      let ox = pos.x, oz = pos.z;
      if (len > 0.05) {
        auto = null;
        if (seated) { pos.x = seated.sx; pos.z = seated.sz; seated = null; ox = pos.x; oz = pos.z; } // ci si rialza davanti alla panchina
        const run = keys.ShiftLeft || keys.ShiftRight ? 1.6 : 1;
        const sp = 2.4 * run * dt / Math.max(1, len);
        tryMove((mx * Math.cos(yaw) + mz * Math.sin(yaw)) * sp, (-mx * Math.sin(yaw) + mz * Math.cos(yaw)) * sp);
      } else if (auto && enabled) {
        const dx = auto.x - pos.x, dz = auto.z - pos.z, d = Math.hypot(dx, dz);
        if (d < 0.15) { const then = auto.then; auto = null; then?.(); }
        else {
          const sp = Math.min(d, 2.4 * dt);
          const want = Math.atan2(-dx, -dz); let dy = want - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * Math.min(1, dt * 8);
          if (tryMove(dx / d * sp, dz / d * sp) < sp * 0.05) { auto.stuck += dt; if (auto.stuck > 0.4) { const then = auto.then; auto = null; if (d < 1.8) then?.(); } }
          else auto.stuck = 0;
        }
      }
      // gravità: si cade dove non c'è terreno, si atterra sulle piattaforme
      const g = groundAt(pos.x, pos.z), floor = g == null ? -Infinity : g;
      const stepDown = grounded && vy === 0 && y > floor && opts.followGround?.(pos.x, pos.z)
        && y - floor <= Math.max(opts.stepDrop?.(pos.x,pos.z) ?? 0, Math.hypot(pos.x - ox, pos.z - oz) * 0.57 + 0.012);
      if (stepDown) y = floor;
      if (vy > 0 || y > floor + 0.001) { vy -= 15 * dt; y += vy * dt; grounded = false; if (y <= floor) { y = floor; vy = 0; grounded = true; opts.onLand?.(); } }
      else { y = floor; grounded = true; }
      if (y < -7) { y = 0; vy = 0; grounded = true; opts.onFall?.(); }
      const moved = Math.hypot(pos.x - ox, pos.z - oz);
      const speed = dt > 0 ? moved / dt : 0;
      const wantedHeading = speed > 0.12 ? Math.atan2(ox - pos.x, oz - pos.z) : yaw;
      const turnBy = wantedHeading - heading;
      heading += Math.atan2(Math.sin(turnBy), Math.cos(turnBy)) * (1 - Math.exp(-dt * 11));
      if (grounded && speed > 0.12) {
        bob += moved * 7; stepAcc += moved;
        if (stepAcc > 0.7) { stepAcc %= 0.7; opts.onStep?.(); }
      }
      const bobGoal = grounded ? Math.sin(bob) * Math.min(1, speed / 2.4) * 0.018 : 0;
      this.bob += (bobGoal - this.bob) * (1 - Math.exp(-dt * 17));
      return speed;
    },
  };
}
