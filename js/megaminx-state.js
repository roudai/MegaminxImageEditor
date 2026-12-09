/*
 * メガミンクスの状態計算（DOM非依存）
 *
 * 回転記号の列から132ステッカーの状態を求め、画像用の色コード
 * （上面11枚＋側面上段15枚）に変換する。
 * 参考実装: reference/megaminx_top.py
 *
 * 記法:
 *   X   = 面Xを外側から見て時計回りに72°   (X = U F R L BR BL DR DL DBR DBL B D)
 *   X'  = 反時計回り72°
 *   X2  = 時計回り144°,  X2' = 反時計回り144°（'2 も可）
 *   y   = 全体をU軸まわりに回転（Uと同じ向き）。y' y2 y2' も可
 *   ( ... )  = グループ。直後に回数（例: (R U R' U')2）や ' （逆手順）を付けられる
 *   全角アポストロフィ ’ や全角括弧（）も可
 *   回数は 99 まで、括弧を展開したあとの手数は 10000 手まで（超えたら SyntaxError。大きな回数でタブが固まらないように）
 *   大文字・小文字は区別しない（br = BR、Y = y）。DFR・DFL は DR・DL の別名（Dfr のような表記も読める）
 *   canonicalAlg(alg) で、記号を正しい表記（BR・DR・y など）に書き直した文字列にできる
 *   simplifyAlg(alg) で、続けて並んだ同じ面をまとめた手順にできる（R R' は消し、R R は R2 に。自分の手順を保存するとき）
 *
 * スクランブル（ソルブの練習の状態の画像。js/megaminx-net.js）:
 *   applyScramble(text) で、スクランブル（Pochmann 記法の R++ R-- R+ R- D++ D-- D+ D-、U F R L BL BR B D の 1 面回し、
 *   全体の回転 flip / x2）を揃った状態から回した状態にできる。WCA_SCHEME はその色（白が上・緑が正面。Twizzle と同じ並び）
 *
 * 面の配置（上から見て反時計回り）:
 *   上段: F, R, BR, BL, L    下段: DR, DBR, B, DBL, DL    底: D
 *
 * ブラウザでは window.MegaminxState、node では module.exports として公開する。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.MegaminxState = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---- 幾何 ----
  const SQ5 = Math.sqrt(5);
  const C = 1 / SQ5; // 隣接面の法線の内積
  const S = 2 / SQ5;
  const T = 0.6; // ステッカー位置の内側への寄せ係数

  const UPPER = ['F', 'R', 'BR', 'BL', 'L'];
  const LOWER = ['DR', 'DBR', 'B', 'DBL', 'DL'];
  const FACES = ['U'].concat(UPPER, LOWER, ['D']);

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const add = (...vs) => [0, 1, 2].map((i) => vs.reduce((s, v) => s + v[i], 0));
  const mul = (v, k) => v.map((x) => x * k);
  const rad = (deg) => (deg * Math.PI) / 180;

  const N = { U: [0, 0, 1], D: [0, 0, -1] };
  UPPER.forEach((name, i) => {
    const th = rad(270 + 72 * i); // F=270°, 反時計回りに+72°ずつ
    N[name] = [S * Math.cos(th), S * Math.sin(th), C];
  });
  LOWER.forEach((name, i) => {
    const th = rad(270 + 36 + 72 * i);
    N[name] = [S * Math.cos(th), S * Math.sin(th), -C];
  });

  const adjacent = (a, b) => Math.abs(dot(N[a], N[b]) - C) < 1e-9;
  const pieceKey = (faces) => faces.slice().sort().join(',');

  // ---- ステッカー生成（面ごとに 中心1 + 辺5 + 角5 = 11枚）----
  // key: 'c'（中心）または そのピースが接する面名をソートして ',' で連結したもの
  const STICKERS = [];
  FACES.forEach((f) => {
    STICKERS.push({ face: f, key: 'c', pos: N[f] });
    FACES.forEach((g) => {
      if (g === f || !adjacent(f, g)) return;
      const m = mul(add(N[f], N[g]), 1 / (1 + C)); // 辺の中点
      STICKERS.push({ face: f, key: pieceKey([f, g]), pos: add(mul(N[f], 1 - T), mul(m, T)) });
      FACES.forEach((h) => {
        if (h > g && h !== f && adjacent(f, h) && adjacent(g, h)) {
          const v = mul(add(N[f], N[g], N[h]), 1 / (1 + 2 * C)); // 頂点
          STICKERS.push({ face: f, key: pieceKey([f, g, h]), pos: add(mul(N[f], 1 - T), mul(v, T)) });
        }
      });
    });
  });
  if (STICKERS.length !== 132) throw new Error('sticker count: ' + STICKERS.length);

  const LOOKUP = {};
  STICKERS.forEach((s, i) => {
    LOOKUP[s.face + '|' + s.key] = i;
  });
  const at = (state, face, faces) => state[LOOKUP[face + '|' + (faces === 'c' ? 'c' : pieceKey(faces))]];

  function rotate(p, axis, ang) {
    const k = mul(axis, 1 / Math.sqrt(dot(axis, axis)));
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const kxp = [k[1] * p[2] - k[2] * p[1], k[2] * p[0] - k[0] * p[2], k[0] * p[1] - k[1] * p[0]];
    return add(mul(p, c), mul(kxp, s), mul(k, dot(k, p) * (1 - c)));
  }

  function indexOfPos(p) {
    for (let i = 0; i < STICKERS.length; i++) {
      const q = STICKERS[i].pos;
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-6) return i;
    }
    throw new Error('position not found');
  }

  // 時計回り72°の置換 perm[元の位置] = 移動先。layerOnly=false なら全体回転
  function makeMove(axisFace, layerOnly) {
    const axis = N[axisFace];
    return STICKERS.map((s, i) =>
      !layerOnly || dot(s.pos, axis) > 0.7 ? indexOfPos(rotate(s.pos, axis, -rad(72))) : i
    );
  }

  const MOVES = {};
  FACES.forEach((f) => {
    MOVES[f] = makeMove(f, true);
  });
  MOVES.y = makeMove('U', false);

  // ---- スクランブル用の手（Pochmann 記法の R・D と、全体の回転 x2）----
  // 定義は tools/scramble-sim.js と同じ（WCA の定義）。どれも 1 手分（R+ / D+ / x2）の置換
  //   R+ = L 層（左上の L 面の層）以外を、L の軸のまわりに右から見て時計回りに 1/5（R++ は 2 回）
  //   D+ = U 層以外を、D から見て時計回りに 1/5（D++ は 2 回）
  //   x2 = 全体を U と D、F と B が入れ替わるように 180°（左右の軸のまわり。ランダムステートの flip。2 回で元に戻る）
  const inLayer = (f) => (s) => dot(s.pos, N[f]) > 0.7;
  const permOf = (axis, ang, moves) => STICKERS.map((s, i) => (moves(s) ? indexOfPos(rotate(s.pos, axis, ang)) : i));
  const SCRAMBLE_MOVES = {
    R: permOf(N.L, rad(72), (s) => !inLayer('L')(s)),
    D: permOf(N.D, -rad(72), (s) => !inLayer('U')(s)),
    x2: permOf([1, 0, 0], Math.PI, () => true),
  };

  // ---- 記号の解析 ----
  // 大文字・小文字は区別しない。長い記号から先に試す（DBR を D・B・R と読まないように）
  const FACE_PATTERN = 'DFR|DFL|DBR|DBL|BR|BL|DR|DL|U|F|R|L|B|D|Y';
  const FACE_RE = new RegExp(FACE_PATTERN, 'iy');
  const ALIASES = { DFR: 'DR', DFL: 'DL', Y: 'y' };
  // 読んだ記号 → 正しい表記（BR・DR・y など）
  const canonicalFace = (text) => {
    const upper = text.toUpperCase();
    return ALIASES[upper] || upper;
  };

  /** 記号を正しい表記に書き直した手順（空白・括弧・回数などはそのまま）。例: "r u bR' Y" → "R U BR' y" */
  function canonicalAlg(alg) {
    return normalize(alg).replace(new RegExp(FACE_PATTERN, 'gi'), canonicalFace);
  }
  const AMOUNT_RE = /(\d*)(')?(\d*)/y;
  // 回数と、括弧を展開したあとの手数の上限。上限が無いと (R)99999999 のような入力（URL の ?alg= でも）で
  // 配列を何億回もつなぎ、タブが固まる・落ちる（例外ではないので止められない）。ふつうの手順は数十手
  const MAX_AMOUNT = 99;
  const MAX_MOVES = 10000;

  function normalize(alg) {
    return String(alg)
      .replace(/[’‘′`´]/g, "'")
      .replace(/（/g, '(')
      .replace(/）/g, ')')
      .replace(/[\s　,、]+/g, ' ');
  }

  function invertMoves(moves) {
    return moves
      .slice()
      .reverse()
      .map((m) => ({ face: m.face, turns: (5 - m.turns) % 5 }));
  }

  // 回数と ' を読む。戻り値 { n, prime, end }。start は記号の先頭（エラー表示用）
  function readAmount(src, pos, start) {
    AMOUNT_RE.lastIndex = pos;
    const m = AMOUNT_RE.exec(src);
    if (m[1] && m[3]) throw new SyntaxError('Invalid move: ' + JSON.stringify(src.slice(start, pos + m[0].length)));
    const digits = m[1] || m[3];
    const n = digits ? parseInt(digits, 10) : 1;
    if (n > MAX_AMOUNT) throw new SyntaxError('Too many repetitions: ' + JSON.stringify(src.slice(start, pos + m[0].length)));
    return { n: n, prime: !!m[2], end: pos + m[0].length };
  }

  /** 手順文字列を [{face, turns}] に変換する（turns は時計回り72°単位で 0..4） */
  function parseAlg(alg) {
    const src = normalize(alg);
    let pos = 0;
    const tooLong = () => new SyntaxError('Algorithm is too long');

    function seq(depth) {
      let out = [];
      for (;;) {
        while (src[pos] === ' ') pos++;
        if (pos >= src.length) {
          if (depth > 0) throw new SyntaxError('Missing closing parenthesis');
          return out;
        }
        const ch = src[pos];
        if (ch === ')') {
          if (depth === 0) throw new SyntaxError('Unmatched ")"');
          pos++;
          return out;
        }
        if (ch === '(') {
          const start = pos;
          pos++;
          const inner = seq(depth + 1);
          const a = readAmount(src, pos, start);
          pos = a.end;
          if (out.length + inner.length * a.n > MAX_MOVES) throw tooLong();
          let group = [];
          for (let i = 0; i < a.n; i++) group = group.concat(inner);
          out = out.concat(a.prime ? invertMoves(group) : group);
          continue;
        }
        FACE_RE.lastIndex = pos;
        const fm = FACE_RE.exec(src);
        if (!fm) {
          const rest = src.slice(pos).split(' ')[0];
          throw new SyntaxError('Invalid move: ' + JSON.stringify(rest));
        }
        const a = readAmount(src, pos + fm[0].length, pos);
        pos = a.end;
        const n = a.prime ? -a.n : a.n;
        if (out.length >= MAX_MOVES) throw tooLong();
        out.push({ face: canonicalFace(fm[0]), turns: ((n % 5) + 5) % 5 });
      }
    }

    return seq(0);
  }

  /**
   * 無駄な手順をまとめる。戻り値 { alg, changed }（changed：何かまとめた・消したか）
   *   - 同じ深さで続けて並んだ同じ面（y も）を足し合わせる（R R → R2、R2 R → R2'）。合計 0 回（R R'・R5）は消す。
   *     スタックで処理するので、消えたあとに並んだ同じ面もまとめる（R U U' R' → 空）
   *   - 括弧はまたがない（(R U) U' はそのまま）。中身が空になった括弧は回数ごと消す
   *   - まとめなかった記号は書いたまま（R3 単独も変えない）。記号は正しい表記（canonicalAlg）、空白は 1 つにそろえる
   * 読めない手順は parseAlg と同じエラーを投げる
   */
  function simplifyAlg(alg) {
    parseAlg(alg); // 読めない手順は同じエラーにする
    const src = normalize(alg);
    let pos = 0;
    let changed = false;
    const SUFFIX = ['', '', '2', "2'", "'"]; // turns → ふつうの表記（既定データと同じ書き方）

    // 1 つの深さを読み、まとめた項目の列を返す。項目は { face, turns, text } か { group: 文字列 }
    function seq() {
      const out = [];
      for (;;) {
        while (src[pos] === ' ') pos++;
        if (pos >= src.length) return out;
        const ch = src[pos];
        if (ch === ')') {
          pos++;
          return out;
        }
        if (ch === '(') {
          const start = pos;
          pos++;
          const inner = seq();
          const a = readAmount(src, pos, start);
          const suffix = src.slice(pos, a.end);
          pos = a.end;
          if (!inner.length) {
            changed = true; // 中身が空になった括弧は消す
            continue;
          }
          out.push({ group: '(' + inner.map(text).join(' ') + ')' + suffix });
          continue;
        }
        FACE_RE.lastIndex = pos;
        const fm = FACE_RE.exec(src);
        const a = readAmount(src, pos + fm[0].length, pos);
        const face = canonicalFace(fm[0]);
        const n = a.prime ? -a.n : a.n;
        const turns = ((n % 5) + 5) % 5;
        const written = face + src.slice(pos + fm[0].length, a.end);
        pos = a.end;
        const top = out[out.length - 1];
        if (top && top.face === face) {
          changed = true;
          const sum = (top.turns + turns) % 5;
          if (sum === 0) out.pop();
          else Object.assign(top, { turns: sum, text: face + SUFFIX[sum] });
        } else if (turns === 0) {
          changed = true; // R5 など、回さないのと同じ
        } else {
          out.push({ face: face, turns: turns, text: written });
        }
      }
    }
    const text = (item) => item.group || item.text;
    return { alg: seq().map(text).join(' '), changed: changed };
  }

  // ---- 状態 ----
  /** 揃った状態（各位置の色 = 初期の面名） */
  function solved() {
    return STICKERS.map((s) => s.face);
  }

  function applyMoves(state, moves) {
    let st = state.slice();
    moves.forEach((m) => {
      const perm = MOVES[m.face];
      for (let t = 0; t < m.turns; t++) {
        const next = st.slice();
        for (let i = 0; i < perm.length; i++) next[perm[i]] = st[i];
        st = next;
      }
    });
    return st;
  }

  /**
   * 手順を適用した状態を返す。
   * options.inverse: true なら逆手順を適用（＝その手順で解けるケースの状態）
   * options.state:   開始状態（省略時は揃った状態）
   * options.cancelRotation: true なら手順中の持ち替え（y）の合計を打ち消し、向きを元に戻した状態を返す。
   *   手順の最後に持ち替えを書かなくても、完成後の向きの違いを気にせず扱える（PLL の case 表示などに使う）
   */
  function applyAlg(alg, options) {
    const opts = options || {};
    let moves = parseAlg(alg);
    if (opts.inverse) moves = invertMoves(moves);
    if (opts.cancelRotation) {
      const fix = { face: 'y', turns: (5 - netRotation(moves)) % 5 };
      // 逆手順は「持ち替えを戻してから」、通常の手順は「最後に」打ち消す
      moves = opts.inverse ? [fix].concat(moves) : moves.concat([fix]);
    }
    return applyMoves(opts.state || solved(), moves);
  }

  /** 手順中の持ち替え（y）の合計（時計回り72°単位で 0..4） */
  function netRotation(moves) {
    return moves.reduce((sum, m) => (m.face === 'y' ? (sum + m.turns) % 5 : sum), 0);
  }

  /** 上面と側面上段を面名で返す（reference/megaminx_top.py の top_view と同じ形） */
  function topView(state) {
    const n = UPPER.length;
    const sides = {};
    UPPER.forEach((g, i) => {
      const prev = UPPER[(i + n - 1) % n];
      const next = UPPER[(i + 1) % n];
      sides[g] = [at(state, g, ['U', g, prev]), at(state, g, ['U', g]), at(state, g, ['U', g, next])];
    });
    return {
      center: at(state, 'U', 'c'),
      edges: UPPER.map((g) => at(state, 'U', ['U', g])), // F,R,BR,BL,L の隣
      corners: UPPER.map((g, i) => at(state, 'U', ['U', g, UPPER[(i + 1) % n]])), // F-R, R-BR, ...
      sides: sides,
    };
  }

  // ---- 色 ----
  // 既存の色コード: d u p c a o l b y s g r w z
  // 上段は index.html の初期表示（scolor="pppcccaaaooolll"）に合わせる。
  const DEFAULT_SCHEME = {
    U: 'u', // lightgray
    F: 'a', // aqua
    R: 'o', // orange
    BR: 'l', // lawngreen
    BL: 'p', // pink
    L: 'c', // lemonchiffon
    DR: 's', // darkviolet (BLの反対)
    DBR: 'y', // yellow     (Lの反対)
    B: 'b', // dodgerblue (Fの反対)
    DBL: 'r', // red        (Rの反対)
    DL: 'g', // seagreen   (BRの反対)
    D: 'w', // white
  };

  /** OLL用マスク：U面の色だけ残し、他は gray にする（既定 dimgray。U の lightgray と区別するため） */
  function ollMask(scheme, gray) {
    const base = scheme || DEFAULT_SCHEME;
    const g = gray || 'd';
    const out = {};
    FACES.forEach((f) => {
      out[f] = f === 'U' ? base.U : g;
    });
    return out;
  }

  /**
   * 状態を画像用の色コードに変換する。
   * 描画は頂点0が上・反時計回り、辺2が下（=F）。
   *   ucolor[0]       : U中心
   *   ucolor[1+2k]    : 角k = UPPER[(k+2)%5] と UPPER[(k+3)%5] の間
   *   ucolor[2+2k]    : 辺k = UPPER[(k+3)%5] 側
   *   scolor[3k..3k+2]: 面 UPPER[(k+3)%5] の上段（外から見て左→中→右）
   */
  function toImageColors(state, faceColors) {
    const scheme = faceColors || DEFAULT_SCHEME;
    const color = (face) => {
      if (!(face in scheme)) throw new Error('No color set for face: ' + face);
      return scheme[face];
    };
    const v = topView(state);
    const ucolor = [color(v.center)];
    const scolor = [];
    for (let k = 0; k < 5; k++) {
      const j = (k + 3) % 5; // 辺kに接する面 UPPER[j]
      ucolor.push(color(v.corners[(k + 2) % 5])); // UPPER[(k+2)%5]-UPPER[(k+3)%5] の角
      ucolor.push(color(v.edges[j]));
      v.sides[UPPER[j]].forEach((f) => scolor.push(color(f)));
    }
    return { ucolor: ucolor, scolor: scolor };
  }

  // ---- スクランブル ----
  // スクランブルの手 → [置換, 回数]。読めない手は SyntaxError
  //   Pochmann 記法：R++ R-- R+ R- D++ D-- D+ D-（WCA 公式・Roudai 式・F/BL 方式）
  //   面の 1 面回し：U F R L BL BR B D に、なし・2・'・2'（F/BL 方式の F・BL、ランダムステートの 6 面）
  //   全体の回転：flip または x2（ランダムステート）
  // R・D は Pochmann の手として読む（ランダムステートの R は 1 面回しの R なので、どちらで読むかは形で分かる：R++ / R+ / R- / R-- だけが Pochmann）
  const POCHMANN_RE = /^([RD])(\+\+|--|\+|-)$/;
  const FACE_MOVE_RE = /^(U|F|R|L|BL|BR|B|D)(2)?('?)(2)?$/;
  const POCHMANN_TURNS = { '+': 1, '++': 2, '-': 4, '--': 3 };
  function scrambleMove(token) {
    const p = POCHMANN_RE.exec(token);
    if (p) return [SCRAMBLE_MOVES[p[1]], POCHMANN_TURNS[p[2]]];
    if (token === 'flip' || token === 'x2' || token === "x2'") return [SCRAMBLE_MOVES.x2, 1];
    const f = FACE_MOVE_RE.exec(token);
    if (f && !(f[2] && f[4])) {
      const n = (f[2] || f[4] ? 2 : 1) * (f[3] ? -1 : 1);
      return [MOVES[f[1]], ((n % 5) + 5) % 5];
    }
    throw new SyntaxError('Invalid scramble move: ' + JSON.stringify(token));
  }

  /**
   * スクランブルの文字列（行は改行・空白で区切る）を揃った状態から回した状態。
   * 向きは WCA の持ち方（このファイルの U・F の位置。WCA_SCHEME の色で白が上・緑が正面）のまま。flip（x2）を回したら、そのぶん持ち方も変わる
   */
  function applyScramble(text) {
    let st = solved();
    String(text || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .forEach((token) => {
        const [perm, turns] = scrambleMove(token);
        for (let t = 0; t < turns; t++) {
          const next = st.slice();
          for (let i = 0; i < perm.length; i++) next[perm[i]] = st[i];
          st = next;
        }
      });
    return st;
  }

  // 全体の回転 60 通り（置換）。U・F の軸のまわりの 1/5 回転から作る
  let rotations = null;
  function allRotations() {
    if (rotations) return rotations;
    const gens = [permOf(N.U, rad(72), () => true), permOf(N.F, rad(72), () => true)];
    const seen = new Map();
    const id = STICKERS.map((_, i) => i);
    const queue = [id];
    seen.set(id.join(','), id);
    while (queue.length) {
      const p = queue.shift();
      gens.forEach((g) => {
        const q = p.map((to) => g[to]); // p のあとに g
        const k = q.join(',');
        if (!seen.has(k)) {
          seen.set(k, q);
          queue.push(q);
        }
      });
    }
    rotations = [...seen.values()];
    return rotations;
  }

  /**
   * 全体を持ち替えて、U 面の色のセンターを上、F 面の色のセンターを正面にした状態を返す（スクランブルの形式のページの例の画像用。
   * Pochmann の R・D はセンターも動かすので、回したままだと白が上とは限らない）
   */
  function orient(state) {
    const u = LOOKUP['U|c'];
    const f = LOOKUP['F|c'];
    for (const p of allRotations()) {
      const next = state.slice();
      for (let i = 0; i < p.length; i++) next[p[i]] = state[i];
      if (next[u] === 'U' && next[f] === 'F') return next;
    }
    return state.slice();
  }

  // スクランブルの状態の色（WCA の持ち方：白が上・緑が正面。Twizzle と同じ並び）。
  // このファイルの面名 → 色（#rrggbb）。下段の名前は Twizzle と違う（このファイルの DR は Twizzle の FR、DBR は DR、DBL は DL、DL は FL）
  const WCA_SCHEME = {
    U: '#ffffff', // 白
    F: '#00843d', // 緑
    R: '#e4202a', // 赤
    BR: '#1f4fd8', // 青
    BL: '#ffd500', // 黄
    L: '#7b35c9', // 紫
    DR: '#ecd9a8', // クリーム（BL の反対）
    DBR: '#ff6fb7', // ピンク（L の反対）
    B: '#8fdc3c', // 黄緑（F の反対）
    DBL: '#ff8a00', // オレンジ（R の反対）
    DL: '#5cb7f2', // 水色（BR の反対）
    D: '#9b9b9b', // 灰（U の反対）
  };

  /** ステッカーの一覧（state の添字の順）。face：ある面、key：ピース（'c' か面名をソートして ',' でつないだもの）、pos：位置（面の中心が単位ベクトル） */
  function stickers() {
    return STICKERS.map((s) => ({ face: s.face, key: s.key, pos: s.pos.slice() }));
  }

  /** 面の外向きの法線（単位ベクトル） */
  const normal = (face) => N[face].slice();

  return {
    UPPER: UPPER,
    LOWER: LOWER,
    FACES: FACES,
    DEFAULT_SCHEME: DEFAULT_SCHEME,
    solved: solved,
    parseAlg: parseAlg,
    canonicalAlg: canonicalAlg,
    simplifyAlg: simplifyAlg,
    invertMoves: invertMoves,
    applyMoves: applyMoves,
    applyAlg: applyAlg,
    topView: topView,
    toImageColors: toImageColors,
    ollMask: ollMask,
    applyScramble: applyScramble,
    orient: orient,
    WCA_SCHEME: WCA_SCHEME,
    stickers: stickers,
    normal: normal,
  };
});
