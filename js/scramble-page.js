// Roudai 式スクランブル（練習の設定では「新方式」）の説明（scramble.html）のグラフを描く。
//   .sim-chart[data-chart="length"]  1 行の長さごとの、手数と色のつながりの数（tools/scramble-sim.js reach --json。5000 回ずつ）
//   .sim-chart[data-chart="place"]   8 手＋U で 1/5 にする位置の全 256 通り（tools/scramble-sim.js search 8 8 20000 --json）
//   .sim-chart[data-chart="edges"]   エッジの位置と向き：2/5 だけ・1/5 だけ・Roudai 式（tools/scramble-sim.js edges。2 万回）
//   .sim-chart[data-chart="curve"]   手数ごとの崩れ方：WCA 公式と Roudai 式（tools/scramble-sim.js curve。1 万回ずつ）
// 値はページの中の表（「数値で見る」）と同じ。
// 日本語・英語の記事それぞれの .sim-chart に、その言語の文字で描く（言語の切り替えは legal.js が記事ごと出し分ける）
(function () {
  'use strict';
  // 色のつながりの数（コーナーとエッジ・エッジとセンター。120 組のうち）。WCA は 1〜14 行（1 行 11 手）、Roudai 式は 1〜17 行（1 行 8 手＋U の 9 手）
  const WCA = [56.45, 30.31, 18.44, 12.72, 9.93, 8.34, 7.53, 7.0, 6.7, 6.49, 6.3, 6.2, 6.15, 6.11];
  const NEW = [63.77, 34.64, 20.91, 13.87, 10.28, 8.36, 7.34, 6.79, 6.49, 6.28, 6.13, 6.1, 6.08, 6.07, 6.02, 6.0, 6.05];
  // 1 行の長さごと（per は 1 行の R・D の手数、q は 1/5 にする手。pts は [手数, 色のつながりの数]）。最初は WCA 公式（1/5 なし）
  const LENGTHS = [
    { per: 10, q: [], pts: [[22, 30.42], [33, 18.45], [44, 12.75], [55, 9.85], [66, 8.34], [77, 7.5], [88, 6.95], [99, 6.62], [110, 6.49], [121, 6.34], [132, 6.21], [143, 6.14], [154, 6.15]] },
    { per: 6, q: [3, 4], pts: [[14, 45.35], [21, 28.88], [28, 19.44], [35, 14.03], [42, 10.83], [49, 8.93], [56, 7.89], [63, 7.13], [70, 6.58], [77, 6.51], [84, 6.27], [91, 6.13], [98, 6.1], [105, 6.12], [112, 6.03], [119, 6.05], [126, 5.95], [133, 6.04], [140, 5.96], [147, 6], [154, 6]] },
    { per: 8, q: [3, 4], pts: [[18, 34.6], [27, 20.94], [36, 13.88], [45, 10.31], [54, 8.31], [63, 7.37], [72, 6.7], [81, 6.42], [90, 6.28], [99, 6.19], [108, 6.08], [117, 6.06], [126, 5.99], [135, 6.05], [144, 6.02], [153, 6.03]] },
    { per: 10, q: [1, 2, 5, 6], pts: [[22, 27.64], [33, 15.83], [44, 10.71], [55, 8.21], [66, 7.03], [77, 6.46], [88, 6.24], [99, 6.19], [110, 6.09], [121, 6.03], [132, 6.03], [143, 5.99], [154, 6.01]] },
    { per: 12, q: [1, 2, 7, 8], pts: [[26, 20.67], [39, 11.7], [52, 8.23], [65, 6.86], [78, 6.41], [91, 6.08], [104, 6.08], [117, 6], [130, 6.01], [143, 6.05], [156, 5.98]] },
    { per: 14, q: [5, 6, 11], pts: [[30, 17.53], [45, 10.06], [60, 7.57], [75, 6.59], [90, 6.17], [105, 6.03], [120, 6.05], [135, 6], [150, 5.94]] },
    { per: 16, q: [4, 5, 10, 11], pts: [[34, 14.22], [51, 8.46], [68, 6.8], [85, 6.23], [102, 6.1], [119, 6.01], [136, 5.98], [153, 6.04]] },
  ];
  // 8 手＋U × 8 行で、1/5 にする手（1 行 8 手の何手目か。'' は 1/5 なし）ごとの色のつながりの数（2 万回ずつ）
  const PLACES = { '': 7.86, 1: 7.29, 2: 7.27, 12: 6.96, 3: 7.19, 13: 7.05, 23: 6.85, 123: 7.14, 4: 7.22, 14: 6.82, 24: 7.09,
    124: 6.81, 34: 6.76, 134: 6.82, 234: 7, 1234: 7.11, 5: 7.18, 15: 7.43, 25: 6.82, 125: 6.97, 35: 7.03, 135: 7.21, 235: 6.84,
    1235: 7.1, 45: 6.75, 145: 6.93, 245: 6.84, 1245: 7.03, 345: 6.96, 1345: 7.08, 2345: 7.08, 12345: 7.92, 6: 7.25, 16: 6.86,
    26: 7.4, 126: 6.93, 36: 6.82, 136: 7.46, 236: 6.89, 1236: 7.73, 46: 7.16, 146: 7.52, 246: 7.25, 1246: 7.36, 346: 6.87,
    1346: 8.49, 2346: 7.15, 12346: 8.38, 56: 6.83, 156: 6.9, 256: 6.89, 1256: 7.29, 356: 6.85, 1356: 7.44, 2356: 7.06,
    12356: 7.93, 456: 6.99, 1456: 7.86, 2456: 7.13, 12456: 7.96, 3456: 7.11, 13456: 8.41, 23456: 8.08, 123456: 9.58, 7: 7.32,
    17: 7.08, 27: 6.85, 127: 6.81, 37: 7.39, 137: 7.22, 237: 6.95, 1237: 7.07, 47: 6.84, 147: 7.46, 247: 7.5, 1247: 8.54,
    347: 6.9, 1347: 7.4, 2347: 7.8, 12347: 8.46, 57: 7.11, 157: 7.22, 257: 7.46, 1257: 7.39, 357: 7.25, 1357: 8.66, 2357: 7.45,
    12357: 8.95, 457: 6.83, 1457: 7.43, 2457: 8.51, 12457: 8.71, 3457: 7.12, 13457: 9.01, 23457: 8.43, 123457: 10.77, 67: 6.96,
    167: 6.82, 267: 6.93, 1267: 7.04, 367: 6.97, 1367: 7.37, 2367: 7.34, 12367: 7.89, 467: 6.84, 1467: 8.57, 2467: 7.43,
    12467: 8.59, 3467: 7.09, 13467: 8.73, 23467: 8.03, 123467: 9.82, 567: 7.18, 1567: 7.15, 2567: 7.77, 12567: 7.89, 3567: 7.15,
    13567: 9.01, 23567: 8.03, 123567: 10, 4567: 7.17, 14567: 8.54, 24567: 8.48, 124567: 9.83, 34567: 8.07, 134567: 10.91,
    234567: 9.71, 1234567: 12.77, 8: 7.63, 18: 7.22, 28: 7.23, 128: 7.24, 38: 7.03, 138: 6.98, 238: 6.95, 1238: 7.03, 48: 7.63,
    148: 6.99, 248: 7.3, 1248: 7.17, 348: 6.96, 1348: 6.97, 2348: 7.04, 12348: 7.65, 58: 7.04, 158: 6.99, 258: 7.49, 1258: 7.72,
    358: 7.54, 1358: 7.38, 2358: 8.36, 12358: 8.02, 458: 6.99, 1458: 7.16, 2458: 7.28, 12458: 7.89, 3458: 7.76, 13458: 7.7,
    23458: 8.22, 123458: 9.02, 68: 7.22, 168: 6.99, 268: 7.33, 1268: 7.1, 368: 7.49, 1368: 8.41, 2368: 7.26, 12368: 8.03,
    468: 7.32, 1468: 7.39, 2468: 8.41, 12468: 8.75, 3468: 7.35, 13468: 8.42, 23468: 8.63, 123468: 10.1, 568: 6.94, 1568: 7.05,
    2568: 7.29, 12568: 7.98, 3568: 8.37, 13568: 8.47, 23568: 8.26, 123568: 9.11, 4568: 7.09, 14568: 7.75, 24568: 8.55,
    124568: 9.7, 34568: 8.19, 134568: 9.36, 234568: 10.3, 1234568: 11.83, 78: 7.18, 178: 7.35, 278: 6.94, 1278: 7.19, 378: 6.98,
    1378: 7.12, 2378: 7, 12378: 7.6, 478: 7.04, 1478: 7.64, 2478: 7.36, 12478: 8.4, 3478: 7.19, 13478: 7.72, 23478: 7.76,
    123478: 9.06, 578: 6.97, 1578: 7.12, 2578: 8.42, 12578: 8.36, 3578: 7.43, 13578: 8.88, 23578: 8.51, 123578: 10.19, 4578: 6.99,
    14578: 7.72, 24578: 8.43, 124578: 9.42, 34578: 7.77, 134578: 9.58, 234578: 9.46, 1234578: 11.95, 678: 7.22, 1678: 7.19,
    2678: 7.12, 12678: 7.95, 3678: 7.74, 13678: 8.39, 23678: 7.99, 123678: 8.97, 4678: 7.23, 14678: 8.52, 24678: 8.82,
    124678: 10.44, 34678: 7.97, 134678: 9.49, 234678: 9.81, 1234678: 11.89, 5678: 7.13, 15678: 7.7, 25678: 8.12, 125678: 9.01,
    35678: 8.07, 135678: 10.23, 235678: 9.22, 1235678: 11.79, 45678: 7.71, 145678: 9.15, 245678: 10.16, 1245678: 11.95,
    345678: 9.22, 1345678: 12.08, 2345678: 12.05, 12345678: 15.41,
  };
  // エッジの位置と向き（1 行 10 手＋U の 2/5 だけ・1/5 だけ、Roudai 式は 1 行 9 手。tools/scramble-sim.js edges。2 万回）
  //   位置・向きの「半々からのずれ」の小数（向きの % は 50 + 100 × 値）。[手数, 位置, 向き]
  const EDGES = {
    only25: [[11, 0.579, 0.492], [22, 0.214, 0.389], [33, 0.085, 0.287], [44, 0.037, 0.209], [55, 0.021, 0.152], [66, 0.016, 0.11], [77, 0.015, 0.08],
      [88, 0.015, 0.059], [99, 0.015, 0.044], [110, 0.015, 0.033], [121, 0.015, 0.026], [132, 0.015, 0.021], [143, 0.015, 0.019], [154, 0.015, 0.017]],
    only15: [[11, 0.613, 0.414], [22, 0.456, 0.29], [33, 0.346, 0.196], [44, 0.267, 0.131], [55, 0.208, 0.087], [66, 0.163, 0.06], [77, 0.127, 0.042],
      [88, 0.099, 0.031], [99, 0.077, 0.023], [110, 0.061, 0.019], [121, 0.048, 0.018], [132, 0.039, 0.016], [143, 0.031, 0.016], [154, 0.025, 0.016]],
    roudai: [[9, 0.651, 0.474], [18, 0.261, 0.352], [27, 0.128, 0.231], [36, 0.066, 0.154], [45, 0.037, 0.101], [54, 0.023, 0.067], [63, 0.018, 0.046],
      [72, 0.017, 0.033], [81, 0.015, 0.025], [90, 0.016, 0.02], [99, 0.015, 0.017], [108, 0.015, 0.017], [117, 0.015, 0.016], [126, 0.016, 0.015],
      [135, 0.015, 0.016], [144, 0.015, 0.015], [153, 0.015, 0.015]],
  };
  const EDGE_RANDOM = { pos: 1.5, ori: 51.6 };
  const RANDOM = 6.0;
  const TEXT = {
    ja: {
      y: '色のつながりの数',
      only25: '2/5 だけ（WCA 公式）',
      only25Short: '2/5 だけ',
      only15: '1/5 だけ',
      randomShort: 'ランダムな状態',
      posY: 'エッジの位置（%）',
      oriY: 'エッジの向き：多いほう（%）',
      x: '手数',
      wca: 'WCA',
      neu: 'Roudai 式',
      random: 'ランダムな状態 6.0',
      moves: (m) => `${m} 手`,
      form: (per) => `${per} 手＋U`,
      others: 'ほかの長さ（6・10・12・14・16 手＋U）',
      roudaiForm: 'Roudai 式（8 手＋U）',
      placeX: '1 行で 1/5 にする手の数',
      place: (q) => (q ? q.split('').join('・') + ' 手目' : '1/5 なし'),
      placeOthers: 'ほかの置き方',
      chosen: 'Roudai 式（3・4 手目）',
      chosenShort: '3・4',
      offScale: (k, lo, hi, n) => `${k} 個：${lo === hi ? lo : `${lo}〜${hi}`}（${n} 通り）`,
      aria: {
        curve: '手数ごとの色のつながりの数。WCA は 77 手で 7.5、154 手で 6.1。Roudai 式スクランブルは 72 手で 6.8、135 手で 6.0。ランダムな状態は 6.0',
        length: '1 行の長さごとの、手数と色のつながりの数。1/5 回転を混ぜた 6〜16 手＋U の線はほぼ重なり、どれも WCA 公式より少ない手数でランダムな状態の 6.0 に近づく',
        edgePos: '手数ごとのエッジの位置。2/5 だけは 55 手で 2.1% とすぐ均等に近づき、1/5 だけは 77 手でも 12.7%。Roudai 式は 63 手で 1.8%。ランダムな状態は 1.5%',
        edgeOri: '手数ごとのエッジの向き（多いほうの割合）。2/5 だけは 77 手でも 58.0% で、半々に近づくのは 150 手前後。1/5 だけは 77 手で 54.2%。Roudai 式は 72 手で 53.3%。ランダムな状態は 51.6%',
        place: '8 手＋U で 1/5 にする位置の全 256 通りの色のつながりの数。1/5 が 2〜3 個で一番少なく（3・4 手目は 6.76）、4 個から増え、全部 1/5 では 15.4',
      },
    },
    en: {
      y: 'Joins',
      only25: '2/5 only (official WCA)',
      only25Short: '2/5 only',
      only15: '1/5 only',
      randomShort: 'Random state',
      posY: 'Edge position (%)',
      oriY: 'Edge flip: larger share (%)',
      x: 'Moves',
      wca: 'WCA',
      neu: 'Roudai',
      random: 'Random state 6.0',
      moves: (m) => `${m} moves`,
      form: (per) => `${per} moves + U`,
      others: 'Other lengths (6, 10, 12, 14, 16 moves + U)',
      roudaiForm: 'Roudai (8 moves + U)',
      placeX: '1/5 turns per line',
      place: (q) => (q ? 'moves ' + q.split('').join(', ') : 'no 1/5 turns'),
      placeOthers: 'Other placements',
      chosen: 'Roudai (moves 3, 4)',
      chosenShort: '3, 4',
      offScale: (k, lo, hi, n) => `${k} turns: ${lo === hi ? lo : `${lo}–${hi}`} (${n} ${n === 1 ? 'way' : 'ways'})`,
      aria: {
        curve: 'Joins by number of moves. WCA: 7.5 at 77 moves, 6.1 at 154. Roudai-style scramble: 6.8 at 72 moves, 6.0 at 135. Random state: 6.0',
        length: 'Joins by number of moves for each line length. The lines for 6 to 16 moves + U with 1/5 turns almost overlap, and all reach the random state of 6.0 in fewer moves than official WCA',
        edgePos: 'Edge position by number of moves. 2/5 only reaches 2.1% at 55 moves; 1/5 only is still 12.7% at 77. Roudai-style: 1.8% at 63. Random state: 1.5%',
        edgeOri: 'Edge flip (larger share) by number of moves. 2/5 only is still 58.0% at 77 moves and nears half and half around 150; 1/5 only is 54.2% at 77. Roudai-style: 53.3% at 72. Random state: 51.6%',
        place: 'Joins for all 256 placements of 1/5 turns in a line of 8 moves + U. Fewest with 2 or 3 turns (6.76 for moves 3, 4), more from 4, and 15.4 when all are 1/5',
      },
    },
  };
  const langOf = (box) => (box.closest('[lang]').getAttribute('lang') === 'en' ? 'en' : 'ja');

  // 大きさは表示する幅に合わせて描き直す（viewBox を実際の幅にして、文字をいつも 12px に。スマホで縮んで読めなくならないように）
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach((k) => e.setAttribute(k, attrs[k]));
    if (text != null) e.textContent = text;
    return e;
  };
  const htmlEl = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  // なぞる・タップで値を出す。マウスはグラフから出たら消す。指（とペン）は離すと pointerleave が来てすぐ消えてしまうので、
  // 離しても残し、ほかの場所（別のグラフも）をタップしたら消す
  let clipCount = 0; // 線を枠で切り取る clipPath の id（グラフごと・描き直すごとに別の id）
  let openTip = null; // 指で出しているツールチップ { hit, leave }
  // capture にして、タップしたグラフの pointerdown より先に、前のツールチップを消す
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (openTip && e.target !== openTip.hit) {
        openTip.leave();
        openTip = null;
      }
    },
    true
  );
  const bindTip = (hit, move, leave) => {
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', (e) => {
      move(e);
      if (e.pointerType !== 'mouse') openTip = { hit, leave };
    });
    hit.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') leave();
    });
  };
  // 凡例（[クラス, 名前]。クラスは .sim-key の種類）
  const legendOf = (items) => {
    const legend = htmlEl('div', 'sim-legend');
    items.forEach(([cls, label]) => {
      const item = htmlEl('span');
      item.append(htmlEl('span', 'sim-key ' + cls), label);
      legend.append(item);
    });
    return legend;
  };
  // 大きさはグラフごと（日本語・英語の 2 つがあり、隠れているほうも描くので、共有するとなぞったときの位置がずれる）
  const sizeOf = (box) => {
    const W = Math.max(300, Math.round(box.clientWidth) || 640);
    return { W, H: W < 480 ? 250 : 300 };
  };

  // ---- 手数と色のつながりの数の線のグラフ（手数ごとの崩れ方・1 行の長さ） ----
  // series：{ pts: [[手数, 値]], cls, label, end（線の右端に名前を出すときの上下のずれ）, dots（false で点なし） }
  // o：軸の範囲と目盛り・ランダム状態の値・値の書き方・右の余白・高さ（省略時は色のつながりのグラフの値）
  function drawLines(box, t, series, marks, aria, o) {
    const opt = Object.assign(
      { xMin: 22, xMax: 160, yMin: 0, yMax: 25, yTicks: [0, 5, 10, 15, 20, 25], ref: RANDOM, fmt: (v) => v.toFixed(2), padR: 78 },
      o || {}
    );
    const X_MIN = opt.xMin;
    const X_MAX = opt.xMax;
    const size = sizeOf(box);
    const W = size.W;
    // 狭いとき（スマホ）は線の右端の名前を出さない（注目する点の注記と重なるため。名前は上の凡例にある）。名前のための右の余白も詰める
    const narrow = W < 480;
    const PAD = { l: 44, r: narrow ? Math.min(opt.padR, 14) : opt.padR, t: 14, b: 40 };
    const H = opt.height || size.H;
    const xOf = (moves) => PAD.l + ((moves - X_MIN) / (X_MAX - X_MIN)) * (W - PAD.l - PAD.r);
    const yOf = (v) => PAD.t + (1 - (v - opt.yMin) / (opt.yMax - opt.yMin)) * (H - PAD.t - PAD.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': aria, class: 'sim-svg' });
    // 目盛り（横線）と y の数
    opt.yTicks.forEach((v) => {
      svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: yOf(v), y2: yOf(v), class: 'sim-grid' }));
      svg.append(svgEl('text', { x: PAD.l - 8, y: yOf(v) + 4, class: 'sim-tick', 'text-anchor': 'end' }, String(v)));
    });
    // x の数（33・55・77・110・154 手。狭いときは間引く）
    (W < 480 ? [33, 77, 154] : [33, 55, 77, 110, 154]).forEach((m) => {
      svg.append(svgEl('text', { x: xOf(m), y: H - PAD.b + 16, class: 'sim-tick', 'text-anchor': 'middle' }, String(m)));
    });
    svg.append(svgEl('text', { x: (PAD.l + W - PAD.r) / 2, y: H - 6, class: 'sim-axis', 'text-anchor': 'middle' }, t.x));
    // ランダム状態（目標）の線
    svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: yOf(opt.ref), y2: yOf(opt.ref), class: 'sim-ref' }));
    // 線はグラフの枠で切り取る（上限を超える点も捨てずに線を引き、線が枠の上の端から入るように。途中から浮いて始まらない）
    const clipId = 'sim-clip-' + ++clipCount;
    const clip = svgEl('clipPath', { id: clipId });
    clip.append(svgEl('rect', { x: PAD.l, y: PAD.t, width: W - PAD.l - PAD.r, height: H - PAD.t - PAD.b }));
    const defs = svgEl('defs');
    defs.append(clip);
    svg.append(defs);
    // 線と点（見せたい系列が上に来るよう、配列の順に描く）。点・右端の名前・なぞったときの値は、枠に入る点（shown）だけ
    series.forEach((s) => {
      const inX = s.pts.filter(([m]) => m >= X_MIN && m <= X_MAX);
      s.shown = inX.filter(([, v]) => v <= opt.yMax);
      const linePts = inX.map(([m, v]) => [xOf(m), yOf(v)]);
      const pts = s.shown.map(([m, v]) => [xOf(m), yOf(v)]);
      svg.append(svgEl('polyline', { points: linePts.map((p) => p.join(',')).join(' '), class: 'sim-line ' + s.cls, 'clip-path': `url(#${clipId})` }));
      if (s.dots !== false) pts.forEach((p) => svg.append(svgEl('circle', { cx: p[0], cy: p[1], r: 3, class: 'sim-dot ' + s.cls })));
      // 線の右端に名前（直接のラベル）
      if (s.end != null && !narrow) {
        const last = pts[pts.length - 1];
        svg.append(svgEl('text', { x: last[0] + 8, y: last[1] + s.end, class: 'sim-end' }, s.label));
      }
    });
    // 注目する点
    (marks || []).forEach(([moves, v, text, dy]) => {
      svg.append(svgEl('circle', { cx: xOf(moves), cy: yOf(v), r: 5.5, class: 'sim-mark' }));
      svg.append(svgEl('text', { x: xOf(moves) + 8, y: yOf(v) + dy, class: 'sim-note' }, text));
    });

    // なぞると、それぞれの系列のいちばん近い点の値を出す（十字線とツールチップ。系列ごとに 1 行の手数が違うので、手数も添える）
    const cross = svgEl('line', { y1: PAD.t, y2: H - PAD.b, class: 'sim-cross', visibility: 'hidden' });
    svg.append(cross);
    const hit = svgEl('rect', { x: PAD.l, y: PAD.t, width: W - PAD.l - PAD.r, height: H - PAD.t - PAD.b, fill: 'transparent' });
    svg.append(hit);
    const tip = htmlEl('div', 'sim-tip');
    tip.hidden = true;
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      const moves = X_MIN + ((x - PAD.l) / (W - PAD.l - PAD.r)) * (X_MAX - X_MIN);
      const near = series.map((s) => {
        const p = s.shown.reduce((a, b) => (Math.abs(b[0] - moves) < Math.abs(a[0] - moves) ? b : a));
        return { s, m: p[0], v: p[1] };
      });
      // 十字線は、カーソルにいちばん近い点の手数に合わせる
      const m = near.reduce((a, b) => (Math.abs(b.m - moves) < Math.abs(a.m - moves) ? b : a)).m;
      cross.setAttribute('x1', xOf(m));
      cross.setAttribute('x2', xOf(m));
      cross.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.replaceChildren();
      near.forEach(({ s, m: sm, v }) => {
        const row = htmlEl('div');
        row.append(htmlEl('span', 'sim-key ' + s.cls), `${s.tipLabel || s.label}  ${t.moves(sm)}  ${opt.fmt(v)}`);
        tip.append(row);
      });
      const left = (xOf(m) / W) * r.width;
      tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(0, left + 12)) + 'px';
    };
    const leave = () => {
      cross.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    };
    bindTip(hit, move, leave);
    return { svg, tip };
  }

  function drawCurve(box) {
    const t = TEXT[langOf(box)];
    const FROM = 2; // 3 行目から描く（1〜2 行は値が大きすぎて、見たいところがつぶれるので）
    const series = [
      { pts: WCA.map((v, i) => [(i + 1) * 11, v]).slice(FROM), cls: 'wca', label: t.wca, end: -6 },
      { pts: NEW.map((v, i) => [(i + 1) * 9, v]).slice(FROM), cls: 'neu', label: t.neu, end: 12 },
    ];
    // 注目する 2 点：今の WCA（77 手）と Roudai 式（72 手）。Roudai は線の下に（上は WCA の線と重なる）
    const marks = [
      [77, WCA[6], `${t.wca} ${t.moves(77)}: ${WCA[6].toFixed(1)}`, -8],
      [72, NEW[7], `${t.neu} ${t.moves(72)}: ${NEW[7].toFixed(1)}`, 20],
    ];
    const { svg, tip } = drawLines(box, t, series, marks, t.aria.curve);
    box.replaceChildren(legendOf([['wca', t.wca], ['neu', t.neu], ['ref', t.random]]), htmlEl('div', 'sim-ylabel', t.y), svg, tip);
  }

  function drawLength(box) {
    const t = TEXT[langOf(box)];
    // ほかの長さは細い灰色で先に描き、WCA と Roudai（8 手＋U）を上に重ねる
    const others = LENGTHS.slice(1)
      .filter((f) => f.per !== 8)
      .map((f) => ({ pts: f.pts, cls: 'other', label: t.form(f.per), dots: false }));
    const roudai = LENGTHS.find((f) => f.per === 8 && f.q.length);
    const series = others.concat([
      { pts: LENGTHS[0].pts, cls: 'wca', label: t.wca, end: -6 },
      { pts: roudai.pts, cls: 'neu', label: t.neu, tipLabel: t.form(8), end: 12 },
    ]);
    const { svg, tip } = drawLines(box, t, series, [], t.aria.length);
    box.replaceChildren(
      legendOf([['wca', t.wca], ['neu', t.roudaiForm], ['other', t.others], ['ref', t.random]]),
      htmlEl('div', 'sim-ylabel', t.y),
      svg,
      tip
    );
  }

  // ---- 1/5 の置き方の 256 通り（1/5 の数ごとの列に、1 通りずつ点で並べる） ----
  function drawPlace(box) {
    const t = TEXT[langOf(box)];
    const PAD = { l: 44, r: 12, t: 26, b: 40 };
    const { W, H } = sizeOf(box);
    const Y_LO = 5.5;
    const Y_HI = 11.5;
    const colW = (W - PAD.l - PAD.r) / 9;
    const cx = (k) => PAD.l + (k + 0.5) * colW;
    const yOf = (v) => PAD.t + (1 - (v - Y_LO) / (Y_HI - Y_LO)) * (H - PAD.t - PAD.b);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t.aria.place, class: 'sim-svg' });
    [6, 7, 8, 9, 10, 11].forEach((v) => {
      svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: yOf(v), y2: yOf(v), class: 'sim-grid' }));
      svg.append(svgEl('text', { x: PAD.l - 8, y: yOf(v) + 4, class: 'sim-tick', 'text-anchor': 'end' }, String(v)));
    });
    for (let k = 0; k <= 8; k++) {
      svg.append(svgEl('text', { x: cx(k), y: H - PAD.b + 16, class: 'sim-tick', 'text-anchor': 'middle' }, String(k)));
    }
    svg.append(svgEl('text', { x: (PAD.l + W - PAD.r) / 2, y: H - 6, class: 'sim-axis', 'text-anchor': 'middle' }, t.placeX));
    svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: yOf(RANDOM), y2: yOf(RANDOM), class: 'sim-ref' }));

    // 点の位置：列の中で、値の小さい順に、重ならないよう左右へずらす（ビースウォーム）
    const R = 2.6;
    const STEP = 2 * R + 0.6;
    const dots = [];
    const byCount = {};
    Object.keys(PLACES).forEach((q) => (byCount[q.length] = byCount[q.length] || []).push({ q, v: PLACES[q] }));
    const off = [];
    Object.keys(byCount).forEach((k) => {
      const list = byCount[k].sort((a, b) => a.v - b.v);
      const lo = list[0].v;
      const hi = list[list.length - 1].v;
      if (hi > Y_HI) {
        off.push({ k: Number(k), lo, hi, n: list.length });
        return;
      }
      const placed = [];
      const maxOff = colW / 2 - R;
      list.forEach((d) => {
        const y = yOf(d.v);
        let x = cx(Number(k));
        for (let i = 0; i < 40; i++) {
          const dx = i === 0 ? 0 : Math.ceil(i / 2) * STEP * (i % 2 ? 1 : -1);
          if (Math.abs(dx) > maxOff) continue;
          if (placed.every((p) => Math.hypot(p.x - (x + dx), p.y - y) >= STEP)) {
            x += dx;
            break;
          }
        }
        placed.push({ x, y });
        dots.push(Object.assign({ x, y }, d));
      });
    });
    const CHOSEN = '34';
    dots.forEach((d) => {
      if (d.q === CHOSEN) return;
      svg.append(svgEl('circle', { cx: d.x, cy: d.y, r: R, class: 'sim-pt' }));
    });
    // 選んだ 3・4 手目（青）は大きく、上に描く
    const chosen = dots.find((d) => d.q === CHOSEN);
    svg.append(svgEl('circle', { cx: chosen.x, cy: chosen.y, r: 4.5, class: 'sim-pt neu' }));
    // 3・4 手目には名前（左側は 0・1 個の列で、この高さには点が無い）
    svg.append(svgEl('text', { x: chosen.x - 9, y: chosen.y + 4, class: 'sim-note', 'text-anchor': 'end' }, t.chosenShort));
    // 上にはみ出す列（7・8 個）は、上の端に ▲ と値
    off.forEach(({ k, lo, hi }) => {
      const x = cx(k);
      svg.append(svgEl('path', { d: `M${x - 5},${PAD.t - 2} L${x + 5},${PAD.t - 2} L${x},${PAD.t - 10} Z`, class: 'sim-pt' }));
      svg.append(svgEl('text', { x, y: PAD.t + 12, class: 'sim-tick', 'text-anchor': 'middle' }, lo === hi ? lo.toFixed(1) : '≈' + Math.round((lo + hi) / 2)));
    });

    // なぞると、いちばん近い点の置き方と値（上にはみ出す列は、その列の範囲）
    const ring = svgEl('circle', { r: 6.5, class: 'sim-mark', visibility: 'hidden' });
    svg.append(ring);
    const hit = svgEl('rect', { x: PAD.l, y: 0, width: W - PAD.l - PAD.r, height: H - PAD.b, fill: 'transparent' });
    svg.append(hit);
    const tip = htmlEl('div', 'sim-tip');
    tip.hidden = true;
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      const y = ((e.clientY - r.top) / r.height) * H;
      const k = Math.max(0, Math.min(8, Math.floor((x - PAD.l) / colW)));
      const o = off.find((f) => f.k === k);
      let text;
      let px;
      let py;
      if (o) {
        text = t.offScale(k, o.lo.toFixed(2), o.hi.toFixed(2), o.n);
        px = cx(k);
        py = PAD.t;
        ring.setAttribute('visibility', 'hidden');
      } else {
        const d = dots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
        text = `${t.place(d.q)}  ${d.v.toFixed(2)}`;
        px = d.x;
        py = d.y;
        ring.setAttribute('cx', d.x);
        ring.setAttribute('cy', d.y);
        ring.setAttribute('visibility', 'visible');
      }
      tip.hidden = false;
      tip.textContent = text;
      const left = (px / W) * r.width;
      tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(0, left + 12)) + 'px';
      // 点の少し上に（svg の上端は凡例の下なので、箱の上端からのずれを足す）
      tip.style.top = (py / H) * r.height + (r.top - box.getBoundingClientRect().top) - tip.offsetHeight - 10 + 'px';
    };
    const leave = () => {
      ring.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    };
    bindTip(hit, move, leave);
    box.replaceChildren(
      legendOf([['dot neu', t.chosen], ['dot', t.placeOthers], ['ref', t.random]]),
      htmlEl('div', 'sim-ylabel', t.y),
      svg,
      tip
    );
  }

  // ---- エッジの位置と向き（2 つのグラフを並べる。狭い画面では縦に積む） ----
  function drawEdges(box) {
    const t = TEXT[langOf(box)];
    const pct = (v) => v.toFixed(1) + '%';
    const legend = legendOf([['wca', t.only25], ['dark', t.only15], ['neu', t.neu], ['ref', t.randomShort]]);
    const wrap = htmlEl('div', 'sim-pair');
    const cells = [htmlEl('div', 'sim-cell'), htmlEl('div', 'sim-cell')];
    wrap.append(...cells);
    box.replaceChildren(legend, wrap);
    const seriesOf = (conv) => [
      { pts: EDGES.only15.map((p) => [p[0], conv(p)]), cls: 'dark', label: t.only15, dots: false },
      { pts: EDGES.only25.map((p) => [p[0], conv(p)]), cls: 'wca', label: t.only25Short, dots: false },
      { pts: EDGES.roudai.map((p) => [p[0], conv(p)]), cls: 'neu', label: t.neu, dots: false },
    ];
    const charts = [
      {
        y: t.posY,
        aria: t.aria.edgePos,
        series: seriesOf((p) => p[1] * 100),
        o: { xMin: 9, xMax: 156, yMin: 0, yMax: 40, yTicks: [0, 10, 20, 30, 40], ref: EDGE_RANDOM.pos, fmt: pct, padR: 14, height: 230 },
      },
      {
        y: t.oriY,
        aria: t.aria.edgeOri,
        series: seriesOf((p) => 50 + p[2] * 100),
        o: { xMin: 9, xMax: 156, yMin: 50, yMax: 80, yTicks: [50, 60, 70, 80], ref: EDGE_RANDOM.ori, fmt: pct, padR: 14, height: 230 },
      },
    ];
    charts.forEach((c, i) => {
      const { svg, tip } = drawLines(cells[i], t, c.series, [], c.aria, c.o);
      cells[i].replaceChildren(htmlEl('div', 'sim-ylabel', c.y), svg, tip);
    });
  }

  const DRAW = { curve: drawCurve, length: drawLength, place: drawPlace, edges: drawEdges };

  // 幅が変わったら描き直す（画面を回す・言語を切り替えて隠れていた記事が出たときも）
  document.querySelectorAll('.sim-chart').forEach((box) => {
    const draw = DRAW[box.dataset.chart || 'curve'];
    let width = -1;
    const redraw = () => {
      const w = Math.round(box.clientWidth);
      if (w === width || (w === 0 && width !== -1)) return;
      width = w;
      draw(box);
    };
    redraw();
    if (window.ResizeObserver) new ResizeObserver(redraw).observe(box);
  });
})();
