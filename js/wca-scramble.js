/*
 * 通しの練習用のメガミンクスのスクランブル（WCA 公式と同じ形式と新方式。DOM 非依存）。仕様: reference/PRACTICE_SPEC.md「通し」
 *
 *   WcaScramble.megaminx(random, style)  スクランブル（行は '\n' で区切る）。style は 'wca'（既定）| 'new'
 *     wca：7 行。1行 = R±± と D±± を交互に 10 手（R から。++ と -- は等確率）＋最後に U か U'
 *       例：R++ D-- R++ D++ R-- D-- R++ D++ R-- D-- U'
 *     new（新方式。説明のページでは Roudai 式スクランブル）：8 行。1行 = R と D を交互に 8 手（R から）＋最後に U か U'。
 *       3・4 手目（R と D）は必ず 1/5 回転（R+ / R- / D+ / D-）、残りは wca と同じ 2/5 回転
 *       例：R++ D-- R+ D- R++ D++ R-- D++ U
 *     どちらも行の最後の U / U' は、すぐ前の D の向きに合わせる（D++ / D+ なら U、D-- / D- なら U'。WCA 公式の決まり）
 *     （2026-12 までの新方式は 6 行で、1 行 10 手（1・2・5・6 手目が 1/5）＋U。今は作らないが、その記録は読める（形式 'new66'））
 *     （Pochmann 記法。R++ は左上の L 面の層を残して、それより右をまとめて 2/5 回転、R+ は同じ向きに 1/5 回転。
 *       D++ は U 層を残して下をまとめて 2/5 回転。画像の記法とは別物）
 *   random は 0 以上 1 未満を返す関数（省略時は crypto.getRandomValues、無ければ Math.random）
 *   WcaScramble.styleOf(text)     スクランブルの形式 'wca' | 'new' | 'new66'（どれでもなければ null）
 *   WcaScramble.encode(text)      スクランブルを短い文字列（wca は 13 文字、new は 12 文字、new66 は 11 文字）にする（記録を軽くするため）。形式が違えば null
 *     各行の R/D の向きと最後の U/U' をそれぞれ 1 ビットにし、6 ビットずつ base64url の文字にする
 *     （U / U' の向きは前の D で決まるが、前は独立に選んでいた記録もあるので、ビットは残す）
 *   WcaScramble.decode(code)      encode した文字列を元のスクランブルに戻す（長さで形式を見分ける）。形式が違えば null
 *   WcaScramble.textOf(rec)       通しの記録のスクランブル（rec.s を戻したもの。古い記録の rec.scramble もそのまま）
 *   WcaScramble.render(el, text)  （ブラウザ）el の中にスクランブルを1行ずつ div.scramble-line で入れる（1行おきのストライプ用）。
 *     1/5 回転の手（R+ / R- / D+ / D-）は span.scramble-q で囲む（青の太字にして、回すときに見つけやすく）。文字はそのまま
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
  //   new：新方式（Roudai 式）。8 行 × 8 手＋U、各行の 3・4 手目（R D）は必ず ±1/5（+ / -）、残りは ±2/5。
  //        2/5 回転だけではエッジの位置はすぐ混ざるが向きがなかなか混ざらない（WCA 公式の 77 手で、同じ位置の 2 通りの向きのうち多いほうが約 58%）。
  //        1/5 回転を混ぜると向きも混ざり、72 手で色のつながりは WCA 公式を約 95 手、エッジの向きは約 110 手にしたのと同じくらい崩れる（シミュレーション。scramble.html・tools/scramble-sim.js）
  //   new66：前の新方式（6 行 × 10 手＋U、1・2・5・6 手目が 1/5）。選べないが、その記録を読むために残す
  const STYLES = {
    wca: { lines: 7, moves: 10, quarter: [] },
    new: { lines: 8, moves: 8, quarter: [2, 3] },
    new66: { lines: 6, moves: 10, quarter: [0, 1, 4, 5] },
  };
  const SELECTABLE = ['wca', 'new'];
  const styleOf = (name) => STYLES[name] || STYLES.wca;
  const amount = (st, i) => (st.quarter.includes(i) ? 1 : 2);
  const bitsPerLine = (st) => st.moves + 1;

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

  // 1 行の文字列。bits は bitsPerLine 個（R・D の向き（1 = 反時計回り -）と U'）
  function lineText(st, bits) {
    const moves = [];
    for (let i = 0; i < st.moves; i++) {
      moves.push((i % 2 === 0 ? 'R' : 'D') + (bits[i] ? '-' : '+').repeat(amount(st, i)));
    }
    moves.push(bits[st.moves] ? "U'" : 'U');
    return moves.join(' ');
  }

  function megaminx(random, style) {
    const rand = typeof random === 'function' ? random : defaultRandom;
    const st = styleOf(style);
    const lines = [];
    for (let l = 0; l < st.lines; l++) {
      const bits = [];
      for (let i = 0; i < st.moves; i++) bits.push(rand() < 0.5 ? 0 : 1);
      bits.push(bits[st.moves - 1]); // U / U' はすぐ前の D と同じ向き（WCA 公式の決まり）
      lines.push(lineText(st, bits));
    }
    return lines.join('\n');
  }

  // ---- 記録用の短い形 ----
  // 各行の R・D の向きと最後の U / U' をそれぞれ 1 ビットにし、6 ビットずつ base64url の文字にする。
  // WCA は 77 ビット → 13 文字、新方式は 72 ビット → 12 文字、前の新方式は 66 ビット → 11 文字なので、長さで形式が分かる
  // （目印を付けないので、今までの記録はそのまま読める）
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const codeLength = (st) => Math.ceil((st.lines * bitsPerLine(st)) / 6);
  const lineRe = (st) => {
    const parts = [];
    for (let i = 0; i < st.moves; i++) {
      const a = amount(st, i);
      parts.push((i % 2 === 0 ? 'R' : 'D') + '(' + '\\+'.repeat(a) + '|' + '-'.repeat(a) + ')');
    }
    return new RegExp('^' + parts.join(' ') + " (U'?)$");
  };
  const LINE_RES = {};
  Object.keys(STYLES).forEach((k) => {
    LINE_RES[k] = lineRe(STYLES[k]);
  });

  // スクランブルの形式（'wca' | 'new' | 'new66'）。どれでもなければ null
  function styleOfText(text) {
    const lines = String(text || '').trim().split(/\n/).map((l) => l.trim().replace(/\s+/g, ' '));
    return (
      Object.keys(STYLES).find((k) => lines.length === STYLES[k].lines && lines.every((line) => LINE_RES[k].test(line))) || null
    );
  }

  function encode(text) {
    const style = styleOfText(text);
    if (!style) return null;
    const st = STYLES[style];
    const bits = [];
    String(text)
      .trim()
      .split(/\n/)
      .forEach((line) => {
        const m = LINE_RES[style].exec(line.trim().replace(/\s+/g, ' '));
        for (let i = 1; i <= st.moves; i++) bits.push(m[i][0] === '-' ? 1 : 0);
        bits.push(m[st.moves + 1] === "U'" ? 1 : 0);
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
          // 空白で区切り、1/5 回転の手だけ span で囲む（空白も残すので、文字は元の行と同じ）
          line.split(/(\s+)/).forEach((tok) => {
            if (/^[RD][+-]$/.test(tok)) {
              const q = doc.createElement('span');
              q.className = 'scramble-q';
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
    encode: encode,
    decode: decode,
    textOf: textOf,
    render: render,
    LINES: LINES,
    MOVES_PER_LINE: MOVES_PER_LINE,
  };
});
