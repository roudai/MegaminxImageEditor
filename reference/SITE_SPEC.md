# サイト全体（URL・公開・ローカルでの確認）

## URL（.html を付けない）
- 公開は GitHub Pages（main の `/`。2026-12 に master から名前を変えた）で、独自ドメイン `https://megaminx.roudai.net/`（2026-12 に移した）。GitHub Pages は `/pll` で `pll.html` を返すので、ページへのリンクには `.html` を付けない
  - ドメインはリポジトリ直下の `CNAME`（中身は `megaminx.roudai.net` の 1 行）で決まる。消すと独自ドメインが外れるので消さない。DNS は roudai.net の `megaminx` の CNAME レコードを `roudai.github.io.` に向けている
  - 以前の URL `https://roudai.github.io/MegaminxImageEditor/…` は、GitHub が同じパスの `https://megaminx.roudai.net/…` へリダイレクトする
  - トップ（エディタ）：`./`（`index.html` とは書かない）。ケースを指定するときは `./?pll=<名前>`
  - ほかのページ：`pll`・`oll`・`practice`・`stats`・`guide`・`scramble`（Roudai 式スクランブルの説明（英語 Roudai-style scramble）。Roudai 式の話だけを書く。使い方・`scrambles` からリンク。ナビバーには出さない）・`scrambles`（ソルブで選べるスクランブルの形式（WCA・Roudai 式・F/BL・ランダム）と状態の画像の説明。崩れ具合の表は色のつながり・ペア・塊 4 以上・エッジの向き（`tools/scramble-sim.js table` の 2 万回）、もう 1 つの表は手の内訳（R・D の 2/5・1/5、1 面回し、flip。崩れ具合ではなく回す手間）。状態の画像の例は、白のセンターが上・緑のセンターが正面になるよう全体を持ち替えて描く（`MegaminxState.orient`。練習・記録の画像は回したままの向きで、Pochmann の R・D はセンターも動かすので白が上とは限らない）。練習のソルブの設定の ⓘ・使い方からリンク。ナビバーには出さない）・`privacy`・`terms`（クエリ・`#` はそのまま。例：`practice?set=oll`、`privacy#delete`）
  - ページはすべてルート直下に置く（相対パスの `css/`・`js/` がどの URL でもそのまま使えるように）
- 古い URL（`pll.html`・`index.html` など）で開いても同じページが出る。そのときは `js/navbar.js` が読み込み直さずにアドレスバーを `.html` なしの URL に書き換える
- ほかの人のプログラムは `vendor/` に置く（今はランダムステートのソルバー `vendor/megaminx-solver/`。出典・ライセンス・使い方はその README.md）。`data/` は Firebase Hosting で公開しない（`firebase.json` の ignore）ので、ページから読むものは置かない
- ページと同じ名前のフォルダをルートに置かない（`/pll` が `pll/` フォルダの方を見てしまうため）。元データは `data/pll/`・`data/oll/` に置く（ページからは読まない。`tools/build-*-data.js` が `js/` のファイルを作るときに使う）

## ページを開いたときのちらつきを防ぐ
- どのページも JS を `<body>` の最後で順に読み込むので、JS を取りに行くあいだに、英語の仮の文字（`data-i18n` の中身）や空の一覧が一度描かれてちらつく（公開先では JS ごとに通信があるので目立つ）
- そこで、JS で中身を作り終えるまでページを見せない：各ページの `<head>`（`css/common.css` の前）の短い script が `<html>` に `booting` を付け、`DOMContentLoaded`（body の最後のスクリプトと `cloud-sync.js` の最初の同期の部分を実行したあと。Firebase の SDK は `import()` で後から読むので待たない）で外す。極端に遅いときも 3 秒で外す
  - `css/common.css` の `html.booting body { visibility: hidden }`。`display: none` にしないのは、隠している間もレイアウトを計算して、記録のページのグラフの幅などを正しく測れるようにするため
  - ページを移るときは、見えない間は前のページが残る（ブラウザの paint holding）ので、白い画面もはさまらない
  - JS が無効なら `booting` が付かないので、そのまま見える
- 新しいページを作るときも、`<head>` に同じ script を入れる

