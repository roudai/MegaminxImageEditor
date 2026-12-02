// メガミンクス上面（U面11枚＋側面上段15枚）の画像を canvas に描く（入力欄に依存しない描画だけ）。
// index.html（megaminx.js 経由）と一覧ページ（pll.html）で使う。node では module.exports（テスト・手順表の PDF のテスト）。
//
//   MegaminxDraw.draw(canvas, ucolor, scolor, { border, background })
//     canvas の幅を画像サイズとして描く。border は線の色（省略時は黒）、
//     background は背景色（省略・null なら透明）
//   MegaminxDraw.shapes(size, ucolor, scolor) … 描く形（多角形・線と線の太さ）の一覧。draw と手順表の PDF（case-sheet.js）で共有
//   MegaminxDraw.rgb(color)          … 色コード・#rrggbb → [r, g, b]（0〜1。PDF 用）
//   MegaminxDraw.colorConvert(color) … 色コード（d u p …）または #rrggbb → CSS の色
//   MegaminxDraw.hitTest(size, x, y) … 画像サイズ size の画像の座標 (x, y) にあるステッカーの id
//     （uface0..10 / sface1..15。エディタの「色を直接指定」で画像をクリックしたとき）。無ければ null
//
// 描画の座標：頂点 k（0..4）は上から反時計回り、辺 k は頂点 k と k+1 の間（辺2が下＝F）。
//   ucolor[0]        U中心
//   ucolor[1 + 2k]   U面の角（頂点 k）
//   ucolor[2 + 2k]   U面の辺（辺 k）
//   scolor[3k..3k+2] 辺 k の側面上段（左の角・辺・右の角）
(function () {
  'use strict';

  // 色コード → CSSの色。'#' で始まる値（任意色）はそのまま使う
  const COLORS = {
    d: 'dimgray', u: 'lightgray', p: 'pink', c: 'lemonchiffon', a: 'aqua', o: 'orange', l: 'lawngreen',
    b: 'dodgerblue', y: 'yellow', s: 'darkviolet', g: 'seagreen', r: 'red', w: 'white', x: 'black', z: '#1b1b1b',
  };
  function colorConvert(color) {
    return typeof color === 'string' && color[0] === '#' ? color : COLORS[color];
  }

  // 画像サイズ size のときの座標（描画と当たり判定で共有する）
  function geometry(size) {
    const origin = size / 2; // 画像サイズの半分
    const R = {
      center: (origin * 35) / 105, // U中心の五角形
      inner: (origin * 80) / 105, // U面の外周
      outer: (origin * 100) / 105, // 側面の外周
      in: (origin * 65) / 105, // 辺の点（U面側）
      out: (origin * 84) / 105, // 辺の点（外周側）
    };

    // 頂点 k の方向にある半径 r の点
    function corner(r, k) {
      const t = (2 * Math.PI * k) / 5 + Math.PI / 2;
      return [origin + r * Math.cos(t), origin - r * Math.sin(t) + origin / 12];
    }

    // 辺 k の中央付近の点。side: 'in'（U面との境）/ 'out'（外周）、l: 0（頂点 k 側）/ 1（頂点 k+1 側）
    function edge(side, k, l) {
      const r = side === 'in' ? R.in : R.out;
      const gap = side === 'in' ? 0.043 : 0.081;
      const angle = l === 0 ? 0.4 * k + 0.2 - gap : 0.4 * k + 0.2 + gap;
      const t = angle * Math.PI + Math.PI / 2;
      return [origin + r * Math.cos(t), origin - r * Math.sin(t) + origin / 12];
    }

    return { origin: origin, R: R, corner: corner, edge: edge };
  }

  // ステッカーの多角形の一覧（描く順）。id は入力欄の id（ucolor[i] → uface{i}、scolor[i] → sface{i+1}）、
  // u / s は ucolor / scolor の添字
  function stickers(size) {
    const { R, corner, edge } = geometry(size);
    const prev = (k) => (k + 4) % 5;
    const upCorner = (k) => [corner(R.center, k), edge('in', prev(k), 1), corner(R.inner, k), edge('in', k, 0)];
    const upEdge = (k) => [corner(R.center, k), edge('in', k, 0), edge('in', k, 1), corner(R.center, k + 1)];
    const sideCornerLeft = (k) => [corner(R.inner, k), corner(R.outer, k), edge('out', k, 0), edge('in', k, 0)];
    const sideCornerRight = (k) => [corner(R.inner, k), corner(R.outer, k), edge('out', prev(k), 1), edge('in', prev(k), 1)];
    const sideEdge = (k) => [edge('in', k, 0), edge('out', k, 0), edge('out', k, 1), edge('in', k, 1)];

    const u = (i, points) => ({ id: 'uface' + i, u: i, points: points });
    const s = (i, points) => ({ id: 'sface' + (i + 1), s: i, points: points });
    const list = [u(0, [0, 1, 2, 3, 4].map((k) => corner(R.center, k)))];
    for (let k = 0; k < 5; k++) {
      list.push(u(1 + 2 * k, upCorner(k)), u(2 + 2 * k, upEdge(k)));
    }
    for (let k = 0; k < 5; k++) {
      list.push(s(3 * k, sideCornerLeft(k)), s(3 * k + 1, sideEdge(k)), s(3 * k + 2, sideCornerRight((k + 1) % 5)));
    }
    return list;
  }

  // 点が多角形の中にあるか（交差数で判定）
  function inside(points, x, y) {
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }

  // 画像サイズ size の画像で、座標 (x, y) にあるステッカーの id（uface0..10 / sface1..15）。無ければ null
  function hitTest(size, x, y) {
    const found = stickers(size).find((st) => inside(st.points, x, y));
    return found ? found.id : null;
  }

  // 描く形の一覧（canvas の draw と手順表の PDF（case-sheet.js）で共有する）。描く順に
  //   { points, fill, width }   多角形（fill は CSS の色。無ければ塗らない）。線の太さ width・色は opts.border
  //   { line: [[x1, y1], [x2, y2]], width }  線
  // 線の太さは画像サイズに比例（200px のときステッカー 2px・輪郭 4px）
  function shapes(size, ucolor, scolor, options) {
    const { origin, R, corner } = geometry(size);
    const pentagonPoints = (r) => [0, 1, 2, 3, 4].map((k) => corner(r, k));
    const thin = (2 * origin) / 100;
    const thick = (4 * origin) / 100;
    const list = stickers(size).map((st) => ({
      points: st.points,
      fill: colorConvert(st.u != null ? ucolor[st.u] : scolor[st.s]),
      width: thin,
    }));
    // 輪郭：U面の外周、側面の外周、側面の区切り5本
    list.push({ points: pentagonPoints(R.inner), width: thick }, { points: pentagonPoints(R.outer), width: thick });
    for (let k = 0; k < 5; k++) list.push({ line: [corner(R.inner, k), corner(R.outer, k)], width: thick });
    return list;
  }

  function draw(canvas, ucolor, scolor, options) {
    const opts = options || {};
    const ctx = canvas.getContext('2d');
    const size = canvas.width;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (opts.background) {
      ctx.fillStyle = opts.background;
      ctx.fillRect(0, 0, size, size);
    }

    ctx.strokeStyle = colorConvert(opts.border || '#000000');
    shapes(size, ucolor, scolor, opts).forEach((sh) => {
      ctx.lineWidth = sh.width;
      ctx.beginPath();
      const points = sh.points || sh.line;
      ctx.moveTo(points[0][0], points[0][1]);
      points.slice(1).forEach((p) => ctx.lineTo(p[0], p[1]));
      if (sh.points) ctx.closePath();
      if (sh.fill != null) {
        ctx.fillStyle = sh.fill;
        ctx.fill();
      }
      ctx.stroke();
    });
  }

  // 色（色コード・#rrggbb・COLORS にある CSS の色の名前）→ [r, g, b]（0〜1）。PDF に描くとき（case-sheet.js）に使う
  const NAMED = {
    dimgray: '#696969', lightgray: '#d3d3d3', pink: '#ffc0cb', lemonchiffon: '#fffacd', aqua: '#00ffff', orange: '#ffa500',
    lawngreen: '#7cfc00', dodgerblue: '#1e90ff', yellow: '#ffff00', darkviolet: '#9400d3', seagreen: '#2e8b57', red: '#ff0000',
    white: '#ffffff', black: '#000000',
  };
  function rgb(color) {
    let hex = colorConvert(color) || color;
    if (NAMED[hex]) hex = NAMED[hex];
    const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return [0, 0, 0];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  }

  const api = { draw: draw, shapes: shapes, rgb: rgb, colorConvert: colorConvert, hitTest: hitTest };
  if (typeof window !== 'undefined') window.MegaminxDraw = api;
  if (typeof module === 'object' && module.exports) module.exports = api; // node（test・case-sheet.js のテスト）
})();
