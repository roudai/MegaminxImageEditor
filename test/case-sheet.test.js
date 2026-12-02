// 実行: node --test test/*.test.js
// js/case-sheet.js（一覧ページの手順表 PDF の配置）
const test = require('node:test');
const assert = require('node:assert/strict');
const CS = require('../js/case-sheet.js');
const Sections = require('../js/case-sections.js');
const PLL = require('../js/pll-data.js');
const OLL = require('../js/oll-data.js');

const BOTTOM = CS.PAGE.h - CS.PAGE.margin;
const sectionsOf = (data, byStage) => Sections.list(data, byStage).map((s) => ({ title: s.label, cases: s.cases }));
const cards = (pages) => pages.flatMap((p) => p.items.filter((it) => it.type === 'card'));

test('wrap：空白で折り返す。1 語が長すぎるときはその語で切る', () => {
  assert.deepEqual(CS.wrap("R U R' U'", 5), ['R U', "R' U'"]);
  assert.deepEqual(CS.wrap('R  U\n R', 25), ['R U R']);
  assert.deepEqual(CS.wrap('ABCDEFG H', 3), ['ABC', 'DEF', 'G H']);
  assert.deepEqual(CS.wrap('', 5), ['']);
});

test('layout：全ケースがデータの順に 1 回ずつ、1 行 4 枚。カードはページからはみ出さない', () => {
  for (const [data, byStage] of [[PLL, false], [PLL, true], [OLL, true]]) {
    const secs = sectionsOf(data, byStage);
    const pages = CS.layout(secs);
    assert.deepEqual(cards(pages).map((k) => k.c.name), secs.flatMap((s) => s.cases.map((c) => c.name)));
    pages.forEach((p) => {
      const xs = new Set(p.items.filter((it) => it.type === 'card').map((it) => it.x));
      assert.ok(xs.size <= CS.COLS);
      p.items.forEach((it) => {
        if (it.type === 'card') assert.ok(it.y + it.h <= BOTTOM, `${it.c.name} がはみ出す`);
      });
    });
  }
  assert.equal(CS.layout(sectionsOf(PLL, false)).length, 11); // PLL 全 151 ケースで 11 ページ
});

test('layout：見出しのあとにはいつも同じページにカードがある（見出しだけが最後に残らない）。続きのページは (continued)', () => {
  const pages = CS.layout(sectionsOf(OLL, false));
  pages.forEach((p) => {
    p.items.forEach((it, i) => {
      if (it.type === 'heading') assert.equal((p.items[i + 1] || {}).type, 'card', it.text);
    });
  });
  // 1 つのグループが 1 ページに入りきらないとき
  const many = [{ title: 'X', cases: Array.from({ length: 40 }, (_, i) => ({ name: 'C' + i, alg: "R U R'" })) }];
  const split = CS.layout(many);
  assert.ok(split.length >= 2);
  assert.equal(split[1].items[0].text, 'X (continued)');
  assert.equal(split[0].items[0].type, 'title'); // タイトルは 1 ページ目だけ
  assert.equal(split[1].items.filter((it) => it.type === 'title').length, 0);
});

test('create：PDF にページ数ぶんのページと、ケース名・手順の文字が入る', () => {
  const secs = [{ title: 'A (3 corner CP)', cases: PLL.filter((c) => c.group === 'A') }];
  const out = Buffer.from(CS.create(secs, { title: 'Megaminx PLL algorithms', subtitle: '4 cases' })).toString('latin1');
  assert.match(out, /\/Count 1 /);
  assert.match(out, /\(A1\+\) Tj/);
  assert.match(out, /\(A \\\(3 corner CP\\\)\) Tj/);
});