## テーマ（ライト・ダーク）
- 全ページのナビバーの言語の切り替え（EN / JA）のすぐ隣に、ボタンを 1 つ（`#themeSwitch`。言語と同じ形 `.lang-switch`。言語と一緒に `.nav-switches` にまとめ、スマホのメニューの中でも 1 行）。アイコンは押したあとのテーマ（ライトのときは月、ダークのときは太陽）。説明（title・aria-label）は「ダークにする（今は端末の設定に合わせています）」など
- 既定は OS の設定（`prefers-color-scheme`）に合わせる（自動）。OS を切り替えると、開いているページもすぐ変わる
- 押すと今と反対のテーマにする。**選んだテーマが OS と同じなら、保存を消して自動に戻す**（`Theme.toggled`）。「自動」のボタンを置かずに、OS に合わせる状態へ戻れるように（以前は自動・ライト・ダークの 3 つのボタンだったが、ほとんどの人は既定の自動のまま使うので 1 つにまとめた）
- OS の側が変わって、選んだテーマと同じになったときも自動に戻す（`Theme.followOs`。開いたときにも確かめる）。例：昼（OS がライト）にダークを選び、夜に OS がダークになったら、翌朝は OS に合わせてライトに戻る。時刻で外観が変わるスマホで、いちど選ぶと昼も夜も固定になってしまわないように
- 選んだものは localStorage の `megaminx-image-editor:theme`（`light` / `dark`。自動なら保存しない）。**アカウントには同期しない**（見る端末の都合なので端末ごと。スマホはダーク・パソコンはライトなどにできる）：store.js の `NAMES` に入れないので、`snapshot` にも出ず、同期の読み込み（`replace`）でも消えない。プライバシーポリシーの「保存する情報」にも入らない。別のタブで変えたら `storage` イベントで合わせる
- 仕組み：`js/theme.js` を各ページの `<head>`（`booting` の script のすぐあと）で、ふつうの `<script>` として読み、描く前に `<html>` に `data-bs-theme="light|dark"` を付ける（ダークで白く光らないように）。Bootstrap 5.3 の部品はこれで切り替わる。`<meta name="color-scheme" content="light dark">` でスクロールバー・フォームの部品も合わせる
- 色：`css/common.css` の先頭の `:root` に色のトークン（`--mx-text*` 文字・`--mx-bg*` 背景・`--mx-line*` 枠・意味のある色 `--mx-success-*`・`--mx-danger-*`・`--mx-warn-*`・`--mx-primary-*` など）を置き、`[data-bs-theme="dark"]` でダークの値に上書きする。ライトの値は、トークンにする前に直接書いていた色そのまま（ライトの見た目は変えていない）。名前の数字は Bootstrap の灰色の段階（100 `#f8f9fa` … 900 `#212529`）に近いもの。ページだけの色は各 CSS の `:root`（記録のグラフ `--stats-*`、練習のタイマー `--practice-*`、一覧の習得の状態 `--status-*`）。称号の札・隠しバッジの知らせ・使い方の囲みは、ダークのときの見た目を別に書く
  - 新しく色を書くときは直接書かず、トークンを使う（無ければ足して、ダークの値も決める）。色付きのボタン・札の上の白い文字、影、フォーカスの青い枠はそのままでよい
  - ナビバーは `bg-body-tertiary`（`bg-light` はダークでも明るいままなので使わない）
- テーマで変えないもの：メガミンクスの画像（エディタ・一覧・練習・記録。線の色・背景はエディタの設定のまま）、ダウンロードする PNG・ZIP、共有カード（canvas で作る画像）、エディタの色の見本

## スマホでの拡大
- ダブルタップでの拡大は止める（`css/common.css` の `html { touch-action: manipulation; }`）。前へ・次へや手順のボタン、一覧のバッジなどを続けて押したときに拡大しないように。`touch-action` は祖先と重なって効くので、記録のページのグラフの `pan-y` / `none`・練習のタイマーの指定はそのまま効く
- ピンチでの拡大は止めない（拡大して見たい人のため。iPhone の Safari は `user-scalable=no` を無視するので、viewport にも書かない）
- iPhone では文字が 16px より小さい入力欄・プルダウンを押すと勝手に拡大するので、タッチの端末（`@media (pointer: coarse)`）では小さい欄も 16px にする：記録のページの並べ替え（スマホのとき）・ページ送りのプルダウン（`css/stats.css`）、ログインできなかったときの URL の欄（`.account-url-field`。`css/common.css`）。新しく小さい欄（`-sm` など）を作るときも同じようにする

## ローカルでの確認
- `node tools/serve.js`（ポートを変えるなら `node tools/serve.js 8080`）→ `http://localhost:8765/`
  - GitHub Pages と同じく `.html` なしの URL で各ページを返す（`python3 -m http.server` は `/pll` を返せないので使わない）
