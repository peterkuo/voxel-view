// Original MUJI-inspired isometric wooden cube icon generator (zero dependencies).
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([u32(data.length), input, u32(crc32(input))]);
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    const hit = ((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi);
    if (hit) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function cubePolys(cx, cy, r) {
  const h = r * 0.52;
  const vTop = [cx, cy - r * 1.12];
  const vLeft = [cx - r * 0.9, cy - r * 1.12 + h];
  const vRight = [cx + r * 0.9, cy - r * 1.12 + h];
  const vMid = [cx, cy - r * 1.12 + h * 2];
  const vBotLeft = [cx - r * 0.9, cy + r * 0.08 + h * 0.65];
  const vBotRight = [cx + r * 0.9, cy + r * 0.08 + h * 0.65];
  const vBot = [cx, cy + r * 0.08 + h * 1.65];
  return [
    { poly: [vTop, vRight, vMid, vLeft], color: [0xe6, 0xce, 0xaa] },
    { poly: [vLeft, vMid, vBot, vBotLeft], color: [0xcf, 0xa7, 0x7b] },
    { poly: [vMid, vRight, vBotRight, vBot], color: [0xad, 0x83, 0x57] }
  ];
}

function blend(dst, src, a) {
  return [
    Math.round(dst[0] * (1 - a) + src[0] * a),
    Math.round(dst[1] * (1 - a) + src[1] * a),
    Math.round(dst[2] * (1 - a) + src[2] * a)
  ];
}

function renderIcon(size) {
  const bg = [0xf4, 0xf1, 0xea];
  const edge = [0x6e, 0x4f, 0x32];
  const gold = [0xc8, 0x97, 0x2e];
  const r = size * 0.21;
  // Arrange a tidy 3-block L-corner cluster inspired by a wooden puzzle toy
  const dx = r * 0.9;
  const dy = r * 0.52;
  const vz = r * 1.12;
  const ox = size * 0.5;
  const oy = size * 0.56;

  // Painter order: back -> bottom-front -> top-left
  const cubes = [
    cubePolys(ox - dx * 0.55, oy - dy * 0.55, r),
    cubePolys(ox + dx * 0.45, oy + dy * 0.45, r),
    cubePolys(ox - dx * 0.55, oy - dy * 0.55 - vz * 0.98, r)
  ];

  // Subtle rounded-square base tray line behind blocks
  const trayPoly = [
    [ox, oy - dy * 1.9],
    [ox + dx * 2.15, oy + dy * 0.25],
    [ox, oy + dy * 2.4],
    [ox - dx * 2.15, oy + dy * 0.25]
  ];
  const strokeW = Math.max(1.2, size * 0.014);
  const trayW = Math.max(1.2, size * 0.016);

  const data = Buffer.alloc((size * 3 + 1) * size);
  const samples = 2; // 2x2 supersampling for crisp edges
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let sr = 0, sg = 0, sb = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples;
          const py = y + (sy + 0.5) / samples;
          let col = bg;

          if (pointInPoly(px, py, trayPoly)) {
            col = [0xeb, 0xe4, 0xd7];
          }
          for (let i = 0; i < 4; i++) {
            const p1 = trayPoly[i], p2 = trayPoly[(i + 1) % 4];
            if (distToSegment(px, py, p1[0], p1[1], p2[0], p2[1]) < trayW) {
              col = blend(col, gold, 0.85);
            }
          }

          for (const faces of cubes) {
            for (const f of faces) {
              if (pointInPoly(px, py, f.poly)) {
                col = f.color;
              }
              for (let i = 0; i < f.poly.length; i++) {
                const p1 = f.poly[i], p2 = f.poly[(i + 1) % f.poly.length];
                if (distToSegment(px, py, p1[0], p1[1], p2[0], p2[1]) < strokeW * 0.65) {
                  col = blend(col, edge, 0.55);
                }
              }
            }
          }
          sr += col[0]; sg += col[1]; sb += col[2];
        }
      }
      const n = samples * samples;
      const idx = y * (size * 3 + 1) + 1 + x * 3;
      data[idx] = Math.round(sr / n);
      data[idx + 1] = Math.round(sg / n);
      data[idx + 2] = Math.round(sb / n);
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([u32(size), u32(size), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const file = `icons/app-${n}.png`;
  if (!existsSync(file)) writeFileSync(file, renderIcon(n));
}
console.log('Icons ready.');
