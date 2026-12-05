// Defines the puzzle state：各ステッカーの色を指定する入力欄を生成する。
// - 色は hidden input（uface0..10 / sface1..15）に持つ。imageChange()（megaminx.js）がこの値を読む
// - 色は既定14色のカラーパレットから選ぶ。面の色を 14 色にない色にしたときは、その色（と画像に使っている 14 色にない色）を
//   パレットの後ろに足す（開くたびに作り直す）
// - 初期値は canvas の ucolor / scolor 属性
// - 上の画像（#canvas）のステッカーをクリックしても、そのステッカーのパレットを開く（どの種類でも。
//   手順の種類で色を変えたら色を直接指定に切り替え、そのときの画像の色から始める）
// - 見出し・ラベルは i18n.js で日本語・英語を切り替える（ステッカーの def は key と params を持つ）
// megaminx-state.js と megaminx.js（color_convert）の後、alg-input.js の前に読み込む。
(function () {
  'use strict';
  const M = window.MegaminxState;
  const $ = (id) => document.getElementById(id);
  const I = window.I18N;

  // 既定14色（megaminx.js の color_convert が扱う色コード）
  const COLORS = [
    ['d', 'dimgray'], ['u', 'lightgray'], ['p', 'pink'], ['c', 'lemonchiffon'], ['a', 'aqua'],
    ['o', 'orange'], ['l', 'lawngreen'], ['b', 'dodgerblue'], ['y', 'yellow'], ['s', 'darkviolet'],
    ['g', 'seagreen'], ['r', 'red'], ['w', 'white'], ['z', 'black'],
  ].map(([value, name]) => ({ value: value, name: name }));
  const colorName = (value) => (COLORS.find((c) => c.value === value) || { name: value }).name;

  // ---- ステッカーの並び ----
  // 描画側の番号 k：辺k は面 UPPER[(k+3)%5] 側、角k は UPPER[(k+2)%5] と UPPER[(k+3)%5] の間。
  // 表示は F から反時計回り（F, R, BR, BL, L）に並べる。
  const faceOf = (k) => M.UPPER[(k + 3) % 5];
  const ORDER = [2, 3, 4, 0, 1];

  const U_STICKERS = [];
  ORDER.forEach((k) => {
    const next = (k + 1) % 5;
    U_STICKERS.push({ id: 'uface' + (2 + 2 * k), key: 'state.edge', params: { face: faceOf(k) } });
    U_STICKERS.push({ id: 'uface' + (1 + 2 * next), key: 'state.corner', params: { a: faceOf(k), b: faceOf(next) } });
  });

  const SIDE_STICKERS = [];
  ORDER.forEach((k) => {
    ['state.left', 'state.middle', 'state.right'].forEach((key, j) => {
      SIDE_STICKERS.push({ id: 'sface' + (3 * k + j + 1), key: key, params: { face: faceOf(k) } });
    });
  });

  // ---- 入力欄の生成 ----
  const canvas = $('canvas');
  const initialU = canvas.getAttribute('ucolor');
  const initialS = canvas.getAttribute('scolor');
  const initialValue = (id) => (id[0] === 'u' ? initialU : initialS)[parseInt(id.slice(5), 10) - (id[0] === 'u' ? 0 : 1)];

  const items = [];

  function sticker(def) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.id = def.id;
    input.value = initialValue(def.id);

    const label = document.createElement('label');
    label.className = 'form-label';
    label.htmlFor = def.id + '-swatch';
    I.set(label, def.key, def.params);

    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.id = def.id + '-swatch';
    swatch.className = 'sticker-swatch';

    const item = { input: input, swatch: swatch, label: label };
    swatch.addEventListener('click', (e) => {
      e.stopPropagation();
      open(item);
    });
    items.push(item);
    return [label, input, swatch];
  }

  // 1 つの row に並べ、1 行の数は Bootstrap の row-cols で決める（mobile：スマホ（幅 768px 未満）、wide：それより広い画面）
  function section(title, defs, mobile, wide) {
    const heading = document.createElement('div');
    I.set(heading, title);
    const row = document.createElement('div');
    row.className = `row row-cols-${mobile} row-cols-md-${wide}`;
    defs.forEach((def) => {
      const col = document.createElement('div');
      col.className = 'col';
      col.append(...sticker(def));
      row.append(col);
    });
    return [heading, row];
  }

  const editor = $('stateEditor');
  // 画像のクリックでも色を変えられることの案内
  const hint = document.createElement('div');
  hint.className = 'small text-body-secondary mb-2';
  I.set(hint, 'state.hint');
  editor.append(hint);
  const center = sticker({ id: 'uface0', key: 'state.center' });
  // U 面：スマホは 2 列（1 行に 1 面ぶんの辺と角）、広い画面は 5 列。
  // 側面：スマホは 3 列（1 行に 1 面ぶんの左・中・右。配色の設定と同じ 3 列）、広い画面は 6 列（2 面ぶん）
  editor.append(...center, ...section('state.uFace', U_STICKERS, 2, 5), ...section('state.sideFace', SIDE_STICKERS, 3, 6));

  // ---- パレット（全ステッカーで1つを共有）----
  let current = null; // 開いているステッカー
  const palette = document.createElement('div');
  palette.className = 'sticker-palette';
  palette.hidden = true;
  function colorButton(value, name) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sticker-palette-color';
    button.style.background = color_convert(value);
    button.title = name;
    button.setAttribute('aria-label', name);
    button.dataset.value = value;
    button.addEventListener('click', () => choose(value));
    return button;
  }
  COLORS.forEach((color) => palette.append(colorButton(color.value, color.name)));
  document.body.append(palette);

  // 14 色にない色（#rrggbb）：今の配色の面の色（alg-input.js が作る #facecolor-*）と、ステッカーに入っている色。
  // 同じ色は 1 つにまとめ、14 色と同じ色は出さない。名前は色の値と、その色を使っている面（例：#123456 (F, R)）
  const rgbKey = (color) => window.MegaminxDraw.rgb(color).join(',');
  const BASE_KEYS = new Set(COLORS.map((c) => rgbKey(c.value)));
  function extraColors() {
    const found = new Map(); // 色の値 → 面の一覧
    const add = (value, face) => {
      value = value.toLowerCase();
      if (!/^#[0-9a-f]{6}$/.test(value) || BASE_KEYS.has(rgbKey(value))) return;
      if (!found.has(value)) found.set(value, []);
      if (face) found.get(value).push(face);
    };
    M.FACES.forEach((face) => {
      const picker = $('facecolor-' + face);
      if (picker) add(picker.value, face);
    });
    items.forEach((item) => add(item.input.value));
    return [...found].map(([value, faces]) => ({ value: value, name: faces.length ? `${value} (${faces.join(', ')})` : value }));
  }
  function fillExtraColors() {
    palette.querySelectorAll('.sticker-palette-extra').forEach((b) => b.remove());
    extraColors().forEach((color) => {
      const button = colorButton(color.value, color.name);
      button.classList.add('sticker-palette-extra');
      palette.append(button);
    });
  }

  let fromImage = false; // 画像のクリックで開いたか

  // anchor：パレットを出す位置の矩形（省略時はステッカーのボタン）
  function open(item, anchor) {
    if (current === item && !palette.hidden) {
      close();
      return;
    }
    current = item;
    fromImage = !!anchor;
    fillExtraColors();
    palette.querySelectorAll('.sticker-palette-color').forEach((b) => {
      b.classList.toggle('selected', b.dataset.value === item.input.value);
    });
    palette.hidden = false;

    // ステッカー（画像から開いたときはクリックした位置）の真下に表示（画面からはみ出さないよう左右を調整）
    const rect = anchor || item.swatch.getBoundingClientRect();
    const width = palette.offsetWidth;
    const left = Math.max(8, Math.min(rect.left, document.documentElement.clientWidth - width - 8));
    palette.style.left = left + window.scrollX + 'px';
    palette.style.top = rect.bottom + window.scrollY + 4 + 'px';

    // 画像から開いたときはスクロールさせない（下のボタンへフォーカスで飛ばないように）
    (palette.querySelector('.selected') || palette.firstElementChild).focus({ preventScroll: fromImage });
  }

  function close(returnFocus) {
    if (palette.hidden) return;
    palette.hidden = true;
    // 画像から開いたときはボタンにフォーカスを戻さない（画面が下に飛ばないように）
    if (returnFocus && current && !fromImage) current.swatch.focus();
    current = null;
    fromImage = false;
  }

  function choose(value) {
    const item = current;
    if (item.input.value === value) {
      close(true); // 同じ色：何も変えない（種類も変えない）
      return;
    }
    // 手順の種類のときは、先に色を直接指定に切り替える（alg-input.js の onTypeChange。
    // ステッカーの値は手順から計算した今の画像の色のまま残るので、そこから 1 枚だけ変える）
    if (!isState()) {
      const radio = $('algTypeState');
      radio.checked = true;
      radio.dispatchEvent(new Event('change', { bubbles: true }));
    }
    item.input.value = value;
    close(true);
    paint(item);
    imageChange();
  }

  function paint(item) {
    const name = colorName(item.input.value);
    item.swatch.style.background = color_convert(item.input.value);
    item.swatch.title = name;
    item.swatch.setAttribute('aria-label', item.label.textContent + ': ' + name);
  }

  const paintAll = () => items.forEach(paint);
  paintAll();
  I.onChange(paintAll); // ラベルの言語が変わったら読み上げ用の名前も作り直す

  // 手順から計算した色は表示を切り替えたときに反映する
  document.querySelectorAll('input[name="algType"]').forEach((r) => r.addEventListener('change', paintAll));
  // 再読み込みで色を戻したとき（alg-input.js の restoreSession）も塗り直す
  document.addEventListener('stickers-change', paintAll);

  // ---- 画像のクリック ----
  // どの種類でも、クリックした位置のステッカーのパレットを開く（色を変えたら choose で色を直接指定に切り替える）。
  // 表示は CSS で縮む（画面の高さの 35% まで）ので、表示の座標を canvas の座標に直す
  const isState = () => {
    const checked = document.querySelector('input[name="algType"]:checked');
    return !!checked && checked.value === 'state';
  };
  canvas.classList.add('pickable'); // クリックで色を選べることをカーソルで示す

  canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
    const id = window.MegaminxDraw.hitTest(canvas.width, x, y);
    const item = id && items.find((it) => it.input.id === id);
    if (!item) return; // 背景・枠の外：document の click で閉じる
    e.stopPropagation();
    open(item, { left: e.clientX, bottom: e.clientY });
  });

  document.addEventListener('click', (e) => {
    if (!palette.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(true);
  });
  window.addEventListener('resize', () => close());
  // 画像は画面の上に残るが、パレットはページに置いているので、画像から開いたときはスクロールで閉じる
  window.addEventListener('scroll', () => {
    if (fromImage) close();
  }, { passive: true });
})();
