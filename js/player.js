'use strict';
/* ==========================================================
   Giocatore: movimento, nuoto, sopravvivenza, azioni, pesca
   ========================================================== */
(function () {
  const G = globalThis.G;
  const V3 = THREE.Vector3;
  const P = (G.Player = {
    pos: new V3(4, 10, 6), vel: new V3(), eye: new V3(), yaw: 0.6, pitch: -0.05,
    onGround: false, swim: false, under: false, health: 100, hunger: 100, thirst: 100, oxygen: 100,
    inv: new Array(36).fill(null), sel: 0, boat: null, helm: false, local: new THREE.Vector3(), lvy: 0, spawn: null, cam3: false,
    swingT: 0, actionCd: 0, bob: 0, heldTorch: false, torchPos: new V3(), fish: null, target: null, dmgFlash: 0,
  });
  const EYE = 1.62, RAD = 0.32, HEIGHT = 1.8;
  P.keys = {}; P.ax = { f: 0, r: 0 };
  P.mouse = { l: false, r: false };

  /* ---------------- INVENTARIO ---------------- */
  P.count = (id) => (G.creative && G.creative() ? 9999 : P.inv.reduce((s, it) => s + (it && it.id === id ? it.n : 0), 0));
  P.give = function (id, n, silent) {
    // bottino raccolto nel mondo: salta fuori a terra e si raccoglie passandoci sopra (come in Minecraft)
    if (P._popPos && G.Drops && n > 0) { const q = P._popPos; G.Drops.pop(id, n, q.x, q.y, q.z); return; }
    const def = G.ITEMS[id]; let left = n;
    for (let pass = 0; pass < 2 && left > 0; pass++) {
      const order = [...Array(36).keys()];
      for (const i of order) {
        const s = P.inv[i];
        if (pass === 0 && s && s.id === id && s.n < def.stack) { const k = Math.min(def.stack - s.n, left); s.n += k; left -= k; }
        else if (pass === 1 && !s) { const k = Math.min(def.stack, left); P.inv[i] = { id, n: k }; left -= k; }
        if (left <= 0) break;
      }
    }
    if (!silent) G.UI.pickup(id, n - left);
    if (left > 0) { G.UI.toast('Inventario pieno: l’oggetto è a terra', 'warn'); if (G.Drops) G.Drops.spawn({ id, n: left }, P.pos.x, P.pos.y + 0.6, P.pos.z, 0, 1.5, 0, { delay: 3 }); }
    G.UI.refreshHotbar();
    return n - left;
  };
  P.take = function (id, n) {
    if (G.creative && G.creative()) { G.UI.refreshHotbar(); return; } // in creativa niente si consuma
    for (let i = 35; i >= 0 && n > 0; i--) { const s = P.inv[i]; if (s && s.id === id) { const k = Math.min(s.n, n); s.n -= k; n -= k; if (s.n <= 0) P.inv[i] = null; } }
    G.UI.refreshHotbar();
  };
  P.held = () => P.inv[P.sel];
  // equipaggiamento: [mano sinistra, testa, corpo, piedi]
  P.equip = [null, null, null, null];
  P.left = () => P.equip[0];
  P.swapHands = function () {
    if (G.UI.open) return;
    const a = P.inv[P.sel], b = P.equip[0];
    if (!a && !b) { G.UI.toast('Mano sinistra vuota: F scambia l’oggetto in mano con quello a sinistra'); return; }
    P.inv[P.sel] = b; P.equip[0] = a;
    P.vmLId = undefined; P.vmId = undefined; P.refreshHeld(); G.UI.refreshHotbar();
    G.UI.toast(a ? `Mano sinistra: ${G.ITEMS[a.id].n}` : 'Mano sinistra libera');
    if (G.Audio) G.Audio.click();
  };
  // oggetto con dati propri (mappe del tesoro, pacchi): occupa uno slot da solo
  P.giveStack = function (st) {
    const i = P.inv.findIndex((x) => !x); if (i < 0) { G.UI.toast('Inventario pieno', 'warn'); return false; }
    P.inv[i] = st; G.UI.pickup(st.id, st.n); G.UI.refreshHotbar(); return true;
  };

  /* ---------------- INIZIALIZZAZIONE ---------------- */
  P.init = function (camera) {
    P.cam = camera;
    // modello in mano (viewmodel)
    P.vm = new THREE.Group(); camera.add(P.vm);
    P.vmHolder = new THREE.Group(); P.vm.add(P.vmHolder);
    P.vm.position.set(0.5, -0.4, -0.62); // mani larghe: il centro dello schermo resta libero
    const skin = new THREE.MeshStandardMaterial({ color: 0xd9a27a, roughness: 0.7 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x3f5a6b, roughness: 0.9 });
    P.arm = new THREE.Group();
    const a1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.42), sleeve); a1.position.set(0.04, -0.06, 0.22);
    const a2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.13), skin); a2.position.set(0.02, -0.04, -0.04);
    P.arm.add(a1, a2);
    P.vmItem = new THREE.Group(); P.vmHolder.add(P.vmItem);
    P.vmCache = {};
    // mano sinistra
    P.vmL = new THREE.Group(); camera.add(P.vmL); P.vmL.position.set(-0.52, -0.4, -0.6);
    P.vmLHolder = new THREE.Group(); P.vmL.add(P.vmLHolder);
    P.vmLItem = new THREE.Group(); P.vmLHolder.add(P.vmLItem);
    P.vmCacheL = {};
    // pesca
    const bob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe04030, roughness: 0.4 }));
    const bobTop = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff })); bobTop.position.y = 0.06; bob.add(bobTop);
    P.bobber = bob; bob.visible = false; G.scene.add(bob);
    P.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]), new THREE.LineBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.7 }));
    P.line.frustumCulled = false; P.line.visible = false; G.scene.add(P.line);
  };
  function toolMesh(id) {
    const MAT = G.MAT;
    if (G.Music && G.Music.is(id)) return G.Music.mesh(id);
    if (G.M3D && G.M3D.has(id)) { const g = new THREE.Group(), m = G.M3D.mesh(id, id === 'bastone' ? 1 : 1.5); if (id === 'bastone') { m.rotation.set(0.2, 0.3, Math.PI / 2 - 0.2); m.position.set(0, 0.12, 0); } else m.position.set(0.01, 0.05, -0.02); g.add(m); g.position.set(0.02, 0.0, -0.06); return g; }
    if (G.Campi && G.Campi.has(id)) { const g = new THREE.Group(), m = G.Campi.mesh(id); m.scale.setScalar(/^semi/.test(id) ? 1.15 : id === 'zucca' ? 1.15 : 1.25); m.position.set(-0.02, 0.02, -0.04); m.rotation.set(0.25, 0.5, id === 'grano' || id === 'carota' || /^mais/.test(id) ? 0.35 : 0); g.add(m); g.position.set(0.02, 0.0, -0.06); return g; }
    const det = G.Tools && G.Tools.build(id);
    if (det) { det.rotation.x += -0.25; det.position.set(0.02, 0.0, -0.06); return det; }
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.8 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.9 });
    const handle = (len) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, len, 6), wood); m.position.y = len / 2 - 0.06; g.add(m); };
    if (id === 'ascia') { handle(0.5); const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.16), stone); h.position.set(0, 0.36, 0.06); g.add(h); }
    else if (id === 'piccone') { handle(0.5); const h = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 5, 12, Math.PI), stone); h.position.set(0, 0.32, 0); h.rotation.y = Math.PI / 2; g.add(h); }
    else if (id === 'coltello') { handle(0.14); const h = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.18, 4), stone); h.position.set(0, 0.17, 0); g.add(h); }
    else if (id === 'canna') { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.015, 0.8, 5), wood); m.position.y = 0.35; g.add(m); g.rotation.x = -0.5; }
    else if (id === 'torcia') { handle(0.4); const f = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.26).translate(0, 0.13, 0), G.flameMaterial()); f.position.y = 0.36; g.add(f); }
    else {
      const tex = new THREE.TextureLoader().load(G.icon(id)); tex.encoding = THREE.sRGBEncoding;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 }));
      m.position.set(-0.02, 0.06, -0.02); m.rotation.set(-0.2, 0.4, 0); g.add(m);
    }
    g.rotation.x += -0.25; g.position.set(0.02, 0.0, -0.06);
    return g;
  }
  P.toolMesh = (id) => toolMesh(id);
  P.refreshHeld = function () {
    const it = P.held(), id = it ? it.id : null;
    const L = P.equip[0], lid = L ? L.id : null;
    if (P.vmLId !== lid) {
      P.vmLId = lid; P.vmLItem.clear();
      if (lid) {
        if (!P.vmCacheL[lid]) { const m = lid === 'scudo' ? shieldMesh() : toolMesh(lid); m.rotation.y += 0.5; m.rotation.z += 0.15; P.vmCacheL[lid] = m; }
        P.vmLItem.add(P.vmCacheL[lid]);
      }
      P._torchSrc = null;
    }
    const lt = lid === 'torcia' || lid === 'lanterna';
    if (P.vmId === id && P._torchSrc) return;
    P.vmId = id;
    P.vmItem.clear();
    if (id) { if (!P.vmCache[id]) { if (id === 'scudo') { const m = shieldMesh(); m.rotation.y -= 0.5; m.rotation.z -= 0.15; P.vmCache[id] = m; } else P.vmCache[id] = (G.Gesti.di(id) && G.Gesti.mesh(id)) || toolMesh(id); } P.vmItem.add(P.vmCache[id]); }
    const rt = id === 'torcia' || id === 'lanterna';
    P.heldTorch = rt || lt;
    P.torchPower = id === 'lanterna' || lid === 'lanterna' ? 2.4 : 0.85;
    P._torchSrc = rt ? 'r' : lt ? 'l' : 'none';
    if (P.fish && id !== 'canna') P.endFish();
  };
  function shieldMesh() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.85 }), iron = new THREE.MeshStandardMaterial({ color: 0x8a8a86, roughness: 0.5, metalness: 0.6 });
    const sh = new THREE.Shape(); sh.moveTo(0, 0.24); sh.lineTo(0.18, 0.18); sh.quadraticCurveTo(0.18, -0.12, 0, -0.26); sh.quadraticCurveTo(-0.18, -0.12, -0.18, 0.18); sh.closePath();
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false }), wood); body.position.z = -0.015; g.add(body);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), iron); boss.position.z = -0.02; g.add(boss);
    g.rotation.set(0, Math.PI, 0); g.position.set(0.04, 0.05, -0.1);
    return g;
  }

  /* ---------------- AGGIORNAMENTO ---------------- */
  const _f = new V3(), _r = new V3(), _dir = new V3(), _o = new V3();
  // direzione del personaggio (per la mappa): la barca, il cavallo, o dove cammina; non dove guarda la camera
  P.heading = function () {
    if (P.boat) return P.boat.yaw - Math.PI;
    if (P.mount) return P.mount.hdg + Math.PI;
    return P.yaw;
  };
  P.lookDir = (out) => out.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch));

  P.update = function (dt, t) {
    const k = P.keys;
    P.refreshHeld();
    const waterY = G.waterLevelAt ? G.waterLevelAt(P.pos.x, P.pos.z, t, P.pos.y + 0.5) : G.waveHeight(P.pos.x, P.pos.z, t);
    if (P.boat) { P.crouch = false; P.sprinting = false; updateBoatRide(dt, t); }
    else if (G.Sea && G.Sea.station && G.Sea.station.land) { P.crouch = false; P.sprinting = false; P.vel.set(0, 0, 0); P.onGround = true; G.Sea.stationUpdate(dt, P); }
    else {
      const ground = Math.max(G.Dig ? G.Dig.ground(P.pos.x, P.pos.z, P.pos.y) : G.World.groundAt(P.pos.x, P.pos.z), G.Build.groundAt(P.pos.x, P.pos.z, P.pos.y, 0.22), G.Rocce.groundAt(P.pos.x, P.pos.z, P.pos.y));
      const px0 = P.pos.x, pz0 = P.pos.z;
      const depth = waterY - ground;
      P.swim = depth > 1.35 && P.pos.y < waterY - 0.9;
      const inputF = G.clamp((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) + P.ax.f, -1, 1), inputR = G.clamp((k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + P.ax.r, -1, 1);
      _f.set(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)); _r.set(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
      _dir.set(0, 0, 0).addScaledVector(_f, inputF).addScaledVector(_r, inputR);
      if (_dir.lengthSq() > 0) _dir.normalize();
      const runK = !!(k.ControlLeft || k.ControlRight), down = !!(k.KeyC || k.ShiftLeft || k.ShiftRight);
      P.crouch = !P.fly && !P.swim && !P.mount && !!(k.ShiftLeft || k.ShiftRight);
      // a cavallo Maiusc fa scendere
      if (P.mount && (k.ShiftLeft || k.ShiftRight) && !P._shiftHeld && G.Mount) G.Mount.dismount(P);
      P._shiftHeld = !!(k.ShiftLeft || k.ShiftRight);
      if (!runK || P.stamina <= 0) P._runOK = P.stamina > 15; // senza fiato: si riparte solo dopo aver recuperato un po'
      const sprint = P.mount ? runK && G.Mount.canGallop(P) : runK && P.hunger > 5 && !P.crouch && (P._runOK !== false) && (P.stamina > 0 || G.creative());
      P.sprinting = sprint && _dir.lengthSq() > 0 && !P.fly && !P.mount;
      if (P.fly) {
        const sp = runK ? 24 : 10;
        const want = new V3(_dir.x * sp, (k.Space ? 1 : 0) * sp * 0.7 - (down ? 1 : 0) * sp * 0.7, _dir.z * sp);
        P.vel.lerp(want, Math.min(1, dt * 6));
        P.pos.addScaledVector(P.vel, dt);
        if (P.pos.y < ground) { P.pos.y = ground; P.vel.y = Math.max(0, P.vel.y); }
        P.pos.y = Math.min(P.pos.y, 400); P.onGround = false; P.swim = false;
      } else if (P.swim) {
        const sp = (P.under ? 3.2 : 2.7) * (G.Combat && G.Combat.has('pinne') ? 1.7 : 1);
        const wantV = new V3(_dir.x * sp, 0, _dir.z * sp);
        if (P.under && inputF) wantV.y += Math.sin(P.pitch) * sp * inputF;
        if (k.Space) wantV.y += 2.6;
        if (down) wantV.y -= 2.6;
        // galleggiamento verso la superficie se non si scende
        const surf = waterY - EYE + 0.15;
        if (!down && !(P.under && inputF && P.pitch < -0.2)) wantV.y += G.clamp((surf - P.pos.y) * 2.5, -1.5, 1.8);
        P.vel.lerp(wantV, Math.min(1, dt * 3));
        P.pos.addScaledVector(P.vel, dt);
        // la corrente di un gorgo trascina anche chi nuota
        if (G.Climate) { const [cx, cz, ck] = G.Climate.current(P.pos.x, P.pos.z); if (ck > 0.02) { P.pos.x += cx * dt * 0.8; P.pos.z += cz * dt * 0.8; } }
        if (P.pos.y < ground + 0.1) { P.pos.y = ground + 0.1; P.vel.y = Math.max(0, P.vel.y); }
        if (P.pos.y > waterY - EYE + 0.3 && !k.Space) P.pos.y = Math.min(P.pos.y, waterY - EYE + 0.3);
        P.onGround = false;
        if (Math.random() < dt * 2 && P.under) G.FX.bubble(P.pos.x + _f.x * 0.3, P.pos.y + EYE - 0.1, P.pos.z + _f.z * 0.3);
      } else {
        const wading = depth > 0.4;
        const sp = (P.mount ? G.Mount.speed(P, sprint) : sprint ? 6.4 * G.Skills.mul('corsa', 0.004) : P.crouch ? 2.1 : 4.2) * (wading ? 0.6 : 1) * (G.Climate ? G.Climate.speedMul() * G.Tempesta.walk(P) : 1);
        const acc = P.onGround ? 14 : 3;
        P.vel.x += (_dir.x * sp - P.vel.x) * Math.min(1, dt * acc);
        P.vel.z += (_dir.z * sp - P.vel.z) * Math.min(1, dt * acc);
        // arrampicata: scale a pioli con W, muri con W + Spazio
        // scale a pioli: Spazio tenuto premuto = sali, C = scendi, nient'altro = resti aggrappato
        const lad = G.Build.ladderAt(P.pos, RAD, HEIGHT);
        if (lad && (k.Space || down || (!P.onGround && P.onLadder))) {
          P.climbing = true; P.onLadder = true;
          P.vel.x *= 0.25; P.vel.z *= 0.25;
          P.vel.y = k.Space ? 3.2 : down ? -2.8 : 0;
          if (k.Space && P.pos.y > lad.y1 - 0.9) { P.vel.x += _f.x * 3; P.vel.z += _f.z * 3; } // in cima: scendi sul pavimento
          P.fallFrom = P.pos.y;
        } else {
        P.onLadder = false;
        const cb = (k.KeyW) && G.Build.climbAt(P.pos, RAD, HEIGHT, _f.x, _f.z);
        P.climbing = !!(cb && (cb.ladder || k.Space));
        if (P.climbing) {
          P.vel.y = cb.ladder ? 2.8 : 2.4; P.vel.x *= 0.3; P.vel.z *= 0.3;
          if (P.pos.y > cb.y1 - 0.6) { P.vel.x += _f.x * 2.5; P.vel.z += _f.z * 2.5; }
          P.fallFrom = P.pos.y;
        } else P.vel.y -= 22 * dt;
        }
        if (k.Space && P.onGround && !P.climbing) { P.vel.y = P.mount ? 8.2 : 7.4; P.onGround = false; }
        // salite realistiche: sui pendii troppo ripidi (oltre ~42°) non si sale, si scivola giù
        if (P.onGround && !P.climbing && !P.swim) {
          const nx = P.pos.x + P.vel.x * dt, nz = P.pos.z + P.vel.z * dt, g0 = G.World.groundAt(P.pos.x, P.pos.z), g1 = G.World.groundAt(nx, nz), run = Math.hypot(nx - P.pos.x, nz - P.pos.z);
          if (run > 1e-4 && Math.abs(P.pos.y - g0) < 0.3 && g1 - g0 > run * 0.9 && Math.max(G.Build.groundAt(nx, nz, P.pos.y + 0.6, 0.05), G.Rocce.groundAt(nx, nz, P.pos.y + 0.6)) < g1 - 0.2) { P.vel.x *= -0.15; P.vel.z *= -0.15; if (!P._steepTip) { P._steepTip = 1; G.UI.toast('Troppo ripido: cerca un passaggio meno scosceso (o scava dei gradini)'); } }
          const n = G.normalAt(P.pos.x, P.pos.z);
          if (n[1] < 0.72 && Math.abs(P.pos.y - g0) < 0.15 && Math.max(G.Build.groundAt(P.pos.x, P.pos.z, P.pos.y + 0.3, 0.05), G.Rocce.groundAt(P.pos.x, P.pos.z, P.pos.y + 0.3)) < g0 - 0.2) { P.vel.x += n[0] * 9 * dt; P.vel.z += n[2] * 9 * dt; }
        }
        P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; P.pos.y += P.vel.y * dt;
        let ceil = G.Build.ceilingAt(P.pos.x, P.pos.z, P.pos.y + HEIGHT, RAD * 0.8);
        if (G.Dig && G.Dig.activeAt(P.pos.x, P.pos.z)) ceil = Math.min(ceil, G.Dig.ceiling(P.pos.x, P.pos.z, P.pos.y + HEIGHT));
        if (P.pos.y + HEIGHT > ceil && P.vel.y > 0) { P.pos.y = ceil - HEIGHT; P.vel.y = 0; }
        const g2 = Math.max(G.Dig ? G.Dig.ground(P.pos.x, P.pos.z, P.pos.y) : G.World.groundAt(P.pos.x, P.pos.z), G.Build.groundAt(P.pos.x, P.pos.z, P.pos.y, 0.22), G.Rocce.groundAt(P.pos.x, P.pos.z, P.pos.y));
        if (P.pos.y <= g2 + 0.001) {
          if (P.vel.y < -16) {
            if (G.Build.inHay(P.pos.x, P.pos.y, P.pos.z)) { if (P.vel.y < -18) { P.stats = P.stats || {}; P.stats.leaps = (P.stats.leaps || 0) + 1; G.UI.toast('Salto della fede!', 'good'); G.FX.burst(P.pos.x, P.pos.y + 0.6, P.pos.z, [0.95, 0.85, 0.5], 24, 3); } }
            else P.hurt((-P.vel.y - 16) * 4, false, 'fall');
          }
          P.pos.y = g2; P.vel.y = Math.max(0, P.vel.y); P.onGround = true;
        } else if (P.pos.y - g2 < 0.25 && P.onGround && P.vel.y <= 0) { P.pos.y = g2; }
        else P.onGround = false;
        if (P.onGround && _dir.lengthSq() > 0) {
          P.bob += dt * (sprint ? 11 : 8);
          if (Math.floor(P.bob / Math.PI) !== Math.floor((P.bob - dt * (sprint ? 11 : 8)) / Math.PI) && G.Audio) G.Audio.step(wading ? 'water' : G.Audio.surface ? G.Audio.surface(P) : 'grass');
        }
        if (wading && _dir.lengthSq() > 0 && Math.random() < dt * 5) G.FX.splash(P.pos.x, waterY, P.pos.z, 2);
      }
      // pareti delle gallerie scavate: si scivola lungo la roccia
      if (G.Dig && !P.fly && G.Dig.activeAt(P.pos.x, P.pos.z) && G.Dig.blocked(P.pos.x, P.pos.y, P.pos.z, HEIGHT, RAD * 0.85) && !G.Dig.blocked(px0, P.pos.y, pz0, HEIGHT, RAD * 0.85)) {
        if (!G.Dig.blocked(P.pos.x, P.pos.y, pz0, HEIGHT, RAD * 0.85)) P.pos.z = pz0;
        else if (!G.Dig.blocked(px0, P.pos.y, P.pos.z, HEIGHT, RAD * 0.85)) P.pos.x = px0;
        else { P.pos.x = px0; P.pos.z = pz0; }
      }
      // collisioni
      G.World.collideCircle(P.pos, RAD);
      G.Build.collide(P.pos, RAD, HEIGHT);
      for (const b of G.Boats.list) if (G.Boats.isComplete(b)) {
        const lx = P.pos.x - b.x, lz = P.pos.z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw);
        const ax = lx * c - lz * s, az = lx * s + lz * c;
        const deckY = b.y + b.T.deck;
        const inside = Math.abs(ax) < b.T.W / 2 + RAD && Math.abs(az) < b.T.L / 2;
        // atterrare sul ponte (da un molo, da un salto): si è a bordo
        if (inside && Math.abs(ax) < b.T.W / 2 && P.pos.y > deckY - 0.35 && P.pos.y < deckY + 2.5 && P.vel.y <= 0.5 && !P.fly) { P.boardBoat(b, true); return; }
        if (inside && P.pos.y < b.y + 0.5) {
          // arrampicarsi sulla murata: Spazio (o W nuotando) contro lo scafo
          if (k.Space || (P.swim && k.KeyW && P.pos.y > deckY - 2.6)) { P.climbT = (P.climbT || 0) + dt; if (P.climbT > 0.25) { P.climbT = 0; P.boardBoat(b, true); if (G.Audio) G.Audio.step('wood'); return; } }
          const push = (b.T.W / 2 + RAD - Math.abs(ax)) * Math.sign(ax || 1); P.pos.x += push * c; P.pos.z -= push * s;
        }
      }
    }
    P.crouchK = G.lerp(P.crouchK || 0, P.crouch && !P.boat ? 1 : 0, Math.min(1, dt * 10));
    P.eye.set(P.pos.x, P.pos.y + (P.boat && P.helm && P.boat.T.sit ? 0.95 : EYE - 0.55 * P.crouchK + (P.mount && G.Mount ? G.Mount.seat(P) : 0)), P.pos.z);
    P.under = P.eye.y < (G.waterLevelAt ? G.waterLevelAt(P.eye.x, P.eye.z, t, P.eye.y) : G.waveHeight(P.eye.x, P.eye.z, t)) - 0.05;
    P.inLake = P.under && G.lakeLevelAt && G.lakeLevelAt(P.eye.x, P.eye.z) !== null;
    P.underground = !!(G.Dig && G.Dig.activeAt(P.pos.x, P.pos.z) && G.heightAt(P.pos.x, P.pos.z) - P.eye.y > 1.2);
    // camera
    const cam = P.cam;
    if (P.boat && P.helm && P.cam3) {
      const b = P.boat, d = b.T.cam3;
      const yaw = P.yaw, pit = Math.min(-0.12, P.pitch);
      cam.position.set(b.x + Math.sin(yaw) * Math.cos(pit) * d, b.y + 2.5 - Math.sin(pit) * d, b.z + Math.cos(yaw) * Math.cos(pit) * d);
      cam.position.y = Math.max(cam.position.y, G.waveHeight(cam.position.x, cam.position.z, t) + 0.6);
      cam.lookAt(b.x, b.y + 2, b.z);
      P.vm.visible = false; P._tp = null;
      // visuale da lontano: si vede anche il tuo personaggio al timone
      if (!P.selfAv && G.Net && G.Net.buildAvatar) { P.selfAv = G.Net.buildAvatar(G.Net.on ? G.Net.slot || 0 : 0); G.scene.add(P.selfAv.g); }
      if (P.selfAv) { const av = P.selfAv, sit = !!b.T.sit; av.g.visible = true; av.g.position.set(P.pos.x, P.pos.y, P.pos.z); av.g.rotation.y = (b.yaw || 0) + Math.PI;
        if (av.person) G.Humans.pose(av.person, 1 / 60, 0, sit ? 'sit' : 'helm', 0);
        else { av.legL.rotation.x = av.legR.rotation.x = sit ? -1.4 : 0; av.body.position.y = sit ? -0.75 : 0;
          const st = Math.sin(t * 1.3) * 0.08; av.armL.rotation.x = -1.1 + st; av.armR.rotation.x = -1.1 - st; } }
    } else {
      const tp = P.view || 0; // 0 prima persona · 1 terza da dietro · 2 terza davanti (F5)
      if (P.selfAv) P.selfAv.g.visible = false;
      const bobY = P.onGround && !(P.boat && P.helm) && !tp ? Math.sin(P.bob * 2) * 0.035 : 0;
      cam.position.set(P.eye.x, P.eye.y + bobY, P.eye.z);
      cam.rotation.set(P.pitch, P.yaw, 0, 'YXZ');
      P.vm.visible = !tp;
      if (tp) {
        // il tuo personaggio, e la visuale che lo guarda da dietro o di fronte (senza entrare nel terreno)
        if (!P.selfAv && G.Net && G.Net.buildAvatar) { P.selfAv = G.Net.buildAvatar(G.Net.on ? G.Net.slot || 0 : 0); G.scene.add(P.selfAv.g); }
        const av = P.selfAv;
        if (av) {
          av.g.visible = true; av.g.position.set(P.pos.x, P.pos.y + (P.mount && G.Mount && G.Mount.seatY ? G.Mount.seatY(P) : 0), P.pos.z); av.g.rotation.y = P.yaw;
          const sp = P.boat ? 0 : Math.hypot(P.vel.x, P.vel.z); P._avSwing = Math.max(0, (P._avSwing || 0) - dt * 3); if (P.swingT > 0.9) P._avSwing = 1;
          if (av.person) { av.person.look = -P.pitch * 0.5; G.Humans.pose(av.person, dt, P.swim ? 0 : Math.min(sp, 7), P.swim ? 'swim' : P._avSwing > 0 ? 'attack' : 'idle', 1 - P._avSwing); }
        }
        const back = tp === 1 ? 1 : -1, d0 = 4.2;
        _o.set(-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)).multiplyScalar(-back);
        let d = d0;
        for (let s = 0.4; s <= d0; s += 0.3) { const x = P.eye.x + _o.x * s, y = P.eye.y + _o.y * s, z = P.eye.z + _o.z * s; const gy = G.Dig ? G.Dig.ground(x, z, y + 0.3) : G.World.groundAt(x, z); if (y < gy + 0.25 || (G.Build && G.Build.groundAt(x, z, y + 0.2, 0.1) > y - 0.1)) { d = Math.max(0.5, s - 0.35); break; } }
        // la visuale si sposta solo per disegnare: mira e azioni restano dagli occhi
        P._tp = { x: P.eye.x + _o.x * d, y: P.eye.y + _o.y * d, z: P.eye.z + _o.z * d, rx: tp === 2 ? -P.pitch : P.pitch, ry: tp === 2 ? P.yaw + Math.PI : P.yaw };
      } else P._tp = null;
      if (G.Sea && G.Sea.station && G.Sea.stationEye(P, cam)) P.vm.visible = false;
    }
    // viewmodel: oscillazione e colpo
    P.swingT = Math.max(0, P.swingT - dt * 3.2);
    const s = Math.sin(P.swingT * Math.PI);
    P.vmHolder.rotation.set(-s * 1.2, s * 0.3, s * 0.2);
    P.vmHolder.position.set(Math.sin(P.bob) * 0.012, Math.abs(Math.cos(P.bob)) * 0.015 - s * 0.05, -s * 0.12);
    if (P.heldTorch) { P.lookDir(_o); P.torchPos.copy(P.eye).addScaledVector(_o, 0.6).add(new V3(0, -0.15, 0)); if (P._torchSrc === 'l') { P.torchPos.x -= Math.cos(P.yaw) * 0.45; P.torchPos.z += Math.sin(P.yaw) * 0.45; } }
    // scudo: tasto destro tenuto = parata (lo scudo sale davanti)
    const L = P.equip[0];
    const HR = P.held(), shR = !!(HR && G.ITEMS[HR.id] && G.ITEMS[HR.id].shield), shL = !!(L && G.ITEMS[L.id] && G.ITEMS[L.id].shield);
    P.blocking = (shL || shR) && P.mouse.r && !G.UI.open && !P.boat;
    const bk = P._blockK = G.lerp(P._blockK || 0, P.blocking && shL ? 1 : 0, Math.min(1, dt * 14));
    const bkR = P._blockR = G.lerp(P._blockR || 0, P.blocking && shR && !shL ? 1 : 0, Math.min(1, dt * 14));
    P.vmL.position.set(-0.52 + bk * 0.32, -0.4 + bk * 0.14, -0.6 + bk * 0.08);
    P.vm.position.set(0.5 - bkR * 0.32, -0.4 + bkR * 0.14, -0.62 + bkR * 0.1);
    P.vmLHolder.rotation.set(Math.sin(P.bob) * 0.02, bk * 0.5, 0);
    if (G.Gesti.update(P, dt) && P.vm.visible) G.Gesti.scuoti(cam);
    P.vmL.visible = P.vm.visible && !!L;
    Crack.update(dt);
    if (P._shakeT > 0 && P._shakeP && P._shakeP.mesh) { P._shakeT -= dt; const m = P._shakeP.mesh, a = P._shakeT > 0 ? Math.sin(P._shakeT * 90) * 0.025 * (P._shakeT / 0.2) : 0; if (m.userData.bx === undefined) { m.userData.bx = m.position.x; m.userData.bz = m.position.z; } m.position.x = m.userData.bx + a; m.position.z = m.userData.bz + a * 0.6; if (P._shakeT <= 0) { m.position.x = m.userData.bx; m.position.z = m.userData.bz; delete m.userData.bx; P._shakeP = null; } }
    updateStats(dt);
    updateTarget();
    P.actionCd = Math.max(0, P.actionCd - dt);
    if (P.mouse.l && P.actionCd <= 0 && !G.UI.open) P.primary();
    updateFish(dt, t);
    P.dmgFlash = Math.max(0, P.dmgFlash - dt * 1.5);
  };

  /* ---------------- A BORDO ----------------
     Sul ponte si cammina liberamente (coordinate dello scafo); solo nella
     zona guida si prende il timone (o i remi) con E. */
  const _lv = new V3();
  function updateBoatRide(dt, t) {
    const b = P.boat, T = b.T, k = P.keys;
    // la visuale gira insieme alla barca
    if (P._boatYaw !== undefined) P.yaw += G.angleDiff(P._boatYaw, b.yaw);
    P._boatYaw = b.yaw;
    P.swim = false; P.onGround = true;
    if (P.helm) {
      P.local.set(T.helm[0], (T.free ? G.FreeBoat.topAt(b, T.helm[0], T.helm[1]) || T.deck : T.deck) + (T.sit || 0), T.helm[1]); P.lvy = 0;
    } else if (G.Sea && G.Sea.station) {
      G.Sea.stationUpdate(dt, P); P.lvy = 0;
    } else if (T.free) {
      // barca libera: si cammina sopra i pezzi; oltre il bordo, saltando, si finisce in mare
      const FB = G.FreeBoat;
      const inputF = G.clamp((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) + P.ax.f, -1, 1), inputR = G.clamp((k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + P.ax.r, -1, 1);
      const wx = -Math.sin(P.yaw) * inputF + Math.cos(P.yaw) * inputR, wz = -Math.cos(P.yaw) * inputF - Math.sin(P.yaw) * inputR;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      let lx = wx * c - wz * s, lz = wx * s + wz * c; const l = Math.hypot(lx, lz); if (l > 0) { lx /= l; lz /= l; }
      const sp = (k.ControlLeft || k.ControlRight) ? 4.4 : 2.9;
      const cur = FB.topAt(b, P.local.x, P.local.z);
      for (const [ax, az] of [[lx, lz], [lx, 0], [0, lz]]) {
        if (!ax && !az) continue;
        const nx = P.local.x + ax * sp * dt, nz = P.local.z + az * sp * dt, top = FB.topAt(b, nx, nz);
        if (top === null) { if (k.Space && ax === lx && az === lz) { P.jumpOverboard(Math.sign(lx * Math.cos(0)) || 1); return; } continue; }
        if (top <= P.local.y + 0.6) { P.local.x = nx; P.local.z = nz; break; }
      }
      const floor = FB.topAt(b, P.local.x, P.local.z);
      const fy = floor === null ? (cur === null ? T.deck : cur) : floor;
      if (k.Space && P.local.y <= fy + 0.001) P.lvy = 5.2;
      P.lvy -= 20 * dt; P.local.y += P.lvy * dt;
      if (P.local.y < fy) { P.local.y = fy; P.lvy = 0; }
      if (l > 0 && P.local.y <= fy + 0.01) { P.bob += dt * 8; if (Math.floor(P.bob / Math.PI) !== Math.floor((P.bob - dt * 8) / Math.PI) && G.Audio) G.Audio.step('wood'); }
    } else {
      const inputF = G.clamp((k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0) + P.ax.f, -1, 1), inputR = G.clamp((k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + P.ax.r, -1, 1);
      // direzione nel mondo -> direzione nello scafo
      const wx = -Math.sin(P.yaw) * inputF + Math.cos(P.yaw) * inputR, wz = -Math.cos(P.yaw) * inputF - Math.sin(P.yaw) * inputR;
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      let lx = wx * c - wz * s, lz = wx * s + wz * c;
      const l = Math.hypot(lx, lz); if (l > 0) { lx /= l; lz /= l; }
      const sp = (k.ControlLeft || k.ControlRight) ? 4.4 : 2.9;
      if (G.Boats.rigMove(b, P, dt, k, lx, lz, l, sp)) { G.Boats.localToWorld(b, P.local, P.pos); P.vel.set(0, 0, 0); G.Boats.lowerLights(b, P.lower); return; }
      if (G.Boats.walk(b, P, dt, k, lx, lz, l, sp)) { G.Boats.localToWorld(b, P.local, P.pos); P.vel.set(0, 0, 0); G.Boats.lowerLights(b, P.lower); return; }
      P.local.x += lx * sp * dt; P.local.z += lz * sp * dt;
      // salto sul ponte
      if (k.Space && P.local.y <= T.deck + 0.001) P.lvy = 5.2;
      P.lvy -= 20 * dt; P.local.y += P.lvy * dt;
      if (P.local.y < T.deck) { P.local.y = T.deck; P.lvy = 0; }
      const side = G.Boats.clampDeck(T, P.local);
      // contro la murata, saltando, si scavalca e si finisce in mare
      if (side && k.Space && Math.sign(lx) === side) { P.jumpOverboard(side); return; }
      if (l > 0 && P.local.y <= T.deck + 0.01) { P.bob += dt * 8; if (Math.floor(P.bob / Math.PI) !== Math.floor((P.bob - dt * 8) / Math.PI) && G.Audio) G.Audio.step('wood'); }
    }
    G.Boats.localToWorld(b, P.local, P.pos);
    P.vel.set(0, 0, 0);
    if (G.Boats.isComplete(b) && T.sail && Math.random() < dt * 0.2 && G.Audio) G.Audio.creak();
  }
  // ricalcola la posizione dopo che la barca si è mossa (nessuno scatto della visuale)
  P.syncBoat = function () { if (P.boat) G.Boats.localToWorld(P.boat, P.local, P.pos); };
  P.inHelmZone = () => !!(P.boat && !P.helm && G.Boats.isComplete(P.boat) && G.Boats.inHelmZone(P.boat, P.local));
  P.takeHelm = function () {
    const b = P.boat;
    if (b.net && performance.now() - b.net.t < 1500) { G.UI.toast('Un altro giocatore sta guidando questa barca', 'warn'); return; }
    P.helm = true; P.cam3 = false; P.endFish(); G.UI.setBoatHud(true);
    G.UI.toast(b.T.oars ? 'Ai remi: A remo sinistro · D remo destro · insieme per andare dritto · S + remi per indietro · ' + G.useKey() + ' per alzarti'
      : b.tpl === 'zattera' ? 'Al remo: W/S avanti e indietro · A/D per girare · ' + G.useKey() + ' per lasciare'
      : 'Al timone: W/S vele · A/D timone · V visuale · ' + G.useKey() + ' per lasciare', 'good');
  };
  P.leaveHelm = function () { P.helm = false; P.cam3 = false; G.UI.setBoatHud(false); P.local.set(P.boat.T.helm[0] + 0.5, P.boat.T.deck, P.boat.T.helm[1] + 0.2); if (P.boat.free) G.FreeBoat.snapOn(P.boat, P.local); else G.Boats.clampDeck(P.boat.T, P.local); };
  P.jumpOverboard = function (side) {
    const b = P.boat; P.boat = null; P.helm = false; P._boatYaw = undefined; G.UI.setBoatHud(false);
    const out = P.local.clone(); out.x += side * 1.1; out.y += 0.4;
    G.Boats.localToWorld(b, out, P.pos);
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    P.vel.set(c * side * 3, 4, -s * side * 3);
  };

  /* ---------------- STATISTICHE ---------------- */
  function updateStats(dt) {
    // stamina: correre la consuma, fermarsi la ricarica; la Corsa ne dà sempre di più
    P.staminaMax = 100 + (G.Skills.lv('corsa') - 1) * 4;
    if (P.stamina === undefined) P.stamina = P.staminaMax;
    if (G.creative()) P.stamina = P.staminaMax;
    else if (P.sprinting) { P.stamina = Math.max(0, P.stamina - dt * 11); P._stRest = 0.9; P._runXP = (P._runXP || 0) + dt; if (P._runXP >= 2) { P._runXP = 0; G.Skills.add('corsa', 1); } }
    else { P._stRest = Math.max(0, (P._stRest || 0) - dt); if (P._stRest <= 0) P.stamina = Math.min(P.staminaMax, P.stamina + dt * 14 * G.Skills.mul('corsa', 0.012) * (P.hunger > 20 ? 1 : 0.4)); }
    if (G.creative()) { P.health = P.hunger = P.thirst = P.oxygen = 100; return; }
    const moving = P.vel.lengthSq() > 1;
    const sprint = !!P.sprinting && moving && !P.swim;
    const Cl = G.Climate;
    const h0 = P.hunger, t0 = P.thirst;
    P.hunger = Math.max(0, P.hunger - dt * 0.021 * (sprint ? 1.7 : P.swim ? 1.35 : 1) * (Cl ? Cl.hungerMul() : 1));
    P.thirst = Math.max(0, P.thirst - dt * 0.029 * (sprint ? 1.6 : 1) * (G.sky.day > 0.5 ? 1.1 : 0.85) * (Cl ? Cl.thirstMul() : 1));
    if (P.noNeeds) { P.hunger = h0; P.thirst = t0; }
    if (P.under) { P.oxygen = Math.max(0, P.oxygen - dt * 100 / 32 * (G.Combat && G.Combat.has('pinne') ? 0.4 : 1)); if (P.oxygen <= 0) P.hurt(dt * 7, true); }
    else P.oxygen = Math.min(100, P.oxygen + dt * 40);
    if (P.hunger <= 0 || P.thirst <= 0) P.hurt(dt * 0.6, true);
    else if (P.hunger > 50 && P.thirst > 50 && P.health < 100) P.health = Math.min(100, P.health + dt * 0.5);
  }
  P.hurt = function (n, quiet, kind) {
    if (G.creative() || P.god) return;
    // parata con lo scudo: assorbe il 75% dei colpi (non le cadute né la fame)
    if (P.blocking && !quiet && kind !== 'fall') { const ab = Math.min(0.95, 0.75 + (G.Skills.lv('parata') - 1) * 0.004); n *= 1 - ab; if ((P._parT || 0) < performance.now()) { P._parT = performance.now() + 300; G.Skills.add('parata', 3); } if (G.Audio) G.Audio.hit('wood'); G.FX.burst(P.pos.x - Math.sin(P.yaw) * 0.6, P.pos.y + 1.2, P.pos.z - Math.cos(P.yaw) * 0.6, [0.85, 0.75, 0.5], 6, 1.5); if (!P._blockTip) { P._blockTip = 1; G.UI.toast('Parato con lo scudo!', 'good'); } }
    P.health -= n; if (!quiet) { P.dmgFlash = 1; if (kind !== 'fall') P._hurtAt = performance.now(); } else P.dmgFlash = Math.max(P.dmgFlash, 0.25);
    if (P.health <= 0) P.die();
  };
  P.die = function () {
    // senza "tieni l'inventario" tutto cade per terra dove si muore (si può tornare a riprenderlo)
    if (!G.creative() && !G.keepInv && G.Drops) {
      const at = P.pos.clone(); let n = 0;
      const drop = (st) => { if (!st) return; const a = Math.random() * 6.28, v = 1 + Math.random() * 2; G.Drops.spawn(Object.assign({}, st), at.x, at.y + 1, at.z, Math.cos(a) * v, 2.5, Math.sin(a) * v, { delay: 1.5 }); n++; };
      for (let i = 0; i < P.inv.length; i++) { drop(P.inv[i]); P.inv[i] = null; }
      if (P.equip) for (let i = 0; i < P.equip.length; i++) { drop(P.equip[i]); P.equip[i] = null; }
      if (n) { P.deathAt = { x: at.x, y: at.y, z: at.z, t: Date.now() }; setTimeout(() => G.UI.toast(`Hai perso tutto: è rimasto dove sei morto (X ${Math.round(at.x)} · Z ${Math.round(at.z)}), hai 5 minuti per riprenderlo`, 'warn'), 600); }
      G.UI.refreshHotbar();
    }
    P.health = 60; P.hunger = Math.max(P.hunger, 50); P.thirst = Math.max(P.thirst, 50); P.oxygen = 100;
    if (P.boat) P.leaveBoat(true);
    const sp = P.spawn || G.findSpawn();
    P.pos.set(sp.x, sp.y + 0.2, sp.z); P.vel.set(0, 0, 0);
    G.UI.toast('Sei svenuto… ti risvegli al punto di rinascita', 'warn');
  };
  P.consume = function (it, fromLeft) {
    const d = G.ITEMS[it.id];
    if (!d.food && !d.water) return false;
    if (P.hunger > 98 && !d.water) { G.UI.toast('Non hai fame'); return true; }
    if (P.thirst > 98 && !d.food) { G.UI.toast('Non hai sete'); return true; }
    P.hunger = Math.min(100, P.hunger + (d.food || 0));
    P.thirst = Math.min(100, P.thirst + (d.water || 0));
    if (it.id.endsWith('_crudo') && Math.random() < 0.3) { P.hurt(4); G.UI.toast('La carne cruda ti fa stare male', 'warn'); }
    if (fromLeft) { it.n--; if (it.n <= 0) P.equip[0] = null; G.UI.refreshHotbar(); } else P.take(it.id, 1);
    if (d.ret) P.give(d.ret, 1, true);
    P.swingT = 0.6;
    if (G.Audio) G.Audio.eat(!d.food && d.water);
    return true;
  };

  /* ---------------- MIRA ---------------- */
  function updateTarget() {
    if (G.UI.open) { P.target = null; return; }
    P.lookDir(_dir);
    const hid = P.held() ? P.held().id : null, max = (G.ITEMS[hid] && G.ITEMS[hid].reach) || 3.6;
    const o = P.cam.position.clone();
    let best = null;
    const r = G.World.raycastResources(o, _dir, max); if (r) best = { kind: 'res', t: r.t, res: r.res };
    const a = G.Entities.raycast(o, _dir, max); if (a && (!best || a.t < best.t)) best = { kind: 'animal', t: a.t, ent: a.ent };
    const b = G.Build.raycast(o, _dir, max); if (b && (!best || b.t < best.t)) best = { kind: 'piece', t: b.t, piece: b.piece };
    const rp = G.Net && G.Net.on ? G.Net.raycast(o, _dir, max) : null; if (rp && (!best || rp.t < best.t)) best = { kind: 'remote', t: rp.t, remote: rp.remote };
    const np = G.Structures ? G.Structures.raycastNPC(o, _dir, 4) : null; if (np && (!best || np.t < best.t)) best = { kind: 'npc', t: np.t, npc: np.npc };
    const bt = G.Boats.raycast(o, _dir, 7); if (bt && (bt.boat !== P.boat || bt.boat.free) && (!best || bt.t < best.t + (bt.boat.free || bt.boat.filled[bt.part] ? 0 : 3))) best = { kind: 'boat', t: bt.t, boat: bt.boat, part: bt.part };
    // non mirare attraverso il terreno
    if (best && best.kind !== 'boat') { const th = G.Build.terrainHit(o, _dir, best.t); if (th >= 0 && th < best.t - 0.2) best = null; }
    // appiccicato a qualcosa (o mira un pelo storta): una seconda prova con un raggio più largo, solo vicino
    if (!best) {
      const near = Math.min(max, 2.2), PAD = 0.35;
      const r2 = G.World.raycastResources(o, _dir, near, PAD); if (r2) best = { kind: 'res', t: r2.t, res: r2.res };
      const a2 = G.Entities.raycast(o, _dir, near, PAD); if (a2 && (!best || a2.t < best.t)) best = { kind: 'animal', t: a2.t, ent: a2.ent };
      const b2 = G.Build.raycast(o, _dir, near, 0.25); if (b2 && (!best || b2.t < best.t)) best = { kind: 'piece', t: b2.t, piece: b2.piece };
      const n2 = G.Structures ? G.Structures.raycastNPC(o, _dir, near, PAD) : null; if (n2 && (!best || n2.t < best.t)) best = { kind: 'npc', t: n2.t, npc: n2.npc };
      if (best) { const th = G.Build.terrainHit(o, _dir, best.t); if (th >= 0 && th < best.t - 0.5) best = null; }
    }
    P.target = best;
    if (G.FreeBoat) G.FreeBoat.updateGhost(P);
  }


  /* ---------------- CREPE: si vede che l'oggetto si sta spaccando, colpo dopo colpo ---------------- */
  const Crack = (G.Crack = { mesh: null, key: null, t: 0, tex: [] });
  function crackTex(stage) {
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    x.lineJoin = 'miter'; const H = N / 2, L = 70 + stage * 30;
    // scaglie saltate via attorno al colpo: pietra fresca, più chiara
    seed = 41; for (let k = 0; k < stage * 5; k++) { const a = rnd() * 6.283, d = rnd() * rnd() * (24 + stage * 20), s = 7 + rnd() * (8 + stage * 4), px = H + Math.cos(a) * d, py = H + Math.sin(a) * d, n = 4 + ((rnd() * 3) | 0); x.beginPath(); for (let i = 0; i < n; i++) { const b = i / n * 6.283 + rnd() * 0.7, r = s * (0.5 + rnd() * 0.7); x.lineTo(px + Math.cos(b) * r, py + Math.sin(b) * r * 0.8); } x.closePath(); const g = x.createLinearGradient(px, py - s, px, py + s); g.addColorStop(0, 'rgba(12,11,10,.55)'); g.addColorStop(0.45, 'rgba(150,145,136,.35)'); g.addColorStop(1, 'rgba(205,200,190,.42)'); x.fillStyle = g; x.fill(); }
    // fenditure: tratti spezzati che si assottigliano verso la punta
    const ramo = (px, py, a, len, w, dep) => { const n = Math.max(3, Math.round(len / 15)); for (let i = 0; i < n; i++) { const b = a + (rnd() - 0.5) * 1.5, s = len / n * (0.6 + rnd() * 0.8), qx = px + Math.cos(b) * s, qy = py + Math.sin(b) * s, lw = w * (1 - i / n * 0.8); x.strokeStyle = 'rgba(210,204,194,.20)'; x.lineWidth = lw * 0.8; x.beginPath(); x.moveTo(px + 1.3, py + 1.5); x.lineTo(qx + 1.3, qy + 1.5); x.stroke(); x.strokeStyle = 'rgba(8,7,6,.88)'; x.lineWidth = lw; x.beginPath(); x.moveTo(px, py); x.lineTo(qx, qy); x.stroke(); px = qx; py = qy; if (dep < 2 && i > 0 && rnd() < 0.16) ramo(px, py, a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.5), len * (1 - i / n) * 0.55, lw * 0.65, dep + 1); } };
    seed = 7; for (let k = 0; k < 2 + stage; k++) ramo(H, H, k * 2.4 + rnd() * 0.5, L * (0.55 + rnd() * 0.6), 2.0 + stage * 0.45, 0);
    x.globalCompositeOperation = 'destination-in'; const m = x.createRadialGradient(H, H, 0, H, H, H * 0.96); m.addColorStop(0, '#000'); m.addColorStop(0.8, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = m; x.fillRect(0, 0, N, N);
    const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  Crack.materiale = () => { if (!Crack.mat) { for (let i = 1; i <= 5; i++) Crack.tex[i] = crackTex(i); Crack.mat = new THREE.MeshStandardMaterial({ map: Crack.tex[1], roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); } return Crack.mat; };
  // le crepe seguono la forma vera della roccia o del tronco: si prendono i suoi triangoli attorno al punto colpito
  const piatto = new THREE.PlaneGeometry(1, 1);
  function suForma(res, pos, sz, dir) {
    const k = res && res.entry && G.World.kinds[res.kind]; if (!k) return null; const g = k.parts[0].geo, A = g.attributes.position, I = g.index, n = I ? I.count : A.count, m = new THREE.Matrix4().fromArray(res.entry.m), L = new V3().copy(pos).applyMatrix4(new THREE.Matrix4().copy(m).invert()), sc = m.getMaxScaleOnAxis(), r = sz * 0.75 / sc;
    const v = [new V3(), new V3(), new V3()], nn = new V3(), e1 = new V3(), rt = new V3().crossVectors(dir, new V3(0, 1, 0)).normalize(), up = new V3().crossVectors(rt, dir), sp = Math.random() * 6.28, ca = Math.cos(sp), sa = Math.sin(sp), O = [], U = [];
    for (let i = 0; i < n; i += 3) { let near = false; for (let j = 0; j < 3; j++) { const q = I ? I.getX(i + j) : i + j; v[j].fromBufferAttribute(A, q); if (v[j].distanceToSquared(L) < r * r) near = true; } if (!near) continue; for (const q of v) q.applyMatrix4(m); nn.subVectors(v[1], v[0]).cross(e1.subVectors(v[2], v[0])).normalize(); if (nn.dot(dir) > -0.08) continue;
      for (const q of v) { e1.subVectors(q, pos); const a = e1.dot(rt) / sz, b = e1.dot(up) / sz; O.push(q.x - pos.x + nn.x * 0.004, q.y - pos.y + nn.y * 0.004, q.z - pos.z + nn.z * 0.004); U.push(0.5 + a * ca - b * sa, 0.5 + a * sa + b * ca); } }
    if (O.length < 9) return null; const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(O, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); o.computeVertexNormals(); o.computeBoundingSphere(); return o;
  }
  // key: oggetto colpito · pos: punto colpito · frac: 0 integro → 1 rotto · size: metri
  Crack.hit = function (key, pos, frac, size) {
    if (!Crack.mesh) {
      Crack.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), Crack.materiale());
      Crack.mesh.renderOrder = 4; Crack.mesh.receiveShadow = true; G.scene.add(Crack.mesh);
    }
    const stage = Math.max(1, Math.min(5, Math.ceil(frac * 5)));
    if (key !== Crack.key) { Crack.key = key; Crack.mesh.position.copy(pos).addScaledVector(P.lookDir(_o), -0.04); Crack.mesh.rotation.set(0, 0, Math.random() * 6.28); Crack.sz = size; if (Crack.mesh.geometry !== piatto) Crack.mesh.geometry.dispose(); const f = suForma(key, pos, size * 1.25, P.lookDir(new V3())); Crack.forma = !!f; Crack.mesh.geometry = f || piatto; if (f) { Crack.mesh.position.copy(pos); Crack.mesh.rotation.set(0, 0, 0); Crack.mesh.scale.setScalar(1); } }
    const m = Crack.mesh; m.material.map = Crack.tex[stage]; m.material.opacity = 1; m.visible = true;
    if (!Crack.forma) { m.quaternion.copy(P.cam.quaternion); m.rotateZ(Crack.spin = (Crack.spin || Math.random() * 6.28)); m.scale.setScalar(Crack.sz * (0.6 + frac * 0.4)); }
    Crack.t = 6; Crack.shake = 0.18;
  };
  Crack.clear = function () { Crack.key = null; if (Crack.mesh) Crack.mesh.visible = false; };
  Crack.update = function (dt) { if (!Crack.mesh || !Crack.mesh.visible) return; Crack.t -= dt; if (Crack.t < 1) Crack.mesh.material.opacity = Math.max(0, Crack.t); if (Crack.t <= 0) Crack.clear(); };

  /* ---------------- AZIONE PRIMARIA (colpire) ---------------- */
  P.primary = function () {
    const it = P.held(), toolId = it ? it.id : null, tool = G.toolClass(toolId), pow = G.toolPower(toolId);
    if (G.Sea && G.Sea.station) { G.Sea.stationFire(P); P.actionCd = 0.3; return; }
    if (P.boat && P.helm && G.Sea && G.Sea.broadside(P)) { P.actionCd = 0.4; return; }
    if (P.boat && !P.helm && G.Sea && (!P.held() || P.held().id === 'munizioni') && G.Sea.fireCannonNear(P)) { P.actionCd = 0.4; return; }
    if (G.Music && G.Music.play(P)) return;
    if (tool === 'arco') return; // l'arco si tende tenendo premuto (vedi combat.js)
    if (tool === 'pistola' || tool === 'pistola_capitano') { if (!P.boat || !P.helm) G.Combat.fire(P, tool); P.actionCd = 0.3; return; }
    const W = G.ITEMS[toolId] || {};
    P.swingT = 1; P.actionCd = (W.cd || (tool === 'ascia' || tool === 'piccone' || tool === 'coltello' ? 0.42 : 0.55)) * (W.dmg ? G.Skills.less('spada', 0.006) : 1);
    if (tool === 'pala' && G.Treasure && G.Treasure.dig()) return;
    // ascia, piccone, zappa e coltello: il gesto si carica e l'effetto arriva quando l'attrezzo tocca
    const ge = G.Gesti.di(toolId);
    if (ge) {
      const t0 = P.target, vel = tool === 'coltello' ? 1 : tool === 'piccone' && !t0 ? Math.min(1.7, 1.25 * Math.sqrt(pow)) : 1.15; P.actionCd = ge.cd / vel;
      G.Gesti.parte(P, ge, () => { const cd = P.actionCd, sw = P.swingT; if (!P.target && t0 && t0.t !== undefined && t0.kind === 'res' && t0.res.hp > 0) P.target = t0; const r = colpisci(toolId, tool, pow, W); P.actionCd = cd; P.swingT = sw; if (r) G.Gesti.tocca(P, r); }, vel);
      return;
    }
    colpisci(toolId, tool, pow, W);
  };
  // quello che succede quando il colpo arriva; restituisce quanto è duro ciò che si è toccato (per il contraccolpo)
  function colpisci(toolId, tool, pow, W) {
    const tg = P.target;
    // piccone e pala sul terreno (senza bersagli davanti): si scava
    // mira più precisa: si scava anche se davanti c'è uno sperone di roccia, o se il terreno colpito è più vicino del bersaglio
    let digOK = !tg;
    if (!digOK && (tool === 'piccone' || tool === 'pala') && G.Dig) {
      P.lookDir(_dir); const gt = G.Dig.raycast(P.cam.position, _dir, 4.6);
      if (gt >= 0 && ((tg.kind === 'res' && tg.res.type === 'cliff') || (tg.t !== undefined && gt < tg.t - 0.15))) digOK = true;
    }
    if ((tool === 'piccone' || tool === 'pala') && digOK && G.Dig) { if (G.Dig.dig(P, tool, pow)) { P.actionCd = (tool === 'pala' ? 0.5 : 0.45) / Math.sqrt(pow); return 0.9; } }
    const melee = (W.dmg || (tool === 'coltello' ? 2.5 : tool === 'ascia' ? 2 : tool === 'piccone' ? 1.5 : 1)) * (W.dmg ? G.Skills.mul('spada', 0.02) : 1);
    const swordXP = () => { if (W.dmg) G.Skills.add('spada', 2); };
    // tentacoli del Kraken o fiancata pirata a portata di spada
    if (G.Sea && G.Sea.enc.length) { P.lookDir(_dir); const sh = G.Sea.raycast(P.cam.position, _dir, 4); if (sh && (!tg || sh.t < (tg.t || 9))) { G.Sea.hitEnc(sh.enc, melee * 4, P.cam.position.clone().addScaledVector(_dir, sh.t)); swordXP(); return; } }
    if (G.Demo && (!tg || tg.t > 1.2) && (tool === 'piccone' || tool === 'ascia' || G.creative())) { P.lookDir(_dir); const reach = tg ? tg.t : 4; if (G.Demo.hit(P, tool, pow, P.cam.position, _dir, reach)) return 0.9; }
    if (!tg) return;
    if (tg.kind === 'res') { const k = tg.res.type; hitResource(tg.res, tool, pow); return k === 'rock' || k === 'cliff' ? 1 : k === 'tree' || k === 'wood' ? 0.8 : 0; }
    else if (tg.kind === 'remote') { G.Net.hit(tg.remote, Math.round(melee * 4)); swordXP(); }
    else if (tg.kind === 'animal') { G.Entities.hit(tg.ent, melee, P); swordXP(); if (G.Audio && W.dmg) G.Audio.hit('soft'); }
    else if (tg.kind === 'npc') { G.UI.toast(`${tg.npc.def.name}: «Ehi! Metti giù quell’arma!»`); }
    else if (tg.kind === 'boat' && tg.boat.free && !tg.boat.sunk) { G.FreeBoat.hit(P, tg.boat); }
    else if (tg.kind === 'piece') {
      const p = tg.piece;
      if (p.t === 'campo') { G.Campi.hit(P, p); return; }
      if (p.gen && G.Lockpick && G.Lockpick.locked(p)) { G.UI.toast('Questo forziere è chiuso a chiave'); return; } p.hp = (p.hp === undefined ? (G.Build.isStone && G.Build.isStone(p.t) ? 6 : 3) : p.hp) - (tool === 'ascia' ? 1.5 : tool === 'piccone' ? 1.5 * pow : 1);
      { const st = G.Build.isStone && G.Build.isStone(p.t); schegge(st ? 'pietra' : 'legno', tg.t, { col: [0.19, 0.17, 0.15], ferro: st && tool === 'piccone' && pow > 1.2, n: 0.8 }); }
      { const mx = G.Build.isStone && G.Build.isStone(p.t) ? 6 : 3; if (p.hp > 0) Crack.hit(p, P.cam.position.clone().addScaledVector(_dir, tg.t), 1 - p.hp / mx, 0.9); else Crack.clear(); P._shakeP = p; P._shakeT = 0.2; }
      if (G.Audio) G.Audio.hit('wood');
      if (p.hp <= 0) {
        if (p.inv) for (const s of p.inv) if (s) P.give(s.id, s.n, true);
        if (p.cook) { if (p.cook.in) P.give(p.cook.in.id, p.cook.in.n, true); if (p.cook.out) P.give(p.cook.out.id, p.cook.out.n, true); if (p.cook.fuel) P.give(p.cook.fuel.id, p.cook.fuel.n, true); }
        if (G.pieceKind(p.t) === 'muro_porta') { const door = G.Build.pieces.find((d) => d.t === 'porta' && Math.hypot(d.x - p.x, d.z - p.z) < 0.1 && Math.abs(d.y - p.y) < 0.1); if (door) { G.Build.remove(door); P.give('porta', 1, true); } }
        if (G.Net && G.Net.on) G.Net.send({ t: 'bdel', id: p.id });
        if (p.gen) { G.state.removed.add('gp:' + p.id); if (G.Net && G.Net.on) G.Net.send({ t: 'rm', id: 'gp:' + p.id }); }
        G.Build.remove(p); P._popPos = { x: p.x, y: p.y + 0.3, z: p.z }; P.give(p.t, 1); P._popPos = null; G.saveSoon();
      }
      return 0.8;
    }
  }
  // schegge nel punto colpito: sull'albero l'ascia entra di fianco, quindi i trucioli saltano dal lato del colpo
  const _hp = new V3(), _ho = new V3();
  function schegge(tipo, t, o) {
    P.lookDir(_ho); _hp.copy(P.cam.position).addScaledVector(_ho, Math.max(0.4, t - 0.04)); _ho.multiplyScalar(-1); _ho.y = Math.max(_ho.y, 0) + 0.15;
    if (o && o.res) { const r = o.res, a = Math.atan2(P.pos.x - r.x, P.pos.z - r.z) + (o.lato ? 0.75 : 0), R = r.r * 0.95; _hp.x = r.x + Math.sin(a) * R; _hp.z = r.z + Math.cos(a) * R; _hp.y = G.clamp(_hp.y, r.y + 0.25, r.y + 2.4); _ho.set(Math.sin(a + 0.35), 0.2, Math.cos(a + 0.35)); }
    G.Schegge.colpo(tipo, _hp, _ho, Object.assign({ dopo: G.Gesti.di(P.held() && P.held().id) ? 0 : 0.09 }, o));
  }
  function hitResource(res, tool, pow) {
    P._popPos = { x: res.x, y: res.y + Math.min(1.0, (res.height || 1) * 0.4), z: res.z };
    try { hitResource0(res, tool, pow); } finally { P._popPos = null; }
  }
  function hitResource0(res, tool, pow) {
    pow = pow || 1;
    const hp = (n, noCrepe) => {
      if (res.hp0 === undefined) res.hp0 = res.hp;
      res.hp -= G.creative() ? 999 : n;
      const t = P.target && P.target.t !== undefined ? P.target.t : 2; const hpPos = P.cam.position.clone().addScaledVector(P.lookDir(_o), t);
      if (noCrepe) Crack.clear(); else if (res.hp > 0) Crack.hit(res, hpPos, 1 - res.hp / res.hp0, res.type === 'tree' ? Math.min(0.75, res.r * 1.7 + 0.12) : Math.min(1.5, (res.size || 0.6) * 1.3 + 0.2)); else Crack.clear();
      return res.hp <= 0;
    };
    const hitPos = new V3(res.x, res.y + Math.min(1.2, res.height * 0.5), res.z);
    if (res.type === 'tree') {
      const ax = tool === 'ascia', dmg = ax ? 1.8 * pow : 0.5, fine = res.hp <= dmg || G.creative(), cort = G.Schegge.cortecciaDi(res); let pt = null;
      if (ax) { // l'ascia entra di fianco e apre una tacca vera, che si allarga a ogni colpo
        const d = P.lookDir(_o), tt = P.target && P.target.t !== undefined ? P.target.t : 1.5;
        pt = G.Tacche.colpo(res, Math.atan2(P.pos.x - res.x, P.pos.z - res.z) + 0.75, P.cam.position.y + d.y * tt - 0.03, fine ? 0.9 : 1 - (res.hp - dmg) / (res.hp0 || res.hp));
      }
      if (pt) { G.Schegge.colpo('legno', pt.p, pt.out, { corteccia: cort, n: 1.25 }); if (fine) G.Schegge.colpo('legno', pt.p, pt.out, { corteccia: cort, rotto: true, dopo: 0.06 }); }
      else { const o = { res, lato: ax, corteccia: cort, n: ax ? 1 : 0.4 }; schegge('legno', 0, o); if (fine) schegge('legno', 0, Object.assign({ rotto: true, dopo: 0.06 }, o)); }
      if (ax && !fine && res.sub !== 'palm' && res.sub !== 'secco') G.Schegge.colpo('foglie', new V3(res.x + (Math.random() - 0.5) * 2.4, res.y + Math.min(4.5, res.height * 0.6), res.z + (Math.random() - 0.5) * 2.4), new V3(0, -0.2, 0), { n: 0.6, picc: 0.5, col: [0.16, 0.28, 0.07] });
      if (G.Audio) G.Audio.hit('wood');
      if (hp(dmg, !!pt)) fellTree(res);
      else if (tool !== 'ascia' && res.hp < 4 && !res.warned) { res.warned = true; G.UI.toast('Con un’ascia faresti molto prima'); }
    } else if (res.type === 'rock') {
      // le pietre grosse e le vene di minerale si rompono solo col piccone
      if ((res.size > 0.7 || res.vein) && tool !== 'piccone') {
        if (G.Audio) G.Audio.hit('stone');
        if (!P._rockTip || performance.now() - P._rockTip > 4000) { P._rockTip = performance.now(); G.UI.toast(res.vein ? 'Per estrarre il minerale serve un piccone' : 'Questa pietra è troppo grossa: serve un piccone', 'warn'); }
        return;
      }
      { const pk = tool === 'piccone', o = { col: res.obs ? [0.03, 0.025, 0.05] : G.Schegge.pietraA(res.x, res.z), minerale: G.Schegge.minerale(res.ore), ferro: pk && pow > 1.2, n: pk ? 1 : 0.4 }, t = P.target && P.target.t !== undefined ? P.target.t : 2; schegge('pietra', t, o); if (res.hp <= (pk ? 2 * pow : 0.5) || G.creative()) schegge('pietra', t, Object.assign({ rotto: true, dopo: 0.10 }, o)); }
      if (G.Audio) G.Audio.hit('stone');
      if (hp(tool === 'piccone' ? 2 * pow : 0.5)) { G.World.removeResource(res); P.give('pietra', res.vein ? 1 : Math.max(2, Math.round(2 + res.size * 2)));
        if (res.vein) P.give(res.ore, res.ore === 'oro_grezzo' ? 1 + (Math.random() < 0.4 ? 1 : 0) : 2 + ((Math.random() * 2) | 0));
        else if (res.ore && Math.random() < 0.7) P.give(res.ore, 1 + (Math.random() < 0.3 ? 1 : 0)); else { const rr = Math.random(), mt = G.climate(res.x, res.z).mt; if (rr < 0.12) P.give('carbone', 1); else if (rr < 0.22 + mt * 0.1) P.give('ferro_grezzo', 1); else if (rr < 0.245 + mt * 0.04) P.give('oro_grezzo', 1); }  }
    } else if (res.type === 'bush') {
      G.FX.burst(hitPos.x, res.y + 0.6, hitPos.z, [0.3, 0.5, 0.2], 10, 2);
      if (G.Audio) G.Audio.hit('leaf');
      G.World.removeResource(res); P.give('fibra', 2 + ((Math.random() * 2) | 0) + (G.Skills.chance('contadino', 0.02) ? 1 : 0)); P.give('foglie', 2); P.give('bastone', 1);
      if (res.berry) P.give('bacche', 3 + ((Math.random() * 3) | 0) + (G.Skills.chance('contadino', 0.03) ? 2 : 0));
      G.Skills.add('contadino', res.berry ? 3 : 2);
    } else if (res.type === 'grass') {
      G.FX.burst(res.x, res.y + 0.3, res.z, [0.4, 0.55, 0.2], 5, 1.5);
      G.World.removeResource(res); if (Math.random() < (tool === 'coltello' ? 1 : 0.7)) P.give('fibra', 1 + (G.Skills.chance('contadino', 0.02) ? 1 : 0)); G.Skills.add('contadino', 1);
      { const r = Math.random(), s = r < 0.18 ? 'semi_grano' : r < 0.21 ? 'semi_mais' : r < 0.235 ? 'semi_pomodoro' : r < 0.25 ? 'semi_zucca' : r < 0.275 ? 'carota' : r < 0.30 ? 'patata' : null; if (s) { P.give(s, 1); if (!P._seme) { P._seme = 1; G.UI.toast('Hai trovato qualcosa da piantare: con una zappa prepari la terra', 'good'); } } }
    } else if (res.type === 'shell') { G.World.removeResource(res); P.give('conchiglia', 1); }
    else if (res.type === 'wood') {
      // tronchi caduti, ceppi e legni portati dal mare
      schegge('legno', P.target && P.target.t !== undefined ? P.target.t : 2, { corteccia: [0.24, 0.17, 0.11], n: tool === 'ascia' ? 1 : 0.5 });
      if (G.Audio) G.Audio.hit('wood');
      if (res.sub === 'drift') { G.World.removeResource(res); P.give('bastone', 2); if (Math.random() < 0.5) P.give('tronco', 1); }
      else if (hp(tool === 'ascia' ? 1.5 * pow : 0.5)) { G.World.removeResource(res); P.give('tronco', res.sub === 'log' ? 3 : 1); if (res.sub === 'log' && Math.random() < 0.4) P.give('funghi', 1); G.FX.burst(res.x, res.y + 0.4, res.z, [0.62, 0.5, 0.36], 16, 2.5); }
    } else if (res.type === 'plant') {
      G.FX.burst(res.x, res.y + 0.3, res.z, [0.35, 0.5, 0.2], 6, 1.5);
      if (G.Audio) G.Audio.hit('leaf');
      G.World.removeResource(res);
      if (res.sub === 'mush') P.give('funghi', 2 + ((Math.random() * 2) | 0));
      else if (res.sub === 'cactus') { P.give('polpa_cactus', 2); P.give('fibra', 1); if (tool !== 'coltello' && tool !== 'ascia') { P.hurt(3); G.UI.toast('Ahi, le spine! Con il coltello è meglio', 'warn'); } }
      else if (res.sub === 'reed') { P.give('fibra', 2); if (Math.random() < 0.5) P.give('bastone', 1); }
      else { P.give('foglie', 2); P.give('fibra', 1); }
      G.Skills.add('contadino', 2); if (G.Skills.chance('contadino', 0.02)) P.give(res.sub === 'mush' ? 'funghi' : 'fibra', 1);
    }
  }
  function fellTree(res) {
    const perno = G.Tacche.cade(res); G.World.removeResource(res);
    if (perno) { // si spezza sulla tacca: la parte sopra cade dall'altra parte, il ceppo resta qualche secondo
      const away = Math.atan2(res.x - P.pos.x, res.z - P.pos.z), ax = new V3(Math.cos(away), 0, -Math.sin(away)), h = perno.position.y - res.y, fin = Math.PI / 2 + Math.atan2(h, res.height) * 0.9 - 0.04;
      G.anims.push({ t: 0, dur: 2.2, fn(k, done) {
        perno.quaternion.setFromAxisAngle(ax, Math.pow(k, 2.4) * fin);
        if (done) { const L = res.height; for (const f of [0.35, 0.6, 0.85]) G.Schegge.colpo('foglie', new V3(res.x + Math.sin(away) * L * f, res.y + 0.5, res.z + Math.cos(away) * L * f), new V3(0, 1, 0), { n: 1.3, col: [0.14, 0.27, 0.07] }); G.scene.remove(perno); G.Tacche.libera(perno); if (G.Audio) G.Audio.thud(); }
      } });
    } else cadeIntero(res);
    if (G.Audio) G.Audio.creak();
    const logs = res.sub === 'gigante' ? 7 : res.sub === 'pine' ? 4 : res.sub === 'secco' ? 1 : 3;
    P.give('tronco', logs + ((Math.random() * 2) | 0));
    P.give('bastone', 1 + ((Math.random() * 2) | 0));
    if (res.sub === 'palm') P.give('cocco', 1 + ((Math.random() * 3) | 0));
    else if (res.sub !== 'secco') P.give('foglie', 2 + ((Math.random() * 3) | 0));
  }
  function cadeIntero(res) {
    const info = G.World.treeInfo[res.kind];
    const grp = new THREE.Group();
    if (info.scanMat) { const m1 = new THREE.Mesh(info.trunk, info.scanMat); m1.castShadow = true; grp.add(m1); }
    else {
      const m1 = new THREE.Mesh(info.trunk, G.MAT.barkFor ? G.MAT.barkFor(info.leafTex) : G.MAT.bark), m2 = info.leaves ? new THREE.InstancedMesh(info.leaves, G.MAT.leaves[info.leafTex], 1) : null;
      m1.castShadow = true; grp.add(m1);
      if (m2) { const c = res.entry.c || [1, 1, 1]; m2.setMatrixAt(0, new THREE.Matrix4()); m2.setColorAt(0, new THREE.Color(1, 1, 1)); m2.instanceColor.array.set(c); m2.frustumCulled = false; m2.castShadow = true; grp.add(m2); }
    }
    const e = res.entry; const s = e.s;
    grp.position.set(res.x, res.y, res.z); grp.scale.setScalar(s);
    const pivot = new THREE.Group(); pivot.position.copy(grp.position); grp.position.set(0, 0, 0); pivot.add(grp); grp.rotation.y = e.ry;
    G.scene.add(pivot);
    const away = Math.atan2(res.x - P.pos.x, res.z - P.pos.z);
    G.anims.push({ t: 0, dur: 2.2, fn(k, done) {
      const a = Math.pow(k, 2.2) * (Math.PI / 2 - 0.08);
      pivot.rotation.set(0, 0, 0); pivot.rotateY(away); pivot.rotateX(a);
      if (done) { G.Schegge.colpo('foglie', new V3(res.x + Math.sin(away) * res.height * 0.5, res.y + 0.5, res.z + Math.cos(away) * res.height * 0.5), new V3(0, 1, 0), { n: 2.4, col: [0.14, 0.27, 0.07] }); G.scene.remove(pivot); if (G.Audio) G.Audio.thud(); }
    } });
  }

  /* ---------------- AZIONE SECONDARIA (usare) ---------------- */
  P.secondary = function () {
    const it = P.held(), id = it ? it.id : null, tg = P.target;
    if (P.placing) { G.UI.placeConfirm(); return; }
    if (G.Campi && G.Campi.use(P)) return;
    if (G.Sea && G.Sea.station && G.Sea.station.land) { G.Sea.stationLeave(P); return; }
    if (G.Mount && G.Mount.trySecondary(P)) return;
    if (!P.target && G.Music && G.Music.secondary(P)) return;
    if (G.Stealth && P.crouch && G.Stealth.steal(P)) return;
    if (P.boat && G.Boats.hatchUse(P)) return;
    if (G.Sea && P.boat && !P.helm && (!P.held() || P.held().id === 'munizioni' || !G.Build.isPlaceable(P.held().id)) && G.Sea.stationToggle(P)) return;
    if (G.FreeBoat && G.FreeBoat.cur && G.FreeBoat.tryPlace(P)) return;
    // acqua dolce di fiumi e laghi: con la ciotola si raccoglie già potabile, a mani vuote si beve
    if (id === 'ciotola' && P.aimFresh(4.5)) { P.take('ciotola', 1); P.give('ciotola_acqua', 1); if (G.Audio) G.Audio.splash(); return; }
    if (P.wantsInteract()) { P.interact(); return; }
    if (!it && !P.boat && P.aimFresh(3)) { if (P.thirst > 99) { G.UI.toast('Non hai sete'); return; } if (performance.now() - (P._drinkT || 0) < 450) return; P._drinkT = performance.now(); P.thirst = Math.min(100, P.thirst + 9); if (G.Audio) G.Audio.eat(true); return; }
    if (tg && tg.kind === 'boat' && !G.Boats.isComplete(tg.boat)) { G.UI.openBoatBuild(tg.boat); return; }
    if (id === 'libro') { G.UI.openBook(); return; }
    if (id === 'mappa_tesoro') { G.Treasure.read(it); return; }
    if (id === 'cannocchiale') return; // si guarda tenendo premuto il tasto destro
    if (it && G.ITEMS[id].cat === 'blueprint') {
      const bt = G.ITEMS[id].boat; P.known = P.known || {};
      if (P.known[bt]) { G.UI.toast('Conosci già questo progetto'); return; }
      P.known[bt] = 1; P.take(id, 1); G.UI.toast(`Hai imparato a costruire: ${G.BOAT_TPL[bt].n}! Lo trovi nel libro (B).`, 'good'); if (G.Audio) G.Audio.craft(); G.saveSoon(); return;
    }
    if (id === 'canna') { P.fishAction(); return; }
    if (id === 'ciotola') { if (aimWater(4.5)) { P.take('ciotola', 1); P.give('ciotola_salata', 1); if (G.Audio) G.Audio.splash(); } else G.UI.toast('Mira il mare vicino a te'); return; }
    if (tg && tg.kind === 'animal' && it && G.Pets && G.BREED[tg.ent.sp] && G.BREED[tg.ent.sp].includes(id) && G.Pets.feed(tg.ent, it)) return;
    if (id === 'terra' && G.Dig) { const r = G.Dig.fill(P); if (r === 'ok') { P.take('terra', 1); P.actionCd = 0.25; G.saveSoon(); } if (r) return; }
    if (id === 'torcia') { P.placeTorch(); return; }
    if (id && G.Build.isPlaceable(id)) { P.startPlacing(id); return; }
    if (it && P.consume(it)) return;
    // la mano sinistra: cibo, libro, mappe, cannocchiale e scudo (tenuto premuto)
    const L = P.equip[0], lid = L ? L.id : null;
    if (L) {
      if (G.ITEMS[lid].shield || lid === 'cannocchiale') return;
      if (lid === 'torcia') { P.placeTorch(true); return; } // la torcia in mano sinistra si appoggia lo stesso
      if (lid === 'libro') { G.UI.openBook(); return; }
      if (lid === 'mappa_tesoro') { G.Treasure.read(L); return; }
      if (P.consume(L, true)) return;
    }
    P.interact();
  };
  function aimWater(max) {
    P.lookDir(_dir); const o = P.cam.position;
    if (P.swim) return true;
    if (_dir.y >= -0.02) return false;
    const t = (G.waveHeight(o.x, o.z, G.time) - o.y) / _dir.y;
    if (t < 0 || t > max) return null;
    const x = o.x + _dir.x * t, z = o.z + _dir.z * t;
    const th = G.Build.terrainHit(o, _dir, t);
    if (th >= 0 && th < t) return null;
    return G.heightAt(x, z) < G.SEA - 0.2 ? { x, z, t } : null;
  }
  P.aimWater = aimWater;
  P.aimFresh = function (max) {
    if (!G.lakeLevelAt) return false;
    if (P.swim) return G.lakeLevelAt(P.pos.x, P.pos.z) !== null;
    P.lookDir(_dir); const o = P.cam.position; if (_dir.y >= -0.02) return false;
    for (let t = 0.3; t <= max; t += 0.15) { const x = o.x + _dir.x * t, z = o.z + _dir.z * t, y = o.y + _dir.y * t, l = G.lakeLevelAt(x, z); if (l !== null && l > 0.25 && y <= l) return G.heightAt(x, z) < l - 0.05; if (y < G.heightAt(x, z)) return false; }
    return false;
  };

  /* ---------------- E: interagire ---------------- */
  // c'è qualcosa con cui interagire davanti? (allora il tasto destro interagisce invece di usare l'oggetto in mano)
  P.wantsInteract = function () {
    const tg = P.target, it = P.held(), id = it ? it.id : null;
    if (P.boat && id === 'assi' && !P.helm) return true;
    if (P.boat) return !!(P.helm || P.inHelmZone() || (P.boat.inv && tg && tg.kind === 'boat' && tg.boat === P.boat && P.boat.parts[tg.part] && P.boat.parts[tg.part].name === 'Stiva'));
    if (!tg) return false;
    if (tg.kind === 'piece') return ['porta', 'baule', 'barile', 'forziere', 'banco', 'falo', 'letto', 'fornace', 'cannone'].includes(tg.piece.t);
    if (tg.kind === 'npc') return true;
    if (tg.kind === 'boat') return true;
    if (tg.kind === 'animal') return !!(tg.ent.def.shear && tg.ent.st && tg.ent.st.wool !== false && !(G.BREED && G.BREED[tg.ent.sp] && id && G.BREED[tg.ent.sp].includes(id)));
    if (tg.kind === 'res') return ['shell', 'grass', 'bush', 'plant'].includes(tg.res.type) || (tg.res.type === 'wood' && tg.res.sub === 'drift');
    return false;
  };
  P.interact = function () {
    { const it0 = P.held(); if (P.boat && !P.helm && it0 && it0.id === 'assi' && G.Sea) return G.Sea.repair(P, P.boat); }
    const tg = P.target;
    if (P.boat) {
      if (P.helm) { P.leaveHelm(); return; }
      if (P.boat.inv && tg && tg.kind === 'boat' && tg.boat === P.boat && (P.boat.free || (P.boat.parts[tg.part] && P.boat.parts[tg.part].name === 'Stiva'))) { G.UI.openChest(P.boat.inv, 'Stiva', { boat: P.boat }); return; }
      if (P.inHelmZone()) { P.takeHelm(); return; }
      // dalla barca si scende solo fisicamente: cammina fino al bordo e salta (o tuffati)
      if (!P._boatExitTip || performance.now() - P._boatExitTip > 8000) { P._boatExitTip = performance.now(); G.UI.toast('Per scendere: vai al bordo della barca e salta (Spazio)'); }
      return;
    }
    if (tg && tg.kind === 'piece') {
      const p = tg.piece;
      if (p.t === 'campo') { G.Campi.use(P); return; }
      if (p.t === 'porta') { p.open = !p.open; G.Build.refresh(p); if (G.Net && G.Net.on) G.Net.send({ t: 'bupd', id: p.id, open: p.open ? 1 : 0 }); if (G.Audio) G.Audio.door(); return; }
      if (p.t === 'baule' || p.t === 'forziere') {
        if (G.Lockpick && G.Lockpick.locked(p)) { if (P.crouch) G.Lockpick.start(p); else G.UI.toast('Chiuso a chiave: accovacciati (Maiusc) per scassinarlo, senza farti vedere'); return; }
        if (p.gen && G.Structures) G.Structures.openChest(p);
        else G.UI.openChest(p.inv, 'Baule', { piece: p });
        return;
      }
      if (p.t === 'barile') { if (!p.inv) p.inv = new Array(18).fill(null); G.UI.openChest(p.inv, 'Barile', { piece: p }); return; }
      if (p.t === 'banco') { G.UI.openInventory(5); return; }
      if (p.t === 'falo' || p.t === 'fornace') { G.UI.openFire(p); return; }
      if (p.t === 'letto') { P.sleep(p); return; }
      if (p.t === 'cannone' && G.Sea) { G.Sea.landToggle(P, p); return; }
    }
    if (tg && tg.kind === 'npc') { G.Quests.talk(tg.npc); return; }
    if (tg && tg.kind === 'animal' && tg.ent.def.shear) { if (G.Entities.shear(tg.ent)) return; }
    if (tg && tg.kind === 'res' && (tg.res.type === 'shell' || tg.res.type === 'grass' || tg.res.type === 'bush' || tg.res.type === 'plant' || (tg.res.type === 'wood' && tg.res.sub === 'drift'))) { hitResource(tg.res, P.held() ? P.held().id : null); return; }
    const b = (tg && tg.kind === 'boat' && tg.boat) || G.Boats.nearest(P.pos, 5);
    if (b) {
      if (b.free && b.flip) { G.FreeBoat.right(b); return; }
      if (b.free && b.sunk) { if (b.inv) G.UI.openChest(b.inv, 'Baule della barca affondata', { boat: b }); else G.UI.toast('La barca è affondata', 'warn'); return; }
      if (!G.Boats.isComplete(b)) { G.UI.openBoatBuild(b); return; }
      if (b.inv && tg && tg.kind === 'boat' && !b.free && b.parts[tg.part] && b.parts[tg.part].name === 'Stiva') { G.UI.openChest(b.inv, 'Stiva', { boat: b }); return; }
      P.boardBoat(b); return;
    }
  };
  P.boardBoat = function (b, climbed) {
    if (P.mount && G.Mount) G.Mount.dismount(P, true);
    G.Boats.rigReset(P);
    // sali nel punto del ponte più vicino a te
    P.boat = b; P.helm = false; P.cam3 = false; P.endFish(); P._boatYaw = b.yaw;
    G.Boats.worldToLocal(b, P.pos, P.local); P.local.y = b.T.deck; P.lvy = 0;
    if (b.free) G.FreeBoat.snapOn(b, P.local); else { G.Boats.clampDeck(b.T, P.local); P.local.y = G.Boats.boardY(b, P.local); }
    if (!P._boardTip || performance.now() - P._boardTip > 60000) { P._boardTip = performance.now(); G.UI.toast(`${climbed ? 'Sei salito a bordo' : 'A bordo'} · il segno dorato indica ${b.T.helmTxt.toLowerCase()}: vai lì e ${G.useHow()} per guidare`, 'good'); }
  };
  P.leaveBoat = function (silent) {
    if (P.boat) { G.Boats.lowerLights(P.boat, false); if (P.boat._cabL) P.boat._cabL.visible = false; } G.Boats.rigReset(P);
    const b = P.boat; if (!b) return;
    if (!silent && !b.anchored && !b.ai && !b.pirate && (!P._anchorTip || performance.now() - P._anchorTip > 90000)) { P._anchorTip = performance.now(); setTimeout(() => G.UI.toast('Senza ancora la barca va lentamente dove la porta il vento · torna a bordo e premi X per gettarla', ''), 400); }
    P.boat = null; P.helm = false; P._boatYaw = undefined; G.UI.setBoatHud(false);
    // cerca terra vicino ai fianchi, altrimenti in acqua
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    let best = null;
    for (let d = b.T.W / 2 + 0.8; d < b.T.W / 2 + 7 && !best; d += 0.7) for (const side of [1, -1]) {
      const x = b.x + c * d * side, z = b.z - s * d * side;
      if (G.World.groundAt(x, z) > 0.3) { best = { x, z }; break; }
    }
    if (best) P.pos.set(best.x, G.World.groundAt(best.x, best.z) + 0.1, best.z);
    else { P.pos.set(b.x + c * (b.T.W / 2 + 1), G.SEA - 1.2, b.z - s * (b.T.W / 2 + 1)); }
    P.vel.set(0, 0, 0);
    if (!silent) G.UI.toast(best ? 'Sei sceso a terra' : 'Ti sei tuffato in mare');
  };
  P.sleep = function (bed) {
    P.spawn = { x: bed.x, y: bed.y + 0.6, z: bed.z };
    const h = (G.time * 24) % 24;
    if (h > 19.5 || h < 5) {
      G.UI.fadeSleep(() => { G.time = Math.floor(G.time) + 0.27; G.UI.toast('Buongiorno! Punto di rinascita salvato', 'good'); });
    } else G.UI.toast('Punto di rinascita salvato. Puoi dormire solo di notte.', 'good');
    G.saveSoon();
  };

  /* ---------------- COSTRUZIONE ---------------- */
  P.startPlacing = function (id) { P.placing = id; };
  // la torcia si piazza subito, per terra o attaccata alla parete che guardi
  P.placeTorch = function (left) {
    P.lookDir(_dir);
    const r = G.Build.placeTorch(P.cam.position, _dir);
    if (!r.ok) { G.UI.toast(r.reason, 'warn'); return; }
    if (left && P.equip[0] && P.equip[0].id === 'torcia') { if (!G.creative()) { P.equip[0].n--; if (P.equip[0].n <= 0) P.equip[0] = null; } G.UI.refreshHotbar && G.UI.refreshHotbar(); }
    else P.take('torcia', 1);
    const piece = G.Build.add({ t: 'torcia', x: r.x, y: r.y, z: r.z, rot: r.rot, wall: r.wall });
    if (G.Net && G.Net.on) G.Net.send({ t: 'badd', p: G.Build.serializeOne(piece) });
    P.actionCd = 0.25; G.saveSoon();
  };

  /* ---------------- PESCA ---------------- */
  P.fishAction = function () {
    if (P.fish) {
      if (P.fish.bite > 0) {
        const r = Math.random();
        if (r < 0.82) P.give('pesce_crudo', 1); else if (r < 0.9) P.give('conchiglia', 1); else P.give('fibra', 1);
        G.FX.splash(P.fish.x, G.SEA, P.fish.z, 12);
        if (G.Audio) G.Audio.splash();
      } else G.UI.toast('Troppo presto: aspetta che il galleggiante affondi');
      P.endFish(); return;
    }
    P.lookDir(_dir);
    const o = P.cam.position;
    let t = -1;
    if (_dir.y < -0.03) t = (G.SEA - o.y) / _dir.y;
    if (t < 0 || t > 16) t = Math.min(10, Math.max(3, (16 * (0.4 + Math.max(0, -_dir.y)))));
    const x = o.x + _dir.x * t, z = o.z + _dir.z * t;
    if (G.heightAt(x, z) > -0.6) { G.UI.toast('Lancia la lenza in acqua più profonda'); return; }
    P.fish = { x, z, wait: 3 + Math.random() * 8, bite: 0, t: 0 };
    P.bobber.visible = true; P.line.visible = true;
    P.swingT = 1;
    G.FX.splash(x, G.SEA, z, 5);
  };
  P.endFish = function () { P.fish = null; if (P.bobber) { P.bobber.visible = false; P.line.visible = false; } };
  function updateFish(dt, t) {
    const f = P.fish; if (!f) return;
    if (Math.hypot(f.x - P.pos.x, f.z - P.pos.z) > 22) { P.endFish(); G.UI.toast('La lenza si è spezzata'); return; }
    f.t += dt;
    let dip = 0;
    if (f.bite > 0) { f.bite -= dt; dip = -0.18 + Math.sin(f.t * 30) * 0.04; if (f.bite <= 0) { f.wait = 2 + Math.random() * 6; G.UI.toast('Il pesce è scappato…'); } }
    else { f.wait -= dt; if (f.wait <= 0) { f.bite = 1.4; G.FX.splash(f.x, G.SEA, f.z, 8); G.UI.toast('Abbocca! Tasto destro!', 'good'); if (G.Audio) G.Audio.splash(); } }
    P.bobber.position.set(f.x, G.waveHeight(f.x, f.z, t) + 0.02 + dip, f.z);
    const tip = new V3(0.35, 0.55, -1.4).applyMatrix4(P.cam.matrixWorld);
    const pts = []; for (let i = 0; i <= 12; i++) { const k = i / 12; const p = tip.clone().lerp(P.bobber.position, k); p.y -= Math.sin(k * Math.PI) * 0.6; pts.push(p); }
    P.line.geometry.setFromPoints(pts);
  }

  P.serialize = () => ({ pos: [P.pos.x, P.pos.y, P.pos.z], yaw: P.yaw, pitch: P.pitch, health: P.health, hunger: P.hunger, thirst: P.thirst, inv: P.inv, sel: P.sel, spawn: P.spawn,
    quests: P.quests || [], questsDone: P.questsDone || {}, discovered: P.discovered || {}, revealed: P.revealed || {}, explored: [...(P.explored || [])], kills: P.kills || {}, rareFound: P.rareFound || {}, stats: P.stats || {}, known: P.known || {}, equip: P.equip, temp: P.temp, skills: G.Skills.serialize(), stamina: P.stamina, picked: P.picked || {}, recruited: P.recruited || {}, crew: G.Crew ? G.Crew.serialize() : null, mount: G.Mount ? G.Mount.serialize(P) : null, pw: { god: !!P.god, pc: !!P.pcreative, fly: !!P.allowFly, nn: !!P.noNeeds, gh: !!P.ghost } });
  P.resetProgress = function () { P.recruited = {}; if (G.Crew) G.Crew.clear(); P.god = P.pcreative = P.allowFly = P.noNeeds = P.ghost = false; P.quests = []; P.questsDone = {}; P.discovered = {}; P.revealed = {}; P.explored = new Set(); P.kills = {}; P.rareFound = {}; P.stats = {}; P.known = {}; };
  P.load = function (d) {
    if (!d) return;
    P.pos.set(d.pos[0], d.pos[1], d.pos[2]); P.yaw = d.yaw; P.pitch = d.pitch;
    P.health = d.health; P.hunger = d.hunger; P.thirst = d.thirst; P.inv = d.inv; P.sel = d.sel || 0; P.spawn = d.spawn || null;
    P.quests = d.quests || []; P.questsDone = d.questsDone || {}; P.discovered = d.discovered || {}; P.revealed = d.revealed || {};
    P.explored = new Set(d.explored || []); P.kills = d.kills || {}; P.rareFound = d.rareFound || {}; P.stats = d.stats || {}; P.known = d.known || {};
    P.equip = Array.isArray(d.equip) ? d.equip.slice(0, 4).concat([null, null, null, null]).slice(0, 4) : [null, null, null, null];
    if (typeof d.temp === 'number') P.temp = d.temp;
    G.Skills.load(d.skills); if (typeof d.stamina === 'number') P.stamina = d.stamina;
    if (G.Mount) G.Mount.load(P, d.mount);
    P.picked = d.picked || {}; P.recruited = d.recruited || {};
    if (G.Crew) G.Crew.load(d.crew);
    { const w = d.pw || {}; P.god = !!w.god; P.pcreative = !!w.pc; P.allowFly = !!w.fly; P.noNeeds = !!w.nn; P.ghost = !!w.gh; }
    // il libro non sta più nell'inventario: si apre con B
    P.inv = P.inv.map((st) => (st && st.id === 'libro' ? null : st)); P.equip = P.equip.map((st) => (st && st.id === 'libro' ? null : st));
    P.vmLId = undefined; P.vmId = undefined;
  };
})();
