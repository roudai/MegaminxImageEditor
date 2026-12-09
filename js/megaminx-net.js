/*
 * メガミンクス全体の状態の画像（SVG）。スクランブルのあとの状態を見るため（ソルブの練習・記録・スクランブルの説明のページ）。仕様: reference/PRACTICE_SPEC.md「状態の画像」
 *
 *   MegaminxNet.svg(state, options)  SVG の文字列。state は MegaminxState の 132 ステッカーの状態（applyScramble など）
 *     options.scheme  面名 → 色（#rrggbb。既定は MegaminxState.WCA_SCHEME：白が上・緑が正面）
 *     options.label   読み上げ用の説明（role="img" の aria-label。省略時は付けない）
 *   MegaminxNet.render(el, state, options)  （ブラウザ）el の中身をその SVG にする
 *   MegaminxNet.shapes()  描く多角形の一覧（node のテスト用）
 *
 * 見た目（Twizzle の「floating」と同じ考え）：
 *   正面（F）の向きから見た 6 面（F と、そのまわりの U・R・DR・DL・L）を、黒い本体の上にステッカーを並べて描く（正射影。U が上）。
 *   見えない裏の 6 面のステッカーのうち、見えている面にもステッカーがあるピース（輪郭にかかるエッジ・コーナー）の裏側のステッカーは、
 *   その面の外向きにずらして輪郭の外に浮かせて描く。裏の真ん中の面（B）と、見えないピースだけのステッカーは描かない
 * DOM 非依存（render だけ DOM を使う）。ブラウザでは window.MegaminxNet、node では module.exports として公開する。
 * MegaminxState（js/megaminx-state.js）を先に読み込むこと（node では require する）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./megaminx-state.js'));
  } else {
    root.MegaminxNet = factory(root.MegaminxState);
  }
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const add = (...vs) => [0, 1, 2].map((i) => vs.reduce((s, v) => s + v[i], 0));
  const mul = (v, k) => v.map((x) => x * k);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => mul(v, 1 / Math.sqrt(dot(v, v)));
  const pieceKey = (faces) => faces.slice().sort().join(',');

  const C = 1 / Math.sqrt(5); // 隣り合う面の法線の内積
  const CUT = 0.42; // 面の切れ目：辺から中心までのうち、辺から何割のところで切るか（コーナー・エッジの大きさ）
  const GAP = 0.86; // ステッカーの大きさ（ピースの形をこの割合に縮め、黒い本体のすき間を見せる）
  const FLOAT = 0.3; // 裏のステッカーを面の外向きにずらす量（面の中心までの距離 1 に対して）
  const STRETCH = 1.9; // 裏のステッカーを外向きに伸ばす倍率（斜めに見えて細くなる分を戻す）

  const FACES = M.FACES;
  const N = {};
  FACES.forEach((f) => {
    N[f] = M.normal(f);
  });
  const VIEW = N.F; // 見る向き（正面 F の外から）
  const UP = unit(sub(N.U, mul(VIEW, dot(N.U, VIEW))));
  const RIGHT = (() => {
    const r = cross(UP, VIEW);
    return dot(r, N.R) > 0 ? r : mul(r, -1);
  })();
  const project = (p) => [dot(p, RIGHT), -dot(p, UP)];

  const INDEX = {};
  M.stickers().forEach((s, i) => {
    INDEX[s.face + '|' + s.key] = i;
  });

  // 面 f の、まわりの面を回る順に並べた一覧
  function neighborsInOrder(f) {
    const e1 = unit(sub(N[FACES.find((g) => g !== f && Math.abs(dot(N[f], N[g]) - C) < 1e-9)], mul(N[f], C)));
    const e2 = cross(N[f], e1);
    return FACES.filter((g) => g !== f && Math.abs(dot(N[f], N[g]) - C) < 1e-9)
      .map((g) => ({ g: g, a: Math.atan2(dot(N[g], e2), dot(N[g], e1)) }))
      .sort((x, y) => x.a - y.a)
      .map((x) => x.g);
  }

  // 1 面のステッカー（中心 1・エッジ 5・コーナー 5）の 3D の多角形と、state の添字
  function faceStickers(f) {
    const ns = neighborsInOrder(f);
    const e1 = unit(sub(N[ns[0]], mul(N[f], C)));
    const e2 = cross(N[f], e1);
    const to2 = (v) => [dot(v, e1), dot(v, e2)];
    const to3 = (p) => add(N[f], mul(e1, p[0]), mul(e2, p[1]));
    const apothem = (1 - C) / Math.sqrt(1 - C * C); // 面の中心から辺までの距離
    // まわりの面 g の向き（面の中で辺に向かう単位ベクトル）。辺は u·d = apothem、切れ目は u·d = apothem·(1 − CUT)
    const dir = {};
    ns.forEach((g) => {
      dir[g] = to2(unit(sub(N[g], mul(N[f], C))));
    });
    const meet = (g, rg, h, rh) => {
      const [a, b] = dir[g];
      const [c, d] = dir[h];
      const det = a * d - b * c;
      return [(rg * d - b * rh) / det, (a * rh - rg * c) / det];
    };
    const edge = apothem;
    const cut = apothem * (1 - CUT);
    const n = ns.length;
    const list = [];
    const at = (key, poly) => list.push({ face: f, key: key, index: INDEX[f + '|' + key], points: poly.map(to3) });
    at('c', ns.map((g, i) => meet(g, cut, ns[(i + 1) % n], cut)));
    ns.forEach((g, i) => {
      const prev = ns[(i + n - 1) % n];
      const next = ns[(i + 1) % n];
      // エッジ（g との境）
      at(pieceKey([f, g]), [meet(g, edge, prev, cut), meet(g, edge, next, cut), meet(g, cut, next, cut), meet(g, cut, prev, cut)]);
      // コーナー（g と next の間の頂点）
      at(pieceKey([f, g, next]), [meet(g, edge, next, edge), meet(next, edge, g, cut), meet(g, cut, next, cut), meet(g, edge, next, cut)]);
    });
    return { outline: ns.map((g, i) => to3(meet(g, edge, ns[(i + 1) % n], edge))), stickers: list };
  }

  const shrink = (pts, k) => {
    const c = mul(add(...pts), 1 / pts.length);
    return pts.map((p) => add(c, mul(sub(p, c), k)));
  };

  // 描くもの：見える面の本体（黒）とステッカー、裏の浮かせたステッカー
  let SHAPES = null;
  function shapes() {
    if (SHAPES) return SHAPES;
    const visible = (f) => dot(N[f], VIEW) > 1e-9;
    const front = [];
    const floating = [];
    const shownPieces = new Set();
    FACES.filter(visible).forEach((f) => {
      const fs = faceStickers(f);
      front.push({ face: f, body: true, points: fs.outline.map(project) });
      fs.stickers.forEach((s) => {
        shownPieces.add(s.key);
        front.push({ face: f, key: s.key, index: s.index, points: shrink(s.points, GAP).map(project) });
      });
    });
    FACES.filter((f) => !visible(f)).forEach((f) => {
      // 裏の面は斜めに見えて細くなるので、面ごとに外向き（画面で面の中心の向き）に STRETCH 倍に伸ばす（輪郭の外の位置から）
      const list = faceStickers(f).stickers.filter((s) => s.key !== 'c' && shownPieces.has(s.key));
      if (!list.length) return; // 裏の真ん中の B 面（画面の中心の向きで、外向きが無い）
      const out = project(N[f]);
      const len = Math.hypot(out[0], out[1]);
      const r = [out[0] / len, out[1] / len];
      const projected = list.map((s) => shrink(s.points.map((p) => add(p, mul(N[f], FLOAT))), GAP).map(project));
      const base = Math.min(...projected.flat().map(([x, y]) => x * r[0] + y * r[1])); // 輪郭に一番近いところ
      projected.forEach((pts, i) => {
        const s = list[i];
        const points = pts.map(([x, y]) => {
          const along = x * r[0] + y * r[1];
          const extra = (along - base) * (STRETCH - 1);
          return [x + r[0] * extra, y + r[1] * extra];
        });
        floating.push({ face: f, key: s.key, index: s.index, floating: true, points: points });
      });
    });
    SHAPES = floating.concat(front);
    return SHAPES;
  }

  const fmt = (x) => (Math.round(x * 1000) / 1000).toString();
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  function svg(state, options) {
    const opts = options || {};
    const scheme = opts.scheme || M.WCA_SCHEME;
    const list = shapes();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    list.forEach((s) =>
      s.points.forEach(([x, y]) => {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      })
    );
    const pad = 0.04;
    const box = [minX - pad, minY - pad, maxX - minX + 2 * pad, maxY - minY + 2 * pad].map(fmt).join(' ');
    const body = list
      .map((s) => {
        const d = s.points.map(([x, y]) => fmt(x) + ',' + fmt(y)).join(' ');
        if (s.body) return '<polygon class="mx-net-body" points="' + d + '" fill="#111" stroke="#111" stroke-width="0.03" stroke-linejoin="round"/>';
        const color = scheme[state[s.index]] || '#888';
        // 浮かせたステッカーは下に本体が無いので、細い黒の縁を付ける（ライトの白い背景で白のステッカーが見えるように）
        const edge = s.floating ? ' class="mx-net-float" stroke="#111" stroke-width="0.02" stroke-linejoin="round"' : '';
        return '<polygon points="' + d + '" fill="' + esc(color) + '"' + edge + '/>';
      })
      .join('');
    const a11y = opts.label ? ' role="img" aria-label="' + esc(opts.label) + '"' : ' aria-hidden="true"';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + box + '"' + a11y + '>' + body + '</svg>';
  }

  function render(el, state, options) {
    el.innerHTML = svg(state, options);
  }

  return { svg: svg, render: render, shapes: shapes };
});
