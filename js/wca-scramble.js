/*
 * 通しの練習用のメガミンクスのスクランブル（WCA 公式と同じ形式とRoudai 式。DOM 非依存）。仕様: reference/PRACTICE_SPEC.md「通し」
 *
 *   WcaScramble.megaminx(random, style)  スクランブル（行は '\n' で区切る）。style は 'wca'（既定）| 'new' | 'fb'
 *     wca：7 行。1行 = R±± と D±± を交互に 10 手（R から。++ と -- は等確率）＋最後に U か U'
 *       例：R++ D-- R++ D++ R-- D-- R++ D++ R-- D-- U'
 *     new（Roudai 式スクランブル。2026-12 までの設定の名前は「新方式」）：8 行。1行 = R と D を交互に 8 手（R から）＋最後に U か U'。
 *       3・4 手目（R と D）は必ず 1/5 回転（R+ / R- / D+ / D-）、残りは wca と同じ 2/5 回転
 *       例：R++ D-- R+ D- R++ D++ R-- D++ U
 *     どちらも行の最後の U / U' は、すぐ前の D の向きに合わせる（D++ / D+ なら U、D-- / D- なら U'。WCA 公式の決まり）
 *     fb（F/BL 方式。Pochmann + FB。WCA フォーラムの提案 #66136）：7 行。1行 = R±± と D±± を交互に 10 手（wca と同じ）＋最後に F か F' と BL か BL'
 *       （U の代わり。F・BL の向きはそれぞれランダム）。例：R-- D-- R-- D++ R++ D++ R++ D-- R++ D++ F' BL
 *     ランダムステート（'random'）はここでは作れない（ソルバーで作る。js/random-state.js）。記録の短い形・行の分け方だけここで扱う
 *     （2026-12 までの Roudai 式は 6 行で、1 行 10 手（1・2・5・6 手目が 1/5）＋U。今は作らないが、その記録は読める（形式 'new66'））
 *     （Pochmann 記法。R++ は左上の L 面の層を残して、それより右をまとめて 2/5 回転、R+ は同じ向きに 1/5 回転。
 *       D++ は U 層を残して下をまとめて 2/5 回転。画像の記法とは別物）
 *   random は 0 以上 1 未満を返す関数（省略時は crypto.getRandomValues、無ければ Math.random）
 *   WcaScramble.styleOf(text)     スクランブルの形式 'wca' | 'new' | 'fb' | 'random' | 'new66'（どれでもなければ null）
 *     random：U R F L BL BR の 1 面回し（なし・'・2・2'）と flip（全体の回転 x2）だけの列
 *   WcaScramble.encode(text)      スクランブルを短い文字列（wca は 13 文字、new は 12 文字、fb は 14 文字、new66 は 11 文字）にする（記録を軽くするため）。形式が違えば null
 *     各行の R/D の向きと最後の U/U'（fb は F/F' と BL/BL'）をそれぞれ 1 ビットにし、6 ビットずつ base64url の文字にする
 *     random は '~' のあとに、1 手を 5 ビット（1〜24 が 6 面 × 4 通り、25 が flip、0 は詰め物）にして 6 ビットずつ（約 75 手で 63 文字）
 *     （U / U' の向きは前の D で決まるが、前は独立に選んでいた記録もあるので、ビットは残す）
 *   WcaScramble.decode(code)      encode した文字列を元のスクランブルに戻す（長さで形式を見分ける。'~' で始まれば random）。形式が違えば null
 *   WcaScramble.randomText(moves) ランダムステートの手（空白区切りの文字列か配列。x2 は flip にする）を 10 手ずつの行にした文字列
 *   WcaScramble.textOf(rec)       通しの記録のスクランブル（rec.s を戻したもの。古い記録の rec.scramble もそのまま）
 *   WcaScramble.render(el, text)  （ブラウザ）el の中にスクランブルを1行ずつ div.scramble-line で入れる（1行おきのストライプ用）。
 *     1/5 回転の手（R+ / R- / D+ / D-）は span.scramble-q で囲む（青の太字にして、回すときに見つけやすく）。
 *     ランダムステートの flip（全体の持ち替え）は span.scramble-flip で囲む（オレンジの太字。見落とすとあとが全部ずれるので）。文字はそのまま
 *
 * ブラウザでは window.WcaScramble、node では module.exports として公開する。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.WcaScramble = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LINES = 7; // WCA の行数
  const MOVES_PER_LINE = 10; // WCA の 1 行の R・D の手数

  // スクランブルの形式（ソルブの設定。practice.full.scramble）。moves は 1 行の R・D の手数（このあと U / U'）
  //   wca：WCA 公式と同じ。7 行 × 10 手＋U、R・D はすべて ±2/5（++ / --）
  //   new：Roudai 式。8 行 × 8 手＋U、各行の 3・4 手目（R D）は必ず ±1/5（+ / -）、残りは ±2/5。
  //        2/5 回転だけではエッジの位置はすぐ混ざるが向きがなかなか混ざらない（WCA 公式の 77 手で、同じ位置の 2 通りの向きのうち多いほうが約 58%）。
  //        1/5 回転を混ぜると向きも混ざり、72 手で色のつながりは WCA 公式を約 95 手、エッジの向きは約 110 手にしたのと同じくらい崩れる（シミュレーション。scramble.html・tools/scramble-sim.js）
  //   fb：F/BL 方式（Pochmann + FB）。7 行 × 10 手（wca と同じ）＋F / F' と BL / BL'（それぞれランダム）。
  //       提案の計算では 84 手で、色のつながり・ペアの偏りが WCA 公式の 100 手より小さい
  //   new66：前の Roudai 式（6 行 × 10 手＋U、1・2・5・6 手目が 1/5）。選べないが、その記録を読むために残す
  //   ending：行の最後。'u' = U / U'（すぐ前の D の向き）、'fb' = F / F' と BL / BL'
  const STYLES = {
    wca: { lines: 7, moves: 10, quarter: [], ending: 'u' },
    new: { lines: 8, moves: 8, quarter: [2, 3], ending: 'u' },
    fb: { lines: 7, moves: 10, quarter: [], ending: 'fb' },
    new66: { lines: 6, moves: 10, quarter: [0, 1, 4, 5], ending: 'u' },
  };
  // 練習で選べる形式（random はソルバーで作る。js/random-state.js）
  const SELECTABLE = ['wca', 'new', 'fb', 'random'];
  const styleOf = (name) => STYLES[name] || STYLES.wca;
  const amount = (st, i) => (st.quarter.includes(i) ? 1 : 2);
  const endingBits = (st) => (st.ending === 'fb' ? 2 : 1);
  const bitsPerLine = (st) => st.moves + endingBits(st);

  // 0 以上 1 未満の乱数（なるべく暗号論的な乱数を使う）
  function defaultRandom() {
    const c = typeof crypto !== 'undefined' ? crypto : null;
    if (c && typeof c.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      c.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  // 1 行の文字列。bits は bitsPerLine 個（R・D の向き（1 = 反時計回り -）と U'（fb は F' と BL'））
  function lineText(st, bits) {
    const moves = [];
    for (let i = 0; i < st.moves; i++) {
      moves.push((i % 2 === 0 ? 'R' : 'D') + (bits[i] ? '-' : '+').repeat(amount(st, i)));
    }
    if (st.ending === 'fb') moves.push(bits[st.moves] ? "F'" : 'F', bits[st.moves + 1] ? "BL'" : 'BL');
    else moves.push(bits[st.moves] ? "U'" : 'U');
    return moves.join(' ');
  }

  function megaminx(random, style) {
    const rand = typeof random === 'function' ? random : defaultRandom;
    const st = styleOf(style);
    const lines = [];
    for (let l = 0; l < st.lines; l++) {
      const bits = [];
      for (let i = 0; i < st.moves; i++) bits.push(rand() < 0.5 ? 0 : 1);
      if (st.ending === 'fb') bits.push(rand() < 0.5 ? 0 : 1, rand() < 0.5 ? 0 : 1); // F・BL の向きはそれぞれランダム
      else bits.push(bits[st.moves - 1]); // U / U' はすぐ前の D と同じ向き（WCA 公式の決まり）
      lines.push(lineText(st, bits));
    }
    return lines.join('\n');
  }

  // ---- 記録用の短い形 ----
  // 各行の R・D の向きと最後の U / U' をそれぞれ 1 ビットにし、6 ビットずつ base64url の文字にする。
  // WCA は 77 ビット → 13 文字、Roudai 式は 72 ビット → 12 文字、F/BL は 84 ビット → 14 文字、前の Roudai 式は 66 ビット → 11 文字なので、長さで形式が分かる
  // （目印を付けないので、今までの記録はそのまま読める）
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const codeLength = (st) => Math.ceil((st.lines * bitsPerLine(st)) / 6);
  const lineRe = (st) => {
    const parts = [];
    for (let i = 0; i < st.moves; i++) {
      const a = amount(st, i);
      parts.push((i % 2 === 0 ? 'R' : 'D') + '(' + '\\+'.repeat(a) + '|' + '-'.repeat(a) + ')');
    }
    return new RegExp('^' + parts.join(' ') + (st.ending === 'fb' ? " (F'?) (BL'?)$" : " (U'?)$"));
  };
  const LINE_RES = {};
  Object.keys(STYLES).forEach((k) => {
    LINE_RES[k] = lineRe(STYLES[k]);
  });

  // ---- ランダムステート（U R F L BL BR の 1 面回しと flip）----
  const RANDOM_FACES = ['U', 'R', 'F', 'L', 'BL', 'BR'];
  const RANDOM_SUFFIX = ['', "'", '2', "2'"];
  const RANDOM_MOVES = [];
  RANDOM_FACES.forEach((f) => RANDOM_SUFFIX.forEach((x) => RANDOM_MOVES.push(f + x)));
  RANDOM_MOVES.push('flip'); // 添字 + 1 が短い形の値（1〜25。0 は詰め物）
  const RANDOM_PER_LINE = 10;
  const RANDOM_PREFIX = '~';
  const tokensOf = (text) => String(text || '').trim().split(/\s+/).filter(Boolean);

  // ランダムステートの手を 10 手ずつの行にする（x2 は flip と書く）
  function randomText(moves) {
    const list = (Array.isArray(moves) ? moves : tokensOf(moves)).map((m) => (m === 'x2' || m === "x2'" ? 'flip' : m));
    const lines = [];
    for (let i = 0; i < list.length; i += RANDOM_PER_LINE) lines.push(list.slice(i, i + RANDOM_PER_LINE).join(' '));
    return lines.join('\n');
  }

  // スクランブルの形式（'wca' | 'new' | 'fb' | 'random' | 'new66'）。どれでもなければ null
  function styleOfText(text) {
    const lines = String(text || '').trim().split(/\n/).map((l) => l.trim().replace(/\s+/g, ' '));
    const pochmann = Object.keys(STYLES).find((k) => lines.length === STYLES[k].lines && lines.every((line) => LINE_RES[k].test(line)));
    if (pochmann) return pochmann;
    const tokens = tokensOf(text);
    return tokens.length && tokens.every((t) => RANDOM_MOVES.includes(t)) ? 'random' : null;
  }

  function encodeRandom(text) {
    const bits = [];
    tokensOf(text).forEach((t) => {
      const v = RANDOM_MOVES.indexOf(t) + 1;
      for (let b = 4; b >= 0; b--) bits.push((v >> b) & 1);
    });
    let code = RANDOM_PREFIX;
    for (let i = 0; i < bits.length; i += 6) {
      let v = 0;
      for (let b = 0; b < 6; b++) v = (v << 1) | (bits[i + b] || 0);
      code += ALPHABET[v];
    }
    return code;
  }

  function decodeRandom(code) {
    const bits = [];
    for (const ch of code.slice(RANDOM_PREFIX.length)) {
      const v = ALPHABET.indexOf(ch);
      if (v < 0) return null;
      for (let b = 5; b >= 0; b--) bits.push((v >> b) & 1);
    }
    const moves = [];
    for (let i = 0; i + 5 <= bits.length; i += 5) {
      let v = 0;
      for (let b = 0; b < 5; b++) v = (v << 1) | bits[i + b];
      if (v === 0) continue; // 詰め物
      if (v > RANDOM_MOVES.length) return null;
      moves.push(RANDOM_MOVES[v - 1]);
    }
    return moves.length ? randomText(moves) : null;
  }

  function encode(text) {
    const style = styleOfText(text);
    if (!style) return null;
    // ランダムステートは 10 手ずつの行に分けたもの（randomText）だけ短くする（戻したときに同じ文字列になるように）
    if (style === 'random') return randomText(text) === String(text).trim() ? encodeRandom(text) : null;
    const st = STYLES[style];
    const bits = [];
    String(text)
      .trim()
      .split(/\n/)
      .forEach((line) => {
        const m = LINE_RES[style].exec(line.trim().replace(/\s+/g, ' '));
        for (let i = 1; i <= st.moves; i++) bits.push(m[i][0] === '-' ? 1 : 0);
        for (let i = 1; i <= endingBits(st); i++) bits.push(m[st.moves + i].endsWith("'") ? 1 : 0);
      });
    let code = '';
    for (let i = 0; i < codeLength(st); i++) {
      let v = 0;
      for (let b = 0; b < 6; b++) v = (v << 1) | (bits[i * 6 + b] || 0);
      code += ALPHABET[v];
    }
    return code;
  }

  function decode(code) {
    if (typeof code !== 'string') return null;
    if (code.startsWith(RANDOM_PREFIX)) return decodeRandom(code);
    const style = Object.keys(STYLES).find((k) => codeLength(STYLES[k]) === code.length);
    if (!style) return null;
    const st = STYLES[style];
    const bits = [];
    for (const ch of code) {
      const v = ALPHABET.indexOf(ch);
      if (v < 0) return null;
      for (let b = 5; b >= 0; b--) bits.push((v >> b) & 1);
    }
    const lines = [];
    const n = bitsPerLine(st);
    for (let l = 0; l < st.lines; l++) lines.push(lineText(st, bits.slice(l * n, l * n + n)));
    return lines.join('\n');
  }

  const textOf = (rec) => (rec && typeof rec.s === 'string' ? decode(rec.s) || '' : (rec && rec.scramble) || '');

  function render(el, text) {
    el.replaceChildren(
      ...String(text || '')
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const doc = el.ownerDocument;
          const d = doc.createElement('div');
          d.className = 'scramble-line';
          // 空白で区切り、1/5 回転の手と flip だけ span で囲む（空白も残すので、文字は元の行と同じ）
          line.split(/(\s+)/).forEach((tok) => {
            const mark = /^[RD][+-]$/.test(tok) ? 'scramble-q' : tok === 'flip' ? 'scramble-flip' : '';
            if (mark) {
              const q = doc.createElement('span');
              q.className = mark;
              q.textContent = tok;
              d.append(q);
            } else if (tok) {
              d.append(tok);
            }
          });
          return d;
        })
    );
  }

  return {
    megaminx: megaminx,
    styleOf: styleOfText,
    STYLES: SELECTABLE,
    randomText: randomText,
    encode: encode,
    decode: decode,
    textOf: textOf,
    render: render,
    LINES: LINES,
    MOVES_PER_LINE: MOVES_PER_LINE,
  };
});
