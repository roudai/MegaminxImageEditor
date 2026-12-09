// メガミンクスのスクランブルの崩れ具合のシミュレーション（Pochmann 方式。Roudai 式スクランブルの検討。説明は scramble.html）
//
//   node tools/scramble-sim.js table [回数]        主な案の比較（色のつながり・ペア・最大の塊・エッジの向きの偏りなど。既定 20000 回）
//   node tools/scramble-sim.js search 8 8 [回数]   1 行「R・D を 8 手＋U」で、必ず 1/5 回転にする位置の全 256 通り（8 行。既定 5000 回）
//                                                 （--json で全通りの値を JSON に。説明のページのグラフ用）
//                                                 （1 つ目は 1 行の R・D の手数、2 つ目は行数）
//   node tools/scramble-sim.js reach [回数]        1 行の長さ（6〜16 手＋U）ごとに、WCA 公式 7 行・8 行・10 行と同じ崩れ方に届く手数（既定 5000 回）
//                                                 （--json で行数ごとの色のつながりの数を JSON に。説明のページのグラフ用）
//   node tools/scramble-sim.js curve [回数]        行数ごとの色のつながりの数（WCA 公式は 1〜14 行、Roudai 式は 1〜17 行。既定 10000 回）
//   node tools/scramble-sim.js edges [回数]        1 行ごとのエッジの「位置」と「向き」の偏り（2/5 だけ・1/5 だけ・Roudai 式。既定 20000 回）
//
// モデル：正十二面体の 132 ステッカー（js/megaminx-state.js と同じ幾何）。
//   R++ = L 層（左上の L 面の層）以外を、L の軸のまわりに右から見て時計回りに 2/5。R+ は 1/5
//         （WCA の定義「R は L 面より右の層をすべてまとめて回す」。左上を持ったまま回す）
//   D++ = U 層以外を、D から見て時計回りに 2/5。D+ は 1/5
//   U   = U 層だけを時計回りに 1/5。WCA では行の最後の U / U' の向きは、すぐ前の D に合わせる（D++ なら U、D-- なら U'）
//   L 層と U 層は重なる（U と L の間のエッジと、その両端のコーナーの 3 個）ので、U を回さないとこの 3 個は動かない
//   比べる基準の「ランダム状態」は、12 面の 1 面回しをランダムに 800 手（400 手でも同じ値なので十分混ざっている）
// 指標：
//   色のつながり 正しい向きのまま隣り合う「コーナーとエッジ」（60 か所。このうちの数がペア）と「エッジとセンター」（60 か所）の数
//   最大の塊 色のつながりでつながったピースの一番大きなかたまり（ピース数）。4 以上・5 以上の割合も
//   位置の偏り 各ピースの「位置と向き」（エッジ・コーナーとも 60 通り。センターから見た位置）の分布と均等との差（全変動距離。ピースの平均）。
//            標本の誤差だけでも回数 20000 で約 0.022 になる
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

