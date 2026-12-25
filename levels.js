'use strict';

const GRID_SIZE = 5;
const TOTAL_CELLS = GRID_SIZE * GRID_SIZE * GRID_SIZE; // 125
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Coordinates: x (0 left -> 4 right), y (0 floor -> 4 top), z (0 back -> 4 front)
const LEVELS = [
  { id: 1, key: 'lvl1', blocks: [[2, 0, 2]] },
  { id: 2, key: 'lvl2', blocks: [[1, 0, 2], [2, 0, 2], [2, 1, 2]] },
  { id: 3, key: 'lvl3', blocks: [[1, 0, 1], [1, 0, 2], [1, 0, 3], [2, 0, 3]] },
  { id: 4, key: 'lvl4', blocks: [[1, 0, 2], [2, 0, 2], [2, 1, 2], [3, 0, 2], [3, 1, 2], [3, 2, 2]] },
  { id: 5, key: 'lvl5', blocks: [[1, 0, 1], [1, 1, 1], [1, 2, 1], [1, 0, 2], [1, 1, 2], [2, 0, 2]] },
  { id: 6, key: 'lvl6', blocks: [[1, 0, 2], [1, 1, 2], [1, 2, 2], [2, 2, 2], [3, 0, 2], [3, 1, 2], [3, 2, 2]] },
  { id: 7, key: 'lvl7', blocks: [[1, 0, 1], [1, 1, 1], [1, 0, 2], [2, 0, 2], [3, 0, 2], [3, 1, 2], [3, 2, 2]] },
  { id: 8, key: 'lvl8', blocks: [[0, 1, 2], [1, 1, 2], [2, 0, 2], [2, 1, 2], [3, 1, 2], [4, 1, 2], [2, 0, 1], [2, 0, 3]] },
  { id: 9, key: 'lvl9', blocks: [[1, 0, 1], [2, 0, 1], [3, 0, 1], [1, 0, 2], [3, 0, 2], [1, 0, 3], [2, 0, 3], [3, 0, 3]] },
  { id: 10, key: 'lvl10', blocks: [[0, 0, 3], [1, 0, 3], [1, 1, 3], [2, 0, 2], [2, 1, 2], [2, 2, 2], [3, 0, 1], [3, 1, 1], [4, 0, 1]] },
  { id: 11, key: 'lvl11', blocks: [[2, 0, 2], [2, 1, 2], [2, 2, 2], [1, 1, 2], [3, 1, 2], [2, 1, 1], [2, 1, 3]] },
  { id: 12, key: 'lvl12', blocks: [[1, 0, 3], [2, 0, 3], [2, 1, 3], [3, 0, 3], [3, 1, 3], [3, 2, 3], [3, 0, 2], [3, 1, 2], [3, 2, 2], [3, 3, 2], [3, 0, 1], [2, 0, 1], [2, 1, 1]] }
];

function blockIndex(x, y, z) {
  return (y * GRID_SIZE + z) * GRID_SIZE + x;
}

function indexToBlock(idx) {
  const x = idx % GRID_SIZE;
  const rem = (idx - x) / GRID_SIZE;
  const z = rem % GRID_SIZE;
  const y = (rem - z) / GRID_SIZE;
  return [x, y, z];
}

// Compute 5x5 boolean matrices (row 0 = top of SVG, col 0 = left of SVG)
// Top (from +Y): col = x (0..4 left->right), row = z (0 back -> 4 front, bottom meets Front)
// Front (from +Z): col = x (0..4 left->right), row = (4 - y) (4 top -> 0 floor)
// Right (from +X): col = (4 - z) (4 front -> 0 back, left meets Front), row = (4 - y) (4 top -> 0 floor)
function computeViews(blocks) {
  const top = new Array(25).fill(0);
  const front = new Array(25).fill(0);
  const right = new Array(25).fill(0);
  for (const [x, y, z] of blocks) {
    if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE || z < 0 || z >= GRID_SIZE) continue;
    top[z * GRID_SIZE + x] = 1;
    front[(GRID_SIZE - 1 - y) * GRID_SIZE + x] = 1;
    right[(GRID_SIZE - 1 - y) * GRID_SIZE + (GRID_SIZE - 1 - z)] = 1;
  }
  return { top, front, right };
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function viewsMatch(a, b) {
  return arraysEqual(a.top, b.top) && arraysEqual(a.front, b.front) && arraysEqual(a.right, b.right);
}

// Pack 125 voxel bits into 16 bytes (128 bits) -> 22 base64url chars (no padding).
function encodeVoxels(blocks) {
  const bytes = new Uint8Array(16);
  for (const [x, y, z] of blocks) {
    if (x < 0 || x >= GRID_SIZE || y < 0 || y >= GRID_SIZE || z < 0 || z >= GRID_SIZE) continue;
    const bit = blockIndex(x, y, z);
    bytes[bit >> 3] |= (1 << (bit & 7));
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64URL[(n >> 18) & 63];
    out += BASE64URL[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += BASE64URL[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += BASE64URL[n & 63];
  }
  return out;
}

function decodeVoxels(encoded) {
  if (typeof encoded !== 'string' || encoded.length !== 22) return null;
  const vals = new Uint8Array(22);
  for (let i = 0; i < 22; i++) {
    const idx = BASE64URL.indexOf(encoded[i]);
    if (idx === -1) return null;
    vals[i] = idx;
  }
  const bytes = new Uint8Array(16);
  let bi = 0;
  for (let i = 0; i < 22; i += 4) {
    const v0 = vals[i];
    const v1 = vals[i + 1];
    const has2 = i + 2 < 22;
    const has3 = i + 3 < 22;
    const v2 = has2 ? vals[i + 2] : 0;
    const v3 = has3 ? vals[i + 3] : 0;
    const n = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    if (bi < 16) bytes[bi++] = (n >> 16) & 255;
    if (has2 && bi < 16) bytes[bi++] = (n >> 8) & 255;
    if (has3 && bi < 16) bytes[bi++] = n & 255;
  }
  // Reject unused trailing bits (125..127 must be zero)
  if ((bytes[15] & 0xe0) !== 0) return null;
  const blocks = [];
  for (let bit = 0; bit < TOTAL_CELLS; bit++) {
    if (bytes[bit >> 3] & (1 << (bit & 7))) blocks.push(indexToBlock(bit));
  }
  return blocks.length ? blocks : null;
}

if (typeof module !== 'undefined') {
  module.exports = { GRID_SIZE, LEVELS, blockIndex, indexToBlock, computeViews, arraysEqual, viewsMatch, encodeVoxels, decodeVoxels };
}
