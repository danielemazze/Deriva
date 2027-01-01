'use strict';
/* ==========================================================
   Ossa di persone e animali.
   1) Una tabella sola: three.js manda alla scheda video una texture per ogni
      scheletro a ogni disegno della scena (decine di invii per fotogramma,
      molto lenti su Windows). Qui tutti gli scheletri scrivono nella stessa
      tabella, che parte una volta sola.
   2) Chi è fuori dall'inquadratura non si disegna (né nella scena né,
      quando non serve, nella mappa delle ombre).
   Va caricato prima che i materiali vengano preparati.
   ========================================================== */
(function () {
  const G = globalThis.G, OS = (G.Ossa = { n: 0, righe: 8, invii: 0 }), LARGA = 1024; // 1024 punti = 256 ossa per riga
  const C = THREE.ShaderChunk, k = 'skinning_pars_vertex', s = C[k], i = s.indexOf('mat4 getBoneMatrix'), j = s.indexOf('#endif', i); if (i < 0 || j < 0) return;
  // boneTextureSize qui vale: da che punto della tabella iniziano le ossa di questo corpo
  C[k] = s.slice(0, i) + `mat4 getBoneMatrix( const in float i ) { int j = int(i + 0.5) * 4 + boneTextureSize; ivec2 p = ivec2(j & ${LARGA - 1}, j >> 10);
    return mat4(texelFetch(boneTexture, p, 0), texelFetch(boneTexture, p + ivec2(1, 0), 0), texelFetch(boneTexture, p + ivec2(2, 0), 0), texelFetch(boneTexture, p + ivec2(3, 0), 0)); }
` + s.slice(j);
  let T = null, pos = 0, usate = 0, fot = -1;
  const nuova = (h) => { T = new THREE.DataTexture(new Float32Array(LARGA * h * 4), LARGA, h, THREE.RGBAFormat, THREE.FloatType); T.needsUpdate = true; OS.righe = h; pos = usate = 0; };
  const S = THREE.Skeleton.prototype, M = new THREE.Matrix4(), ID = new THREE.Matrix4();
  S.update = function () {
    const f = G.inFrame || 0; if (f && this._f === f) return; // già fatto in questo fotogramma (ombre, riflessi)
    if (f !== fot || !f) { if (f && f !== fot) { OS.n = usate; pos = usate = 0; } fot = f; }
    const b = this.bones, v = this.boneInverses, n = b.length * 4; this._f = f;
    if (!T) nuova(8);
    if (f && usate + n > LARGA * OS.righe) nuova(OS.righe * 2); // più corpi del previsto: tabella più grande (chi ha già scritto tiene la sua)
    if (pos + n > LARGA * OS.righe) pos = 0;
    const A = T.image.data; for (let q = 0, o = pos * 4; q < b.length; q++, o += 16) { M.multiplyMatrices(b[q] ? b[q].matrixWorld : ID, v[q]); M.toArray(A, o); }
    this.boneTexture = T; this.boneTextureSize = pos; pos += n; usate += n; T.needsUpdate = true;
  };
  S.computeBoneTexture = function () { this._f = -1; this.update(); return this; };
  S.dispose = function () { this.boneTexture = null; };

  // in vista? una sfera attorno al corpo, grande quanto la distanza delle ossa dalla prima
  const P = THREE.Frustum.prototype, base = P.intersectsObject, sf = new THREE.Sphere(), c = new THREE.Vector3();
  P.intersectsObject = function (o) {
    if (!o.isSkinnedMesh) return o.userData.box ? this.intersectsBox(o.userData.box) : base.call(this, o); // box: terreno e vegetazione, che stanno fermi
    const K = o.skeleton, b = K.bones; if (!b.length || !b[0]) return true; sf.center.setFromMatrixPosition(b[0].matrixWorld);
    if (!(K._rn-- > 0)) { let r = 0; for (const q of b) if (q) r = Math.max(r, c.setFromMatrixPosition(q.matrixWorld).distanceTo(sf.center)); K._r = r * 1.5 + 0.8; K._rn = 200; }
    sf.radius = K._r; return this.intersectsSphere(sf);
  };

  // copie in movimento (foglie, pesci, schegge…): si mandano solo quelle in uso, non tutto lo spazio riservato
  G.inviaCopie = function (m) {
    if (!m.count) return; const a = m.instanceMatrix; a.updateRange.count = m.count * 16; a.needsUpdate = true;
    if (m.instanceColor) { m.instanceColor.updateRange.count = m.count * 3; m.instanceColor.needsUpdate = true; }
  };
})();
