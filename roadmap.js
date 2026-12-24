// Draws a street map with road names from the files beside this page, for use where online map pictures are blocked.
// Road data: OpenStreetMap contributors (ODbL). Call roadMap(map) once Leaflet is ready.
function roadMap(map) {
  const D2 = Math.PI / 180, CELL = .5;
  const mx = lon => (lon + 180) / 360, my = lat => { const s = Math.sin(lat * D2); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) };
  // Lines are stored as short text: steps of 1/20000 of a degree.
  function dec(s) {
    let i = 0, a = 0, b = 0; const o = [];
    const rd = () => { let r = 0, m = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << m; m += 5 } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1 };
    while (i < s.length) { a += rd(); b += rd(); o.push(mx(b / 2e4), my(a / 2e4)) }
    return Float64Array.from(o);
  }
  const box = p => { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < p.length; i += 2) { if (p[i] < a) a = p[i]; if (p[i] > c) c = p[i]; if (p[i + 1] < b) b = p[i + 1]; if (p[i + 1] > d) d = p[i + 1] } return [a, b, c, d] };
  const road = r => { const p = dec(r[3]); return { c: r[0], n: r[1], f: r[2], p, b: box(p) } };
  const cells = new Map(); let PD = null, asked = false, shownP = [], have = null, main = [], land = [], lakes = [], places = [], timer;
  const get = f => fetch(f).then(r => { if (!r.ok) throw f; return r.json() });
  const poly = s => { const p = dec(s); return { p, b: box(p) } };
  // Colours of a printed road atlas. Class: 0 motorway or state highway, 1 main, 2 secondary, 3 connecting, 4 ramp, 5 street.
  const FILL = ['#f6a637', '#fbd15b', '#fde9a6', '#ffffff', '#f8cf8e', '#ffffff'], EDGE = ['#b56a10', '#c39320', '#c9b45c', '#aeb3b0', '#c08a45', '#bfc3c0'];
  const W = { 5: [1.4, 1, .7, 0, .5, 0], 7: [2.2, 1.5, .8, 0, .7, 0], 9: [3.2, 2.2, 1.4, .6, 1, 0], 11: [4.5, 3.4, 2.6, 1.5, 1.5, .5], 13: [7, 6, 5, 4, 3, 2.4], 15: [11, 10, 9, 8, 6, 6.5], 17: [18, 17, 16, 15, 9, 13], 19: [30, 28, 26, 25, 15, 22] };
  const width = (z, c) => { const a = Math.max(5, Math.min(19, z)), lo = a % 2 ? a : a - 1, hi = Math.min(19, lo + 2); return W[lo][c] + (W[hi][c] - W[lo][c]) * (a - lo) / 2 };

  const Layer = L.Layer.extend({
    onAdd(m) {
      this.cv = L.DomUtil.create('canvas', 'leaflet-zoom-animated', m.getPane('base')); this.cv.style.pointerEvents = 'none';
      m.on('moveend resize', this.draw, this); m.on('zoomanim', this.anim, this); this.draw();
    },
    anim(e) {
      const s = map.getZoomScale(e.zoom, this.z), v = map.getSize().multiplyBy(.5 + this.pad);
      L.DomUtil.setTransform(this.cv, v.multiplyBy(-s).add(map.project(this.at, e.zoom)).subtract(map._getNewPixelOrigin(e.center, e.zoom)), s);
    },
    draw() {
      const m = map, z = this.z = m.getZoom(), pad = this.pad = .45, sz = m.getSize(), dpr = Math.min(2, devicePixelRatio || 1); this.at = m.getCenter();
      const w = Math.round(sz.x * (1 + 2 * pad)), h = Math.round(sz.y * (1 + 2 * pad)), tl = m.containerPointToLayerPoint(sz.multiplyBy(-pad)).round(), cv = this.cv;
      if (cv.width != w * dpr || cv.height != h * dpr) { cv.width = w * dpr; cv.height = h * dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px' }
      L.DomUtil.setTransform(cv, tl, 1);
      const o = m.getPixelOrigin().add(tl), S = 256 * 2 ** z, g = cv.getContext('2d');
      const v = [o.x / S, o.y / S, (o.x + w) / S, (o.y + h) / S], inv = b => b[0] < v[2] && b[2] > v[0] && b[1] < v[3] && b[3] > v[1];
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.lineJoin = g.lineCap = 'round';
      g.fillStyle = '#a9d3ea'; g.fillRect(0, 0, w, h);
      const path = p => { let X = p[0] * S - o.x, Y = p[1] * S - o.y; g.moveTo(X, Y); for (let i = 2; i < p.length; i += 2) { const x = p[i] * S - o.x, y = p[i + 1] * S - o.y; if (i == p.length - 2 || Math.abs(x - X) + Math.abs(y - Y) > 1) { g.lineTo(x, y); X = x; Y = y } } };
      const area = (l, f) => { g.fillStyle = f; g.beginPath(); for (const a of l) if (inv(a.b)) { path(a.p); g.closePath() } g.fill('evenodd') };
      area(land, '#f4f1e8'); area(lakes, '#a9d3ea');
      // Which road files does this view need?
      let list = main, wait = false;
      if (z >= 11 && have) {
        const nw = m.layerPointToLatLng(tl), se = m.layerPointToLatLng(tl.add([w, h])), l = [];
        for (let a = Math.floor(-nw.lat / CELL - .1); a <= Math.floor(-se.lat / CELL + .1); a++) for (let b = Math.floor(nw.lng / CELL - .1); b <= Math.floor(se.lng / CELL + .1); b++) {
          const k = a + '_' + b; if (!have.has(k)) continue; const c = cells.get(k);
          if (c && c.length !== undefined) l.push(c);
          else { wait = true; if (!c) { const n = have.get(k), ks = [...have].filter(e => e[1] == n).map(e => e[0]); ks.forEach(q => cells.set(q, {})); get('map-' + n + '.json').then(j => { const t = new Map(ks.map(q => [q, []])); for (const r of j) t.get(r[4]).push(road(r)); t.forEach((v, q) => cells.set(q, v)); clearTimeout(timer); timer = setTimeout(() => this.draw(), 30) }).catch(() => ks.forEach(q => cells.delete(q))) } }
        }
        list = l.flat(); if (wait) list = list.concat(main);
      }
      const vis = list.filter(r => width(z, r.c) > 0 && inv(r.b)), by = [[], [], [], [], [], []]; for (const r of vis) by[r.c].push(r);
      const pass = edge => { for (const c of [5, 4, 3, 2, 1, 0]) { const lw = width(z, c); if (!by[c].length || (edge && lw < 2)) continue; g.beginPath(); for (const r of by[c]) path(r.p); g.lineWidth = edge ? lw + (z > 14 ? 2 : 1.4) : lw; g.strokeStyle = edge ? EDGE[c] : lw < 2 && c != 0 && c != 1 ? EDGE[c] : FILL[c]; g.stroke() } };
      pass(true); pass(false);
      // Names. A coarse grid stops names landing on each other.
      const used = new Set(), cl = 8, area2 = (x, y, a, b) => { const k = []; for (let i = Math.floor((x - a) / cl); i <= (x + a) / cl; i++) for (let j = Math.floor((y - b) / cl); j <= (y + b) / cl; j++) k.push(i * 4096 + j); return k };
      const free = k => !k.some(q => used.has(q)), take = k => k.forEach(q => used.add(q));
      g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineJoin = 'round';
      const put = (t, x, y, font, col) => { g.font = font; const k = area2(x, y, g.measureText(t).width / 2 + 5, 9); if (!free(k)) return; take(k); g.lineWidth = 4; g.strokeStyle = '#fffffff0'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y) };
      const on = (k, min, max = 99) => z >= min && z <= max;
      for (const [k, n, X, Y] of places) {
        const big = k == 'c' ? on(k, 5, 14) : k == 't' ? on(k, 8, 14) : k == 's' || k == 'v' ? on(k, 12) : on(k, k == 'h' ? 12 : 14); if (!big || X < v[0] || X > v[2] || Y < v[1] || Y > v[3]) continue;
        const s = k == 'c' ? 17 : k == 't' ? 15 : 13; put(n, X * S - o.x, Y * S - o.y, `700 ${s}px Barlow,sans-serif`, k == 'c' || k == 't' ? '#1d2b38' : '#4b5b6b');
      }
      // State highway numbers.
      if (z >= 8) { const gap = new Map(); g.font = '700 12px Barlow,sans-serif'; for (const r of by[0].concat(by[1])) { if (!r.f) continue; const i = (r.p.length >> 2) * 2, x = r.p[i] * S - o.x, y = r.p[i + 1] * S - o.y; if (x < 0 || y < 0 || x > w || y > h) continue; const t = r.f.split(';')[0].replace(/^SH ?/, ''); const q = gap.get(t) || []; if (q.some(a => Math.hypot(a[0] - x, a[1] - y) < 170)) continue; const a = g.measureText(t).width / 2 + 6, k = area2(x, y, a + 2, 11); if (!free(k)) continue; take(k); q.push([x, y]); gap.set(t, q); g.fillStyle = '#c4231c'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.rect(x - a, y - 9, 2 * a, 18); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.fillText(t, x, y + .5) } }
      // Street names, letter by letter along the road.
      const minZ = [11, 11, 12, 13, 99, 14], done = new Map();
      if (z >= 11) for (const c of [0, 1, 2, 3, 5]) { if (z < minZ[c]) continue;
        const fs = z >= 16 ? 14 : z >= 15 ? 13 : 12; g.font = `600 ${fs}px Barlow,sans-serif`;
        for (const r of by[c]) { if (!r.n) continue; const n = r.p.length / 2; let len = 0; const P = new Array(n), A = new Float64Array(n);
          for (let i = 0; i < n; i++) { P[i] = [r.p[2 * i] * S - o.x, r.p[2 * i + 1] * S - o.y]; if (i) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); A[i] = len }
          const tw = g.measureText(r.n).width; if (len < tw + 6) continue; const reps = Math.max(1, Math.min(60, Math.floor(len / 420)));
          for (let q = 0; q < reps; q++) { const st = (q + .5) * len / reps - tw / 2; let j = 1; const at = d => { while (j < n - 1 && A[j] < d) j++; while (j > 1 && A[j - 1] > d) j--; const a = P[j - 1], b = P[j], f = (d - A[j - 1]) / ((A[j] - A[j - 1]) || 1); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[1] - a[1], b[0] - a[0])] };
            const mid = at(st + tw / 2); if (mid[0] < -50 || mid[1] < -50 || mid[0] > w + 50 || mid[1] > h + 50) continue;
            const pr = done.get(r.n) || []; if (pr.some(a => Math.hypot(a[0] - mid[0], a[1] - mid[1]) < 260)) continue;
            const e0 = at(st), e1 = at(st + tw), back = e1[0] < e0[0]; let x = 0, bad = false, prev = null; const G = [], ks = [];
            for (const ch of r.n) { const cw = g.measureText(ch).width, d = x + cw / 2, p = at(back ? st + tw - d : st + d); x += cw; const an = p[2] + (back ? Math.PI : 0); if (prev !== null && Math.abs(Math.atan2(Math.sin(an - prev), Math.cos(an - prev))) > .6) { bad = true; break } prev = an; const k = area2(p[0], p[1], 5, 5); if (!free(k)) { bad = true; break } ks.push(k); G.push([ch, p[0], p[1], an]) }
            if (bad) continue; ks.forEach(take); pr.push(mid); done.set(r.n, pr);
            for (const f of [0, 1]) for (const [ch, X, Y, an] of G) { g.save(); g.translate(X, Y); g.rotate(an); if (f) { g.fillStyle = '#24313d'; g.fillText(ch, 0, .5) } else { g.lineWidth = 3.5; g.strokeStyle = '#ffffffe8'; g.strokeText(ch, 0, .5) } g.restore() } } } }
      // Businesses and points of interest: a coloured dot with the name under it, most important first.
      shownP = [];
      if (z >= 14 && window.loadPlaces) {
        if (!PD) { if (!asked) { asked = true; loadPlaces().then(d => { PD = d; this.draw() }).catch(() => { asked = false }) } }
        else {
          const nw = m.layerPointToLatLng(tl), se = m.layerPointToLatLng(tl.add([w, h])), Q = PD.L; let a = 0, b = Q.length; while (a < b) { const c = (a + b) >> 1; if (Q[c].y > nw.lat) a = c + 1; else b = c }
          const max = z < 15 ? 0 : z < 16 ? 2 : z < 17 ? 4 : 9, l = []; for (let i = a; i < Q.length && Q[i].y >= se.lat; i++) if (Q[i].x >= nw.lng && Q[i].x <= se.lng && PD.K[Q[i].k][2] <= max) l.push(Q[i]);
          l.sort((p, q) => PD.K[p.k][2] - PD.K[q.k][2]); const C = ['#c2590a', '#1f66b8', '#c42b3a', '#8a3fa8', '#2f7d3b', '#5a6875', '#7d8791'];
          g.font = '600 12px Barlow,sans-serif';
          for (const p of l) { const x = mx(p.x) * S - o.x, y = my(p.y) * S - o.y, t = p.n.length > 26 ? p.n.slice(0, 25) + '…' : p.n, k = area2(x, y + 8, g.measureText(t).width / 2 + 4, 15); if (!free(k)) continue; take(k); shownP.push(p);
            const c = C[PD.K[p.k][1]]; g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#ffffffee'; g.strokeText(t, x, y + 15); g.fillStyle = c; g.fillText(t, x, y + 15) }
        }
      }
    }
  });
  const layer = new Layer().addTo(map);
  // Tap a named place for its details.
  layer.place = pt => { let b = null, d = 24; for (const p of shownP) { const q = map.latLngToContainerPoint([p.y, p.x]), e = Math.hypot(q.x - pt.x, q.y - pt.y); if (e < d) { d = e; b = p } } return b };
  Promise.all([get('base.json').then(j => { land = j[0].map(poly); lakes = j[1].map(poly); places = j[2].map(p => [p[0], p[1], mx(p[3]), my(p[2])]); have = new Map(j[3]); layer.draw() }), get('roads-main.json').then(j => { main = j.map(road); layer.draw() })]).catch(() => {});
  if (document.fonts) document.fonts.ready.then(() => layer.draw());
  return layer;
}
