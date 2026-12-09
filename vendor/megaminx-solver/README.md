# megaminx-solver（ランダムステートのスクランブル用）

ソルブの練習の「ランダム」のスクランブルを作るソルバー。trangium さんの Megaminx solver（ブラウザ版の試作）のビルド済みのファイルを、そのまま置いている。

- 出典：https://github.com/trangium/trangium.github.io/tree/master/MegaminxBlogRepro/cpp/web
  （2026-12-08 のコミット `bb7848b0ad5e4465a5476a6297416c2f439302cd` のファイル）
- ライセンス：MIT（`LICENSE`。リポジトリのルートのもの）
- 置いているファイル
  - `solver_h18.js`・`solver_h18.wasm`・`solver_h18.data`：「Penalize F2/BL2/BR2」のソルバー（F・BR・BL の 144° 回しをなるべく使わない）
  - `randomstate.js`：一様なランダムの状態を作る
- 使い方は `js/random-state-worker.js`（Worker）と `js/random-state.js`（ページ側）。ビーム幅は 1024（Node で 1 つ約 0.35 秒、平均約 73 手）
- 出力は U R F L BL BR の 1 面回しと x2（全体を U と D・F と B が入れ替わるように回す。ページでは flip と書く）。x2 は毎回 2 回で、最後は元の持ち方に戻る
- 差し替えたら `js/random-state-worker.js` の `VERSION` を変える（古いファイルがキャッシュに残らないように）
