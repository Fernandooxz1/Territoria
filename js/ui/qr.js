// Generador QR ISO/IEC 18004 autónomo en SVG (Versiones 1..6, Nivel L, modo Byte, cero dependencias externas)

const VERSIONS = [
  null,
  { size: 21, dataBytes: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { size: 25, dataBytes: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  { size: 29, dataBytes: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  { size: 33, dataBytes: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  { size: 37, dataBytes: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  { size: 41, dataBytes: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] }
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeCodewords(bytes, cfg) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Modo Byte
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = cfg.dataBytes * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(cfg.dataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let k = 0; k < 8; k++) v = (v << 1) | bits[i + k];
    data[byteIdx++] = v;
  }
  const pads = [0xec, 0x11];
  let p = 0;
  while (byteIdx < cfg.dataBytes) {
    data[byteIdx++] = pads[p++ & 1];
  }

  const blockSize = cfg.dataBytes / cfg.blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < cfg.blocks; b++) {
    const slice = data.subarray(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, cfg.ecPerBlock));
  }

  const out = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < cfg.blocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < cfg.ecPerBlock; i++) {
    for (let b = 0; b < cfg.blocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

function buildBaseMatrix(ver, cfg) {
  const n = cfg.size;
  const mat = Array.from({ length: n }, () => new Uint8Array(n));
  const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= n || c < 0 || c >= n) return;
    mat[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  const placeFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(top + dr, left + dc, inOuter && (onBorder || inCore));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  for (const ar of cfg.align) {
    for (const ac of cfg.align) {
      if ((ar <= 8 && ac <= 8) || (ar <= 8 && ac >= n - 8) || (ar >= n - 8 && ac <= 8)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(ar + dr, ac + dc, dist !== 1);
        }
      }
    }
  }

  // Reservar áreas de Format Info + módulo oscuro fijo
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false);
    if (!isFunc[i][8]) setFunc(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, n - 1 - i, false);
    if (i < 7) setFunc(n - 1 - i, 8, false);
  }
  setFunc(4 * ver + 9, 8, true);

  return { mat, isFunc };
}

function writeFormatBits(mat, n, mask) {
  const data5 = (0b01 << 3) | mask; // Nivel L = 01
  let rem = data5 << 10;
  for (let bit = 14; bit >= 10; bit--) {
    if ((rem >> bit) & 1) rem ^= 0x537 << (bit - 10);
  }
  const bits = ((data5 << 10) | rem) ^ 0x5412;
  const getBit = (i) => (bits >> i) & 1;

  const tlCols = [0, 1, 2, 3, 4, 5, 7, 8];
  for (let k = 0; k < 8; k++) mat[8][tlCols[k]] = getBit(14 - k);
  const tlRows = [7, 5, 4, 3, 2, 1, 0];
  for (let k = 0; k < 7; k++) mat[tlRows[k]][8] = getBit(6 - k);

  for (let k = 0; k < 7; k++) mat[n - 1 - k][8] = getBit(14 - k);
  for (let k = 0; k < 8; k++) mat[8][n - 8 + k] = getBit(7 - k);
}

function maskCond(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return ((r >> 1) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return ((((r * c) % 2) + ((r * c) % 3)) % 2) === 0;
    default: return ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0;
  }
}

function penaltyScore(mat, n) {
  let score = 0;
  const linePenalty = (getCell) => {
    let runColor = getCell(0);
    let runLen = 1;
    for (let i = 1; i < n; i++) {
      const c = getCell(i);
      if (c === runColor) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = c;
        runLen = 1;
      }
    }
  };
  for (let r = 0; r < n; r++) linePenalty((c) => mat[r][c]);
  for (let c = 0; c < n; c++) linePenalty((r) => mat[r][c]);

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

export function generateQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ""));
  let ver = 1;
  while (ver <= 6 && VERSIONS[ver].dataBytes - 2 < bytes.length) ver++;
  if (ver > 6) return null;

  const cfg = VERSIONS[ver];
  const n = cfg.size;
  const codewords = encodeCodewords(bytes, cfg);
  const { mat: baseMat, isFunc } = buildBaseMatrix(ver, cfg);

  // Colocar bits en zigzag de derecha a izquierda (saltando columna 6)
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const r = upward ? (n - 1 - step) : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = right - dc;
        if (isFunc[r][c]) continue;
        let dark = 0;
        if (bitIdx < totalBits) {
          dark = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        baseMat[r][c] = dark;
      }
    }
    upward = !upward;
  }

  let bestMat = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const cand = baseMat.map((row) => row.slice());
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!isFunc[r][c] && maskCond(mask, r, c)) cand[r][c] ^= 1;
      }
    }
    writeFormatBits(cand, n, mask);
    const sc = penaltyScore(cand, n);
    if (sc < bestScore) {
      bestScore = sc;
      bestMat = cand;
    }
  }
  return bestMat;
}

export function renderQrSvgHtml(text, pixelSize = 210) {
  const mat = generateQrMatrix(text);
  if (!mat) return "";
  const n = mat.length;
  const quiet = 3;
  const total = n + quiet * 2;
  const parts = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
    }
  }
  return `<svg width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${total} ${total}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="Código QR de invitación"><rect width="${total}" height="${total}" rx="1.6" fill="#fdf8eb"/><path d="${parts.join("")}" fill="#1f140b"/></svg>`;
}
