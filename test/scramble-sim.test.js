// 実行: node --test test/*.test.js
// tools/scramble-sim.js（スクランブルの崩れ具合のシミュレーション）の回し方が WCA の定義どおりか
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../tools/scramble-sim.js');

// U と L の両方に属するステッカー（U と L の間の辺と、その両端の角）
const UL = S.ST.map((s, i) => (s.key.split(',').includes('U') && s.key.split(',').includes('L') ? i : -1)).filter((i) => i >= 0);

test('U と L の間の辺・両端の角は 3 個（ステッカー 2 + 3 + 3 枚）', () => {
  assert.equal(UL.length, 8);
});

test('R と D だけ（U なし）では、U と L の間の 3 個は動かない（R は L 層を、D は U 層を残して回す）', () => {
  for (let k = 0; k < 20; k++) {
    const st = S.scramble([1, 2, 5, 6, 8], 7, 8, 'none');
    UL.forEach((i) => assert.equal(st[i], i));
  }
});

test('R は L 層を残し、D は U 層を残す', () => {
  const r = S.apply(S.identity(), 'R', 2);
  S.ST.forEach((s, i) => {
    if (s.key === 'c' && s.face === 'L') assert.equal(r[i], i);
  });
  const d = S.apply(S.identity(), 'D', 2);
  S.ST.forEach((s, i) => {
    if (s.key.split(',').includes('U') || (s.key === 'c' && s.face === 'U')) assert.equal(d[i], i);
  });
});

test('WCA の形（行の最後に U）なら、U と L の間の 3 個も動く', () => {
  let moved = 0;
  for (let k = 0; k < 20; k++) {
    const st = S.scramble([], 7);
    if (UL.some((i) => st[i] !== i)) moved++;
  }
  assert.ok(moved >= 19, String(moved));
});

// D は D から、U は U から見て時計回りなので、記号の向きが同じ D と U は同じ切れ目を逆の向きに回る
// （色のつながり 120 か所がすべて残る＝パズル全体の持ち替えだけ）
test('D+ U\' は持ち替えだけで、D+ U は持ち替えと D++ と同じ（1/5 の役目が消える）', () => {
  const run = (seq) => seq.reduce((st, [m, a]) => S.apply(st, m, a), S.identity());
  const joins = (st) => {
    const p = S.pairs(st);
    return p.ce + p.ec;
  };
  assert.equal(joins(run([['D', 1], ['U', -1]])), 120);
  assert.equal(joins(run([['D', -1], ['U', 1]])), 120);
  assert.ok(joins(run([['D', 1], ['U', 1]])) < 120);
  // D+ U は D++ と、U 層とその下のずれが同じ（2/5）
  assert.equal(joins(run([['D', 1], ['U', 1]])), joins(run([['D', 2]])));
});
