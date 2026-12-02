// メガミンクスのスクランブルの崩れ具合のシミュレーション（Pochmann 方式。新方式のスクランブルの検討。説明は scramble.html）
//
//   node tools/scramble-sim.js table [本数]        主な案の比較（組の数・最大の塊・位置の偏り。既定 20000 本）
//   node tools/scramble-sim.js search [本数]       1 行 10 手のうち、必ず 1/5 回転にする位置の全 1024 通り（7 行。既定 5000 本）
//   node tools/scramble-sim.js search8 [本数]      U を使わない 1 行 8 手（Roudai 式の形）のうち、必ず 1/5 回転にする位置の全 256 通り（7 行。既定 5000 本）
//   node tools/scramble-sim.js ending [本数]       行の最後の U を D±± / D± に変えたとき（1 行 7 手＋最後の 1 手 × 7 行。既定 20000 本）
//   node tools/scramble-sim.js curve [本数]        行数ごとの組の数（WCA は 1〜14 行、Roudai 式は 1〜20 行。既定 10000 本）
//
// モデル：正十二面体の 132 ステッカー（js/megaminx-state.js と同じ幾何）。
//   R++ = R の反対側の層（DBL）以外を、R から見て時計回りに 2/5。R+ は 1/5
//   D++ = U 層以外を、D から見て時計回りに 2/5。D+ は 1/5
//   U   = U 層だけを時計回りに 1/5
//   比べる基準の「ランダム状態」は、12 面の 1 面回しをランダムに 800 手（400 手でも同じ値なので十分混ざっている）
// 指標：
//   組の数   正しい向きのまま隣り合う「角と辺」（60 組）と「辺とセンター」（60 組）の数
//   最大の塊 くっついた組でつながったピースの一番大きなかたまり（ピース数）。4 以上・5 以上の割合も
//   位置の偏り 各ピースの「位置と向き」（辺・角とも 60 通り。センターから見た位置）の分布と均等との差（全変動距離。ピースの平均）。
//            標本の誤差だけでも本数 20000 で約 0.022 になる
'use strict';

