window.T = { fr(n, dt) { G.noRender = true; for (let i = 0; i < n; i++) G.frame(performance.now(), dt || 0.05); G.noRender = false; },
  tp(x, y, z, yaw, pitch) { const P = G.Player; P.pos.set(x, y, z); P.vel.set(0, 0, 0); P.yaw = yaw; P.pitch = pitch; G.World.update(x, z, 60000); },
  face: (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z)),
  find(fn, R) { for (let r = 10; r < (R || 900); r += 4) for (let a = 0; a < 6.28; a += 0.2) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if (fn(x, z, G.heightAt(x, z))) return [x, z]; } return null; },
  start(seed, tm) { G.startGame(true, true, { name: 'Prova', seed: seed || 'ladro3' }); G.Climate.setWeather('sereno', true, true); G.time = Math.floor(G.time) + (tm || 0.4); G.UI.toast = () => {}; G.setWind(4); for (const id of ['hud', 'hints', 'toasts']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } G.enemiesOff = true; } };
0;
T.fall = (R, F, back, sideK, up) => { const p = R.p[F.i], q = R.p[Math.min(R.p.length - 1, F.i + back)], x = q.x - q.tz * sideK, z = q.z + q.tx * sideK; T.tp(x, Math.max(G.World.groundAt(x, z), F.bot - 0.4) + (up || 0.1), z, T.face(x, z, p.x, p.z), 0); const dy = (F.top + F.bot) / 2 - (G.Player.pos.y + 1.6), d = Math.hypot(p.x - x, p.z - z); G.Player.pitch = Math.atan2(dy, d) - 0.03; G.Player.fly = true; };
T.look = (x, z, tx, tz, h, pitch) => { T.tp(x, G.World.groundAt(x, z) + (h || 0), z, T.face(x, z, tx, tz), pitch || 0); G.Player.fly = true; };
0;
