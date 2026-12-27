/* Blackstart CRM : globe satellite réaliste (WebGL), utilisé par bs-carte-map quand on dézoome en mode satellite.
 *
 * - Sphère vue de l'espace (projection orthographique) couverte de l'imagerie satellite (Esri World Imagery, ou Google
 *   si le serveur fournit une clé), puis, de près, des routes et des noms d'Esri (calques de détail). De loin, les frontières
 *   et les noms sont tracés par bs-carte-map, dans la langue du CRM.
 * - Niveau de détail tuile par tuile (arbre de tuiles) selon la taille réelle de chaque tuile à l'écran : net au centre,
 *   léger sur les bords. Tant qu'une tuile charge, on agrandit un ancêtre déjà reçu (jamais de trou), puis fondu.
 * - Océans en bleu profond, pôles, atmosphère (liseré lumineux et halo bleu), fond spatial étoilé immobile.
 * - Morphose : en zoomant, la sphère se déplie peu à peu en carte de Mercator, identique à la carte satellite plate
 *   qui prend alors le relais (bs-carte-map) : pas de saut.
 * WebGL 1, sans bibliothèque. Dessin dans un canevas hors écran que bs-carte-map recopie sous ses bulles.
 */
(function () {
  'use strict';
  if (window.bsCarteGlobe) return;

  var PI = Math.PI, TAU = PI * 2, HALF = PI / 2;
  var MAX_TEX = 160, MAX_TILES = 190, MAX_LOADS = 12, FADE = 280, RETRY = 20000;

  // ---------------------------------------------------------------- shaders
  var VS_TILE = [
    'attribute vec2 aP;',
    'uniform vec4 uTile;', // écart de longitude au centre (début, fin), Y de Mercator (haut, bas)
    'uniform vec4 uView;', // sin et cos de la latitude du centre, rayon du globe (px), échelle de Mercator (px/rad)
    'uniform vec4 uMisc;', // Y de Mercator du centre, morphose (0 globe, 1 carte), demi-largeur, demi-hauteur (px)
    'uniform vec4 uTex;', // décalage et échelle dans la texture (ancêtre)
    'varying vec2 vUV;',
    'varying float vZ;',
    'void main() {',
    '  float dl = mix(uTile.x, uTile.z, aP.x), Y = mix(uTile.y, uTile.w, aP.y);',
    '  float la = 2.0 * atan(exp(Y)) - 1.5707963268;',
    '  float cl = cos(la), sl = sin(la), cd = cos(dl);',
    '  vec3 o = vec3(cl * sin(dl), uView.y * sl - uView.x * cl * cd, uView.x * sl + uView.y * cl * cd);',
    '  vec2 g = o.xy * uView.z, m = vec2(dl, Y - uMisc.x) * uView.w;',
    '  vec2 p = mix(g, m, uMisc.y);',
    '  vZ = mix(o.z, 1.0, step(0.999, uMisc.y));',
    '  vUV = uTex.xy + aP * uTex.zw;',
    '  gl_Position = vec4(p.x / uMisc.z, p.y / uMisc.w, 0.0, 1.0);',
    '}'].join('\n');
  // Océans d'Esri (bleu-vert clair) ramenés vers le bleu profond des vues de l'espace ; un peu plus de contraste.
  var FS_TILE = [
    'uniform sampler2D uImg;',
    'uniform vec2 uFx;', // opacité, intensité de l'étalonnage (0 = image brute, comme la carte plate)
    'varying vec2 vUV;',
    'varying float vZ;',
    'void main() {',
    '  if (vZ < 0.0) discard;',
    '  vec4 c = texture2D(uImg, vUV);',
    '  if (uFx.y > 0.0) {',
    '    vec3 col = c.rgb;',
    '    float w = smoothstep(0.04, 0.16, col.b - col.r) * (1.0 - smoothstep(0.34, 0.56, col.r));',
    '    vec3 deep = col * vec3(0.36, 0.52, 0.82) + vec3(0.0, 0.01, 0.03);',
    '    col = mix(col, deep, w * uFx.y);',
    '    float l = dot(col, vec3(0.299, 0.587, 0.114));',
    '    col = mix(vec3(l), col, 1.0 + 0.10 * uFx.y);',
    '    col = mix(col, col * col * (3.0 - 2.0 * col), 0.22 * uFx.y);',
    '    c.rgb = clamp(col, 0.0, 1.0) * c.a;',
    '  }',
    '  gl_FragColor = c * uFx.x;',
    '}'].join('\n');
  var VS_QUAD = 'attribute vec2 aP;\nvoid main() { gl_Position = vec4(aP, 0.0, 1.0); }';
  // Fond : espace (dégradé et étoiles fixes) hors du disque ; océan et pôles sous les tuiles.
  var FS_BASE = [
    'uniform vec4 uA;', // largeur, hauteur (px CSS), densité de pixels, rayon du globe
    'uniform vec2 uB;', // sin et cos de la latitude du centre
    'float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }',
    'void main() {',
    '  vec2 px = vec2(gl_FragCoord.x, uA.y * uA.z - gl_FragCoord.y) / uA.z;',
    '  vec2 q = (px - uA.xy * 0.5) / uA.w;',
    '  float d2 = dot(q, q);',
    '  if (d2 <= 1.0) {',
    '    float sl = sqrt(1.0 - d2) * uB.x - q.y * uB.y;',
    '    vec3 col = sl > 0.99627 ? vec3(0.0, 0.13, 0.30) : sl < -0.99627 ? vec3(0.93, 0.95, 0.985) : vec3(0.02, 0.13, 0.30);',
    '    gl_FragColor = vec4(col, 1.0);',
    '    return;',
    '  }',
    '  float d = sqrt(d2);',
    '  vec3 sp = mix(vec3(0.028, 0.050, 0.105), vec3(0.005, 0.010, 0.024), smoothstep(1.0, 2.8, d));',
    '  vec2 cell = floor(px / 3.0);',
    '  float h = hash(cell), star = 0.0;',
    '  if (h > 0.9936) {',
    '    vec2 c = (cell + 0.25 + 0.5 * vec2(hash(cell + 17.1), hash(cell + 41.7))) * 3.0;',
    '    float b = hash(cell + 7.3);',
    '    star = (0.22 + 0.78 * b * b) * (1.0 - smoothstep(0.0, 0.85 + 0.7 * b, length(px - c)));',
    '  }',
    '  gl_FragColor = vec4(sp + vec3(0.80, 0.87, 1.0) * star, 1.0);',
    '}'].join('\n');
  // Atmosphère : voile clair vers le bord du disque, liseré lumineux et halo bleu au-delà.
  var FS_ATMO = [
    'uniform vec4 uA;',
    'uniform float uT;',
    'void main() {',
    '  vec2 px = vec2(gl_FragCoord.x, uA.y * uA.z - gl_FragCoord.y) / uA.z;',
    '  float d = length((px - uA.xy * 0.5) / uA.w);',
    '  float th = max(3.0, uA.w * 0.032);',
    '  vec4 o;',
    '  if (d < 1.0) {',
    '    float h = pow(1.0 - sqrt(1.0 - d * d), 3.6) * 0.62;',
    '    o = vec4(vec3(0.55, 0.76, 1.0) * h, h);',
    '  } else {',
    '    float e = (d - 1.0) * uA.w;',
    '    float g = 0.78 * exp(-e / th) + 0.22 * exp(-e / (th * 5.0));',
    '    vec3 c = mix(vec3(0.62, 0.81, 1.0), vec3(0.12, 0.32, 0.88), clamp(e / (th * 2.5), 0.0, 1.0));',
    '    o = vec4(c * g, g);',
    '  }',
    '  gl_FragColor = o * (1.0 - uT);',
    '}'].join('\n');

  // ---------------------------------------------------------------- projection (identique au shader)
  function proj(v, dl, Y) {
    var la = 2 * Math.atan(Math.exp(Y)) - HALF, cl = Math.cos(la), sl = Math.sin(la), cd = Math.cos(dl);
    var ox = cl * Math.sin(dl), oy = v.c0 * sl - v.s0 * cl * cd, oz = v.s0 * sl + v.c0 * cl * cd;
    var gx = ox * v.S, gy = oy * v.S, mx = dl * v.K, my = (Y - v.Y0) * v.K;
    return [v.W / 2 + gx + (mx - gx) * v.t, v.H / 2 - (gy + (my - gy) * v.t), v.t >= 0.999 ? 1 : oz];
  }
  function seg(a, b) { return a[2] > 0 || b[2] > 0 ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; }
  // Tuile (z, x, y) : visible ? taille à l'écran (px CSS, le plus grand côté, raccourci compris) ?
  function measure(v, z, x, y) {
    var n = 1 << z, L0 = x / n * TAU - PI, L1 = (x + 1) / n * TAU - PI, Yt = PI - y / n * TAU, Yb = PI - (y + 1) / n * TAU;
    var mid = (L0 + L1) / 2 - v.lon0, off = -TAU * Math.round(mid / TAU), d0 = L0 - v.lon0 + off, d1 = L1 - v.lon0 + off;
    var m = z <= 3 ? 4 : 2, P = [], front = false, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, i, j;
    for (j = 0; j <= m; j++) for (i = 0; i <= m; i++) {
      var p = proj(v, d0 + (d1 - d0) * i / m, Yt + (Yb - Yt) * j / m);
      P.push(p);
      if (p[2] > -0.03) { front = true; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    }
    if (!front || x1 < -4 || x0 > v.W + 4 || y1 < -4 || y0 > v.H + 4) return null;
    var size = 0;
    for (j = 0; j <= m; j++) {
      var a = 0, b = 0;
      for (i = 0; i < m; i++) { a += seg(P[j * (m + 1) + i], P[j * (m + 1) + i + 1]); b += seg(P[i * (m + 1) + j], P[(i + 1) * (m + 1) + j]); }
      size = Math.max(size, a, b);
    }
    var c = P[(m >> 1) * (m + 1) + (m >> 1)];
    return { z: z, x: x, y: y, d0: d0, d1: d1, Yt: Yt, Yb: Yb, size: size, cd: Math.hypot(c[0] - v.W / 2, c[1] - v.H / 2) };
  }
  // Tuiles à dessiner : on part du niveau 2 et on subdivise tant qu'une tuile s'affiche plus grande que le seuil.
  function select(v, thr, maxZ) {
    var list = [], x, y;
    for (y = 0; y < 4; y++) for (x = 0; x < 4; x++) { var t0 = measure(v, 2, x, y); if (t0) list.push(t0); }
    for (var pass = 0; pass < 24; pass++) {
      var next = [], split = false;
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        if (t.size > thr && t.z < maxZ && next.length + (list.length - i) + 3 <= MAX_TILES) {
          for (var c = 0; c < 4; c++) { var ct = measure(v, t.z + 1, t.x * 2 + (c & 1), t.y * 2 + (c >> 1)); if (ct) next.push(ct); }
          split = true;
        } else next.push(t);
      }
      list = next;
      if (!split) break;
    }
    return list;
  }
  function url(L, z, x, y) { return L.url.replace('{z}', z).replace('{x}', x).replace('{y}', y); }

  // ---------------------------------------------------------------- rendu
  function create(onDirty) {
    var cv = document.createElement('canvas'), gl = null;
    var opts = { alpha: false, antialias: true, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: true };
    try { gl = cv.getContext('webgl', opts) || cv.getContext('experimental-webgl', opts); } catch (e) { gl = null; }
    if (!gl) return null;
    var hp = gl.getShaderPrecisionFormat && gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
    var FP = 'precision ' + (hp && hp.precision > 0 ? 'highp' : 'mediump') + ' float;\n';

    function shader(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) { if (window.console) console.warn('[globe]', gl.getShaderInfoLog(s)); return null; }
      return s;
    }
    function program(vs, fs) {
      var a = shader(gl.VERTEX_SHADER, 'precision highp float;\n' + vs), b = shader(gl.FRAGMENT_SHADER, FP + fs);
      if (!a || !b) return null;
      var p = gl.createProgram();
      gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      var u = {}, nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (var i = 0; i < nu; i++) { var info = gl.getActiveUniform(p, i); u[info.name] = gl.getUniformLocation(p, info.name); }
      return { p: p, u: u };
    }
    var P = { tile: program(VS_TILE, FS_TILE), base: program(VS_QUAD, FS_BASE), atmo: program(VS_QUAD, FS_ATMO) };
    if (!P.tile || !P.base || !P.atmo) return null;
    var aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    var maxAniso = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 0;

    // Maillages : une grille par finesse, partagée par toutes les tuiles (le shader la pose sur la sphère).
    function grid(n) {
      var v = new Float32Array((n + 1) * (n + 1) * 2), idx = new Uint16Array(n * n * 6), i = 0, x, y;
      for (y = 0; y <= n; y++) for (x = 0; x <= n; x++) { v[i++] = x / n; v[i++] = y / n; }
      i = 0;
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
        var a = y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
        idx[i++] = a; idx[i++] = c; idx[i++] = b; idx[i++] = b; idx[i++] = c; idx[i++] = d;
      }
      var vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
      var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      return { vb: vb, ib: ib, count: idx.length };
    }
    var GRIDS = { 8: grid(8), 16: grid(16), 32: grid(32) };
    var quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);

    var cache = new Map(), wanted = [], loading = 0, frameNo = 0, now = 0, busy = false, lost = false, dead = false, fade = FADE;
    cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; if (!dead) onDirty(); });

    // ---- textures (cache LRU, chargements limités et prioritaires)
    function upload(img) {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      var pot = !(img.width & (img.width - 1)) && !(img.height & (img.height - 1));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (pot) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        if (maxAniso > 1) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return t;
    }
    function load(e) {
      var img = new Image();
      img.crossOrigin = 'anonymous'; img.decoding = 'async';
      img.onload = function () {
        loading--;
        if (dead) return;
        if (lost) { cache.delete(e.url); return; }
        try { e.tex = upload(img); e.state = 1; } catch (x) { e.state = 2; }
        e.at = performance.now();
        onDirty();
      };
      img.onerror = function () { loading--; if (dead) return; e.state = 2; e.at = performance.now(); onDirty(); };
      img.src = e.url;
    }
    // Tuile demandée pour cette image : l'entrée du cache (touchée) ou null, mise alors en file d'attente.
    function want(u, prio, pin) {
      var e = cache.get(u);
      if (e && e.state === 2 && now - e.at > RETRY) { cache.delete(u); e = null; }
      if (e) { e.used = frameNo; if (pin) e.pin = true; return e; }
      wanted.push({ u: u, prio: prio, pin: pin });
      return null;
    }
    function startLoads() {
      wanted.sort(function (a, b) { return a.prio - b.prio; });
      for (var i = 0; i < wanted.length && loading < MAX_LOADS; i++) {
        var w = wanted[i];
        if (cache.has(w.u)) continue;
        var e = { url: w.u, tex: null, state: 0, used: frameNo, at: 0, pin: !!w.pin };
        cache.set(w.u, e); loading++; load(e);
      }
      wanted = [];
    }
    function evict() {
      if (cache.size <= MAX_TEX) return;
      var old = [];
      cache.forEach(function (e) { if (!e.pin && e.state !== 0 && e.used < frameNo) old.push(e); });
      old.sort(function (a, b) { return a.used - b.used; });
      for (var i = 0; i < old.length && cache.size > MAX_TEX * 0.85; i++) { if (old[i].tex) gl.deleteTexture(old[i].tex); cache.delete(old[i].url); }
    }

    // ---- dessin
    function useQuad(p) { gl.useProgram(p.p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
    var curGrid = null;
    function drawPatch(t, tex, ox, oy, sc, alpha, grade) {
      var g = GRIDS[t.z <= 2 ? 32 : t.z === 3 ? 16 : 8];
      if (g !== curGrid) {
        curGrid = g;
        gl.bindBuffer(gl.ARRAY_BUFFER, g.vb); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, g.ib);
      }
      gl.uniform4f(P.tile.u.uTile, t.d0, t.Yt, t.d1, t.Yb);
      gl.uniform4f(P.tile.u.uTex, ox, oy, sc, sc);
      gl.uniform2f(P.tile.u.uFx, alpha, grade);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.drawElements(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0);
    }
    // Une tuile : sa texture si reçue (en fondu les premiers instants), sinon l'ancêtre le plus proche déjà reçu.
    function drawTile(L, t, base, alpha, grade) {
      var prio = t.z * 100 + t.cd / 50, own = want(url(L, t.z, t.x, t.y), prio, base && t.z <= 2);
      var a = own && own.state === 1 ? (fade ? Math.min(1, (now - own.at) / fade) : 1) : 0;
      if (a < 1) {
        if (a > 0) busy = true;
        for (var up = 1; up <= Math.min(t.z, base ? 10 : 1); up++) {
          var e = cache.get(url(L, t.z - up, t.x >> up, t.y >> up));
          if (e && e.state === 1) {
            e.used = frameNo;
            var f = 1 << up;
            drawPatch(t, e.tex, (t.x - (t.x >> up) * f) / f, (t.y - (t.y >> up) * f) / f, 1 / f, alpha, grade);
            break;
          }
        }
        if (base && t.z > 2) want(url(L, 2, t.x >> (t.z - 2), t.y >> (t.z - 2)), -1, true);
      }
      if (a > 0) drawPatch(t, own.tex, 0, 0, 1, alpha * a, grade);
    }

    // v : { W, H, dpr, lon0, lat0 (radians), S (rayon du globe, px), K (échelle de Mercator, px/rad), Y0, t, layers, still }
    function render(v) {
      if (lost || dead) return { ok: false };
      now = performance.now(); frameNo++; busy = false; curGrid = null; fade = v.still ? 0 : FADE; // « Réduire les animations » : pas de fondu
      var Wp = Math.max(1, Math.round(v.W * v.dpr)), Hp = Math.max(1, Math.round(v.H * v.dpr));
      if (cv.width !== Wp || cv.height !== Hp) { cv.width = Wp; cv.height = Hp; }
      gl.viewport(0, 0, Wp, Hp);
      v.s0 = Math.sin(v.lat0); v.c0 = Math.cos(v.lat0);

      gl.disable(gl.BLEND);
      useQuad(P.base);
      gl.uniform4f(P.base.u.uA, v.W, v.H, v.dpr, v.S);
      gl.uniform2f(P.base.u.uB, v.s0, v.c0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P.tile.p);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(P.tile.u.uImg, 0);
      gl.uniform4f(P.tile.u.uView, v.s0, v.c0, v.S, v.K);
      gl.uniform4f(P.tile.u.uMisc, v.Y0, v.t, v.W / 2, v.H / 2);
      var zCss = Math.log2(TAU * v.K / 256);
      v.layers.forEach(function (L, i) {
        // Photo : texels à la taille des pixels physiques, tuile par tuile. Noms : un seul niveau pour tout l'écran, celui de la
        // carte plate ; deux niveaux côte à côte coupaient les noms au bord des tuiles.
        var max = L.max || 18, list = L.detail ? select(v, 0, Math.max(0, Math.min(max, Math.round(zCss)))) : select(v, L.dpr ? 256 * 1.25 / v.dpr : 256 * Math.SQRT2, max);
        var base = i === 0, grade = base ? 1 - v.t : 0;
        for (var j = 0; j < list.length; j++) drawTile(L, list[j], base, L.alpha || 1, grade);
      });
      curGrid = null;

      if (v.t < 1) {
        useQuad(P.atmo);
        gl.uniform4f(P.atmo.u.uA, v.W, v.H, v.dpr, v.S);
        gl.uniform1f(P.atmo.u.uT, v.t);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      startLoads(); evict();
      return { ok: true, busy: busy };
    }
    function destroy() {
      dead = true;
      cache.forEach(function (e) { if (e.tex && !lost) gl.deleteTexture(e.tex); });
      cache.clear();
      var ext = gl.getExtension('WEBGL_lose_context');
      if (ext && !lost) ext.loseContext();
      cv.width = cv.height = 1;
    }
    return { canvas: cv, render: render, ok: function () { return !lost && !dead; }, destroy: destroy };
  }

  window.bsCarteGlobe = { create: create };
})();
