/*
 * ランダムステートのスクランブル（ブラウザ。Worker の js/random-state-worker.js で作る）。仕様: reference/PRACTICE_SPEC.md「通し」
 *
 *   RandomState.next()   Promise<string>：次のスクランブル（WcaScramble.randomText の形：10 手ずつの行、全体の回転は flip）。
 *                        先に作っておいたものがあればすぐ返し、裏で次の 1 つを作り始める（待ち時間を隠すため）
 *   RandomState.prepare()  ソルバーを読み込み、1 つ先に作り始める（ランダムを選んだときに呼ぶ）
 *   RandomState.stop()   Worker を止めてメモリを空ける（ほかの形式に変えたとき）。作りかけ・先に作ったものは捨てる
 *   RandomState.supported()  この環境で作れるか（Worker と WebAssembly があるか）
 * 失敗したとき（読み込めない・メモリ不足など）は next() が reject する。呼ぶ側で WCA に戻す（js/practice.js）
 * WcaScramble（js/wca-scramble.js）を先に読み込むこと。
 */
(function () {
  'use strict';

  let worker = null;
  let seq = 0;
  const waiting = new Map(); // id → { resolve, reject }
  let ahead = null; // 先に作っているスクランブルの Promise
  let generation = 0; // stop() で増やす（止めたあとに届いた結果で、次を作り始めないように）

  const supported = () => typeof Worker === 'function' && typeof WebAssembly === 'object';

  function start() {
    if (worker) return worker;
    worker = new Worker('js/random-state-worker.js');
    worker.onmessage = (e) => {
      const d = e.data || {};
      const w = waiting.get(d.id);
      if (!w) return;
      waiting.delete(d.id);
      if (d.type === 'scramble') w.resolve(window.WcaScramble.randomText(d.moves));
      else w.reject(new Error(d.message || 'random-state error'));
    };
    worker.onerror = (e) => {
      const err = new Error((e && e.message) || 'random-state worker error');
      waiting.forEach((w) => w.reject(err));
      waiting.clear();
      stop();
    };
    return worker;
  }

  function make() {
    if (!supported()) return Promise.reject(new Error('Worker or WebAssembly is not supported'));
    const id = ++seq;
    const p = new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
    try {
      start().postMessage({ type: 'make', id: id });
    } catch (err) {
      // Worker を作れない環境（セキュリティの制限など）。呼ぶ側で WCA に戻せるよう reject にする
      waiting.delete(id);
      return Promise.reject(err);
    }
    return p;
  }

  function prepare() {
    if (!ahead) {
      ahead = make();
      ahead.catch(() => {}); // 使われる前に失敗しても未処理のエラーにしない（next() で受け取る）
    }
  }

  function next() {
    const p = ahead || make();
    ahead = null;
    const g = generation;
    // 受け取れたら裏で次を作る（失敗したとき・その間に止めたときは作らない）
    return p.then((text) => {
      if (g === generation) prepare();
      return text;
    });
  }

  function stop() {
    generation++;
    if (worker) worker.terminate();
    worker = null;
    ahead = null;
    const err = new Error('stopped');
    waiting.forEach((w) => w.reject(err));
    waiting.clear();
  }

  window.RandomState = { next: next, prepare: prepare, stop: stop, supported: supported };
})();