// ステッカー（面ごとに センター 1・エッジ 5・コーナー 5）。type: c / e / k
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
// axis の面から見て時計回りに 1/5（dir = -1 なら反対側から見て時計回り）
const perm = (axis, keep, dir = 1) => ST.map((s, i) => (keep(s) ? i : indexOf(rot(s.pos, N[axis], -dir * rad(72)))));
const inLayer = (f) => (s) => dot(s.pos, N[f]) > 0.7;
const BASE = {
  R: perm('L', inLayer('L'), -1),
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
// quarter：1 行のうち必ず 1/5 にする位置（1 始まり）。perLine：1 行の R・D の手数（WCA は 10）。
// ending：各行の最後の U / U'。'wca' = すぐ前の D と同じ向き（WCA 公式）、'random' = 向きをランダム、'none' = U なし、
//         'fb' = U の代わりに F と BL をそれぞれランダムな向きに 1/5（F/BL 方式。WCA フォーラムの提案 #66136）
// Roudai 式：1 行 = R・D を交互に 8 手＋U、3・4 手目が 1/5、8 行
const ROUDAI = [3, 4];
function scramble(quarter, lines, perLine = 10, ending = 'wca') {
  let st = identity();
  for (let l = 0; l < lines; l++) {
    let lastD = 1;
    for (let i = 0; i < perLine; i++) {
      const amount = quarter.includes(i + 1) ? 1 : 2;
      const sign = rnd() < 0.5 ? 1 : -1;
      if (i % 2 === 1) lastD = sign;
      st = apply(st, i % 2 === 0 ? 'R' : 'D', sign * amount);
    }
    if (ending === 'wca') st = apply(st, 'U', lastD);
    else if (ending === 'random') st = apply(st, 'U', rnd() < 0.5 ? 1 : -1);
    else if (ending === 'fb') {
      st = apply(st, 'fF', rnd() < 0.5 ? 1 : -1);
      st = apply(st, 'fBL', rnd() < 0.5 ? 1 : -1);
    }
  }
  return st;
}
function randomState(n) {
  let st = identity();
  for (let i = 0; i < n; i++) st = apply(st, 'f' + FACES[(rnd() * 12) | 0], 1 + ((rnd() * 4) | 0));
  return st;
}

// ---- 指標：色のつながり・最大の塊 ----
const centerOf = {};
ST.forEach((s, i) => {
  if (s.type === 'c') centerOf[s.face] = i;
});
const side = (e, k, f) => Math.sign(dot(N[f], cross(sub(ST[e].pos, ST[centerOf[f]].pos), sub(ST[k].pos, ST[centerOf[f]].pos))));
const near = (a, b) => Math.hypot(...sub(ST[a].pos, ST[b].pos)) < 0.45;
const CE = []; // コーナーとエッジの色のつながり（ペア。面 f と、もう一方の面の、2 組のステッカー）
const adjSide = {}; // 'エッジの位置,コーナーの位置' → 向き（同じ面で隣り合うときだけ）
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
const EC = []; // エッジのステッカーとその面のセンター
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
// エッジの偏りを「位置」（30 通り）と「向き」（同じ位置の 2 通りの向きの差）に分ける
const EDGE_POS = SLOT.e.map((name) => name.split('|').sort().join('|'));
const EDGE_POSITIONS = [...new Set(EDGE_POS)];
function edgeSplit(c, n) {
  const byPos = {};
  c.forEach((x, s) => {
    (byPos[EDGE_POS[s]] = byPos[EDGE_POS[s]] || []).push(x);
  });
  let pos = 0;
  let ori = 0;
  EDGE_POSITIONS.forEach((k) => {
    const [a, b] = byPos[k];
    pos += Math.abs((a + b) / n - 1 / 30) / 2;
    ori += Math.abs(a - b) / 2 / n;
  });
  return { pos, ori };
}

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
    const split = cnt.e.map((c) => edgeSplit(c, n));
    r.edgePos = mean(split.map((x) => x.pos));
    r.edgeOri = mean(split.map((x) => x.ori));
    r.cornerBias = mean(cnt.k.map((c) => tv(c, n)));
  }
  return r;
}

module.exports = { scramble, randomState, measure, pairs, apply, identity, ST };

