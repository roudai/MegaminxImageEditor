// スクランブルの形式の説明（scrambles.html）：状態の画像の例を描く（.scr-net-image[data-scramble] に、そのスクランブルのあとの状態を、
// 白のセンターが上・緑のセンターが正面になるよう持ち替えたもの。練習・記録の画像は回したままの向き）。
// 日本語・英語の記事それぞれにある（言語の切り替えは legal.js が記事ごと出し分ける）
(function () {
  'use strict';
  document.querySelectorAll('.scr-net-image[data-scramble]').forEach((el) => {
    const lang = el.closest('[lang]');
    const label =
      lang && lang.getAttribute('lang') === 'en'
        ? 'The puzzle after the scramble, seen from the front (green) with white on top'
        : 'スクランブルのあとの状態。白を上・緑を正面にして見た図';
    window.MegaminxNet.render(el, window.MegaminxState.orient(window.MegaminxState.applyScramble(el.dataset.scramble)), { label: label });
  });
})();
