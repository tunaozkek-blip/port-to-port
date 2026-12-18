// Kara kenarlarını (coast.js) küçük bir ikili dosyaya çevirir ve geri açar.
// Ardışık kenarlar çoğunlukla uç uca eklidir: noktalar 1e-5° hassasiyetle, farklar zigzag-varint olarak yazılır.
const Q = 1e5;
function encode(edges) {
  const out = []; let px = 0, py = 0;
  const v = n => { n = n >= 0 ? n * 2 : -n * 2 - 1; while (n >= 128) { out.push((n % 128) | 128); n = Math.floor(n / 128); } out.push(n); };
  const pt = (x, y) => { const qx = Math.round(x * Q), qy = Math.round(y * Q); v(qx - px); v(qy - py); px = qx; py = qy; };
  const NE = edges.length / 4; let e = 0, runs = 0;
  const body = [];
  while (e < NE) {
    let f = e + 1;
    while (f < NE && edges[f * 4] === edges[f * 4 - 2] && edges[f * 4 + 1] === edges[f * 4 - 1]) f++;
    v(f - e); pt(edges[e * 4], edges[e * 4 + 1]);
    for (let k = e; k < f; k++) pt(edges[k * 4 + 2], edges[k * 4 + 3]);
    e = f; runs++;
  }
  const head = Buffer.alloc(8); head.writeUInt32LE(NE, 0); head.writeUInt32LE(runs, 4);
  return Buffer.concat([head, Buffer.from(out)]);
}
function decode(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const NE = dv.getUint32(0, true), runs = dv.getUint32(4, true);
  const edges = new Float64Array(NE * 4);
  let i = 8, px = 0, py = 0, e = 0;
  const v = () => { let n = 0, m = 1, b; do { b = u8[i++]; n += (b & 127) * m; m *= 128; } while (b & 128); return n % 2 ? -(n + 1) / 2 : n / 2; };
  for (let r = 0; r < runs; r++) {
    const len = v(); px += v(); py += v();
    let x = px / Q, y = py / Q;
    for (let k = 0; k < len; k++) { px += v(); py += v(); const nx = px / Q, ny = py / Q; edges[e * 4] = x; edges[e * 4 + 1] = y; edges[e * 4 + 2] = nx; edges[e * 4 + 3] = ny; x = nx; y = ny; e++; }
  }
  return edges;
}
if (typeof module !== 'undefined') module.exports = { encode, decode };
