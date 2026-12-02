/*
 * 通しの練習用のメガミンクスのスクランブル（WCA 公式と同じ形式と新方式。DOM 非依存）。仕様: reference/PRACTICE_SPEC.md「通し」
 *
 *   WcaScramble.megaminx(random, style)  スクランブル（行は '\n' で区切る）。style は 'wca'（既定）| 'new'
 *     wca：7 行。1行 = R±± と D±± を交互に 10 手（R から。++ と -- は等確率）＋最後に U か U'（等確率）
 *       例：R++ D-- R++ D++ R-- D-- R++ D++ R-- D-- U'
 *     new（新方式）：6 行。各行の 1・2・5・6 手目は必ず 1/5 回転（R+ / R- / D+ / D-）、残りは wca と同じ
 *       例：R+ D- R++ D-- R- D+ R++ D++ R-- D-- U'
 *     （Pochmann 記法。R++ は左側の面を除いたパズル全体を右向きに 2/5 回転、R+ は同じ向きに 1/5 回転。画像の記法とは別物）
 *   random は 0 以上 1 未満を返す関数（省略時は crypto.getRandomValues、無ければ Math.random）
 *   WcaScramble.styleOf(text)     スクランブルの形式 'wca' | 'new'（どちらでもなければ null）
 *   WcaScramble.encode(text)      スクランブルを短い文字列（wca は 13 文字、new は 11 文字）にする（記録を軽くするため）。形式が違えば null
 *     各行 11 か所（R/D の10手の向きと最後の U/U'）をそれぞれ 1 ビットにし、6 ビットずつ base64url の文字にする
 *   WcaScramble.decode(code)      encode した文字列を元のスクランブルに戻す（長さで形式を見分ける）。形式が違えば null
 *   WcaScramble.textOf(rec)       通しの記録のスクランブル（rec.s を戻したもの。古い記録の rec.scramble もそのまま）
 *   WcaScramble.render(el, text)  （ブラウザ）el の中にスクランブルを1行ずつ div.scramble-line で入れる（1行おきのストライプ用）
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
  const MOVES_PER_LINE = 10;

  // スクランブルの形式（ソルブの設定。practice.full.scramble）
  //   wca：WCA 公式と同じ。7 行、R・D はすべて ±2/5（++ / --）
  //   new：新方式。6 行、各行の 1・2・5・6 手目（R D R D）は必ず ±1/5（+ / -）、残りは ±2/5。
  //        1/5 回転を決まった位置に混ぜると、2/5 回転だけが規則正しく続く現行の弱点（辺の向きの偏り・くっついたままの組）が消え、
  //        66 手で現行の倍（154 手）並みに崩れる（シミュレーション。scramble.html・tools/scramble-sim.js）
  const STYLES = {
    wca: { lines: 7, quarter: [] },
    new: { lines: 6, quarter: [0, 1, 4, 5] },
  };
  const styleOf = (name) => STYLES[name] || STYLES.wca;
  const amount = (st, i) => (st.quarter.includes(i) ? 1 : 2);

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

  // 1 行の文字列。bits は 11 個（10 手の向き（1 = 反時計回り -）と U'）
  function lineText(st, bits) {
    const moves = [];
    for (let i = 0; i < MOVES_PER_LINE; i++) {
      moves.push((i % 2 === 0 ? 'R' : 'D') + (bits[i] ? '-' : '+').repeat(amount(st, i)));
    }
    moves.push(bits[MOVES_PER_LINE] ? "U'" : 'U');
    return moves.join(' ');
  }

  function megaminx(random, style) {
    const rand = typeof random === 'function' ? random : defaultRandom;
    const st = styleOf(style);
    const lines = [];
    for (let l = 0; l < st.lines; l++) {
      const bits = [];
      for (let i = 0; i <= MOVES_PER_LINE; i++) bits.push(rand() < 0.5 ? 0 : 1);
      lines.push(lineText(st, bits));
    }
    return lines.join('\n');
  }

  // ---- 記録用の短い形 ----
  // 各行 11 か所（R・D の 10 手の向きと最後の U / U'）をそれぞれ 1 ビットにし、6 ビットずつ base64url の文字にする。
  // WCA は 77 ビット → 13 文字、新方式は 66 ビット → 11 文字なので、長さで形式が分かる（古い記録はそのまま読める）
  const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const codeLength = (st) => Math.ceil((st.lines * (MOVES_PER_LINE + 1)) / 6);
  const lineRe = (st) => {
    const parts = [];
    for (let i = 0; i < MOVES_PER_LINE; i++) {
      const a = amount(st, i);
      parts.push((i % 2 === 0 ? 'R' : 'D') + '(' + '\\+'.repeat(a) + '|' + '-'.repeat(a) + ')');
    }
    return new RegExp('^' + parts.join(' ') + " (U'?)$");
  };
  const LINE_RES = {};
  Object.keys(STYLES).forEach((k) => {
    LINE_RES[k] = lineRe(STYLES[k]);
  });

  // スクランブルの形式（'wca' | 'new'）。どちらでもなければ null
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
        for (let i = 1; i <= MOVES_PER_LINE; i++) bits.push(m[i][0] === '-' ? 1 : 0);
        bits.push(m[MOVES_PER_LINE + 1] === "U'" ? 1 : 0);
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
    for (let l = 0; l < st.lines; l++) lines.push(lineText(st, bits.slice(l * 11, l * 11 + 11)));
    return lines.join('\n');
  }

  const textOf = (rec) => (rec && typeof rec.s === 'string' ? decode(rec.s) || '' : (rec && rec.scramble) || '');

  function render(el, text) {
    el.replaceChildren(
      ...String(text || '')
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          const d = el.ownerDocument.createElement('div');
          d.className = 'scramble-line';
          d.textContent = line;
          return d;
        })
    );
  }

  return {
    megaminx: megaminx,
    styleOf: styleOfText,
    STYLES: Object.keys(STYLES),
    encode: encode,
    decode: decode,
    textOf: textOf,
    render: render,
    LINES: LINES,
    MOVES_PER_LINE: MOVES_PER_LINE,
  };
});
