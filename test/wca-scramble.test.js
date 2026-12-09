// 実行: node --test test/*.test.js
// js/wca-scramble.js（通しの練習用の WCA 形式のメガミンクスのスクランブル）
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../js/wca-scramble.js');

test('7行で、各行は R と D を交互に 10 手（R から、++ か --）＋ U か U\'', () => {
  for (let k = 0; k < 50; k++) {
    const lines = W.megaminx().split('\n');
    assert.equal(lines.length, 7);
    lines.forEach((line) => {
      const moves = line.split(' ');
      assert.equal(moves.length, 11);
      moves.slice(0, 10).forEach((m, i) => assert.match(m, i % 2 === 0 ? /^R(\+\+|--)$/ : /^D(\+\+|--)$/));
      assert.match(moves[10], /^U'?$/);
    });
  }
});

test('乱数を差し替えると決まった出力になる（0.5 未満は ++ と U、それ以外は -- と U\'）', () => {
  const low = W.megaminx(() => 0.1).split('\n');
  assert.equal(low[0], 'R++ D++ R++ D++ R++ D++ R++ D++ R++ D++ U');
  const high = W.megaminx(() => 0.9).split('\n');
  assert.equal(high[6], "R-- D-- R-- D-- R-- D-- R-- D-- R-- D-- U'");
});

test('++ と -- はおおよそ半々（偏っていない）', () => {
  let plus = 0;
  let total = 0;
  for (let k = 0; k < 200; k++) {
    W.megaminx()
      .split(/\s+/)
      .filter((m) => m[0] !== 'U')
      .forEach((m) => {
        total++;
        if (m.endsWith('++')) plus++;
      });
  }
  const ratio = plus / total;
  assert.ok(ratio > 0.45 && ratio < 0.55, String(ratio));
});

test('encode / decode：13 文字にして、元のスクランブルに戻せる', () => {
  for (let k = 0; k < 200; k++) {
    const text = W.megaminx();
    const code = W.encode(text);
    assert.equal(code.length, 13);
    assert.match(code, /^[A-Za-z0-9_-]{13}$/);
    assert.equal(W.decode(code), text);
  }
  assert.equal(W.encode(W.megaminx(() => 0.1)), 'AAAAAAAAAAAAA');
});

test('encode / decode：形式が違えば null。textOf は短い形も古い全文の形も読める', () => {
  assert.equal(W.encode('R++ D--'), null);
  assert.equal(W.encode(W.megaminx().replace('R++', 'R+')), null);
  assert.equal(W.decode('short'), null);
  assert.equal(W.decode('!!!!!!!!!!!!!'), null);
  const text = W.megaminx();
  assert.equal(W.textOf({ s: W.encode(text) }), text);
  assert.equal(W.textOf({ scramble: text }), text);
  assert.equal(W.textOf({}), '');
});

test('Roudai 式：8 行。各行は R・D を交互に 8 手（3・4 手目は R±・D± の 1/5 回転、残りは ±2/5）＋ U か U\'', () => {
  for (let k = 0; k < 50; k++) {
    const lines = W.megaminx(undefined, 'new').split('\n');
    assert.equal(lines.length, 8);
    lines.forEach((line) => {
      const moves = line.split(' ');
      assert.equal(moves.length, 9);
      moves.slice(0, 8).forEach((m, i) => {
        const face = i % 2 === 0 ? 'R' : 'D';
        const quarter = [2, 3].includes(i);
        assert.match(m, new RegExp(quarter ? `^${face}(\\+|-)$` : `^${face}(\\+\\+|--)$`), `${i + 1} 手目 ${m}`);
      });
      assert.match(moves[8], /^U'?$/);
    });
  }
  assert.equal(W.megaminx(() => 0.1, 'new').split('\n')[0], 'R++ D++ R+ D+ R++ D++ R++ D++ U');
  assert.equal(W.megaminx(() => 0.9, 'new').split('\n')[7], "R-- D-- R- D- R-- D-- R-- D-- U'");
  // 知らない形式は WCA
  assert.equal(W.megaminx(undefined, 'xxx').split('\n').length, 7);
  assert.deepEqual(W.STYLES, ['wca', 'new', 'fb', 'random']);
});

test('行の最後の U / U\' は、すぐ前の D の向きに合わせる（D++ なら U、D-- なら U\'。WCA 公式の決まり）', () => {
  for (let k = 0; k < 50; k++) {
    ['wca', 'new'].forEach((style) => {
      W.megaminx(undefined, style)
        .split('\n')
        .forEach((line) => {
          const moves = line.split(' ');
          const lastD = moves[moves.length - 2];
          assert.equal(moves[moves.length - 1], lastD.endsWith('-') ? "U'" : 'U', line);
        });
    });
  }
});

test('Roudai 式の encode / decode：12 文字（WCA は 13 文字）。長さで形式を見分けて戻せる', () => {
  for (let k = 0; k < 200; k++) {
    const text = W.megaminx(undefined, 'new');
    const code = W.encode(text);
    assert.equal(code.length, 12);
    assert.equal(W.decode(code), text);
    assert.equal(W.textOf({ s: code }), text);
  }
  assert.equal(W.styleOf(W.megaminx(undefined, 'new')), 'new');
  assert.equal(W.styleOf(W.megaminx()), 'wca');
  assert.equal(W.styleOf('R+ D+'), null);
  // 1/5 と 2/5 の位置が違えば、どの形式でもない
  assert.equal(W.encode(W.megaminx(() => 0.1, 'new').replace('D+ R+', 'D++ R+')), null);
  assert.equal(W.decode('AAAAAAAAAA'), null); // 10 文字はどれでもない
  // U / U' を独立に選んでいた前の WCA の記録も、そのまま戻せる
  const old = "R++ D-- R++ D++ R-- D-- R++ D++ R-- D-- U\n".repeat(7).trim();
  assert.equal(W.decode(W.encode(old)), old);
});

test('前の Roudai 式（6 行 × 10 手＋U。11 文字）の記録も読める', () => {
  const old = [
    "R+ D- R++ D-- R- D+ R++ D++ R-- D-- U'",
    'R+ D+ R++ D++ R+ D+ R++ D++ R++ D++ U',
    "R- D- R-- D-- R- D- R-- D-- R-- D-- U'",
    'R+ D- R++ D-- R- D+ R++ D++ R-- D-- U',
    "R- D+ R-- D++ R+ D- R-- D-- R++ D++ U'",
    'R+ D+ R-- D++ R- D- R++ D-- R++ D-- U',
  ].join('\n');
  assert.equal(W.styleOf(old), 'new66');
  const code = W.encode(old);
  assert.equal(code.length, 11);
  assert.equal(W.decode(code), old);
  assert.equal(W.textOf({ s: code }), old);
  assert.equal(W.decode('AAAAAAAAAAA'), 'R+ D+ R++ D++ R+ D+ R++ D++ R++ D++ U\n'.repeat(6).trim());
});

// render：1/5 回転の手だけ span.scramble-q で囲み、文字は元のまま（DOM の代わりに最小のもの）
function fakeDoc() {
  const mk = (tag) => {
    const node = { tag, className: '', children: [], textContent: '' };
    node.append = (...xs) => node.children.push(...xs);
    return node;
  };
  const doc = { createElement: mk };
  const el = mk('div');
  el.ownerDocument = doc;
  el.replaceChildren = (...xs) => (el.children = xs);
  return el;
}
const textOfNode = (n) => (typeof n === 'string' ? n : n.children.length ? n.children.map(textOfNode).join('') : n.textContent);

test('render は 1/5 回転の手（R+ R- D+ D-）を span.scramble-q、flip を span.scramble-flip で囲み、文字は元の行と同じ', () => {
  const text = W.megaminx(undefined, 'new');
  const el = fakeDoc();
  W.render(el, text);
  assert.equal(el.children.length, 8);
  el.children.forEach((line, i) => {
    assert.equal(line.className, 'scramble-line');
    assert.equal(textOfNode(line), text.split('\n')[i]);
    const qs = line.children.filter((c) => typeof c !== 'string');
    assert.equal(qs.length, 2);
    qs.forEach((q) => {
      assert.equal(q.className, 'scramble-q');
      assert.match(q.textContent, /^[RD][+-]$/);
    });
  });
  const wca = fakeDoc();
  W.render(wca, W.megaminx());
  wca.children.forEach((line) => assert.ok(line.children.every((c) => typeof c === 'string')));
  // ランダムステートの flip だけ span.scramble-flip（1 面回しの R・D は 1/5 の印を付けない）
  const random = "R U' flip D2 BL\nF flip";
  const r = fakeDoc();
  W.render(r, random);
  r.children.forEach((line, i) => {
    assert.equal(textOfNode(line), random.split('\n')[i]);
    const marks = line.children.filter((c) => typeof c !== 'string');
    assert.equal(marks.length, 1);
    assert.equal(marks[0].className, 'scramble-flip');
    assert.equal(marks[0].textContent, 'flip');
  });
});