const SQ5 = Math.sqrt(5);
const C = 1 / SQ5;
const S = 2 / SQ5;
const T = 0.6;
const UPPER = ['F', 'R', 'BR', 'BL', 'L'];
const LOWER = ['DR', 'DBR', 'B', 'DBL', 'DL'];
const FACES = ['U'].concat(UPPER, LOWER, ['D']);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (...vs) => [0, 1, 2].map((i) => vs.reduce((s, v) => s + v[i], 0));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (v, k) => v.map((x) => x * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const rad = (d) => (d * Math.PI) / 180;

const N = { U: [0, 0, 1], D: [0, 0, -1] };
UPPER.forEach((n, i) => {
  const t = rad(270 + 72 * i);
  N[n] = [S * Math.cos(t), S * Math.sin(t), C];
});
LOWER.forEach((n, i) => {
  const t = rad(306 + 72 * i);
  N[n] = [S * Math.cos(t), S * Math.sin(t), -C];
});
const adjacent = (a, b) => Math.abs(dot(N[a], N[b]) - C) < 1e-9;
const keyOf = (f) => f.slice().sort().join(',');

// ステッカー（面ごとに センター 1・辺 5・角 5）。type: c / e / k
const ST = [];
FACES.forEach((f) => {
  ST.push({ face: f, key: 'c', type: 'c', pos: N[f] });
  FACES.forEach((g) => {
    if (g === f || !adjacent(f, g)) return;
    const m = mul(add(N[f], N[g]), 1 / (1 + C));
    ST.push({ face: f, key: keyOf([f, g]), type: 'e', pos: add(mul(N[f], 1 - T), mul(m, T)) });
    FACES.forEach((h) => {
      if (h > g && h !== f && adjacent(f, h) && adjacent(g, h)) {
        const v = mul(add(N[f], N[g], N[h]), 1 / (1 + 2 * C));
        ST.push({ face: f, key: keyOf([f, g, h]), type: 'k', pos: add(mul(N[f], 1 - T), mul(v, T)) });
      }
    });
  });
});

// ---- 回し方（置換 perm[元の位置] = 先）----
const rot = (p, k, a) => add(mul(p, Math.cos(a)), mul(cross(k, p), Math.sin(a)), mul(k, dot(k, p) * (1 - Math.cos(a))));
const indexOf = (p) => ST.findIndex((q) => Math.abs(p[0] - q.pos[0]) + Math.abs(p[1] - q.pos[1]) + Math.abs(p[2] - q.pos[2]) < 1e-6);
const perm = (axis, keep) => ST.map((s, i) => (keep(s) ? i : indexOf(rot(s.pos, N[axis], -rad(72)))));
const inLayer = (f) => (s) => dot(s.pos, N[f]) > 0.7;
const BASE = {
  R: perm('R', inLayer('DBL')),
  D: perm('D', inLayer('U')),
  U: perm('U', (s) => !inLayer('U')(s)),
};
FACES.forEach((f) => {
  BASE['f' + f] = perm(f, (s) => !inLayer(f)(s));
});
const power = (p, n) => {
  let r = ST.map((_, i) => i);
  for (let t = 0; t < n; t++) r = r.map((x) => p[x]);
  return r;
};
const MOVES = {};
Object.keys(BASE).forEach((m) => {
  MOVES[m] = [0, 1, 2, 3, 4].map((n) => power(BASE[m], n));
});
const identity = () => ST.map((_, i) => i);
// state[位置] = そこにある元のステッカー番号
function apply(state, move, n) {
  const p = MOVES[move][((n % 5) + 5) % 5];
  const next = new Array(state.length);
  for (let i = 0; i < p.length; i++) next[p[i]] = state[i];
  return next;
}

// ---- スクランブル ----
const rnd = Math.random;
// quarter：1 行のうち必ず 1/5 にする位置（1 始まり）。perLine：1 行の R・D の手数（WCA は 10、Roudai 式は 8）。
// withU：各行の最後に U / U' を付けるか（WCA は付ける、Roudai 式は付けない）
const ROUDAI = [1, 2, 5, 6, 8];
function scramble(quarter, lines, perLine = 10, withU = true) {
  let st = identity();
  for (let l = 0; l < lines; l++) {
    for (let i = 0; i < perLine; i++) {
      const amount = quarter.includes(i + 1) ? 1 : 2;
      st = apply(st, i % 2 === 0 ? 'R' : 'D', rnd() < 0.5 ? amount : -amount);
    }
    if (withU) st = apply(st, 'U', rnd() < 0.5 ? 1 : -1);
  }
  return st;
}
function randomState(n) {
  let st = identity();
  for (let i = 0; i < n; i++) st = apply(st, 'f' + FACES[(rnd() * 12) | 0], 1 + ((rnd() * 4) | 0));
  return st;
}

// ---- 指標：くっついた組・最大の塊 ----
const centerOf = {};
ST.forEach((s, i) => {
  if (s.type === 'c') centerOf[s.face] = i;
});
const side = (e, k, f) => Math.sign(dot(N[f], cross(sub(ST[e].pos, ST[centerOf[f]].pos), sub(ST[k].pos, ST[centerOf[f]].pos))));
const near = (a, b) => Math.hypot(...sub(ST[a].pos, ST[b].pos)) < 0.45;
const CE = []; // 角と辺の組（面 f と、もう一方の面の、2 組のステッカー）
const adjSide = {}; // '辺の位置,角の位置' → 向き（同じ面で隣り合うときだけ）
ST.forEach((e, ei) => {
  if (e.type !== 'e') return;
  ST.forEach((k, ki) => {
    if (k.type !== 'k' || k.face !== e.face || !near(ei, ki)) return;
    adjSide[ei + ',' + ki] = side(ei, ki, e.face);
    const other = e.key.split(',').find((x) => x !== e.face);
    if (e.face > other) return;
    CE.push({
      e1: ei,
      k1: ki,
      e2: ST.findIndex((s) => s.face === other && s.key === e.key),
      k2: ST.findIndex((s) => s.face === other && s.key === k.key),
    });
  });
});
const EC = []; // 辺のステッカーとその面のセンター
ST.forEach((e, i) => {
  if (e.type === 'e') EC.push({ e: i, c: centerOf[e.face] });
});
const pieceIds = [...new Set(ST.map((s) => (s.type === 'c' ? 'c' + s.face : s.key)))];
const pieceOf = ST.map((s) => pieceIds.indexOf(s.type === 'c' ? 'c' + s.face : s.key));
const whereOf = (state) => {
  const w = new Array(state.length);
  state.forEach((o, p) => {
    w[o] = p;
  });
  return w;
};

function pairs(state) {
  const w = whereOf(state);
  const out = { ce: 0, ec: 0, links: [] };
  CE.forEach(({ e1, k1, e2, k2 }) => {
    const a = adjSide[w[e1] + ',' + w[k1]];
    const b = adjSide[w[e2] + ',' + w[k2]];
    if (a !== undefined && b !== undefined && a === side(e1, k1, ST[e1].face)) {
      out.ce++;
      out.links.push([e1, k1]);
    }
  });
  EC.forEach(({ e, c }) => {
    if (ST[w[e]].face === ST[w[c]].face) {
      out.ec++;
      out.links.push([e, c]);
    }
  });
  return out;
}
function maxBlock(links) {
  const parent = pieceIds.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  links.forEach(([a, b]) => {
    parent[find(pieceOf[a])] = find(pieceOf[b]);
  });
  const size = {};
  pieceIds.forEach((_, i) => {
    const r = find(i);
    size[r] = (size[r] || 0) + 1;
  });
  return Math.max(...Object.values(size));
}

// ---- 指標：位置の偏り（センターから見た位置）----
const refs = { e: [], k: [] }; // 各ピースの基準のステッカー
const seen = new Set();
ST.forEach((s, i) => {
  if (s.type !== 'c' && !seen.has(s.key)) {
    seen.add(s.key);
    refs[s.type].push(i);
  }
});
const SLOT = { e: [], k: [] }; // 揃った状態でのスロットの名前（ステッカーの面 | ほかの面）
ST.forEach((s) => {
  if (s.type !== 'c') SLOT[s.type].push(s.face + '|' + s.key.split(',').filter((f) => f !== s.face).sort().join(','));
});
function slotsOf(state) {
  const w = whereOf(state);
  const cc = {}; // 面 → そこにあるセンターの元の面
  ST.forEach((s, p) => {
    if (s.type === 'c') cc[s.face] = ST[state[p]].face;
  });
  const label = (p) => {
    const s = ST[p];
    const others = s.key.split(',').filter((f) => f !== s.face).map((f) => cc[f]).sort();
    return cc[s.face] + '|' + others.join(',');
  };
  return { e: refs.e.map((r) => SLOT.e.indexOf(label(w[r]))), k: refs.k.map((r) => SLOT.k.indexOf(label(w[r]))) };
}
const tv = (counts, n) => counts.reduce((d, c) => d + Math.abs(c / n - 1 / counts.length), 0) / 2;

// ---- まとめて測る ----
function measure(gen, n, withBias) {
  let ce = 0;
  let ec = 0;
  let max = 0;
  let ge4 = 0;
  let ge5 = 0;
  const cnt = { e: refs.e.map(() => new Array(60).fill(0)), k: refs.k.map(() => new Array(60).fill(0)) };
  for (let i = 0; i < n; i++) {
    const st = gen();
    const p = pairs(st);
    ce += p.ce;
    ec += p.ec;
    const m = maxBlock(p.links);
    max += m;
    if (m >= 4) ge4++;
    if (m >= 5) ge5++;
    if (withBias) {
      const sl = slotsOf(st);
      ['e', 'k'].forEach((t) => sl[t].forEach((v, j) => cnt[t][j][v]++));
    }
  }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const r = { pairs: (ce + ec) / n, ce: ce / n, ec: ec / n, max: max / n, ge4: ge4 / n, ge5: ge5 / n };
  if (withBias) {
    r.edgeBias = mean(cnt.e.map((c) => tv(c, n)));
    r.cornerBias = mean(cnt.k.map((c) => tv(c, n)));
  }
  return r;
}

module.exports = { scramble, randomState, measure, pairs };

if (require.main === module) {
  const [cmd, arg] = process.argv.slice(2);
  const f2 = (v) => v.toFixed(2);
  const f3 = (v) => v.toFixed(3);
  const pct = (v) => (v * 100).toFixed(1) + '%';
  if (cmd === 'search' || cmd === 'search8') {
    const n = Number(arg || 5000);
    const perLine = cmd === 'search' ? 10 : 8;
    const rows = [];
    for (let m = 0; m < 1 << perLine; m++) {
      const q = [];
      for (let i = 0; i < perLine; i++) if ((m >> i) & 1) q.push(i + 1);
      const r = measure(() => scramble(q, 7, perLine, perLine === 10), n, false);
      rows.push({ q, pairs: r.pairs, ce: r.ce });
    }
    for (let k = 0; k <= perLine; k++) {
      const list = rows.filter((r) => r.q.length === k).sort((a, b) => a.pairs - b.pairs);
      const best = list[0];
      const worst = list[list.length - 1];
      console.log(`${k} 個  最良 ${best.q.join(',') || '-'} ${f2(best.pairs)}  中央 ${f2(list[list.length >> 1].pairs)}  最悪 ${worst.q.join(',') || '-'} ${f2(worst.pairs)}`);
    }
  } else if (cmd === 'curve') {
    const n = Number(arg || 10000);
    for (let lines = 1; lines <= 20; lines++) {
      const w = lines <= 14 ? `WCA（${lines * 11} 手）${f2(measure(() => scramble([], lines), n, false).pairs)}` : '';
      const x = measure(() => scramble(ROUDAI, lines, 8, false), n, false);
      console.log(`${lines} 行  ${w}  Roudai 式（${lines * 8} 手）${f2(x.pairs)}`);
    }
  } else if (cmd === 'ending') {
    // 1 行 = R・D を交互に 7 手（1・2・5・6 手目が 1/5）＋最後の 1 手、7 行（56 手）
    const n = Number(arg || 20000);
    const sign = () => (rnd() < 0.5 ? 1 : -1);
    const gen = (last) => () => {
      let st = identity();
      for (let l = 0; l < 7; l++) {
        for (let i = 0; i < 7; i++) st = apply(st, i % 2 === 0 ? 'R' : 'D', sign() * ([1, 2, 5, 6].includes(i + 1) ? 1 : 2));
        st = apply(st, last[0], sign() * last[1]);
      }
      return st;
    };
    console.log('最後の 1 手\t組の数\t角と辺\t4以上\t辺の偏り');
    [['U / U\'', ['U', 1]], ['D++ / D--', ['D', 2]], ['D+ / D-', ['D', 1]]].forEach(([name, last]) => {
      const r = measure(gen(last), n, true);
      console.log([name, f2(r.pairs), f2(r.ce), pct(r.ge4), f3(r.edgeBias)].join('\t'));
    });
  } else {
    const n = Number(arg || 20000);
    const cases = [
      ['ランダム状態', () => randomState(800)],
      ['WCA 7 行（77 手）', () => scramble([], 7)],
      ['WCA 14 行（154 手）', () => scramble([], 14)],
      ['Roudai 式 6 行（48 手）', () => scramble(ROUDAI, 6, 8, false)],
      ['Roudai 式 7 行（56 手）', () => scramble(ROUDAI, 7, 8, false)],
      ['Roudai 式 8 行（64 手）', () => scramble(ROUDAI, 8, 8, false)],
    ];
    console.log('案\t組の数\t角と辺\t辺とセンター\t最大の塊\t4以上\t5以上\t辺の偏り\t角の偏り');
    cases.forEach(([name, gen]) => {
      const r = measure(gen, n, true);
      console.log([name, f2(r.pairs), f2(r.ce), f2(r.ec), f2(r.max), pct(r.ge4), pct(r.ge5), f3(r.edgeBias), f3(r.cornerBias)].join('\t'));
    });
  }
}