- テストデータで動かす：`node tools/serve.js --demo`（既定のポート 8766）→ `http://localhost:8766/stats`
  - 練習の記録（PLL 約 290 件・OLL 約 190 件・ソルブ約 210 件。PLL は過去 45 日、OLL は 30 日、ソルブは 60 日ぶん）・ケースごとの最近のタイム・習得状況を入れた状態で開く（`tools/demo-data.js`。乱数の種は固定）
  - ページを開いたときに、まだ入れていなければ入れる（印は localStorage の `megaminx-image-editor:demo-seeded`。値は `demo@版:日時` / `max@版:日時`）。`/__demo/reset` でこのサイトの保存をすべて消して入れ直す。同じポートで `--max` の有無を変えて起動し直したときも、保存を消して入れ直す。版はデータを作るのに使ったファイル（`tools/demo-data.js` と、それが読み込む `js/` のファイル）の中身から起動したときに決め、変わっていれば（作り方や手順の確かめ方を直して起動し直したら）次に開いたときに保存を消して入れ直す（そのポートで変えた習得状況なども消える。古いデータで確かめてしまわないように）
  - ログインは使えなくする（`js/firebase-config.js` の代わりに `FIREBASE_CONFIG = null` を返す）。テストデータがアカウントに送られないように。ポートも普段と分けるので、普段の保存とは混ざらない
  - 画面の右下に「テストデータ（ログインしている扱い） · 入れ直す」を出す（称号とバッジはログイン中だけ出すので、`session` を in にしておく）
  - 最大のデータで動かす：`node tools/serve.js --demo --max`（既定のポート 8767。`--max` は起動のオプションで、URL には付けない。ポートを変えるなら `node tools/serve.js --demo --max 8766`）→ `http://localhost:8767/stats`。表示の崩れ・重さ・保存の容量を確かめる用
    - 記録はどれも上限まで（PLL・OLL 各 10000 件・ソルブ 5000 件・LL 5000 件、過去 400 日）。全ケース習得・全ケースの手順を自分の手順に・バッジ（隠しバッジも）をすべて取得・連続 400 日（`buildMax`）
    - データはサーバーを起動したときに 1 回だけ作り、`/__demo/data.json` から読む（localStorage でおよそ 2.5MB）。保存に入りきらないときは右下に出す
    - 記録だけでは条件を満たさないバッジもある。記録を消すと、記録から決まるバッジ（隠しの一部も）が外れることがある（入れ直すで戻る）
  - 本番（GitHub Pages）には関係しない（サーバーが返すときにだけ足す）

## ファビコン
- 画像は `img/` に置く：`favicon-32.png`（32px）・`favicon-192.png`（192px）・`apple-touch-icon.png`（180px、白い背景。ホーム画面のアイコン）。ファビコンの 2 つは背景が透明
- 絵は、標準の配色で `R2 F' U2 R U F2` を回したメガミンクスの上面（エディタと同じ描画）。小さくても見分けやすいよう、上面にいろいろな色が出る手順にしている
- どのページも `<head>` で 3 つを読む（相対パス `img/…`）
- 作り直すとき：`node tools/serve.js` → `http://localhost:8765/tools/favicon.html` で画像を出し、「保存」で `img/` に置き換える（手順・大きさはこのページの中で変える）

## リンクのカード（OGP）
- note・X・Facebook などにリンクを貼ったときにサムネイル付きのカードを出すため、どのページも `<head>` の `<title>` のすぐ後に `description`・`og:type`・`og:site_name`・`og:title`・`og:description`・`og:url`・`og:image`（と大きさ）・`og:locale`・`twitter:card`（`summary_large_image`）を書く
  - カードを作る側は JS を実行しないので、ページの言語の切り替えは効かない。日本語で書く（`og:title` は `js/i18n.js` の日本語の `title.*` と同じ）
  - タイトル・説明・`og:url` はページごと、画像は全ページ共通の `img/ogp.png`
  - `og:url`・`og:image` は完全な URL が要るので、独自ドメイン `https://megaminx.roudai.net/` で書く（ページは `https://megaminx.roudai.net/pll` のように `.html` なし）
- 画像 `img/ogp.png`：1200×630。ファビコンと同じ手順の上面とサイト名。サービスによっては真ん中の正方形だけに切り抜くので、絵と文字は真ん中の 630×630 に収める
  - 作り直すとき：`node tools/serve.js` → `tools/ogp.html` を開いて「保存」で `img/ogp.png` に置き換える。ヘッドレスの Chrome で作るコマンドはこのページの頭のコメントにある
- カードはリンクを貼ったときに作られ、サービスが覚えておく。画像・文を変えたあと、すでに貼ったリンクは貼り直さないと変わらない

## アクセス解析
- Google Analytics（GA4）を使う。測定 ID は `G-X2HPSP7N9N`（Megaminx Image Editor 用。VisualCube Editor は別の ID `G-2LP5F7RVYQ` なので混ぜない）
- サイトの全 10 ページ（`index`・`pll`・`oll`・`practice`・`stats`・`guide`・`scramble`・`scrambles`・`privacy`・`terms`）の `<head>` の、OGP の `twitter:card` のすぐ後に、gtag.js のタグ（VisualCube Editor と同じ書き方）を直接書く。共通の JS にはしていないので、ID を変えるときやページを足すときは全ページを直す
- `tools/` の下の道具のページ（`favicon.html`・`ogp.html` など）には入れない
- 送るのは gtag の既定の内容（ページの表示など）だけ。ログインの情報（名前・メールアドレス・uid）やアカウントに保存した内容は送らない（`user_id` なども設定しない）
- プライバシーポリシーの「6. アクセス解析」に書いている（`reference/CLOUD_SYNC_SPEC.md`）。送る内容を変えたら、そこも直す
- Content-Security-Policy の meta はどのページにも無い。足すときは `googletagmanager.com`・`google-analytics.com` を許可する
