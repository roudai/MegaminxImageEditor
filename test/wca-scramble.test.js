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

test('新方式：7 行。各行は R・D を交互に 8 手で U は無い（1・2・5・6・8 手目は R±・D± の 1/5 回転、残りは ±2/5）', () => {
  for (let k = 0; k < 50; k++) {
    const lines = W.megaminx(undefined, 'new').split('\n');
    assert.equal(lines.length, 7);
    lines.forEach((line) => {
      const moves = line.split(' ');
      assert.equal(moves.length, 8);
      moves.forEach((m, i) => {
        const face = i % 2 === 0 ? 'R' : 'D';
        const quarter = [0, 1, 4, 5, 7].includes(i);
        assert.match(m, new RegExp(quarter ? `^${face}(\\+|-)$` : `^${face}(\\+\\+|--)$`), `${i + 1} 手目 ${m}`);
      });
    });
  }
  assert.equal(W.megaminx(() => 0.1, 'new').split('\n')[0], 'R+ D+ R++ D++ R+ D+ R++ D+');
  assert.equal(W.megaminx(() => 0.9, 'new').split('\n')[6], 'R- D- R-- D-- R- D- R-- D-');
  assert.doesNotMatch(W.megaminx(undefined, 'new'), /U/);
  // 知らない形式は WCA
  assert.equal(W.megaminx(undefined, 'xxx').split('\n').length, 7);
  assert.deepEqual(W.STYLES, ['wca', 'new']);
});

test('新方式の encode / decode：10 文字（WCA は 13 文字）。長さで形式を見分けて戻せる', () => {
  for (let k = 0; k < 200; k++) {
    const text = W.megaminx(undefined, 'new');
    const code = W.encode(text);
    assert.equal(code.length, 10);
    assert.equal(W.decode(code), text);
    assert.equal(W.textOf({ s: code }), text);
  }
  assert.equal(W.styleOf(W.megaminx(undefined, 'new')), 'new');
  assert.equal(W.styleOf(W.megaminx()), 'wca');
  assert.equal(W.styleOf('R+ D+'), null);
  // 1/5 と 2/5 の位置が違えば、どの形式でもない
  assert.equal(W.encode(W.megaminx(() => 0.1, 'new').replace('R+ D+ R++', 'R++ D+ R++')), null);
  assert.equal(W.decode('AAAAAAAAAAAA'), null); // 12 文字はどれでもない
});

test('前の新方式（6 行 × 10 手＋U。11 文字）の記録も読める', () => {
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
