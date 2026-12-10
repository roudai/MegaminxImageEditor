// 練習ページ（practice.html）：スクランブルを出し、手元のパズルで解くタイムを測って習得状況を自動で変える。
// 仕様: reference/PRACTICE_SPEC.md
//   - 出題：選んだ種類（PLL / OLL）・範囲（OLL の No Dot / Dot / All）・グループ（選んでいなければすべて）・
//     対象（習得状況）に当てはまるケースからランダム
//     （直前と同じケースは避ける）、そのケースのスクランブル（js/<pll|oll>-scrambles.js）からランダムに選び、
//     前後にランダムな AUF を足す（progress.js の wrapAuf）。
//     ケースの名前と画像は解き終わるまで出さない
//   - PLL・OLL は、グループを選ぶ欄で「グループ順 / 覚える順」を切り替えられる。覚える順ではグループの代わりに
//     覚える順番の段階（PLL は F1、A、E、… の 27、OLL はグループ名の 2、3、… の 54。case-sections.js）を選んで出題する。
//     並びは 'list-filter' の <set>Order（一覧ページと共通）、選んだ段階は prefs.groups['<set>-stage']（段階の番号）に保存する
//   - タイマー：スペースを押す（画面ではタイマーをタップする）とスタート。何かのキー（タップ）でストップ。
//     計測中の Esc は中止（記録しない）。計測中に「スキップ」「解けなかった」を押してもタイムは記録しない。
//     押しっぱなしの繰り返しは無視する。計測中もスクランブルは出したまま。
//     止めたタイムは 0.00 に戻さず次の計測まで出し、PLL・OLL はその上に解いたケース（例「PLL A1+」）を出す
//   - ヒント：ケースの名前と解く手順の最初の3手を出す（もう一度押すと消す）。ヒントを見た問題は目安以内でも練習中にし、タイムを最近の記録に入れない
//   - 判定（progress.js の judge）：しきい値以内 → 習得済み、超えた・「解けなかった」→ 練習中。「スキップ」は記録しない。
//     結果の「取り消す」で直前の判定とタイムを戻す
//   - 設定（種類・範囲・グループ・対象・しきい値）と各ケースの最近のタイム（最大10件）は store.js の 'practice' に保存
//     （ログイン中はクラウドにも）。判定ごとに日時付きの記録 log（PLL・OLL それぞれ最大10000件）も足す（記録のページ stats.html で使う）。
//     URL ?set=oll&scope=nd&filter=new で初期値を指定できる。一覧ページの「練習する」からは
//     &order=learn|group&groups=A,B（覚える順なら段階の番号 9,24。空ならすべて）で、一覧で選んだグループも引き継ぐ。?case=J3%2B なら最初の1問はそのケース
//   - 通し（set: 'full'）：WCA 形式のスクランブル（wca-scramble.js）で通しで解く。15秒のインスペクション（オン・オフ）、
//     +2 / DNF（インスペクションの超過で自動、結果からも変えられる）、ao5・ao12・ベスト（progress.js の average など）。
//     記録は practice.full = { inspection, log: [{ at, sec, penalty, s }] }（s はスクランブルの短い形）。習得状況は変えない。
//     通しのタイマーは長押し（0.3 秒で準備完了）して離したときにスタートする
//   - LL（set: 'll'）：OLL から完成まで（OLL と PLL）を通して解く。スクランブルは「PLL のスクランブル」＋「OLL のスクランブル」を
//     つないで作る（前・間・後にランダムな AUF）。OLL・PLL それぞれ「習得済み」（既定）か「すべて」から出す（practice.ll.oll・pll）。
//     出てくる PLL は、自分の OLL の手順を当てたあとの PLL（case-check.js の pllAfter）。「習得済み」ならそれが習得済みのものだけを出す
//     記録は practice.ll = { oll, pll, log: [{ at, sec, o, p }] }（o・p は OLL・PLL の名前。スクランブルは記録しない）。習得状況は変えない
//   - 称号とバッジ（titles.js）：記録したあと、段位が上がった・バッジを取ったら画面の下に数秒知らせる。ページを開いたときは知らせずに付ける
(function () {
  'use strict';
  const S = window.Store;
  const I = window.I18N;
  const P = window.Progress;
  const D = window.MegaminxDraw;
  const CA = window.CustomAlgs;
  const U = window.UiState; // 開け閉めする欄が開いているか（navbar.js）
  const $ = (id) => document.getElementById(id);
  const el = (tag, className, text) => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text != null) e.textContent = text;
    return e;
  };

  const DATA = {
    pll: CA ? CA.merged('pll', window.PLL_DATA || []) : window.PLL_DATA || [],
    oll: CA ? CA.merged('oll', window.OLL_DATA || []) : window.OLL_DATA || [],
  };
  const SCRAMBLES = { pll: window.PLL_SCRAMBLES || {}, oll: window.OLL_SCRAMBLES || {} };
  const SCOPES = {
    nd: (c) => c.algset === 'ND',
    d: (c) => c.algset === 'D',
    all: () => true,
  };
  const FILTERS = ['new', 'learning', 'learned', 'all'];
  const MAX_TIMES = 10;
  const HISTORY = 12;

  // ---- 設定 ----
  const saved = S.get('practice');
  const prefs = Object.assign({ set: 'pll', scope: 'nd', filter: 'new', times: {} }, saved && typeof saved === 'object' ? saved : {});
  const params = new URLSearchParams(location.search);
  const SETS = ['pll', 'oll', 'll', 'full'];
  if (SETS.includes(params.get('set'))) prefs.set = params.get('set');
  if (SCOPES[params.get('scope')]) prefs.scope = params.get('scope');
  if (FILTERS.includes(params.get('filter'))) prefs.filter = params.get('filter');
  if (!SETS.includes(prefs.set)) prefs.set = 'pll';
  const isFull = () => prefs.set === 'full';
  // 通しの練習の設定と記録
  const fullPrefs = () => {
    const f = (S.get('practice') || {}).full;
    return Object.assign({ inspection: true, scramble: 'wca', log: [] }, f && typeof f === 'object' ? f : {});
  };
  // スクランブルの形式：WCA（既定）/ Roudai 式 / F/BL / ランダム（wca-scramble.js の STYLES。scrambles.html で説明）
  const scrambleStyle = () => (window.WcaScramble.STYLES.includes(fullPrefs().scramble) ? fullPrefs().scramble : 'wca');
  // スクランブルのあとの状態の画像を出すか（設定。既定は出さない）
  const showsPreview = () => fullPrefs().preview === true;
  const saveFull = (change) => savePrefs({ full: Object.assign(fullPrefs(), change) });
  const isLl = () => prefs.set === 'll';
  // LL の記録
  const llPrefs = () => {
    const f = (S.get('practice') || {}).ll;
    return Object.assign({ log: [] }, f && typeof f === 'object' ? f : {});
  };
  const saveLl = (change) => savePrefs({ ll: Object.assign(llPrefs(), change) });
  const llLog = () => (Array.isArray(llPrefs().log) ? llPrefs().log : []);
  // 出題する OLL・PLL：'learned'（習得済み。既定）/ 'all'（すべて）
  const llMode = (set) => (llPrefs()[set] === 'all' ? 'all' : 'learned');
  if (!SCOPES[prefs.scope]) prefs.scope = 'nd';
  if (!FILTERS.includes(prefs.filter)) prefs.filter = 'new';
  // 習得の目安は PLL・OLL で別々（prefs.thresholds = { pll, oll }。以前の共通の threshold は P.thresholdOf が引き継ぐ）
  const threshold = (set) => P.thresholdOf(prefs, set || prefs.set);
  const setThreshold = (v) => changeSettings({ thresholds: Object.assign({}, prefs.thresholds, { [prefs.set]: v }) }, false);

  // 練習の設定・タイムは保存し直す前に読み直す（一覧など別のページでの変更を消さないように）
  function savePrefs(change) {
    const current = S.get('practice');
    const next = Object.assign({}, current && typeof current === 'object' ? current : {}, change);
    delete next.settingsOpen; // 以前は設定を開いているかも保存していた（今は UiState。アカウントに同期しないように消す）
    S.set('practice', next);
    Object.assign(prefs, next);
  }

  const scopeOf = (set) => (set === 'oll' ? prefs.scope : 'all');
  const inScope = (set) => DATA[set].filter(SCOPES[scopeOf(set)]);
  // グループの絞り込み：prefs.groups[set] に選んだグループ（1つも選んでいなければすべて）
  const NOTES = window.CASE_GROUP_NOTES || {};
  // 覚える順（段階で選ぶ）か。並びは一覧ページと共通（'list-filter' の <set>Order）
  const CS = window.CaseSections;
  const byStage = (set) => CS.hasStages(DATA[set]) && ((S.get('list-filter') || {})[set + 'Order'] === 'learn');
  function setOrder(set, learn) {
    const f = S.get('list-filter');
    S.set('list-filter', Object.assign({}, f && typeof f === 'object' ? f : {}, { [set + 'Order']: learn ? 'learn' : 'group' }));
    renderSettings();
    next();
  }
  // 選んでいるグループ（覚える順なら段階の key "s9" など）。保存は prefs.groups[set]（段階は prefs.groups[set + '-stage'] に番号で）
  const groupsKey = (set) => (byStage(set) ? set + '-stage' : set);
  // 今の範囲（OLL の No Dot・Dot・すべて）に無いグループは使わない（保存した選択は残すので、範囲を戻せばまた効く）。
  // 範囲を切り替えて、選んだグループが画面に出ないまま絞り込みに残り「出せるケースがありません」にならないように。
  // 今の範囲に選んだグループが 1 つも無ければ、選んでいない（すべて）とみなす
  const chosenGroups = (set) => {
    const list = prefs.groups && Array.isArray(prefs.groups[groupsKey(set)]) ? prefs.groups[groupsKey(set)] : [];
    if (!list.length) return null;
    const stage = byStage(set);
    const keys = new Set(inScope(set).map((c) => CS.keyOf(c, stage)));
    const chosen = new Set((stage ? list.map((n) => 's' + n) : list).filter((k) => keys.has(k)));
    return chosen.size ? chosen : null;
  };
  const inSelection = (set) => {
    const chosen = chosenGroups(set);
    const stage = byStage(set);
    return inScope(set).filter((c) => !chosen || chosen.has(CS.keyOf(c, stage)));
  };
  // URL で指定した種類・範囲・絞り込みは保存する（以降の savePrefs が保存済みの前回の値で prefs を上書きしないように）
  if (['set', 'scope', 'filter'].some((k) => params.has(k))) savePrefs({ set: prefs.set, scope: prefs.scope, filter: prefs.filter });
  // 一覧ページから開いたとき（?order=…&groups=…）：並びと選んだグループを引き継いで保存する
  const caseSet = DATA[prefs.set] !== undefined; // PLL・OLL（グループで選べる種類）
  if (caseSet && params.has('order') && CS.hasStages(DATA[prefs.set]) && ['learn', 'group'].includes(params.get('order'))) {
    const f = S.get('list-filter');
    S.set('list-filter', Object.assign({}, f && typeof f === 'object' ? f : {}, { [prefs.set + 'Order']: params.get('order') }));
  }
  if (caseSet && params.has('groups')) {
    const stage = byStage(prefs.set);
    const valid = new Set(CS.list(DATA[prefs.set], stage).map((s) => (stage ? String(s.stage) : s.key)));
    const list = params
      .get('groups')
      .split(',')
      .filter((g) => valid.has(g))
      .map((g) => (stage ? Number(g) : g));
    savePrefs({ groups: Object.assign({}, prefs.groups, { [groupsKey(prefs.set)]: list }) });
  }
  const pool = () => inSelection(prefs.set).filter((c) => prefs.filter === 'all' || P.statusOf(prefs.set, c.name) === prefs.filter);
  let groupsOpen = false; // グループを選ぶ欄を開いているか

  // ---- 設定の表示 ----
  function segment(items, current, onPick) {
    const box = el('div', 'practice-segment');
    box.setAttribute('role', 'group');
    items.forEach((item) => {
      const b = el('button');
      b.type = 'button';
      const label = el('span');
      if (item.key) I.set(label, item.key, item.params);
      else label.textContent = item.text;
      b.append(label);
      if (item.title) I.set(b, item.title, null, 'title'); // マウスを乗せたときの説明
      if (item.count != null) b.append(el('span', 'count', String(item.count)));
      b.classList.toggle('active', item.value === current);
      b.setAttribute('aria-pressed', String(item.value === current));
      b.addEventListener('click', () => onPick(item.value));
      box.append(b);
    });
    return box;
  }

  function field(labelKey, control, text) {
    const f = el('div', 'practice-field');
    const label = el('span', 'practice-field-label');
    if (labelKey) I.set(label, labelKey);
    else label.textContent = text; // 訳さない見出し（「OLL」「PLL」）
    f.append(label, control);
    return f;
  }

  // OLL の範囲の切り替え（No Dot / Dot / すべて）。見出しの横（広い画面）と設定の中（スマホ）の両方で使う
  function scopeSegment() {
    return segment(
      [
        { value: 'nd', key: 'list.scopeNd', count: DATA.oll.filter(SCOPES.nd).length },
        { value: 'd', key: 'list.scopeD', count: DATA.oll.filter(SCOPES.d).length },
        { value: 'all', key: 'list.scopeAll', count: DATA.oll.length },
      ],
      prefs.scope,
      (v) => changeSettings({ scope: v })
    );
  }

  // マウスが無く、指で操作する画面か（操作の説明をタップの文にする）
  const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)');
  TOUCH.addEventListener('change', () => renderSettings());

  function renderSettings() {
    // 種類と範囲は見出しの横に置く（記録のページの種類と同じ場所。設定の行を 1 行に収めるため）
    const setBox = $('practiceSetBox');
    setBox.replaceChildren();
    setBox.append(
      segment(
        [
          { value: 'pll', text: 'PLL' },
          { value: 'oll', text: 'OLL' },
          { value: 'll', text: 'LL', title: 'practice.llTitle' },
          { value: 'full', key: 'practice.full' },
        ],
        prefs.set,
        (v) => changeSettings({ set: v })
      )
    );
    // OLL の範囲：768px 以上は種類の右、768px 未満は設定の中の「範囲」の欄（下の box）。
    // 狭い画面で種類の右に出すと、OLL のときだけ次の行に落ちて設定・タイマーが下にずれるため（css/practice.css で出し分け）
    if (prefs.set === 'oll') {
      const head = scopeSegment();
      head.classList.add('practice-scope-head');
      setBox.append(head);
    }
    // 見出しの「記録」は今の種類の記録を開く（記録のページは OLL の範囲で分けない）
    $('pageSwitchLink').href = 'stats?' + new URLSearchParams({ set: prefs.set });
    const box = $('practiceSettings');
    box.replaceChildren();
    // スマホ（狭い画面）では、設定を今の選択を並べた 1 行にたたむ（押すと開く）。開いているかは保存せず、ほかのページから来たときはたたむ
    // （読み直し・戻る・進むのときだけ前の状態。navbar.js の UiState）。広い画面では 1 行の要約は出さず、いつも開いている（css/practice.css）
    box.classList.toggle('open', U.isOpen('practice-settings'));
    box.append(settingsSummary());
    document.body.classList.toggle('practice-full', isFull());
    document.body.classList.toggle('practice-ll', isLl());
    renderTip();
    if (isFull()) {
      // 通し：スクランブルの形式（WCA / Roudai / F/BL / ランダム）・状態の画像・インスペクションのオン・オフ。
      // 形式を変えたら次のスクランブルをその形式で出し直す（今のスクランブルは捨てる）
      const styleField = field(
        'practice.scrambleStyle',
        segment(
          [
            { value: 'wca', text: 'WCA', title: 'practice.scrambleWcaTitle' },
            { value: 'new', key: 'practice.scrambleNew', title: 'practice.scrambleNewTitle' },
            { value: 'fb', text: 'F/BL', title: 'practice.scrambleFbTitle' },
            { value: 'random', key: 'practice.scrambleRandom', title: 'practice.scrambleRandomTitle' },
          ],
          scrambleStyle(),
          (v) => {
            saveFull({ scramble: v });
            renderSettings();
            next();
          }
        )
      );
      // スクランブルの形式の説明（scrambles.html）へのリンク：目立たないよう ⓘ のアイコンだけ（説明は title・読み上げ）
      const about = el('a', 'practice-field-info');
      about.href = 'scrambles';
      about.innerHTML =
        '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
        '<circle cx="8" cy="5" r=".9" fill="currentColor"/><path d="M8 7.3v4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>';
      I.set(about, 'practice.scrambleAbout', null, 'title');
      I.set(about, 'practice.scrambleAbout', null, 'aria-label');
      styleField.classList.add('practice-style-field'); // スマホでは見出しを上の行にする（css/practice.css）
      styleField.append(about);
      box.append(styleField);
      box.append(
        field(
          'practice.preview',
          segment(
            [
              { value: true, key: 'practice.on' },
              { value: false, key: 'practice.off' },
            ],
            showsPreview(),
            (v) => {
              saveFull({ preview: v });
              renderSettings();
              renderPreview();
            }
          )
        )
      );
      box.append(
        field(
          'practice.inspection',
          segment(
            [
              { value: true, key: 'practice.on' },
              { value: false, key: 'practice.off' },
            ],
            fullPrefs().inspection,
            (v) => {
              saveFull({ inspection: v });
              renderSettings();
              resetTimer();
            }
          )
        )
      );
      return;
    }
    if (prefs.set === 'oll') {
      const scopeField = field('practice.scope', scopeSegment());
      scopeField.classList.add('practice-scope-field');
      box.append(scopeField);
    }
    if (isLl()) {
      // LL：出題する OLL・PLL（習得済み / すべて）だけ。No Dot / Dot の範囲は LL では分けない
      ['oll', 'pll'].forEach((set) => {
        const f = field(
          null,
          segment(
            [
              { value: 'learned', key: 'status.learned' },
              { value: 'all', key: 'list.filterAll' },
            ],
            llMode(set),
            (v) => {
              saveLl({ [set]: v });
              renderSettings();
              next();
            }
          ),
          set.toUpperCase()
        );
        box.append(f);
      });
      return;
    }
    box.append(field(byStage(prefs.set) ? 'practice.stages' : 'practice.groups', groupSummary()));
    // グループを選ぶ欄は、押した「グループ」のすぐ下に置く（欄が縦に並ぶスマホで、対象・出題の下に離れて出ないように）。
    // 欄が横に並ぶ広い画面（幅 576px 以上）では、CSS（order）で欄の並びの下に回す（css/practice.css の .practice-groups）
    if (groupsOpen) box.append(groupPicker());
    const cases = inSelection(prefs.set);
    const count = (f) => (f === 'all' ? cases.length : cases.filter((c) => P.statusOf(prefs.set, c.name) === f).length);
    box.append(
      field(
        'practice.target',
        segment(
          FILTERS.map((f) => ({ value: f, key: f === 'all' ? 'list.filterAll' : 'status.' + f, count: count(f) })),
          prefs.filter,
          (v) => changeSettings({ filter: v })
        )
      )
    );
    box.append(field('practice.threshold', thresholdSlider()));
    // 出題：苦手優先（既定）/ ランダム（PLL・OLL 共通）。変えても今の問題はそのまま
    box.append(
      field(
        'practice.pick',
        segment(
          [
            { value: true, key: 'practice.pickWeak' },
            { value: false, key: 'practice.pickRandom' },
          ],
          weighted(),
          (v) => changeSettings({ weighted: v }, false)
        )
      )
    );
  }

  // スマホでたたんだときの 1 行：アイコン 練習中 3 · 目安 8.0秒 · 出題（OLL の範囲が No Dot / Dot ならその前に、グループを絞っていればそれも）。
  // ソルブはインスペクション。1 行に収めるため「対象」の語は付けず「習得の目安」は「目安」。それでも入らなければ末尾を … で切る（css/practice.css）
  function settingsSummary() {
    const button = el('button', 'practice-settings-summary');
    button.type = 'button';
    const open = U.isOpen('practice-settings');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-controls', 'practiceSettings');
    const parts = [];
    if (isFull()) {
      const style = scrambleStyle();
      if (style === 'new') parts.push(I.t('practice.scrambleNew'));
      else if (style === 'fb') parts.push('F/BL');
      else if (style === 'random') parts.push(I.t('practice.scrambleRandom'));
      parts.push(I.t('practice.inspection') + ' ' + I.t(fullPrefs().inspection ? 'practice.on' : 'practice.off'));
    } else {
      // OLL の範囲（スマホでは見出しの横に出さないので、要約の先頭に出す）。すべてのときは出さない（対象の「すべて」と紛らわしく、1 行に収めるため）
      if (prefs.set === 'oll' && (prefs.scope === 'nd' || prefs.scope === 'd')) parts.push(I.t(prefs.scope === 'nd' ? 'list.scopeNd' : 'list.scopeD'));
    }
    if (isLl()) {
      ['oll', 'pll'].forEach((set) => parts.push(set.toUpperCase() + ' ' + I.t(llMode(set) === 'all' ? 'list.filterAll' : 'status.learned')));
    } else if (!isFull()) {
      const chosen = chosenGroups(prefs.set);
      if (chosen) parts.push(I.t('practice.groupsCount', { n: chosen.size }));
      // 対象と、その残りの数（開いたときの対象のボタンの数と同じ。範囲・グループで絞った中の数。解くたびに数え直す）
      parts.push(I.t(prefs.filter === 'all' ? 'list.filterAll' : 'status.' + prefs.filter) + ' ' + pool().length);
      parts.push(I.t('practice.thresholdShort') + ' ' + I.t('practice.seconds', { n: threshold().toFixed(1) }));
      parts.push(I.t(weighted() ? 'practice.pickWeak' : 'practice.pickRandom'));
    }
    const icon = el('span', 'practice-settings-icon');
    // 設定のアイコン（3 本のつまみ）
    icon.innerHTML =
      '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">' +
      '<path d="M2 4h12M2 8h12M2 12h12"/><circle cx="5" cy="4" r="1.7" fill="#fbfbfc"/><circle cx="10.5" cy="8" r="1.7" fill="#fbfbfc"/><circle cx="6.5" cy="12" r="1.7" fill="#fbfbfc"/></svg>';
    // 1 行に入らないときは末尾を … で切る（css/practice.css の .practice-settings-text）
    const text = el('span', 'practice-settings-text');
    parts.forEach((part, i) => {
      if (i) text.append(' · ');
      text.append(el('span', 'practice-settings-part', part));
    });
    button.append(icon, text, el('span', 'practice-settings-caret', open ? '▴' : '▾'));
    button.addEventListener('click', () => {
      U.setOpen('practice-settings', !open);
      renderSettings();
    });
    return button;
  }

  // 習得の目安（今の種類の分）：スライドバー（2〜20 秒・0.5 秒刻み）と「−」「＋」（0.5 秒ずつ）、右に今の秒数。
  // 動かしている間は秒数の表示だけを変え、離したとき（change）に保存する（途中の値を次々に保存しないように）
  function thresholdSlider() {
    const secs = threshold();
    const wrap = el('div', 'practice-threshold');
    const range = el('input', 'practice-threshold-range');
    range.type = 'range';
    range.min = String(P.THRESHOLD_MIN);
    range.max = String(P.THRESHOLD_MAX);
    range.step = '0.5';
    range.value = String(secs);
    I.set(range, 'practice.customSeconds', null, 'aria-label');
    // 秒数：数字はいつも小数 1 桁（8.0・8.5・10.0）・等幅の数字にする（動かすたびに文字の幅が変わって「秒」がずれないように）
    const value = el('span', 'practice-threshold-value');
    const num = el('span', 'practice-threshold-num');
    const unit = el('span', 'practice-threshold-unit');
    I.set(unit, 'practice.secondsUnit');
    value.append(num, unit);
    const show = (v) => {
      num.textContent = v.toFixed(1);
      range.setAttribute('aria-valuetext', I.t('practice.seconds', { n: v }));
      range.style.setProperty('--fill', ((v - P.THRESHOLD_MIN) / (P.THRESHOLD_MAX - P.THRESHOLD_MIN)) * 100 + '%');
    };
    show(secs);
    range.addEventListener('input', () => show(Number(range.value)));
    range.addEventListener('change', () => setThreshold(P.clampThreshold(Number(range.value))));
    const step = (delta, key) => {
      const b = el('button', 'practice-threshold-step');
      b.type = 'button';
      // 文字の「−」「＋」はフォントによって上下にずれるので、線で描いて円の真ん中に置く
      b.innerHTML =
        '<svg viewBox="0 0 10 10" width="10" height="10" aria-hidden="true"><path d="' +
        (delta < 0 ? 'M1.5 5h7' : 'M1.5 5h7M5 1.5v7') +
        '" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" fill="none"/></svg>';
      I.set(b, key, null, 'aria-label');
      const next = P.clampThreshold(secs + delta);
      b.disabled = next === secs;
      b.addEventListener('click', () => setThreshold(next));
      return b;
    };
    // 目盛り（2・5・10・15・20 秒の位置）
    const scale = el('div', 'practice-threshold-scale');
    scale.setAttribute('aria-hidden', 'true');
    [P.THRESHOLD_MIN, 5, 10, 15, P.THRESHOLD_MAX].forEach((t) => {
      const tick = el('span', 'practice-threshold-tick');
      tick.textContent = String(t);
      tick.style.left = ((t - P.THRESHOLD_MIN) / (P.THRESHOLD_MAX - P.THRESHOLD_MIN)) * 100 + '%';
      scale.append(tick);
    });
    const track = el('div', 'practice-threshold-track');
    track.append(range, scale);
    wrap.append(step(-0.5, 'practice.thresholdDown'), track, step(0.5, 'practice.thresholdUp'), value);
    return wrap;
  }

  // 選んでいるグループの要約（押すとグループを選ぶ欄を開く・閉じる）
  function groupSummary() {
    const chosen = chosenGroups(prefs.set);
    const button = el('button', 'practice-groups-toggle');
    button.type = 'button';
    button.setAttribute('aria-expanded', String(groupsOpen));
    const label = el('span');
    if (!chosen) I.set(label, byStage(prefs.set) ? 'practice.stagesAll' : 'practice.groupsAll');
    else {
      const labels = {};
      CS.list(DATA[prefs.set], byStage(prefs.set)).forEach((s) => {
        labels[s.key] = s.label;
      });
      const names = [...chosen].map((k) => labels[k] || k);
      label.textContent = names.length <= 4 ? names.join(', ') : `${names.slice(0, 4).join(', ')} … (${names.length})`;
      button.title = names.join(', '); // 要約が「…」で切れても、マウスを乗せると選んだものが全部見えるように
    }
    button.append(label, el('span', 'practice-groups-caret', groupsOpen ? '▴' : '▾'));
    button.addEventListener('click', () => {
      groupsOpen = !groupsOpen;
      renderSettings();
    });
    return button;
  }

  // グループを選ぶ欄：押したグループだけを出題する（1つも選んでいなければすべて）
  function groupPicker() {
    const set = prefs.set;
    const stage = byStage(set);
    const chosen = chosenGroups(set) || new Set();
    const sections = CS.list(inScope(set), stage);
    const box = el('div', 'practice-groups');
    // グループ順 / 覚える順（PLL・OLL。一覧ページと共通）
    if (CS.hasStages(DATA[set])) {
      const order = segment(
        [
          { value: false, key: 'list.orderGroup', title: 'list.orderGroupTitle.' + set },
          { value: true, key: 'list.orderLearn', title: 'list.orderLearnTitle.' + set },
        ],
        stage,
        (v) => setOrder(set, v)
      );
      order.classList.add('mb-2');
      box.append(order);
    }
    const chips = el('div', 'practice-group-chips');
    sections.forEach((s) => {
      const b = el('button', 'practice-group-chip' + (chosen.has(s.key) ? ' active' : ''));
      b.type = 'button';
      b.textContent = s.label;
      // 補足はグループの補足（段階は中のケースのグループの補足。グループの一部の段階 F1 なども。連番は出さない）
      const group = s.cases.every((c) => c.group === s.cases[0].group) ? s.cases[0].group : null;
      const note = (NOTES[set] || {})[group];
      const n = s.cases.length;
      b.title = note ? `${s.label} (${note}) · ${n}` : `${s.label} · ${n}`;
      b.setAttribute('aria-pressed', String(chosen.has(s.key)));
      b.addEventListener('click', () => {
        const next = new Set(chosen);
        if (next.has(s.key)) next.delete(s.key);
        else next.add(s.key);
        // 並びの順で保存する（段階は番号で）
        const picked = sections.filter((x) => next.has(x.key));
        setGroups(set, stage ? picked.map((x) => x.stage) : picked.map((x) => x.key));
      });
      chips.append(b);
    });
    const clear = el('button', 'btn btn-link btn-sm practice-groups-clear');
    clear.type = 'button';
    I.set(clear, 'practice.groupsClear');
    clear.disabled = !chosen.size;
    clear.addEventListener('click', () => setGroups(set, []));
    const foot = el('div', 'd-flex align-items-center gap-2 mt-1');
    foot.append(clear);
    box.append(chips, foot);
    return box;
  }

  function setGroups(set, list) {
    const groups = Object.assign({}, prefs.groups, { [groupsKey(set)]: list });
    changeSettings({ groups: groups });
  }

  // 選んだグループ（段階）のケースがすべて習得済みのとき、次に練習するグループ。
  // 返り値：null（グループを選んでいない・まだ習得済みでないケースがある）/ { section }（次のグループ）/ { section: null }（すべて習得済み）。
  // 「次」は今の並び（覚える順なら段階、グループ順ならグループ）で、選んでいる中でいちばん後ろのものの次。
  // すべて習得済みのグループは飛ばし、後ろに無ければ前に戻って探す（飛ばしたグループがあれば、それを練習する）
  function nextGroup(set) {
    const chosen = chosenGroups(set);
    if (!chosen || !DATA[set]) return null;
    const cases = inSelection(set);
    if (!cases.length || cases.some((c) => P.statusOf(set, c.name) !== 'learned')) return null;
    const sections = CS.list(inScope(set), byStage(set));
    let last = -1;
    sections.forEach((s, i) => {
      if (chosen.has(s.key)) last = i;
    });
    const order = sections.slice(last + 1).concat(sections.slice(0, last + 1));
    const section = order.find((s) => !chosen.has(s.key) && s.cases.some((c) => P.statusOf(set, c.name) !== 'learned'));
    return { section: section || null };
  }
  // 次のグループに置き換えて練習する（対象は、そのグループにケースのある最初の状態：未習得 → 練習中）
  function goNextGroup(set, section) {
    const stage = byStage(set);
    const groups = Object.assign({}, prefs.groups, { [groupsKey(set)]: [stage ? section.stage : section.key] });
    const filter = FILTER_FLOW.find((f) => section.cases.some((c) => P.statusOf(set, c.name) === f)) || 'new';
    hideToast();
    changeSettings({ groups: groups, filter: filter });
  }
  // 知らせの中の「次のグループ（E）へ」のボタン。次が無い・まだのときは null。
  // 設定の欄には出さない（覚え終えたグループをわざと選んで復習しているときも出続けて邪魔になるため。あとから進むときはグループの欄で選ぶ）
  function nextGroupButton(cls) {
    const set = prefs.set;
    const info = nextGroup(set);
    if (!info || !info.section) return null;
    const b = el('button', 'btn btn-sm ' + cls);
    b.type = 'button';
    const section = info.section;
    I.set(b, byStage(set) ? 'practice.nextStage' : 'practice.nextGroup', { name: section.label });
    b.addEventListener('click', () => goNextGroup(set, section));
    return b;
  }

  // 設定を変えたら保存し、（しきい値以外なら）次の問題を出し直す
  function changeSettings(change, renew) {
    savePrefs(change);
    if (change.set) $('practiceResult').hidden = true; // 種類を変えたら前の結果は消す
    renderSettings();
    if (renew !== false) next();
    renderHistory();
  }

  // ---- 出題 ----
  let current = null; // { set, c, scramble }
  let hintUsed = false; // この問題でヒントを見たか（見たら習得済みにはしない）
  let lastName = null;

  // ?case=J3%2B で開いたときは、最初の1問だけそのケースを出す（記録のページから「このケースを練習」）
  let forcedName = params.get('case');
  // URL の指定（?set=…&filter=…&groups=…&case=… など）は、リンクから来たその 1 回だけ使う。使ったら（上で保存済み）アドレスバーから消す。
  // 残しておくと、ソルブに切り替える・対象が進む・グループを選び直すなどのあとに再読み込みしたとき、URL の指定に戻ってしまうため
  if (location.search && history.replaceState) history.replaceState(history.state, '', location.pathname + location.hash);

  // 出題の重み：出題が「苦手優先」（既定）なら、どの対象でも苦手なケースほど出やすくする（順番ではなく確率に差をつける。
  // 苦手の度合いは記録のページの苦手順と同じ（直近 10 回の平均。解けなかった回は目安の 2 倍。回数の少ないケースは全体の平均に寄せる）。
  // 重み＝（度合い ÷ 目安）を 0.5〜3 に収めて 2 乗（0.25〜9）。まだ解いていないケースは解けなかったのと同じ扱い
  // （度合い＝目安の 2 倍 → 重み 4）にして、苦手なケースと同じくらい出るようにする。記録が無ければすべて同じ
  const weighted = () => prefs.weighted !== false; // 出題が「苦手優先」か（保存していなければそう。false ならランダム）
  // 苦手優先のとき、練習中のケースが選ばれる割合の下限（対象が「すべて」で練習中が少ないと、ほかに埋もれてほとんど出ないため）
  const LEARNING_MIN_SHARE = 0.25;
  // list（出題の候補）の重み
  function weightFor(set, list) {
    if (!weighted()) return () => 1;
    const limit = threshold(set);
    const weak = P.weakScores((S.get('practice') || {}).log, { set: set, n: 10, dnfAs: limit * 2 });
    const base =
      weak.overall > 0
        ? (c) => {
            const score = c.name in weak.scores ? weak.scores[c.name] : limit * 2; // まだ解いていない：解けなかったのと同じ
            const ratio = Math.min(3, Math.max(0.5, score / limit));
            return ratio * ratio;
          }
        : () => 1;
    return P.floorShare(list, base, (c) => P.statusOf(set, c.name) === 'learning', LEARNING_MIN_SHARE);
  }

  // ---- 通しのスクランブルの表示 ----
  function showFullScramble(text) {
    current = { set: 'full', scramble: text };
    window.WcaScramble.render($('scramble'), text); // 1行ずつ（1行おきのストライプ）
    $('scramble').classList.add('full');
    // F/BL は 1 行が長い（12 手）ので、スマホの幅に収まるよう少し小さくする（css/practice.css）
    $('scramble').classList.toggle('wide', window.WcaScramble.styleOf(text) === 'fb');
    renderPreview();
  }

  // スクランブルのあとの状態の画像（設定でオンのときだけ。js/megaminx-net.js）。ソルブでスクランブルを出しているときだけ出す
  function renderPreview() {
    const box = $('scramblePreview');
    const text = isFull() && showsPreview() && current && current.set === 'full' ? current.scramble : '';
    box.hidden = !isFull() || !showsPreview();
    if (!text) {
      box.replaceChildren();
      return;
    }
    try {
      window.MegaminxNet.render(box, window.MegaminxState.applyScramble(text), { scheme: P.netScheme(), label: I.t('practice.previewLabel') });
    } catch (e) {
      box.replaceChildren(); // 読めないスクランブル（古い記録など）は出さない
    }
  }

  // ランダムステート：Worker のソルバーで作る（js/random-state.js。1 つ 1 秒くらい。次の分は裏で先に作っておく）。
  // 作っている間は「作っています…」を出し、タイマーを押せなくする（current = null）。
  // 作れなかったら（WebAssembly が無い・読み込めない・メモリ不足など）WCA に戻して知らせる
  let randomRequest = 0;
  function requestRandom() {
    const id = randomRequest;
    current = null;
    const box = $('scramble');
    box.classList.add('full');
    box.classList.remove('wide');
    const wait = el('div', 'practice-scramble-wait');
    I.set(wait, 'practice.scrambleMaking');
    box.replaceChildren(wait);
    renderPreview();
    const giveUp = () => {
      if (id !== randomRequest) return;
      window.RandomState && window.RandomState.stop();
      saveFull({ scramble: 'wca' });
      renderSettings();
      next();
      toast([{ plain: true, text: () => I.t('practice.scrambleRandomFailed') }]);
    };
    if (!window.RandomState || !window.RandomState.supported()) {
      giveUp();
      return;
    }
    window.RandomState.next().then(
      (text) => {
        if (id !== randomRequest || !isFull() || scrambleStyle() !== 'random') return;
        showFullScramble(text);
      },
      giveUp
    );
  }

  // keepTime: 解き終わったとき（PLL・OLL・通し）。タイムを 0.00 に戻さず、次のインスペクション・計測が始まるまで出したままにする
  function next(keepTime) {
    randomRequest++; // 作っている途中のランダムのスクランブルは、届いても出さない
    if (keepTime) {
      cancelAnimationFrame(frame);
      clearHold();
      setState('idle');
    } else resetTimer();
    if (isFull()) {
      // 通し：毎回 WCA 形式のスクランブルを作る
      $('practiceEmpty').hidden = true;
      ['timer', 'dnfButton', 'skipButton'].forEach((id) => {
        $(id).disabled = false;
      });
      hintUsed = false;
      showHint(false);
      const style = scrambleStyle();
      if (style === 'random') {
        requestRandom();
        return;
      }
      if (window.RandomState) window.RandomState.stop(); // ランダムのソルバーのメモリを空ける
      showFullScramble(window.WcaScramble.megaminx(undefined, style));
      return;
    }
    $('scramble').classList.remove('full', 'wide');
    renderPreview();
    if (window.RandomState) window.RandomState.stop(); // ソルブ以外ではランダムのソルバーを止めてメモリを空ける
    $('scramble').classList.toggle('ll', isLl());
    I.set($('practiceEmpty'), 'practice.empty');
    if (isLl()) {
      nextLl();
      return;
    }
    const forced = forcedName ? DATA[prefs.set].find((x) => x.name === forcedName) : null;
    forcedName = null;
    let list = forced ? [forced] : pool();
    // 解き終わって対象のケースが無くなったときは、対象を次の状態に進める（未習得 → 練習中 → 習得済み）
    if (!list.length && keepTime && !forced && advanceFilter()) list = pool();
    $('practiceEmpty').hidden = list.length > 0;
    const toastBox = $('practiceToast');
    if (toastBox && toastBox.classList.contains('show')) placeToast(toastBox); // 「出せるケースがありません」と重ならないように
    $('timer').disabled = !list.length;
    $('dnfButton').disabled = !list.length;
    $('skipButton').disabled = !list.length;
    $('hintButton').disabled = !list.length;
    hintUsed = false;
    showHint(false);
    if (!list.length) {
      current = null;
      $('scramble').textContent = '';
      return;
    }
    // 直前と同じケースと、PLL では直前の逆手順のケース（A1+ のあとの A1− など。pll-data.js の inverse）は続けて出さない。
    // それで候補が無くなるとき（対象がその 2 ケースだけなど）は、同じケースだけを外す
    const last = lastName ? DATA[prefs.set].find((x) => x.name === lastName) : null;
    const notSame = list.length > 1 ? list.filter((c) => c.name !== lastName) : list;
    const notInverse = last && last.inverse ? notSame.filter((c) => c.name !== last.inverse) : notSame;
    const candidates = notInverse.length ? notInverse : notSame;
    const c = forced ? forced : P.pickWeighted(candidates, weightFor(prefs.set, candidates));
    const scrambles = usableScrambles(prefs.set, SCRAMBLES[prefs.set][c.name], c.alg);
    // 前後にランダムな AUF（0〜4 回）を足して、同じスクランブルでも崩れ方（向き）が変わるようにする
    const base = scrambles[Math.floor(Math.random() * scrambles.length)] || '';
    const scramble = base ? P.wrapAuf(base, Math.floor(Math.random() * 5), Math.floor(Math.random() * 5)) : '';
    current = { set: prefs.set, c: c, scramble: scramble };
    lastName = c.name;
    $('scramble').textContent = scramble;
  }

  // 対象（未習得 → 練習中 → 習得済み）を、ケースのある次の状態に進める。進めたら true。
  // 解いたあと（next(true)）に今の対象のケースが無くなったときだけ呼ぶ（自分で対象を選んだ直後・スキップでは進めない）。
  // 戻る向き（取り消して未習得が戻ったなど）・「すべて」では切り替えない。進めたら称号・バッジと同じ枠で知らせる
  // （同じ回にバッジの知らせが出ていれば、その下に行を足す）。
  // グループを選んでいて、そのケースがすべて習得済みになったときは「選んだグループはすべて習得済みになりました」と、
  // 「次のグループ（E）へ」のボタンを出す（すべてのグループを習得済みなら「すべてのグループを習得しました」）
  const FILTER_FLOW = ['new', 'learning', 'learned'];
  function advanceFilter() {
    const from = prefs.filter;
    const i = FILTER_FLOW.indexOf(from);
    if (i < 0) return false;
    const to = FILTER_FLOW.slice(i + 1).find((f) => inSelection(prefs.set).some((c) => P.statusOf(prefs.set, c.name) === f));
    if (!to) return false;
    savePrefs({ filter: to });
    renderSettings();
    const done = to === 'learned' ? nextGroup(prefs.set) : null;
    if (done) {
      const stage = byStage(prefs.set);
      const key = done.section ? (stage ? 'practice.stagesLearned' : 'practice.groupsLearned') : stage ? 'practice.allStagesLearned' : 'practice.allGroupsLearned';
      toast([{ plain: true, text: () => I.t(key), action: () => nextGroupButton('practice-toast-action') }], { append: true });
      return true;
    }
    const text = () => I.t('practice.filterAdvanced', { from: I.t('status.' + from), to: I.t('status.' + to) });
    toast([{ plain: true, text: text }], { append: true });
    return true;
  }

  // スクランブルの候補から、今の手順（自分の手順があればそれ。DATA は CustomAlgs.merged 済み）をそのまま逆にしたものと、
  // 短すぎるもの（PLL は 10 手以下、OLL は 7 手以下）を除く（解く手順がスクランブルから読めてしまうため。Progress.practiceScrambles）
  const usableScrambles = (set, list, alg) => P.practiceScrambles(set, list, alg);

  // ---- LL の出題 ----
  // PLL のスクランブル（前に AUF）＋ AUF ＋ OLL のスクランブル（後に AUF）をつなぐ。PLL のスクランブルは上面の向きを変えないので、
  // つないだ状態はその OLL のケースになり、並び（OLL のあとの PLL）はランダムになる。
  // つなぎ目のとなり合う同じ面の回転（"U U2"・"R2' R" など）は 1 つにまとめる（P.joinMoves）
  const rand = (list) => list[Math.floor(Math.random() * list.length)];
  const rand5 = () => Math.floor(Math.random() * 5);
  function llScramble(pllScramble, ollScramble) {
    return P.joinMoves(P.wrapAuf(pllScramble, rand5(), rand5()), P.wrapAuf(ollScramble, 0, rand5()));
  }
  // OLL（習得済み / すべて）を選び、自分の OLL の手順を当てたあとの PLL（向きが対称なケースで AUF が複数当てはまるときはそのすべて）が
  // PLL の対象（習得済み / すべて）に入るスクランブルを探す（PLL スキップは出さない）。出せなければ { reason }（知らせの文のキー）
  const LL_TIME_MS = 1500;
  let lastLl = null;
  function pickLl() {
    const pllScrambles = DATA.pll.map((c) => usableScrambles('pll', SCRAMBLES.pll[c.name], c.alg)).filter((list) => list.length);
    const olls = DATA.oll.filter((c) => llMode('oll') === 'all' || P.statusOf('oll', c.name) === 'learned');
    if (!olls.length) return { reason: 'practice.llNoOll' };
    const learnedPll = new Set(DATA.pll.filter((c) => llMode('pll') === 'all' || P.statusOf('pll', c.name) === 'learned').map((c) => c.name));
    if (!learnedPll.size) return { reason: 'practice.llNoPll' };
    const choices = olls.length > 1 ? olls.filter((c) => c.name !== lastLl) : olls;
    const until = performance.now() + LL_TIME_MS;
    while (performance.now() < until) {
      const oll = rand(choices);
      const ollScrambles = usableScrambles('oll', SCRAMBLES.oll[oll.name], oll.alg);
      if (!ollScrambles.length || !pllScrambles.length) continue;
      const scramble = llScramble(rand(rand(pllScrambles)), rand(ollScrambles));
      const after = window.CaseCheck.pllAfter(scramble, oll.alg, DATA.pll);
      if (!after.length || !after.every((x) => x && x !== 'skip' && learnedPll.has(x.name))) continue;
      const plls = after.filter((x, i) => after.indexOf(x) === i);
      return { set: 'll', oll: oll, plls: plls, scramble: scramble };
    }
    return { reason: 'practice.llNotFound' };
  }
  function nextLl() {
    hintUsed = false;
    showHint(false);
    const picked = pickLl();
    const ok = !picked.reason;
    $('practiceEmpty').hidden = ok;
    ['timer', 'dnfButton'].forEach((id) => {
      $(id).disabled = !ok;
    });
    $('skipButton').disabled = !ok && picked.reason !== 'practice.llNotFound'; // 見つからなかったときはスキップでもう一度探せる
    if (!ok) {
      current = null;
      I.set($('practiceEmpty'), picked.reason);
      $('scramble').textContent = '';
      return;
    }
    current = picked;
    lastLl = picked.oll.name;
    $('scramble').textContent = picked.scramble;
  }
  const llNames = (oll, plls) => (plls ? `${oll} → ${plls}` : oll); // PLL の無い記録は OLL だけ

  // ---- タイマー ----
  // idle → running（スペースを押した瞬間・タイマーをタップした瞬間にスタート）→ idle
  // 通しでインスペクションがオンのとき：idle → inspecting（15 秒のカウントダウン）→ running → idle
  let state = 'idle';
  let inspectAt = 0;
  let penalty = ''; // インスペクションの超過によるペナルティ（'' / '+2' / 'DNF'）
  let startAt = 0;
  let frame = null;
  let shownRecAt = null; // 通し：タイマーに出したままにしている記録（ペナルティを変えたら表示も直す）
  let shownEntry = null; // PLL・OLL：タイマーに出したままにしている結果（取り消したら 0.00 に戻す）
  const timerEl = $('timer');

  // 出したままにしているタイム・ケースの記憶を消す（ケース名の行も空にする）
  function clearShown() {
    shownRecAt = null;
    shownEntry = null;
    $('timerCase').textContent = '';
    $('focusVerdict').replaceChildren();
  }
  const format = (sec) => P.formatTime(sec); // 60 秒以上は分表記（1:05.23）

  // 操作の説明（Tips）：PLL・OLL / ソルブ / ソルブのインスペクションありで説明が違うので、それぞれ一度スタートするまでだけ出す
  // （prefs.tipsSeen = { case, full, inspection }）。× で先に消すこともできる
  const tipKey = () => (isFull() ? (fullPrefs().inspection ? 'inspection' : 'full') : 'case');
  const tipSeen = () => !!(prefs.tipsSeen && prefs.tipsSeen[tipKey()]);
  function markTipSeen() {
    if (tipSeen()) return;
    savePrefs({ tipsSeen: Object.assign({}, prefs.tipsSeen, { [tipKey()]: true }) });
  }
  function renderTip() {
    const box = $('timerHint');
    box.hidden = tipSeen();
    if (box.hidden) {
      box.replaceChildren();
      return;
    }
    // 通しでインスペクションがオンのときはその手順。タッチの画面（マウスが無い）ではタップの説明にする
    const touch = TOUCH.matches ? 'Touch' : '';
    const label = el('span', 'practice-tip-label');
    I.set(label, 'practice.tipsLabel');
    const text = el('span');
    I.set(text, (isFull() ? (fullPrefs().inspection ? 'practice.hintInspection' : 'practice.hintFull') : 'practice.hint') + touch);
    const close = el('button', 'practice-tip-close', '×');
    close.type = 'button';
    I.set(close, 'practice.tipClose', null, 'aria-label');
    close.addEventListener('click', () => {
      markTipSeen();
      close.blur(); // スペースキーが消えた × を押さないように
      renderTip();
    });
    box.replaceChildren(label, text, close);
  }

  function setState(next) {
    state = next;
    // 一度スタートしたら、その種類の説明は見たことにする。計測中は隠すだけ（場所は残す）にして、止めたら行ごと消す
    if (next === 'running' || next === 'inspecting') markTipSeen();
    else renderTip();
    // 称号・バッジの知らせは、10 秒たつか次の計測を始めたら閉じる（インスペクションも始めたうちに入る）
    if (next === 'running' || next === 'inspecting') hideToast();
    $('practiceStage').classList.toggle('running', next === 'running');
    $('practiceStage').classList.toggle('inspecting', next === 'inspecting');
    if (next !== 'inspecting') timerEl.classList.remove('warn8', 'warn12', 'over');
    if (next !== 'running') clearWarn(); // 15 秒未満で止めなかった知らせは、止めた・中止したら消す
  }

  function resetTimer() {
    cancelAnimationFrame(frame);
    clearHold();
    setState('idle');
    timerEl.textContent = format(0);
    clearShown();
  }

  // 止めた直後に続けて押して、次の計測を始めてしまわないように、止めてから COOLDOWN_MS の間はスタートしない
  // （その間はタイマーの数字を赤にする。ストップ・ボタンには関係しない）
  const COOLDOWN_MS = 2000;
  let cooldownUntil = 0;
  let cooldownTimer = null;
  const coolingDown = () => performance.now() < cooldownUntil;
  function startCooldown() {
    cooldownUntil = performance.now() + COOLDOWN_MS;
    timerEl.classList.add('cooldown');
    clearTimeout(cooldownTimer);
    cooldownTimer = setTimeout(() => timerEl.classList.remove('cooldown'), COOLDOWN_MS);
  }

  // スペース・タップ：止まっていればスタート、計測中ならストップ
  function press() {
    if (!current) return;
    if (state === 'running') stop();
    else if (coolingDown()) return;
    else if (state === 'idle' && isFull() && fullPrefs().inspection) inspect();
    else start();
  }

  // ---- 通し：長押しして離すとスタート ----
  // スペース（タイマーの長押し）を 0.3 秒押すと準備完了（緑。押しはじめは赤）、離すとスタート。短く押しただけでは始まらない。
  // インスペクションありのときは、最初の1回はインスペクションを始めるだけ（その押した指を離してもスタートしない）
  const HOLD_MS = 300;
  let holding = false;
  let ready = false;
  let holdTimer = null;
  let ignoreRelease = false;

  let holdPointer = null; // 長押しを始めた指（pointerId）。ほかの指を離してもスタートしないように
  function clearHold() {
    clearTimeout(holdTimer);
    holding = false;
    ready = false;
    holdPointer = null;
    timerEl.classList.remove('holding', 'ready');
  }
  // 押したまま別のタブ・ウィンドウに移ると離したこと（keyup・pointerup）が届かないので、長押しの状態を消す
  // （残ると緑の「準備完了」のままになり、戻って 1 回押しただけで長押しなしにスタートする）
  function abandonHold() {
    ignoreRelease = false;
    if (holding) clearHold();
  }
  window.addEventListener('blur', abandonHold);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') abandonHold();
  });

  function fullDown() {
    if (!current) return;
    if (state === 'running') {
      stop();
      return;
    }
    if (state === 'idle' && coolingDown()) return;
    if (state === 'idle' && fullPrefs().inspection) {
      inspect();
      ignoreRelease = true;
      return;
    }
    if (holding) return;
    holding = true;
    timerEl.classList.add('holding');
    holdTimer = setTimeout(() => {
      ready = true;
      timerEl.classList.remove('holding');
      timerEl.classList.add('ready');
    }, HOLD_MS);
  }

  function fullUp() {
    if (ignoreRelease) {
      ignoreRelease = false;
      return;
    }
    if (!holding) return;
    const go = ready;
    clearHold();
    if (go) start();
  }

  // インスペクション：15 秒のカウントダウン（WCA：8 秒・12 秒で知らせる。15 秒を超えて 17 秒までに始めたら +2、超えたら DNF）
  function inspect() {
    setState('inspecting');
    clearShown();
    inspectAt = performance.now();
    const tick = () => {
      const t = (performance.now() - inspectAt) / 1000;
      timerEl.classList.toggle('warn8', t >= 8 && t < 12);
      timerEl.classList.toggle('warn12', t >= 12 && t < 15);
      timerEl.classList.toggle('over', t >= 15);
      timerEl.textContent = t < 15 ? String(Math.ceil(15 - t)) : t < 17 ? '+2' : 'DNF';
      frame = requestAnimationFrame(tick);
    };
    tick();
  }

  function start() {
    if (state === 'inspecting') {
      cancelAnimationFrame(frame);
      const t = (performance.now() - inspectAt) / 1000;
      penalty = t < 15 ? '' : t < 17 ? '+2' : 'DNF';
    } else {
      penalty = '';
    }
    setState('running');
    clearShown();
    startAt = performance.now();
    const tick = () => {
      timerEl.textContent = format((performance.now() - startAt) / 1000);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  // 止めたタップ（クリック）で、そのままボタンまで押してしまわないように少しの間ボタンを無視する
  let ignoreClicksUntil = 0;
  // そのボタンの上で押し始めたクリックか。タッチでは、止めたタップのクリックが、指を離したところに止めたあとで出たボタン
  // （全画面の判定の行など）に届くことがある。押していた時間が長いと上の 0.4 秒も過ぎるので、押し始めた場所で見分ける。
  // キーボード（e.detail が 0）は押し始めが無いので通す
  let downTarget = null;
  document.addEventListener('pointerdown', (e) => {
    downTarget = e.target;
  }, true);
  const pressedOn = (e, button) => e.detail === 0 || (!!downTarget && button.contains(downTarget));

  // スタートした直後に続けて押して止めてしまわないように、スタートから MIN_RUN_MS の間は止めない
  // （キー・タップとも。Esc の中止・「解けなかった」「スキップ」はこれまでどおり）
  const MIN_RUN_MS = 500;
  function stop() {
    if (performance.now() - startAt < MIN_RUN_MS) return;
    // ソルブは MIN_FULL_SEC 秒未満では止めない（押し間違いとみなす。止めると途中の解きが無駄になるため）。知らせだけ出し、計測は続ける
    if (isFull() && performance.now() - startAt < MIN_FULL_SEC * 1000) return warnNotStopped();
    ignoreClicksUntil = performance.now() + 400;
    startCooldown();
    cancelAnimationFrame(frame);
    const sec = Math.round((performance.now() - startAt) / 10) / 100; // 0.01 秒単位
    timerEl.textContent = format(sec);
    setState('idle');
    if (isFull()) recordFull(sec, penalty);
    else if (isLl()) recordLl(sec);
    else record(sec);
  }
  // 結果の欄の短い知らせ（言語を切り替えたら訳し直す）
  function note(key, params) {
    const d = el('div', 'text-muted small');
    I.set(d, key, params);
    return d;
  }
  // ソルブで MIN_FULL_SEC 秒未満で止めようとしたとき：止めずに計測を続け、タイマーのすぐ下に
  // 「15 秒未満のため、計測を続けています」を数秒出す。重ねて出すのでタイマーやボタンは動かない。全画面の計測中も見える（css/practice.css の .practice-timer-warn）。
  // やめたいときは「中止」（Esc）。js/titles.js のバッジの判定でも、前に記録された同じ秒数未満の記録は数えない（MIN_FULL_SEC）
  const MIN_FULL_SEC = 15;
  const WARN_MS = 3000;
  let warnTimer = 0;
  function warnNotStopped() {
    const box = $('timerWarn');
    I.set(box, 'practice.notStopped', { sec: MIN_FULL_SEC });
    box.hidden = false;
    clearTimeout(warnTimer);
    warnTimer = setTimeout(clearWarn, WARN_MS);
  }
  function clearWarn() {
    clearTimeout(warnTimer);
    $('timerWarn').hidden = true;
  }

  // ---- 記録と判定 ----

  // ---- 称号とバッジ（titles.js）：段位が上がったとき・バッジを取ったときに知らせる（10 秒か、次の計測を始めるまで） ----
  const T = window.Titles;
  const rankIndex = () => (T ? T.rankOf(S.get('progress')).index : 0);
  // 知らせはタイマーのカードの、ボタン（スキップ・ヒント）のすぐ下に重ねて出す（どの画面の幅でも、全画面でも）。
  // 止めた直後に見ているところで、重ねるのでほか（結果・最近の記録）を押し下げない。長いときは下（結果の上の方）に重なって伸びる。
  // 「出せるケースがありません」が出ているときは、その文の下に出す（重ならないように。next で置き直す）
  let focusOn = false; // 全画面か（setFocus）
  function placeToast(box) {
    let anchor = $('practiceToastAnchor');
    if (!anchor) {
      anchor = el('div', 'practice-toast-anchor');
      anchor.id = 'practiceToastAnchor';
    }
    const after = $('practiceEmpty').hidden ? document.querySelector('.practice-buttons') : $('practiceEmpty');
    if (after.nextElementSibling !== anchor) after.after(anchor);
    if (box.parentNode !== anchor) anchor.append(box);
  }
  function hideToast() {
    const box = $('practiceToast');
    if (!box) return;
    clearTimeout(box.hideTimer);
    box.classList.remove('show', 'pop');
    // × を押したあと、スペースキーが隠れた × を押してしまわないようにフォーカスを外す
    if (box.contains(document.activeElement)) document.activeElement.blur();
  }
  // lines：文を作る関数、{ plain: true, text }（メダルを付けない文。対象を進めた知らせ）、
  // または { head, name }（見出しと名前）の配列（言語を切り替えたら、出ている間も訳し直す。I.live）
  // options.append：出ている知らせがあれば、その下に行を足す（同じ回の称号・バッジの知らせを消さないように）
  function toast(lines, options) {
    if (!lines.length) return;
    let box = $('practiceToast');
    if (!box) {
      box = el('div', 'practice-toast');
      box.id = 'practiceToast';
      box.setAttribute('role', 'status');
    }
    const shown = box.classList.contains('show') && !box.hidden && Array.isArray(box.lines);
    if (options && options.append && shown) lines = box.lines.concat(lines);
    box.lines = lines;
    // タイマーのカードの、ボタンのすぐ下に重ねる
    placeToast(box);
    box.hidden = false;
    // 10 秒で閉じる（その前に次の計測を始めたら閉じる。setState）。× で先に閉じることもできる
    const close = el('button', 'practice-toast-close', '×');
    close.type = 'button';
    I.set(close, 'practice.toastClose', null, 'aria-label');
    close.addEventListener('click', hideToast);
    const body = el('div', 'practice-toast-lines');
    body.append(
      ...lines.map((make) => {
        const line = el('div', 'practice-toast-line');
        if (typeof make === 'function' || make.plain) {
          if (!make.action) {
            I.live(line, make.plain ? make.text : make);
            return line;
          }
          // ボタン付きの行（「次のグループ（E）へ」）。ボタンは文の下に置く
          const text = el('div');
          I.live(text, make.text);
          line.append(text);
          const button = make.action();
          if (button) line.append(button);
          return line;
        }
        // 名前は「、」でつなぐ。スマホは「、」を出さず、名前を 1 つずつ次の行に並べる（css/practice.css）
        const live = (cls, fn) => {
          const span = el('span', cls);
          I.live(span, fn);
          return span;
        };
        if (make.secret) line.classList.add('secret');
        const names = el('span', 'practice-toast-names');
        make.names.forEach((fn, i) => {
          if (i) names.append(live('practice-toast-sep', () => I.t('practice.toastNameSep')));
          names.append(live('practice-toast-name', fn));
        });
        line.append(live('practice-toast-head', make.head), live('practice-toast-sep', () => I.t('practice.toastSep')), names);
        // 隠しバッジは、取ったときに条件も明かす（1 つずつ 1 行）
        (make.notes || []).forEach((fn) => line.append(live('practice-toast-note', fn)));
        return line;
      })
    );
    // 隠しバッジを取ったときは派手に（虹色の枠・きらきら・大きめに弾む。css/practice.css の .secret）
    const secret = lines.some((l) => l && l.secret);
    box.classList.toggle('secret', secret);
    const sparkles = [];
    if (secret) {
      for (let i = 0; i < 6; i++) {
        const s = el('span', 'practice-toast-sparkle', '✦');
        s.setAttribute('aria-hidden', 'true');
        sparkles.push(s);
      }
    }
    // メダルは称号・バッジの知らせのときだけ（対象を進めた知らせだけなら付けない）
    const medal = T && lines.some((l) => !(l && l.plain));
    box.replaceChildren(close, ...(medal ? [T.medal()] : []), body, ...sparkles);
    // 出るときに少し大きくなって戻る（動きを減らす設定では動かさない。css/practice.css）
    box.classList.remove('pop');
    void box.offsetWidth;
    box.classList.add('show', 'pop');
    clearTimeout(box.hideTimer);
    box.hideTimer = setTimeout(hideToast, 10000);
  }
  // 「称号が上がりました」「バッジを手に入れました」と名前に分ける（スマホは名前を次の行に。css/practice.css）
  // 名前は複数でもよい（同時に取ったバッジは「バッジを手に入れました」を 1 回にまとめる）
  const namedLine = (key, nameKeys) => ({ head: () => I.t(key), names: [].concat(nameKeys).map((k) => () => I.t(k)) });
  // 取ったバッジの知らせ。隠しバッジは「隠しバッジを見つけました！」の行を分け、条件（説明）も出す
  const earnedLines = (ids) => {
    const isSecret = (id) => T.BADGES.some((b) => b.id === id && b.secret);
    const normal = ids.filter((id) => !isSecret(id));
    const secret = ids.filter(isSecret);
    const lines = [];
    if (normal.length) lines.push({ head: () => I.t('titles.badgeEarned'), names: normal.map((id) => () => T.badgeName(I, id)) });
    if (secret.length) {
      lines.push({
        secret: true,
        head: () => I.t('titles.secretEarned'),
        names: secret.map((id) => () => T.badgeName(I, id)),
        notes: secret.map((id) => () => T.badgeDesc(I, id)),
      });
    }
    return lines;
  };
  function celebrate(beforeRank) {
    if (!T || !T.signedIn()) return; // 称号とバッジはログイン中だけ
    const lines = [];
    const after = T.rankOf(S.get('progress'));
    if (beforeRank !== undefined && after.index > beforeRank) lines.push(namedLine('titles.rankUp', 'titles.rank.' + after.id));
    const earned = T.update();
    if (earned.length) lines.push(...earnedLines(earned));
    toast(lines);
  }
  // 記録を取り消した・削除した・ペナルティを変えたあと：記録だけで決まるバッジ（タイムなど）を判定し直し、
  // 条件を満たさなくなったものを外して知らせる。満たすようになったもの（DNF を OK に戻したなど）は付ける
  function recheckBadges() {
    if (!T) return;
    const lost = T.recheck();
    const lines = lost.length ? [() => T.revokedText(I, lost)] : [];
    const earned = T.update();
    if (earned.length) lines.push(...earnedLines(earned));
    if (lines.length) toast(lines);
  }

  function record(sec) {
    const { set, c, scramble } = current; // scramble は結果に出す（次の問題に変わる前に取っておく）
    const hinted = hintUsed;
    const rankBefore = rankIndex();
    // ヒントを見たときは、目安以内でも習得済みにはしない（練習中）。タイムも最近の記録に入れない
    const status = hinted ? 'learning' : P.judge(sec, threshold(set));
    const beforeStatus = P.statusOf(set, c.name);
    // 最近のタイムは保存したものから読み直す（ログイン中は別の端末の記録と合わせて手元が書き換わることがあり、
    // ページを開いたときの prefs.times のままだと、合わせた分を古い値で上書きするため）
    const saved = S.get('practice');
    const savedTimes = (saved && typeof saved === 'object' && saved.times) || prefs.times || {};
    const times = savedTimes[set] || {};
    const beforeTimes = times[c.name];
    P.setStatus(set, c.name, status);
    if (sec !== null && !hinted) {
      const allTimes = Object.assign({}, savedTimes);
      allTimes[set] = Object.assign({}, allTimes[set], { [c.name]: P.addTime(beforeTimes, sec, MAX_TIMES) });
      savePrefs({ times: allTimes });
    }
    // 日時付きの記録（記録のページ stats.html で使う）。ヒントを見たものも残す（hint: true）
    const logEntry = { at: Date.now(), set: set, name: c.name, sec: sec, status: status, hint: hinted };
    savePrefs({ log: P.addLog((S.get('practice') || {}).log, logEntry) });
    // 累計の回数・続けて練習した日数・「すべて」で出会ったケース（取り消しても減らさない）
    if (T) T.record('case', logEntry.at, prefs.filter === 'all' ? { set, name: c.name } : null);
    celebrate(rankBefore); // 取り消したら、記録だけで決まるバッジは判定し直す（recheckBadges）
    // judged：タイム（とヒント）で決まった判定。choice：今選んでいる判定（結果の欄の切り替え。'learned' | 'learning' | 'dnf'）
    const entry = { set, c, sec, status, judged: status, choice: sec === null ? 'dnf' : status, recordedSec: sec, threshold: threshold(set), hinted, scramble };
    // 最近のタイムを記録する前に戻した times
    const timesBefore = () => {
      const allTimes = Object.assign({}, S.get('practice') && S.get('practice').times);
      allTimes[set] = Object.assign({}, allTimes[set]);
      if (beforeTimes) allTimes[set][c.name] = beforeTimes;
      else delete allTimes[set][c.name];
      return allTimes;
    };
    const isThis = (e) => e.at === logEntry.at && e.name === logEntry.name;
    const undo = () => {
      P.setStatus(set, c.name, beforeStatus);
      const log = ((S.get('practice') || {}).log || []).filter((e) => !isThis(e));
      savePrefs({ times: timesBefore(), log: log });
      recheckBadges();
      if (state === 'idle' && shownEntry === entry) resetTimer(); // タイマーに出したままのタイムも 0.00 に戻す
      renderHistory();
      renderSettings();
      const result = $('practiceResult');
      result.replaceChildren(note('practice.undone'));
      // 全画面のときはタイマーの下の行にも出す（結果の欄は隠れるため）
      $('focusVerdict').replaceChildren(note('practice.undone'));
    };
    // 結果の欄の判定の切り替え（習得済み・練習中・解けなかった）：この回の判定を選び直す。
    //   練習中：揃えたけれどまだ自信が無いなど（タイムはそのまま）
    //   解けなかった：止めたら揃っていなかったなど（計測中に「解けなかった」を押したのと同じ形に、タイムを消して練習中に）
    //   習得済み：タイムの判定どおりに戻す（目安以内でヒントを見ていない回だけ選べる）
    // ケースの習得状況・この回の記録・最近のタイムを書き換え、記録だけで決まるバッジを判定し直す。そのあとも「記録を取り消す」はできる
    const setChoice = (choice) => {
      if (choice === entry.choice) return;
      const next = P.choiceResult(choice, entry.recordedSec);
      P.setStatus(set, c.name, next.status);
      const change = { log: P.reviseLog((S.get('practice') || {}).log, logEntry.at, logEntry.name, next) };
      if (!hinted) {
        // 最近のタイム：解けなかったなら記録する前に戻し、タイムがあれば記録したときと同じに入れ直す
        const allTimes = timesBefore();
        if (next.sec !== null) allTimes[set][c.name] = P.addTime(beforeTimes, next.sec, MAX_TIMES);
        change.times = allTimes;
      }
      savePrefs(change);
      Object.assign(entry, { sec: next.sec, status: next.status, choice: choice });
      recheckBadges();
      renderHistory();
      renderSettings();
      if (state === 'idle' && shownEntry === entry) showCaseTime(entry); // タイマーに出したままのタイムも DNF ⇔ タイムに
      showResult(entry, undo, setChoice);
    };
    showResult(entry, undo, setChoice);
    renderHistory();
    renderSettings(); // 対象の件数を更新
    next(true);
    showCaseTime(entry);
  }

  // PLL・OLL：解き終わったタイム（解けなかったは DNF）と、その上にケース（例「PLL A1+」）を、次の計測が始まるまで出しておく
  function showCaseTime(entry) {
    timerEl.textContent = entry.sec === null ? 'DNF' : format(entry.sec);
    $('timerCase').textContent = `${entry.set.toUpperCase()} ${entry.c.name}`;
    shownEntry = entry;
  }

  // その回の判定の切り替え（習得済み・練習中・解けなかった。選べるものは Progress.resultChoices）。選べないときは null。
  // 右に小さく理由（「8秒以内」「8秒を超えた」「ヒントを見た」、選び直したら「自分で変更」）を添える。
  // guard：ボタンの上で押し始めたときだけ効かせる（全画面の判定の行。止めたタップがそのまま届かないように）
  function verdictSwitch(entry, setChoice, guard) {
    const choices = setChoice ? P.resultChoices(entry.judged, entry.hinted, entry.recordedSec) : [];
    if (!choices.length) return null;
    const box = el('span', 'practice-verdict-switch');
    const group = el('span', 'practice-segment practice-verdict-choices');
    group.setAttribute('role', 'group');
    I.set(group, 'practice.choiceLabel', null, 'aria-label');
    choices.forEach((choice) => {
      const b = el('button', choice === entry.choice ? `active ${choice}` : choice);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(choice === entry.choice));
      I.set(b, 'practice.choice.' + choice, choice === 'learned' ? { t: entry.threshold } : null);
      b.addEventListener('click', (e) => {
        if (!guard || pressedOn(e, b)) setChoice(choice);
      });
      group.append(b);
    });
    const reason = el('span', 'practice-verdict-reason');
    if (entry.choice !== entry.judged) I.set(reason, 'practice.reason.manual');
    else if (entry.hinted) I.set(reason, 'practice.reason.hint');
    else I.set(reason, entry.judged === 'learned' ? 'practice.reason.within' : 'practice.reason.over', { t: entry.threshold });
    box.append(group, reason);
    return box;
  }

  // setChoice(choice)：結果の欄の判定の切り替え（verdictSwitch）を押したとき
  function showResult(entry, undo, setChoice) {
    const { set, c, sec, status, scramble } = entry;
    const result = $('practiceResult');
    result.hidden = false;
    result.replaceChildren();

    const display = P.displaySettings(set);
    const canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true'); // 隣にケース名があるので、画像は読み上げない
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.height = Math.round(96 * ratio);
    canvas.style.width = canvas.style.height = '96px';
    const colors = P.caseColors(c, display.scheme);
    D.draw(canvas, colors.ucolor, colors.scolor, { border: display.border });

    const body = el('div', 'practice-result-body');
    const head = el('div', 'd-flex flex-wrap align-items-baseline gap-2');
    head.append(el('span', 'practice-result-time', sec === null ? 'DNF' : `${format(sec)}`));
    // 判定：切り替え（習得済み・練習中・解けなかった）。計測中に「解けなかった」で記録した回は文字だけ
    const verdict = verdictSwitch(entry, setChoice, false) || el('span', 'practice-verdict ' + status);
    if (!verdict.classList.contains('practice-verdict-switch')) I.set(verdict, 'practice.verdict.dnf');
    const undoButton = el('button', 'btn btn-link practice-undo');
    undoButton.type = 'button';
    I.set(undoButton, 'practice.undo');
    undoButton.addEventListener('click', undo);
    head.append(verdict);
    const actions = el('span', 'practice-result-actions');
    actions.append(undoButton);
    head.append(actions);

    const name = el('div', 'practice-case-name mt-1', `${set.toUpperCase()} ${c.name}`);
    const alg = el('div', 'practice-case-alg', c.alg);
    const times = (prefs.times && prefs.times[set] && prefs.times[set][c.name]) || [];
    const stats = el('div', 'practice-case-stats mt-1');
    if (times.length) {
      const best = Math.min(...times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      I.set(stats, 'practice.caseStats', { best: format(best), avg: format(avg), n: times.length });
    }
    body.append(head, name, alg);
    // 解いたスクランブル（次の問題がすぐ出るので、前の問題のスクランブルはここで見られるようにする）
    if (scramble) {
      const line = el('div', 'practice-case-scramble mt-1');
      const label = el('span', 'practice-case-scramble-label');
      I.set(label, 'practice.resultScramble');
      line.append(label, el('span', 'practice-case-alg', scramble));
      body.append(line);
    }
    body.append(stats);
    result.append(canvas, body);

    // 全画面のときにタイマーの下に出す判定の 1 行（判定の切り替え・取り消す。結果の欄と同じ動き）
    const line = $('focusVerdict');
    // タイマーのすぐ下にあるので、止めたタップがそのまま届かないよう、ボタンの上で押し始めたときだけ効かせる（pressedOn）
    const lineVerdict = verdictSwitch(entry, setChoice, true) || verdict.cloneNode(true);
    const lineActions = el('span', 'practice-result-actions');
    const u = el('button', 'btn btn-link practice-undo');
    u.type = 'button';
    I.set(u, 'practice.undo');
    u.addEventListener('click', (e) => {
      if (pressedOn(e, u)) undo();
    });
    lineActions.append(u);
    line.replaceChildren(lineVerdict, lineActions);
  }

  // ---- 通しの記録 ----
  const fullLog = () => (Array.isArray(fullPrefs().log) ? fullPrefs().log : []);
  const showTime = (rec) => {
    const t = P.effectiveTime(rec);
    return t === null ? 'DNF' : format(t) + (rec.penalty === '+2' ? '+' : '');
  };
  const showAvg = (a) => (a === undefined ? '–' : a === null ? 'DNF' : format(a));

  function recordFull(sec, pen) {
    // スクランブルは短い形（wca-scramble.js の encode。WCA は 13 文字、Roudai 式は 12 文字）で記録する。形式が違うときだけ全文
    const code = window.WcaScramble.encode(current.scramble);
    const rec = code
      ? { at: Date.now(), sec: sec, penalty: pen || '', s: code }
      : { at: Date.now(), sec: sec, penalty: pen || '', scramble: current.scramble };
    saveFull({ log: P.addLog(fullLog(), rec, P.FULL_LOG_MAX) }); // 最新 5000 件（利用規約と同じ）
    if (T) T.record('full', rec.at);
    celebrate();
    showFullResult(rec);
    renderHistory();
    next(true);
    showFullTime(rec);
  }

  // 解き終わったタイム（+2 は「+」付き、DNF）を、次のインスペクション・計測が始まるまでタイマーに出しておく
  function showFullTime(rec) {
    timerEl.textContent = showTime(rec);
    shownRecAt = rec.at;
  }

  function updateFull(rec, change) {
    const log = fullLog().map((r) => (r.at === rec.at ? Object.assign({}, r, change) : r));
    saveFull({ log: log });
    return log.find((r) => r.at === rec.at);
  }

  function showFullResult(rec) {
    const result = $('practiceResult');
    result.hidden = false;
    result.replaceChildren();
    const body = el('div', 'practice-result-body w-100');
    const head = el('div', 'd-flex flex-wrap align-items-center gap-2');
    head.append(el('span', 'practice-result-time', showTime(rec)));
    // ペナルティの切り替え（OK / +2 / DNF）。あとから変えられる
    const seg = el('div', 'practice-segment');
    seg.setAttribute('role', 'group'); // ほかの切り替え（segment）と同じく、まとまりと選んでいるものを読み上げで伝える
    I.set(seg, 'practice.penalty', null, 'aria-label');
    [
      ['', 'practice.penaltyOk'],
      ['+2', null],
      ['DNF', null],
    ].forEach(([value, key]) => {
      const b = el('button');
      b.type = 'button';
      if (key) I.set(b, key);
      else b.textContent = value;
      b.classList.toggle('active', rec.penalty === value);
      b.setAttribute('aria-pressed', String(rec.penalty === value));
      b.addEventListener('click', () => {
        const updated = updateFull(rec, { penalty: value });
        recheckBadges();
        if (updated) showFullResult(updated);
        if (updated && state === 'idle' && shownRecAt === rec.at) showFullTime(updated);
        renderHistory();
      });
      seg.append(b);
    });
    const del = el('button', 'btn btn-link practice-undo');
    del.type = 'button';
    I.set(del, 'practice.delete');
    del.addEventListener('click', () => {
      saveFull({ log: fullLog().filter((r) => r.at !== rec.at) });
      recheckBadges();
      if (state === 'idle' && shownRecAt === rec.at) resetTimer();
      result.replaceChildren(note('practice.deleted'));
      renderHistory();
    });
    head.append(seg, del);
    const scramble = el('div', 'practice-case-alg practice-full-scramble mt-1');
    window.WcaScramble.render(scramble, window.WcaScramble.textOf(rec));
    body.append(head, scramble);
    result.append(body);
  }

  // ---- LL の記録 ----
  function recordLl(sec) {
    const { oll, plls, scramble } = current;
    const rec = { at: Date.now(), sec: sec, o: oll.name };
    if (plls.length) rec.p = plls.map((c) => c.name).join('/');
    saveLl({ log: P.addLog(llLog(), rec, P.LL_LOG_MAX) }); // 最新 5000 件（利用規約と同じ）
    // 練習の回数・日数に数える。対象が「すべて」の OLL・PLL は、出会ったケース（一期一会）にも足す
    const meet = [];
    if (llMode('oll') === 'all') meet.push({ set: 'oll', name: oll.name });
    if (llMode('pll') === 'all') plls.forEach((c) => meet.push({ set: 'pll', name: c.name }));
    if (T) T.record('ll', rec.at, meet.length ? meet : null);
    celebrate();
    showLlResult(rec, { oll, plls, scramble });
    renderHistory();
    next(true);
    showLlTime(rec);
  }

  // 解き終わったタイム（DNF）と、その上にケース（例「LL 3A → J1+」）を、次の計測が始まるまで出しておく
  function showLlTime(rec) {
    timerEl.textContent = showTime(rec);
    $('timerCase').textContent = `LL ${llNames(rec.o, rec.p)}`;
    shownRecAt = rec.at;
  }

  // ケースの画像（PLL・OLL の結果と同じ描き方）
  function caseCanvas(set, c, size) {
    const display = P.displaySettings(set);
    const canvas = el('canvas');
    canvas.setAttribute('aria-hidden', 'true'); // 隣にケース名があるので、画像は読み上げない
    const ratio = window.devicePixelRatio || 1;
    canvas.width = canvas.height = Math.round(size * ratio);
    canvas.style.width = canvas.style.height = size + 'px';
    const colors = P.caseColors(c, display.scheme);
    D.draw(canvas, colors.ucolor, colors.scolor, { border: display.border });
    return canvas;
  }

  // 結果：タイム・削除、OLL → PLL（画像・名前・手順）、スクランブル
  function showLlResult(rec, shown) {
    const { oll, plls, scramble } = shown;
    const result = $('practiceResult');
    result.hidden = false;
    result.replaceChildren();
    const body = el('div', 'practice-result-body w-100');
    const head = el('div', 'd-flex flex-wrap align-items-baseline gap-2');
    head.append(el('span', 'practice-result-time', showTime(rec)));
    const del = el('button', 'btn btn-link practice-undo');
    del.type = 'button';
    I.set(del, 'practice.delete');
    del.addEventListener('click', () => {
      saveLl({ log: llLog().filter((r) => r.at !== rec.at) });
      recheckBadges();
      if (state === 'idle' && shownRecAt === rec.at) resetTimer();
      result.replaceChildren(note('practice.deleted'));
      renderHistory();
    });
    head.append(del);
    // OLL → PLL を横に並べる（入らなければ折り返す）
    const caseBlock = (set, c) => {
      const b = el('div', 'practice-ll-case');
      const text = el('div', 'practice-ll-case-text');
      text.append(el('div', 'practice-case-name', `${set.toUpperCase()} ${c.name}`), el('div', 'practice-case-alg', c.alg));
      b.append(caseCanvas(set, c, 72), text);
      return b;
    };
    const cases = el('div', 'practice-ll-cases mt-2');
    cases.append(caseBlock('oll', oll));
    plls.forEach((c, i) => {
      cases.append(el('span', 'practice-ll-arrow', i ? '/' : '→'));
      cases.append(caseBlock('pll', c));
    });
    body.append(head, cases);
    if (scramble) {
      const line = el('div', 'practice-case-scramble mt-1');
      const label = el('span', 'practice-case-scramble-label');
      I.set(label, 'practice.resultScramble');
      line.append(label, el('span', 'practice-case-alg', scramble));
      body.append(line);
    }
    result.append(body);
  }

  // 通し・LL の ao5・ao12・ao100・平均（DNF を除く）・ベスト（最近の記録の上）
  function renderFullStats() {
    const box = $('practiceFullStats');
    if (!isFull() && !isLl()) {
      box.hidden = true;
      return;
    }
    const log = isLl() ? llLog() : fullLog();
    box.hidden = false;
    // 値は 1 回だけ計算して、チップ（広い画面）と表（スマホ）の両方で使う
    const SIZES = [5, 12, 100];
    const now = SIZES.map((n) => showAvg(P.average(log, n)));
    const best = SIZES.map((n) => showAvg(P.bestAverage(log, n)));
    const mean = P.meanTime(log) == null ? '–' : format(P.meanTime(log));
    const single = P.bestSingle(log) == null ? '–' : format(P.bestSingle(log));

    // 広い画面：「今」（ao5・ao12・ao100・平均）と「ベスト」（ao5・ao12・ao100・単発）の 2 行。
    // ao の列は上下でそろえる（css/practice.css の grid・subgrid）。まだ出ていない「–」は欄の真ん中に置く（empty）
    const item = (key, value) => {
      const d = el('div', 'practice-stat');
      const label = el('span', 'practice-stat-label');
      I.set(label, key);
      d.append(label, el('span', 'practice-stat-value' + (value === '–' ? ' empty' : ''), value));
      return d;
    };
    const statRow = (headKey, items) => {
      const r = el('div', 'practice-stat-row');
      const head = el('span', 'practice-stat-row-head');
      I.set(head, headKey);
      r.append(head, ...items);
      return r;
    };
    const chips = el('div', 'practice-stat-chips');
    chips.append(
      statRow('practice.statNow', [
        item('practice.ao5', now[0]),
        item('practice.ao12', now[1]),
        item('practice.ao100', now[2]),
        item('practice.mean', mean),
      ]),
      statRow('practice.statBest', [
        item('practice.ao5', best[0]),
        item('practice.ao12', best[1]),
        item('practice.ao100', best[2]),
        item('practice.single', single),
      ])
    );

    // スマホ：チップだと幅がばらばらに折り返すので、1 枚の表（列 ao5・ao12・ao100、行 今・ベスト）と、その下に平均・単発ベスト
    const th = (key, scope) => {
      const c = el('th');
      c.scope = scope;
      if (key) I.set(c, key);
      return c;
    };
    const headRow = el('tr');
    headRow.append(th(null, 'col'), th('practice.ao5', 'col'), th('practice.ao12', 'col'), th('practice.ao100', 'col'));
    const row = (key, values) => {
      const tr = el('tr');
      tr.append(th(key, 'row'), ...values.map((v) => el('td', '', v)));
      return tr;
    };
    const thead = el('thead');
    thead.append(headRow);
    const tbody = el('tbody');
    tbody.append(row('practice.statNow', now), row('practice.statBest', best));
    const table = el('table', 'practice-full-table');
    table.append(thead, tbody);
    const pair = (key, value) => {
      const s = el('span', 'practice-full-pair');
      const label = el('span', 'practice-stat-label');
      I.set(label, key);
      s.append(label, el('span', 'practice-stat-value', value));
      return s;
    };
    const summary = el('div', 'practice-full-summary');
    summary.append(pair('practice.mean', mean), el('span', 'practice-full-dot', '·'), pair('practice.bestSingleShort', single));
    const card = el('div', 'practice-full-card');
    card.append(table, summary);

    box.replaceChildren(chips, card);
  }

  function renderHistory() {
    renderFullStats();
    if (isLl() || isFull()) showHistoryDetail(null); // ケースを出すのは PLL・OLL だけ
    $('practiceHistory').classList.toggle('full', isFull()); // ソルブはタイムだけなので、丸を同じ幅でそろえる（css/practice.css）
    // 最近の記録：保存してある、今の種類の最新 HISTORY 件（ページを開き直しても出る。記録のページで消せばここからも消える）
    if (isLl()) {
      // LL：ケース（OLL → PLL）とタイム。DNF は練習中の色
      $('practiceHistory').replaceChildren(
        ...llLog()
          .slice(0, HISTORY)
          .map((r) => el('li', P.effectiveTime(r) === null ? 'learning' : '', `${llNames(r.o, r.p)} ${showTime(r)}`))
      );
      return;
    }
    if (isFull()) {
      $('practiceHistory').replaceChildren(...fullLog().slice(0, HISTORY).map((r) => el('li', P.effectiveTime(r) === null ? 'learning' : '', showTime(r))));
      return;
    }
    const log = (S.get('practice') || {}).log || [];
    const rows = log.filter((e) => e && e.set === prefs.set).slice(0, HISTORY);
    // 押すと、そのケースの画像・手順などを下に出す（もう一度押すと閉じる）
    const isOpen = (e) => !!openedRecord && e.at === openedRecord.at && e.name === openedRecord.name;
    $('practiceHistory').replaceChildren(
      ...rows.map((e) => {
        const li = el('li', e.status === 'learned' ? 'learned' : 'learning');
        const chip = el('button', 'practice-history-chip', `${e.name} ${typeof e.sec === 'number' ? format(e.sec) : 'DNF'}`);
        chip.type = 'button';
        chip.setAttribute('aria-controls', 'practiceHistoryDetail');
        chip.setAttribute('aria-expanded', String(isOpen(e)));
        chip.addEventListener('click', (ev) => {
          openedRecord = isOpen(e) ? null : e;
          renderHistory();
          // マウス・タップで押したときはフォーカスを外す（そのあとのスペースでタイマーではなくこのボタンを押さないように）
          if (ev.detail > 0) document.activeElement.blur();
        });
        li.append(chip);
        return li;
      })
    );
    showHistoryDetail(rows.find(isOpen) || null);
  }

  // ---- 最近の記録のケース（チップを押したとき）----
  // その回のタイム・日時、ケースの画像・名前・今の習得状況・手順（自分の手順があればそれ）・最近のベスト／平均、エディタで開くリンク
  let openedRecord = null;
  function showHistoryDetail(rec) {
    const box = $('practiceHistoryDetail');
    openedRecord = rec;
    box.hidden = !rec;
    box.replaceChildren();
    if (!rec) return;
    const set = rec.set;
    const c = DATA[set].find((x) => x.name === rec.name);
    const body = el('div', 'practice-result-body');
    const head = el('div', 'd-flex flex-wrap align-items-baseline gap-2');
    head.append(el('span', 'practice-case-name', `${set.toUpperCase()} ${rec.name}`));
    const status = P.statusOf(set, rec.name);
    const badge = el('span', 'practice-history-status ' + status);
    I.set(badge, 'status.' + status);
    head.append(badge);
    body.append(head);
    if (c) body.append(el('div', 'practice-case-alg', c.alg));
    const d = new Date(rec.at);
    const date = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const thisTime = el('div', 'practice-case-stats mt-1');
    I.set(thisTime, 'practice.historyThis', { time: typeof rec.sec === 'number' ? format(rec.sec) : 'DNF', date: date });
    body.append(thisTime);
    const times = (prefs.times && prefs.times[set] && prefs.times[set][rec.name]) || [];
    if (times.length) {
      const stats = el('div', 'practice-case-stats');
      const best = Math.min(...times);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      I.set(stats, 'practice.caseStats', { best: format(best), avg: format(avg), n: times.length });
      body.append(stats);
    }
    const link = el('a', 'practice-history-editor small');
    link.href = `./?${set}=${encodeURIComponent(rec.name)}`;
    I.set(link, 'practice.historyEditor');
    body.append(link);
    const close = el('button', 'btn-close practice-history-close');
    close.type = 'button';
    I.set(close, 'practice.tipClose', null, 'aria-label');
    close.addEventListener('click', () => {
      openedRecord = null;
      renderHistory();
    });
    if (c) box.append(caseCanvas(set, c, 72));
    box.append(body, close);
  }

  // ---- 操作 ----
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '');

  // ボタンのショートカット：S＝スキップ、H＝ヒント、D＝解けなかった（中止は Esc）。そのボタンが出ているときだけ
  // ボタンを押したのと同じにする（出し分けは css/practice.css）。計測中の H・D は止める操作にしない。
  // 日本語入力がオンでも効くよう、文字（e.key）ではなくキーの位置（e.code）で見る
  const SHORTCUTS = { KeyS: 'skipButton', KeyH: 'hintButton', KeyD: 'dnfButton' };
  function shortcut(e) {
    const id = SHORTCUTS[e.code];
    if (!id) return false;
    const b = $(id);
    if (b.disabled || getComputedStyle(b).display === 'none') return false;
    e.preventDefault();
    b.click();
    return true;
  }

  document.addEventListener('keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.repeat) {
      // 押しっぱなしの繰り返し（スタートしたスペースを押し続けているときなど）で止めたり始めたりしない
      if (e.code === 'Space' || state === 'running') e.preventDefault();
      return;
    }
    if (shortcut(e)) return;
    if (state === 'running') {
      e.preventDefault();
      if (e.key === 'Escape') resetTimer();
      else stop();
      return;
    }
    if (state === 'inspecting' && e.key === 'Escape') {
      e.preventDefault();
      resetTimer();
      return;
    }
    // 計測していないときの Esc は全画面を閉じる
    if (e.key === 'Escape' && focusOn) {
      e.preventDefault();
      setFocus(false);
      return;
    }
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (isFull()) fullDown();
      else press();
    }
  });
  document.addEventListener('keyup', (e) => {
    if (!typing(e) && (e.code === 'Space' || e.key === ' ')) {
      e.preventDefault();
      if (isFull()) fullUp();
    }
  });
  // 画面ではタイマーのカード（スクランブル〜ボタンの上）のどこを押してもスタート（ソルブは長押しして離すとスタート）。
  // 計測中はどこをタップしても止まる。カードの中のボタン・リンクは、それぞれのボタンとして押す
  const stageEl = $('practiceStage');
  // 重ねて出している知らせの上は押してもスタートしない（× で閉じる）
  const onTimerArea = (e) =>
    stageEl.contains(e.target) && !e.target.closest('button:not(#timer), a, input, select, textarea, .practice-toast');
  stageEl.addEventListener('pointerdown', (e) => {
    if (!onTimerArea(e) || e.button !== 0) return;
    e.preventDefault();
    // 指がカードの外にずれても、離したとき（pointerup）をここで受け取る（ソルブの長押しを離したところで始めるため）
    try {
      stageEl.setPointerCapture(e.pointerId);
    } catch (err) {
      // 取れなくても動作は続ける
    }
    if (isFull()) {
      if (holding && holdPointer !== null && holdPointer !== e.pointerId) return; // 長押し中に別の指で触れた
      fullDown();
      if (holding && holdPointer === null) holdPointer = e.pointerId;
    } else press();
  });
  // 長押しを始めた指を離したときだけスタートする（2 本目の指を離しただけで始めないように）。
  // インスペクションを始めた押し下げ（ignoreRelease）の指を離したときは、fullUp がそれを消す
  const ownPointer = (e) => holdPointer === null || holdPointer === e.pointerId;
  stageEl.addEventListener('pointerup', (e) => {
    if (isFull() && ownPointer(e)) fullUp();
  });
  stageEl.addEventListener('pointercancel', (e) => {
    if (!isFull() || !ownPointer(e)) return;
    ignoreRelease = false; // インスペクションを始めた押し下げが中断されたとき、次の長押しを離してもスタートしない、にならないように
    clearHold();
  });
  timerEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') e.preventDefault(); // ボタンの Enter で押した扱いにしない
  });
  document.addEventListener('pointerdown', (e) => {
    if (state !== 'running' || (onTimerArea(e) && e.button === 0)) return; // カードの中は上（stageEl）で止める
    // 計測中に「スキップ」「解けなかった」を押したときは、タイムを記録せずに止める
    // （そのあとのクリックで、スキップ＝記録せず次へ、解けなかった＝練習中、になる）
    if (e.target.closest('#skipButton')) {
      resetTimer();
      return;
    }
    // 「ヒント」は計測中も見られる（止めずに出す。見たら目安以内でも練習中）
    if (e.target.closest('#hintButton')) return;
    // 「中止」：Esc と同じく記録せず、同じスクランブルのまま 0.00 に戻す
    if (e.target.closest('#cancelButton')) {
      resetTimer();
      return;
    }
    // 「解けなかった」：押した瞬間に DNF にする。ボタンは計測中だけ出すので、止めるとすぐ隠れて、
    // 離したときのクリックは届かない（クリックを待つと DNF にならない）。直後のクリックは無視する
    if (e.target.closest('#dnfButton')) {
      ignoreClicksUntil = performance.now() + 400;
      giveUp();
      return;
    }
    stop();
  });

  // マウス・タップで押したボタンからはフォーカスを外す。残したままだと、そのあと Esc などのキーを押したときに
  // ブラウザがキーボードの操作とみなしてフォーカスの見た目（Bootstrap では塗りつぶし）を出すため。
  // キーボードで押したとき（e.detail が 0）はフォーカスを残す
  ['practiceStage', 'practiceResult'].forEach((id) =>
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b && e.detail > 0) b.blur();
    })
  );

  // 解けなかった：記録して DNF を出す（0.00 に戻してすぐ DNF を書くので、間に 0.00 は見えない）
  function giveUp() {
    if (!current) return;
    resetTimer();
    if (isFull()) recordFull(0, 'DNF');
    else if (isLl()) recordLl(null);
    else record(null);
  }
  // キーボード（Tab と Enter）で押したとき。マウス・タップは上の pointerdown で処理する
  $('dnfButton').addEventListener('click', () => {
    if (performance.now() < ignoreClicksUntil) return;
    giveUp();
  });
  // ヒント：ケースの名前と、解く手順の最初の3手（前の AUF は出題の向きで変わるので出さない）
  function firstMoves(alg, n) {
    return alg
      .replace(/^(\s*\(U[0-9']*\))+\s*/, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, n)
      .join(' ');
  }
  $('hintButton').addEventListener('click', (e) => {
    if (!current || isLl() || state === 'inspecting' || performance.now() < ignoreClicksUntil || !pressedOn(e, $('hintButton'))) return;
    const box = $('practiceHintText');
    // もう一度押すと消す（一度見たので、この問題は練習中の扱いのまま）
    if (box.childElementCount) {
      showHint(false);
      return;
    }
    hintUsed = true;
    box.replaceChildren(el('span', 'practice-hint-name', current.c.name), el('span', 'practice-hint-moves', firstMoves(current.c.alg, 3) + ' …'));
    showHint(true);
  });
  // ヒントのボタンの文：出しているときは「ヒントを隠す」
  function showHint(shown) {
    if (!shown) $('practiceHintText').replaceChildren();
    else hideToast(); // ヒントの文は知らせと同じところ（ボタンの下）に出るので、知らせは閉じる
    I.set($('hintButton'), shown ? 'practice.hintHide' : 'practice.hintButton');
    $('hintButton').setAttribute('aria-pressed', String(shown));
  }
  // 「中止」：計測中は押した瞬間（上の pointerdown）に止める。インスペクション中はここで止める
  $('cancelButton').addEventListener('click', () => {
    if (state !== 'idle') resetTimer();
  });
  $('skipButton').addEventListener('click', (e) => {
    if (performance.now() < ignoreClicksUntil || !pressedOn(e, $('skipButton'))) return;
    next();
  });

  I.onChange(() => {
    renderSettings();
  });

  savePrefs({ set: prefs.set, scope: prefs.scope, filter: prefs.filter, thresholds: { pll: threshold('pll'), oll: threshold('oll') } });
  // 以前の形（スクランブルの全文 rec.scramble）の通しの記録は、短い形（rec.s）に直して保存し直す（アカウントの容量を節約）
  (function shrinkFullLog() {
    const log = fullLog();
    if (!log.some((r) => typeof r.scramble === 'string')) return;
    saveFull({
      log: log.map((r) => {
        if (typeof r.scramble !== 'string') return r;
        const code = window.WcaScramble.encode(r.scramble);
        if (!code) return r;
        const out = Object.assign({}, r, { s: code });
        delete out.scramble;
        return out;
      }),
    });
  })();

  // これまでの記録で条件を満たしているバッジは、知らせずに付けておく
  if (T) T.update();

  // ---- 全画面（スクランブルとタイマーだけの画面）----
  // CSS でタイマーのカードをブラウザの中いっぱいに広げる（body.practice-focus）。保存はしない。
  // ブラウザの全画面（Fullscreen API）は使わない：画面に出すものは少なくアドレスバーが残っても困らないうえ、
  // Mac では別のデスクトップに切り替わってほかのウインドウも見えなくなり、iPhone の Safari ではもともと使えないため
  // 開いたら履歴を 1 つ足し（history.state.practiceFocus）、ブラウザの戻る（Android の戻るボタン・スワイプなど）で全画面だけを閉じる。
  // × や Esc で閉じたときは、足した履歴を戻しておく（次の戻るでページを離れるように）
  let focusScrollY = 0;
  const focusInHistory = () => !!(history.state && history.state.practiceFocus);
  // fromHistory：戻る・進むで呼ばれたとき（履歴は動かさない）
  function setFocus(on, fromHistory) {
    if (on === focusOn) return;
    focusOn = on;
    const button = $('focusButton');
    if (on) focusScrollY = window.scrollY;
    document.body.classList.toggle('practice-focus', on);
    button.setAttribute('aria-pressed', String(on));
    I.set(button, on ? 'practice.focusExit' : 'practice.focus', null, 'aria-label');
    if (!on) window.scrollTo({ top: focusScrollY, behavior: 'instant' });
    if (!fromHistory) {
      if (on) history.pushState(Object.assign({}, history.state, { practiceFocus: true }), '');
      else if (focusInHistory()) history.back();
    }
  }
  $('focusButton').addEventListener('click', () => setFocus(!focusOn));
  window.addEventListener('popstate', () => {
    if (focusInHistory() !== focusOn) setFocus(focusInHistory(), true);
  });
  // 全画面のまま読み直した（同期による読み直しなど）ときは、全画面で開く（履歴は全画面のままなので、戻るで閉じられるように）
  if (focusInHistory()) setFocus(true, true);

  // ---- 画面を消さない（Screen Wake Lock API）----
  // 両手でパズルを回している間は画面に触れないので、スマホの画面が暗くなって消え、止められなくなるのを防ぐ。
  // ページを開いている間は消さないが、計測していないまま 5 分なにも操作しなければ放す（置きっぱなしで電池を減らさないように）。
  // 次に触れたら、また消さないようにする。画面を離れる（タブを切り替える）とブラウザが放すので、戻ったときにまた頼む。使えない端末では何もしない
  const WAKE_IDLE_MS = 5 * 60 * 1000;
  let wakeLock = null;
  let wakeRequesting = false;
  let lastActive = Date.now();
  async function keepAwake() {
    if (!navigator.wakeLock || wakeLock || wakeRequesting || document.visibilityState !== 'visible') return;
    wakeRequesting = true;
    try {
      const lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => {
        if (wakeLock === lock) wakeLock = null;
      });
      wakeLock = lock;
    } catch (e) {
      // 断られた（省電力モードなど）ときは何もしない
    } finally {
      wakeRequesting = false;
    }
  }
  const active = () => {
    lastActive = Date.now();
    keepAwake();
  };
  ['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, active, true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') active();
  });
  setInterval(() => {
    if (wakeLock && state === 'idle' && Date.now() - lastActive > WAKE_IDLE_MS) {
      const lock = wakeLock;
      wakeLock = null;
      lock.release().catch(() => {});
    }
  }, 30 * 1000);
  keepAwake();

  // ---- 同期で読み直したときは、同じ問題を出す ----
  // ログイン中にページを開くと、別の端末の記録などがあれば cloud-sync.js がクラウドの内容を反映するためにページを読み直す
  // （開いて 1 秒ほどあと）。そのままだとスクランブルが作り直されて急に変わるので、ページを離れるときに今の問題を
  // sessionStorage に残し、同期による読み直し（cloud-sync.js が残す印。30 秒以内）のときだけ、それを出す。
  // 種類が違う・ケースが今の対象から外れた（同期で習得状況が変わったなど）ときは新しい問題にする。手で読み直したときは今までどおり新しい問題
  const QUESTION_KEY = 'megaminx-image-editor:practice-question';
  const SYNC_RELOAD_KEY = 'megaminx-image-editor:sync-reload';
  window.addEventListener('pagehide', () => {
    try {
      if (!current) sessionStorage.removeItem(QUESTION_KEY);
      else {
        const q = { set: current.set, scramble: current.scramble };
        if (current.c) q.name = current.c.name;
        if (current.oll) Object.assign(q, { oll: current.oll.name, plls: current.plls.map((x) => x.name) });
        sessionStorage.setItem(QUESTION_KEY, JSON.stringify(q));
      }
    } catch (e) {
      // 残せなくても続ける
    }
  });
  function restoreQuestion() {
    let q = null;
    try {
      const at = Number(sessionStorage.getItem(SYNC_RELOAD_KEY));
      sessionStorage.removeItem(SYNC_RELOAD_KEY);
      if (at && Date.now() - at < 30 * 1000) q = JSON.parse(sessionStorage.getItem(QUESTION_KEY));
    } catch (e) {
      q = null;
    }
    // ソルブのランダムは、作っている途中（current が null）でも前の問題を出す（作り終えたスクランブルでは上書きしない）
    if (!q || (!current && !isFull()) || q.set !== prefs.set || !q.scramble) return;
    if (isFull()) {
      if (!Array.isArray(q.scramble) && typeof q.scramble !== 'string') return;
      randomRequest++; // 作っている途中のランダムのスクランブルで上書きしない
      showFullScramble(q.scramble);
      return;
    }
    if (isLl()) {
      const oll = DATA.oll.find((c) => c.name === q.oll);
      const plls = (q.plls || []).map((name) => DATA.pll.find((c) => c.name === name));
      const allowed = (set, c) => llMode(set) === 'all' || P.statusOf(set, c.name) === 'learned';
      if (!oll || !plls.length || plls.some((x) => !x) || !allowed('oll', oll) || !plls.every((x) => allowed('pll', x))) return;
      current = { set: 'll', oll: oll, plls: plls, scramble: q.scramble };
      lastLl = oll.name;
      $('scramble').textContent = q.scramble;
      return;
    }
    const c = pool().find((x) => x.name === q.name);
    if (!c) return;
    current = { set: prefs.set, c: c, scramble: q.scramble };
    lastName = c.name;
    $('scramble').textContent = q.scramble;
  }

  renderSettings();
  next();
  restoreQuestion();
  renderHistory();
})();
