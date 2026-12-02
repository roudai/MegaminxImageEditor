// 新方式のスクランブルの説明（scramble.html）：手数ごとの崩れ方のグラフを描く。
// 値は tools/scramble-sim.js curve（1 万本ずつ）の結果。ページの中の表（「数値で見る」）と同じ値。
// 日本語・英語の記事それぞれの .sim-chart に、その言語の文字で描く（言語の切り替えは legal.js が記事ごと出し分ける）
(function () {
  'use strict';
  // 行数 1〜14（手数は行数 × 11）。くっついた組の数（角と辺・辺とセンター。120 組のうち）
  const WCA = [67.76, 45.49, 31.68, 23.13, 17.37, 13.58, 11.26, 9.57, 8.47, 7.76, 7.29, 6.86, 6.63, 6.45];
  const NEW = [48.63, 22.03, 12.45, 8.61, 7.22, 6.53, 6.22, 6.11, 6.04, 6.02, 5.99, 5.97, 6.02, 5.99];
  const RANDOM = 6.0;
  const FROM = 2; // 3 行目（33 手）から描く（1〜2 行は値が大きすぎて、見たいところがつぶれるので）
  const TEXT = {
    ja: {
      x: '手数',
      y: 'くっついた組の数',
      wca: 'WCA',
      neu: '新方式',
      random: 'ランダム状態 6.0',
      moves: (m) => `${m} 手`,
      aria: '手数ごとのくっついた組の数。WCA は 77 手で 11.3、154 手で 6.5。新方式は 66 手で 6.5、77 手で 6.2。ランダム状態は 6.0',
    },
    en: {
      x: 'Moves',
      y: 'Pairs still joined',
      wca: 'WCA',
      neu: 'New style',
      random: 'Random state 6.0',
      moves: (m) => `${m} moves`,
      aria: 'Pairs still joined by number of moves. WCA: 11.3 at 77 moves, 6.5 at 154. New style: 6.5 at 66 moves, 6.2 at 77. Random state: 6.0',
    },
  };

  // 大きさは表示する幅に合わせて描き直す（viewBox を実際の幅にして、文字をいつも 12px に。スマホで縮んで読めなくならないように）
  let W = 640;
  let H = 300;
  const PAD = { l: 44, r: 78, t: 14, b: 40 };
  const X_MAX = 160;
  const Y_MAX = 35;
  const xOf = (moves) => PAD.l + ((moves - 22) / (X_MAX - 22)) * (W - PAD.l - PAD.r);
  const yOf = (v) => PAD.t + (1 - v / Y_MAX) * (H - PAD.t - PAD.b);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach((k) => e.setAttribute(k, attrs[k]));
    if (text != null) e.textContent = text;
    return e;
  };

  function draw(box) {
    W = Math.max(300, Math.round(box.clientWidth) || 640);
    H = W < 480 ? 250 : 300;
    const t = TEXT[box.closest('[lang]').getAttribute('lang') === 'en' ? 'en' : 'ja'];
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t.aria, class: 'sim-svg' });
    // 目盛り（横線）と y の数
    [0, 10, 20, 30].forEach((v) => {
      svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: yOf(v), y2: yOf(v), class: 'sim-grid' }));
      svg.append(svgEl('text', { x: PAD.l - 8, y: yOf(v) + 4, class: 'sim-tick', 'text-anchor': 'end' }, String(v)));
    });
    // x の数（33・66・77・110・154 手。狭いときは 66 を省く（77 と重なるため））
    (W < 480 ? [33, 77, 110, 154] : [33, 66, 77, 110, 154]).forEach((m) => {
      svg.append(svgEl('text', { x: xOf(m), y: H - PAD.b + 16, class: 'sim-tick', 'text-anchor': 'middle' }, String(m)));
    });
    svg.append(svgEl('text', { x: (PAD.l + W - PAD.r) / 2, y: H - 6, class: 'sim-axis', 'text-anchor': 'middle' }, t.x));
    // ランダム状態（目標）の線
    svg.append(svgEl('line', { x1: PAD.l, x2: W - PAD.r, y1: yOf(RANDOM), y2: yOf(RANDOM), class: 'sim-ref' }));
    // 線と点
    const series = [
      { data: WCA, cls: 'wca', label: t.wca },
      { data: NEW, cls: 'neu', label: t.neu },
    ];
    series.forEach((s) => {
      const pts = s.data.slice(FROM).map((v, i) => [xOf((i + FROM + 1) * 11), yOf(v)]);
      svg.append(svgEl('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: 'sim-line ' + s.cls }));
      pts.forEach((p) => svg.append(svgEl('circle', { cx: p[0], cy: p[1], r: 3, class: 'sim-dot ' + s.cls })));
      // 線の右端に名前（直接のラベル）
      const last = pts[pts.length - 1];
      svg.append(svgEl('text', { x: last[0] + 8, y: last[1] + (s.cls === 'wca' ? -6 : 12), class: 'sim-end' }, s.label));
    });
    // 注目する 2 点：今の WCA（77 手）と新方式（66 手）
    const mark = (moves, v, text, dy) => {
      svg.append(svgEl('circle', { cx: xOf(moves), cy: yOf(v), r: 5.5, class: 'sim-mark' }));
      svg.append(svgEl('text', { x: xOf(moves) + 8, y: yOf(v) + dy, class: 'sim-note' }, text));
    };
    mark(77, WCA[6], `${t.wca} ${t.moves(77)}: ${WCA[6].toFixed(1)}`, -8);
    mark(66, NEW[5], `${t.neu} ${t.moves(66)}: ${NEW[5].toFixed(1)}`, 20); // 線の下に（上は WCA の線と重なる）

    // なぞると、いちばん近い手数の 2 つの値を出す（十字線とツールチップ）
    const cross = svgEl('line', { y1: PAD.t, y2: H - PAD.b, class: 'sim-cross', visibility: 'hidden' });
    svg.append(cross);
    const hit = svgEl('rect', { x: PAD.l, y: PAD.t, width: W - PAD.l - PAD.r, height: H - PAD.t - PAD.b, fill: 'transparent' });
    svg.append(hit);
    const tip = document.createElement('div');
    tip.className = 'sim-tip';
    tip.hidden = true;
    const move = (e) => {
      const r = svg.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width) * W;
      let i = Math.round(((x - PAD.l) / (W - PAD.l - PAD.r)) * ((X_MAX - 22) / 11) + 2) - 1;
      i = Math.max(FROM, Math.min(WCA.length - 1, i));
      const m = (i + 1) * 11;
      cross.setAttribute('x1', xOf(m));
      cross.setAttribute('x2', xOf(m));
      cross.setAttribute('visibility', 'visible');
      tip.hidden = false;
      tip.replaceChildren();
      const head = document.createElement('div');
      head.className = 'sim-tip-head';
      head.textContent = t.moves(m);
      tip.append(head);
      [
        ['wca', t.wca, WCA[i]],
        ['neu', t.neu, NEW[i]],
      ].forEach(([cls, label, v]) => {
        const row = document.createElement('div');
        const key = document.createElement('span');
        key.className = 'sim-key ' + cls;
        row.append(key, `${label}  ${v.toFixed(2)}`);
        tip.append(row);
      });
      const left = (xOf(m) / W) * r.width;
      tip.style.left = Math.min(r.width - 150, Math.max(0, left + 12)) + 'px';
    };
    const leave = () => {
      cross.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    };
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', leave);

    // 凡例（2 系列なので、線の名前に加えて上にも出す）と、目標のランダム状態の点線
    const legend = document.createElement('div');
    legend.className = 'sim-legend';
    series.forEach((s) => {
      const item = document.createElement('span');
      const key = document.createElement('span');
      key.className = 'sim-key ' + s.cls;
      item.append(key, s.label);
      legend.append(item);
    });
    // ランダム状態（点線）も凡例に（グラフの中に書くと、狭い画面で注記と重なるため）
    const ref = document.createElement('span');
    const refKey = document.createElement('span');
    refKey.className = 'sim-key ref';
    ref.append(refKey, t.random);
    legend.append(ref);
    const yLabel = document.createElement('div');
    yLabel.className = 'sim-ylabel';
    yLabel.textContent = t.y;
    box.replaceChildren(legend, yLabel, svg, tip);
  }

  // 幅が変わったら描き直す（画面を回す・言語を切り替えて隠れていた記事が出たときも）
  document.querySelectorAll('.sim-chart').forEach((box) => {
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