if (require.main === module) {
  const json = process.argv.includes('--json');
  const args = process.argv.slice(2).filter((a) => a !== '--json');
  const cmd = args[0];
  const f2 = (v) => v.toFixed(2);
  const f3 = (v) => v.toFixed(3);
  const pct = (v) => (v * 100).toFixed(1) + '%';
  if (cmd === 'search') {
    const perLine = Number(args[1] || 8);
    const lines = Number(args[2] || 8);
    const n = Number(args[3] || 5000);
    const rows = [];
    for (let m = 0; m < 1 << perLine; m++) {
      const q = [];
      for (let i = 0; i < perLine; i++) if ((m >> i) & 1) q.push(i + 1);
      rows.push({ q, pairs: measure(() => scramble(q, lines, perLine), n, false).pairs });
    }
    if (json) {
      console.log(JSON.stringify(rows.map((r) => [r.q.join(''), Number(f2(r.pairs))])));
      return;
    }
    for (let k = 0; k <= perLine; k++) {
      const list = rows.filter((r) => r.q.length === k).sort((a, b) => a.pairs - b.pairs);
      const best = list[0];
      const worst = list[list.length - 1];
      console.log(`${k} 個  最良 ${best.q.join(',') || '-'} ${f2(best.pairs)}  中央 ${f2(list[list.length >> 1].pairs)}  最悪 ${worst.q.join(',') || '-'} ${f2(worst.pairs)}`);
    }
  } else if (cmd === 'reach') {
    // 1 行の長さごとの一番よい置き方（search で調べたもの）で行数を増やし、目安の色のつながりの数に届く手数（行の間は直線で補う）
    const n = Number(args[1] || 5000);
    const forms = [
      [10, [], 'WCA 公式'],
      [6, [3, 4]],
      [8, [3, 4]],
      [10, [1, 2, 5, 6]],
      [12, [1, 2, 7, 8]],
      [14, [5, 6, 11]],
      [16, [4, 5, 10, 11]],
    ];
    const targets = [7.5, 7.0, 6.5];
    const out = [];
    if (!json) console.log('1 行の形\t' + targets.map((t) => `色のつながり ${t} に届く手数`).join('\t'));
    forms.forEach(([per, q, label]) => {
      const pts = [];
      for (let lines = 2; lines * (per + 1) <= 160; lines++) pts.push([lines * (per + 1), measure(() => scramble(q, lines, per), n, false).pairs]);
      const need = (t) => {
        const i = pts.findIndex((p) => p[1] <= t);
        if (i < 0) return '-';
        if (i === 0) return String(pts[0][0]);
        const [m0, v0] = pts[i - 1];
        const [m1, v1] = pts[i];
        return String(Math.round(m0 + ((v0 - t) / (v0 - v1)) * (m1 - m0)));
      };
      out.push({ per, q, pts });
      if (!json) console.log([label || `${per} 手＋U（${q.join(',')}）`].concat(targets.map(need)).join('\t'));
    });
    if (json) console.log(JSON.stringify(out.map((o) => ({ per: o.per, q: o.q, pts: o.pts.map(([m, v]) => [m, Number(f2(v))]) }))));
  } else if (cmd === 'curve') {
    const n = Number(args[1] || 10000);
    for (let lines = 1; lines <= 17; lines++) {
      const w = lines <= 14 ? `WCA 公式（${lines * 11} 手）${f2(measure(() => scramble([], lines), n, false).pairs)}` : '';
      const x = measure(() => scramble(ROUDAI, lines, 8), n, false);
      console.log(`${lines} 行  ${w}  Roudai 式（${lines * 9} 手）${f2(x.pairs)}`);
    }
  } else if (cmd === 'edges') {
    // 1 行ごとに、エッジの位置と向きの偏りを測る（同じスクランブルを伸ばしながら）
    const n = Number(args[1] || 20000);
    const forms = [
      ['2/5 だけ（WCA 公式）', [], 10, 14],
      ['1/5 だけ', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 10, 14],
      ['Roudai 式', ROUDAI, 8, 17],
    ];
    forms.forEach(([name, q, per, maxLines]) => {
      const cnt = Array.from({ length: maxLines + 1 }, () => refs.e.map(() => new Array(60).fill(0)));
      for (let k = 0; k < n; k++) {
        let st = identity();
        for (let l = 1; l <= maxLines; l++) {
          let lastD = 1;
          for (let i = 0; i < per; i++) {
            const sign = rnd() < 0.5 ? 1 : -1;
            if (i % 2 === 1) lastD = sign;
            st = apply(st, i % 2 === 0 ? 'R' : 'D', sign * (q.includes(i + 1) ? 1 : 2));
          }
          st = apply(st, 'U', lastD);
          slotsOf(st).e.forEach((v, j) => cnt[l][j][v]++);
        }
      }
      const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
      const out = [];
      for (let l = 1; l <= maxLines; l++) {
        const split = cnt[l].map((c) => edgeSplit(c, n));
        out.push(`${l * (per + 1)} 手 ${f3(mean(split.map((x) => x.pos)))}/${f3(mean(split.map((x) => x.ori)))}`);
      }
      console.log(`${name}（位置/向き）  ${out.join('  ')}`);
    });
  } else {
    const n = Number(args[1] || 20000);
    const cases = [
      ['ランダム状態', () => randomState(800)],
      ['WCA 公式 7 行（77 手）', () => scramble([], 7)],
      ['WCA 公式 10 行（110 手）', () => scramble([], 10)],
      ['WCA 公式 14 行（154 手）', () => scramble([], 14)],
      ['Roudai 式 7 行（63 手）', () => scramble(ROUDAI, 7, 8)],
      ['Roudai 式 8 行（72 手）', () => scramble(ROUDAI, 8, 8)],
      ['Roudai 式 9 行（81 手）', () => scramble(ROUDAI, 9, 8)],
      ['F/BL 7 行（84 手）', () => scramble([], 7, 10, 'fb')],
      ['F/BL 1 行 8 手 7 行（70 手）', () => scramble([], 7, 8, 'fb')],
    ];
    console.log('案\t色のつながり\tペア\tエッジとセンター\t最大の塊\t塊4以上\t塊5以上\tエッジの偏り\tエッジの位置\tエッジの向き\tコーナーの偏り');
    cases.forEach(([name, gen]) => {
      const r = measure(gen, n, true);
      console.log([name, f2(r.pairs), f2(r.ce), f2(r.ec), f2(r.max), pct(r.ge4), pct(r.ge5), f3(r.edgeBias), f3(r.edgePos), f3(r.edgeOri), f3(r.cornerBias)].join('\t'));
    });
  }
}
