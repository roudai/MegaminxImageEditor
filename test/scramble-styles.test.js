// 実行: node --test test/*.test.js
// F/BL 方式・ランダムステートのスクランブル（js/wca-scramble.js）と、スクランブルの状態（js/megaminx-state.js の applyScramble）・画像（js/megaminx-net.js）
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../js/wca-scramble.js');
const M = require('../js/megaminx-state.js');
const Net = require('../js/megaminx-net.js');
const S = require('../tools/scramble-sim.js');

const SOLVED = M.solved();
const same = (a, b) => a.every((x, i) => x === b[i]);

test('F/BL：7 行。各行は R と D を交互に 10 手（±2/5）＋ F か F\' ＋ BL か BL\'', () => {
  for (let k = 0; k < 50; k++) {
    const lines = W.megaminx(undefined, 'fb').split('\n');
    assert.equal(lines.length, 7);
    lines.forEach((line) => {
      const moves = line.split(' ');
      assert.equal(moves.length, 12);
      moves.slice(0, 10).forEach((m, i) => assert.match(m, i % 2 === 0 ? /^R(\+\+|--)$/ : /^D(\+\+|--)$/));
      assert.match(moves[10], /^F'?$/);
      assert.match(moves[11], /^BL'?$/);
    });
  }
  assert.equal(W.megaminx(() => 0.1, 'fb').split('\n')[0], 'R++ D++ R++ D++ R++ D++ R++ D++ R++ D++ F BL');
  assert.equal(W.megaminx(() => 0.9, 'fb').split('\n')[6], "R-- D-- R-- D-- R-- D-- R-- D-- R-- D-- F' BL'");
});

test('F/BL：F と BL の向きは D に合わせず、それぞれランダム（4 通りとも出る）', () => {
  const seen = new Set();
  for (let k = 0; k < 50; k++) {
    W.megaminx(undefined, 'fb')
      .split('\n')
      .forEach((line) => seen.add(line.split(' ').slice(9).join(' ')));
  }
  ['D++ F BL', "D++ F' BL'", "D-- F BL'", "D-- F' BL"].forEach((x) => assert.ok(seen.has(x), x));
});

test('F/BL の encode / decode：14 文字（ほかの形式と長さで見分けられる）', () => {
  for (let k = 0; k < 200; k++) {
    const text = W.megaminx(undefined, 'fb');
    const code = W.encode(text);
    assert.equal(code.length, 14);
    assert.equal(W.decode(code), text);
    assert.equal(W.styleOf(text), 'fb');
  }
  // 提案の例の 1 行を 7 行にしたもの（R・D が 8 手の行）は F/BL ではない
  assert.equal(W.styleOf('R-- D-- R-- D++ R++ D++ R++ D-- F\' BL\n'.repeat(7).trim()), null);
});

// trangium さんのソルバーが出したランダムステートのスクランブル（vendor/megaminx-solver。ビーム幅 1024）
const RANDOM =
  "L' R' U2 BL2' x2 L2' U' BL' U2 BL BR' U2' BR2' L' U' F' L F' U2' L' R2 U R2' U' F' BL U' R U' F R U2' BL L BR' U BR U2 R U2 F2 R F' U' F2' U2 F U' x2 L2' BL2' L' U2 BL U2' L F' U BL BR U2' R2 F' L' U2' F' L2 BL2' F' R2 U2 F'";

test('ランダムステート：10 手ずつの行にし、x2 は flip と書く', () => {
  const text = W.randomText(RANDOM);
  const lines = text.split('\n');
  assert.equal(lines.length, 8);
  lines.slice(0, 7).forEach((l) => assert.equal(l.split(' ').length, 10));
  assert.ok(!text.includes('x2'));
  assert.equal(text.split(/\s+/).filter((t) => t === 'flip').length, 2);
  assert.equal(W.styleOf(text), 'random');
});

test('ランダムステートの encode / decode：「~」で始まる短い形（1 手 5 ビット）で、元に戻せる', () => {
  const text = W.randomText(RANDOM);
  const code = W.encode(text);
  assert.match(code, /^~[A-Za-z0-9_-]+$/);
  assert.equal(code.length, 1 + Math.ceil((text.split(/\s+/).length * 5) / 6));
  assert.equal(W.decode(code), text);
  assert.equal(W.textOf({ s: code }), text);
  // どの手もどの長さでも戻せる（詰め物の 0 で手が増えない）
  const all = ['U', "U'", 'U2', "U2'", 'R', 'F', 'L', 'BL', 'BR2', "BR2'", 'flip'];
  for (let n = 1; n <= all.length; n++) {
    const t = W.randomText(all.slice(0, n));
    assert.equal(W.decode(W.encode(t)), t, t);
  }
  // 行の分け方が違うものは短くしない（戻したときに同じにならないので全文で残す）
  assert.equal(W.encode('U R\nF L'), null);
  assert.equal(W.decode('~!!'), null);
});

test('スクランブルの状態：Pochmann の R・D は tools/scramble-sim.js と同じ回し方', () => {
  // 同じ並びのステッカーなので、sim の置換（state[位置] = 元のステッカー番号）を色に直して比べる
  const st = M.stickers();
  const simIndex = st.map((s) => S.ST.findIndex((q) => q.face === s.face && q.key === s.key));
  for (const [move, sign, n] of [['R', '++', 2], ['R', '-', -1], ['D', '--', -2], ['D', '+', 1]]) {
    const sim = S.apply(S.identity(), move, n);
    const fromSim = simIndex.map((j) => S.ST[sim[j]].face);
    assert.deepEqual(M.applyScramble(move + sign), fromSim, move + sign);
  }
});

test('スクランブルの状態：R++ を 5 回・D-- を 5 回・F を 5 回・flip を 2 回で元に戻る。R+ R- は打ち消す', () => {
  assert.ok(same(M.applyScramble('R++ R++ R++ R++ R++'), SOLVED));
  assert.ok(same(M.applyScramble('D-- D-- D-- D-- D--'), SOLVED));
  assert.ok(same(M.applyScramble("F F F F F"), SOLVED));
  assert.ok(same(M.applyScramble('flip flip'), SOLVED));
  assert.ok(same(M.applyScramble('x2 flip'), SOLVED));
  assert.ok(same(M.applyScramble('R+ R-'), SOLVED));
  assert.ok(!same(M.applyScramble('flip'), SOLVED));
  // flip は U と D、F と B を入れ替える（ランダムステートのソルバーと同じ）
  assert.ok(same(M.applyScramble('flip D flip'), M.applyScramble('U')));
  assert.ok(same(M.applyScramble('flip B flip'), M.applyScramble('F')));
  assert.throws(() => M.applyScramble('R+++'), SyntaxError);
  assert.throws(() => M.applyScramble('DR'), SyntaxError);
});

test('スクランブルの状態：ソルバーの解で揃う（面の名前と flip の向きがソルバーと同じ）', () => {
  // [与えた位置, ソルバーの解]（trangium さんのソルバーの「Solve given position」。flip は合わせて偶数回）
  const SOLVES = [
    [
      "L U2' F' BL2' BL' R BL2 F2 x2 U2 R2 R F2 L R2' BL' U' L' x2 L BL R L2 BR BL2 R BL",
      "R' x2 R2' U2' BL' U' BL U2 R2 U2' L U2' F' U R U2' F R U' BR L2 U' L2 U2 F' R U' BR' U2 BL' U2 L' BL R2' L' U L2 BL F' R2' U2' x2 BL R' BR BL U' BL' U' BL' U2' BL U' F U2 L2 BL F2 R' BR' F U2 L'",
    ],
    [
      "F BL2' BR' L' BR F' U2 L x2 BL U2' R2 L2' L2' BR2 BR2 BR2 L2' x2 F2 F L2' F' BR R2' L2 BL2'",
      "L2' BL' U2' F' U F U2 BL' U2 BL U2 L U' BL U L U BL F2' L F2 U2 F L2 BL R2 BR' L2 F' L' F' L' F' U2' BL x2 BL' F U L U' L' BL BR' L F' R2' U2 BL' L2 x2 BL",
    ],
  ];
  SOLVES.forEach(([pos, sol]) => assert.ok(same(M.applyScramble(pos + ' ' + sol), SOLVED)));
  // ランダムステートのスクランブル（x2 は 2 回）は、回したあとも白が上・緑が正面
  const st = M.applyScramble(W.randomText(RANDOM));
  const centers = M.stickers().map((s, i) => [s, st[i]]).filter(([s]) => s.key === 'c');
  centers.forEach(([s, c]) => assert.equal(c, s.face));
});

test('状態の画像：見える 6 面のステッカー 66 枚と本体 6 つ、浮かせた裏のステッカー（センターは無し）', () => {
  const shapes = Net.shapes();
  const front = shapes.filter((s) => !s.floating && !s.body);
  const floating = shapes.filter((s) => s.floating);
  assert.equal(shapes.filter((s) => s.body).length, 6);
  assert.equal(front.length, 66);
  assert.deepEqual([...new Set(front.map((s) => s.face))].sort(), ['DL', 'DR', 'F', 'L', 'R', 'U']);
  assert.ok(floating.length > 0);
  assert.ok(floating.every((s) => s.key !== 'c' && !['F', 'U', 'L', 'R', 'DL', 'DR', 'B'].includes(s.face)));
  // どのステッカーも state の添字を持ち、1 回ずつ
  const idx = shapes.filter((s) => !s.body).map((s) => s.index);
  assert.ok(idx.every((i) => Number.isInteger(i) && i >= 0 && i < 132));
  assert.equal(new Set(idx).size, idx.length);
  // 浮かせたステッカーは輪郭（見える面）の外
  const r = (pts) => Math.min(...pts.map(([x, y]) => Math.hypot(x, y)));
  const outline = Math.max(...shapes.filter((s) => s.body).flatMap((s) => s.points.map(([x, y]) => Math.hypot(x, y))));
  floating.forEach((s) => assert.ok(r(s.points) > outline, s.face + ' ' + s.key));
});

test('状態の画像：SVG の色はその位置のステッカーの色。読み上げの説明を付けられる', () => {
  const solved = Net.svg(SOLVED, { label: 'a "b"' });
  assert.match(solved, /^<svg [^>]*role="img" aria-label="a &quot;b&quot;"/);
  assert.ok(solved.includes(M.WCA_SCHEME.F) && solved.includes(M.WCA_SCHEME.U));
  assert.ok(!solved.includes(M.WCA_SCHEME.B)); // 裏の真ん中の面は描かない
  assert.notEqual(Net.svg(M.applyScramble('R++')), solved);
  assert.match(Net.svg(SOLVED), /aria-hidden="true"/);
});

test('orient：全体を持ち替えて、白（U）のセンターが上・緑（F）のセンターが正面になる。ステッカーの並びは保つ', () => {
  const S = require('../js/megaminx-state.js');
  const list = S.stickers();
  const center = (st, face) => st[list.findIndex((x) => x.face === face && x.key === 'c')];
  ["R++ D-- R++ D++ R-- D-- R++ D++ R-- D-- U'", 'R++', 'D-- R+', 'flip'].forEach((text) => {
    const st = S.applyScramble(text);
    const o = S.orient(st);
    assert.equal(center(o, 'U'), 'U');
    assert.equal(center(o, 'F'), 'F');
    S.FACES.forEach((f) => assert.equal(center(o, f), f));
    assert.deepEqual([...o].sort(), [...st].sort());
  });
  // センターが動かない手順はそのまま
  const r = S.applyScramble("U R' F2");
  assert.deepEqual(S.orient(r), r);
});
