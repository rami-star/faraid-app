/* js/qr-svg.js — مولّد رمز QR متجهي (SVG) خفيف يعمل دون إنترنت (ISO/IEC 18004 — ECC M) */
(function () {
  "use strict";

  const RS_BLOCKS_M = {
    1:  [[1, 26, 16]],
    2:  [[1, 44, 28]],
    3:  [[1, 70, 44]],
    4:  [[2, 50, 32]],
    5:  [[2, 67, 43]],
    6:  [[4, 43, 27]],
    7:  [[4, 49, 31]],
    8:  [[2, 60, 38], [2, 61, 39]],
    9:  [[3, 58, 36], [2, 59, 37]],
    10: [[4, 69, 43], [1, 70, 44]]
  };

  const ALIGN_POS = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  const EXP = new Uint8Array(256);
  const LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 256; i++) {
    EXP[i] = x;
    if (i < 255) LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[(LOG[a] + LOG[b]) % 255];
  }

  function polyMul(p, q) {
    const out = new Array(p.length + q.length - 1).fill(0);
    for (let i = 0; i < p.length; i++) {
      for (let j = 0; j < q.length; j++) out[i + j] ^= gfMul(p[i], q[j]);
    }
    return out;
  }

  function rsEncode(data, ecLen) {
    let gen = [1];
    for (let i = 0; i < ecLen; i++) gen = polyMul(gen, [1, EXP[i]]);
    const rem = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const c = rem[i];
      if (c !== 0) {
        for (let j = 0; j < gen.length; j++) rem[i + j] ^= gfMul(gen[j], c);
      }
    }
    return rem.slice(data.length);
  }

  function bitLen(n) {
    let b = 0;
    while (n > 0) { n >>>= 1; b++; }
    return b;
  }

  function bchTypeInfo(data) {
    let d = data << 10;
    while (bitLen(d) - 1 >= 10) d ^= 0x537 << (bitLen(d) - 11);
    return ((data << 10) | d) ^ 0x5412;
  }

  function bchVersionInfo(ver) {
    let d = ver << 12;
    while (bitLen(d) - 1 >= 12) d ^= 0x1f25 << (bitLen(d) - 13);
    return (ver << 12) | d;
  }

  function maskFn(pat, r, c) {
    switch (pat) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r * c) % 3) + ((r + c) % 2)) % 2 === 0;
    }
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") return Array.from(new TextEncoder().encode(str));
    const s = unescape(encodeURIComponent(str));
    const arr = [];
    for (let i = 0; i < s.length; i++) arr.push(s.charCodeAt(i));
    return arr;
  }

  function encodeMatrix(text) {
    const raw = utf8Bytes(String(text || ""));
    let ver = 0;
    for (let v = 1; v <= 10; v++) {
      const cap = RS_BLOCKS_M[v].reduce((acc, b) => acc + b[0] * b[2], 0);
      const ccBits = v <= 9 ? 8 : 16;
      if (4 + ccBits + raw.length * 8 <= cap * 8) { ver = v; break; }
    }
    if (!ver) return null;

    const bits = [];
    const putBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    putBits(4, 4);
    putBits(raw.length, ver <= 9 ? 8 : 16);
    for (let i = 0; i < raw.length; i++) putBits(raw[i], 8);

    const totalDataBytes = RS_BLOCKS_M[ver].reduce((acc, b) => acc + b[0] * b[2], 0);
    const totalDataBits = totalDataBytes * 8;
    const term = Math.min(4, totalDataBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
      codewords.push(val);
    }
    let toggle = true;
    while (codewords.length < totalDataBytes) {
      codewords.push(toggle ? 0xec : 0x11);
      toggle = !toggle;
    }

    const dBlocks = [];
    const eBlocks = [];
    let off = 0;
    RS_BLOCKS_M[ver].forEach(([cnt, tot, dLen]) => {
      const eLen = tot - dLen;
      for (let k = 0; k < cnt; k++) {
        const db = codewords.slice(off, off + dLen);
        off += dLen;
        dBlocks.push(db);
        eBlocks.push(rsEncode(db, eLen));
      }
    });

    const finalBytes = [];
    const maxD = Math.max(...dBlocks.map(b => b.length));
    for (let i = 0; i < maxD; i++) dBlocks.forEach(b => { if (i < b.length) finalBytes.push(b[i]); });
    const maxE = Math.max(...eBlocks.map(b => b.length));
    for (let i = 0; i < maxE; i++) eBlocks.forEach(b => { if (i < b.length) finalBytes.push(b[i]); });

    const size = ver * 4 + 17;

    function buildWithMask(pat) {
      const m = Array.from({ length: size }, () => new Array(size).fill(null));
      const placeFinder = (row, col) => {
        for (let r = -1; r <= 7; r++) {
          if (row + r < 0 || row + r >= size) continue;
          for (let c = -1; c <= 7; c++) {
            if (col + c < 0 || col + c >= size) continue;
            m[row + r][col + c] =
              ((r >= 0 && r <= 6 && (c === 0 || c === 6)) ||
               (c >= 0 && c <= 6 && (r === 0 || r === 6)) ||
               (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          }
        }
      };
      placeFinder(0, 0);
      placeFinder(size - 7, 0);
      placeFinder(0, size - 7);

      for (let i = 8; i < size - 8; i++) {
        if (m[i][6] === null) m[i][6] = (i % 2 === 0);
        if (m[6][i] === null) m[6][i] = (i % 2 === 0);
      }

      const pos = ALIGN_POS[ver];
      for (let i = 0; i < pos.length; i++) {
        for (let j = 0; j < pos.length; j++) {
          const r0 = pos[i], c0 = pos[j];
          if (m[r0][c0] !== null) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              m[r0 + dr][c0 + dc] = (Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
            }
          }
        }
      }

      const fmt = bchTypeInfo((0 << 3) | pat);
      for (let i = 0; i < 15; i++) {
        const dark = Boolean((fmt >>> i) & 1);
        if (i < 6) m[i][8] = dark;
        else if (i < 8) m[i + 1][8] = dark;
        else m[size - 15 + i][8] = dark;
        if (i < 8) m[8][size - i - 1] = dark;
        else if (i < 9) m[8][15 - i] = dark;
        else m[8][15 - i - 1] = dark;
      }
      m[size - 8][8] = true;

      if (ver >= 7) {
        const vbits = bchVersionInfo(ver);
        for (let i = 0; i < 18; i++) {
          const dark = Boolean((vbits >>> i) & 1);
          m[Math.floor(i / 3)][(i % 3) + size - 11] = dark;
          m[(i % 3) + size - 11][Math.floor(i / 3)] = dark;
        }
      }

      let inc = -1, row = size - 1, bitIdx = 7, byteIdx = 0;
      for (let col = size - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        while (true) {
          for (let c = 0; c < 2; c++) {
            if (m[row][col - c] === null) {
              let dark = byteIdx < finalBytes.length ? Boolean((finalBytes[byteIdx] >>> bitIdx) & 1) : false;
              if (maskFn(pat, row, col - c)) dark = !dark;
              m[row][col - c] = dark;
              bitIdx--;
              if (bitIdx === -1) { byteIdx++; bitIdx = 7; }
            }
          }
          row += inc;
          if (row < 0 || row >= size) { row -= inc; inc = -inc; break; }
        }
      }
      return m;
    }

    function penalty(m) {
      let pts = 0, darkCnt = 0;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const d = m[r][c];
          if (d) darkCnt++;
          let same = 0;
          for (let dr = -1; dr <= 1; dr++) {
            if (r + dr < 0 || r + dr >= size) continue;
            for (let dc = -1; dc <= 1; dc++) {
              if (c + dc < 0 || c + dc >= size || (dr === 0 && dc === 0)) continue;
              if (d === m[r + dr][c + dc]) same++;
            }
          }
          if (same > 5) pts += 3 + same - 5;
        }
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const cnt = (m[r][c] ? 1 : 0) + (m[r + 1][c] ? 1 : 0) + (m[r][c + 1] ? 1 : 0) + (m[r + 1][c + 1] ? 1 : 0);
          if (cnt === 0 || cnt === 4) pts += 3;
        }
      }
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size - 6; c++) {
          if (m[r][c] && !m[r][c + 1] && m[r][c + 2] && m[r][c + 3] && m[r][c + 4] && !m[r][c + 5] && m[r][c + 6]) pts += 40;
        }
      }
      for (let c = 0; c < size; c++) {
        for (let r = 0; r < size - 6; r++) {
          if (m[r][c] && !m[r + 1][c] && m[r + 2][c] && m[r + 3][c] && m[r + 4][c] && !m[r + 5][c] && m[r + 6][c]) pts += 40;
        }
      }
      pts += Math.floor(Math.abs((100 * darkCnt) / (size * size) - 50) / 5) * 10;
      return pts;
    }

    let bestMat = null, bestScore = Infinity;
    for (let pat = 0; pat < 8; pat++) {
      const cand = buildWithMask(pat);
      const sc = penalty(cand);
      if (sc < bestScore) { bestScore = sc; bestMat = cand; }
    }
    return bestMat;
  }

  window.MirasQR = {
    toSvg(text, opts = {}) {
      const mat = encodeMatrix(text);
      if (!mat) return "";
      const margin = opts.margin ?? 2;
      const fg = opts.fg || "#16241d";
      const bg = opts.bg || "#ffffff";
      const size = mat.length;
      const full = size + margin * 2;
      let d = "";
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (mat[r][c]) d += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges" role="img" aria-label="QR"><rect width="${full}" height="${full}" fill="${bg}"/><path d="${d}" fill="${fg}"/></svg>`;
    }
  };
})();
