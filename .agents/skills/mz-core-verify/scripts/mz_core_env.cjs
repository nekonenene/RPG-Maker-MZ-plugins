// --------------------------------------------------------------------------
//
// mz_core_env.cjs
//
// Copyright (c) 2026 hatonekoe
// This software is released under the MIT License.
// https://opensource.org/license/mit
//
// --------------------------------------------------------------------------
//
// RPGツクールMZ のコアスクリプトからクラスを切り出し、Node.js の vm 上でプラグインと一緒に動かす
// 使い方は ../SKILL.md を参照
//
// node mz_core_env.cjs list [core|managers|objects|scenes|sprites|windows]
//   切り出せるクラス名を一覧表示する

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');

const CORE_FILES = ['core', 'managers', 'objects', 'scenes', 'sprites', 'windows'];
const SECTION_SEPARATOR = /^\/\/-{20,}$/;
const DEFINITION_PATTERN = /^function ([A-Za-z_$][\w$]*)\s*\(/gm;
const INHERITANCE_PATTERN = /^([A-Za-z_$][\w$]*)\.prototype = Object\.create\(([\w$.]+)\.prototype\)/gm;
const DRAWING_PRELUDE_FILE = path.join(__dirname, 'drawing_prelude.js');

// リポジトリのルートごとに、コアを読んで区画に分けた結果。ケースごとに環境を作り直しても 1 回だけ読む
const sectionCache = new Map();

// 標準エラーに出した差し替えの通知。ケースごとに環境を作り直しても、同じ通知は 1 回だけ出す
const reportedNotices = new Set();

/**
 * 値が指定されているか（null、undefined、空文字列でないか）
 *
 * @param {*} value 調べる値
 * @returns {boolean} 指定されていれば true
 */
function isGiven(value) {
  return value != null && value !== '';
}

/**
 * 同じ内容は 1 回だけ標準エラーに出す
 *
 * @param {string} message 出す内容
 * @returns {void}
 */
function noticeOnce(message) {
  if (reportedNotices.has(message)) {
    return;
  }

  reportedNotices.add(message);
  console.error(message);
}

//-----------------------------------------------------------------------------
// コアスクリプトの切り出し

/**
 * mz_scripts/rmmz_core.js があるリポジトリのルートを、start から上へ探す
 * .git がある階層（リポジトリのルート）で止める。ワークツリーがほかのリポジトリの中にあっても、外側を読まないため
 *
 * @param {string} [start] 探し始めるディレクトリ。既定はこのファイルの位置
 * @returns {string} リポジトリのルート
 */
function findRoot(start = __dirname) {
  let dir = path.resolve(start);

  for (;;) {
    if (fs.existsSync(path.join(dir, 'mz_scripts', 'rmmz_core.js'))) {
      return dir;
    }

    if (fs.existsSync(path.join(dir, '.git'))) {
      throw new Error(`${dir} に mz_scripts/rmmz_core.js が無い。コアスクリプトを mz_scripts/ に置くようユーザーに頼む`);
    }

    const parent = path.dirname(dir);

    if (parent === dir) {
      throw new Error(`${start} とその上の階層に mz_scripts/rmmz_core.js が無い。root を指定するか、コアスクリプトを mz_scripts/ に置くようユーザーに頼む`);
    }

    dir = parent;
  }
}

/**
 * コアスクリプトのパス
 *
 * @param {string} root リポジトリのルート
 * @param {string} file core や objects など
 * @returns {string} mz_scripts/rmmz_<file>.js のパス
 */
function coreFilePath(root, file) {
  if (CORE_FILES.includes(file) === false) {
    throw new Error(`コアスクリプトの種類 ${file} は無い。${CORE_FILES.join('、')} のどれかを指定する`);
  }

  return path.join(root, 'mz_scripts', `rmmz_${file}.js`);
}

/**
 * コアスクリプトを区切り行（//-----）ごとの区画に分け、区画で定義されるクラス名から引けるようにする
 *
 * @param {string} root リポジトリのルート
 * @returns {Map<string, object>} クラス名から区画への対応
 */
function loadSections(root) {
  if (sectionCache.has(root)) {
    return sectionCache.get(root);
  }

  const sectionsByName = new Map();

  CORE_FILES.forEach((file, fileIndex) => {
    const filename = coreFilePath(root, file);
    // 改行が CRLF に変換されたファイルでも区切り行を見つけられるようにする
    const lines = fs.readFileSync(filename, 'utf8').split(/\r?\n/);

    const addSection = (start, end) => {
      const source = lines.slice(start, end).join('\n');
      const names = [...source.matchAll(DEFINITION_PATTERN)].map((match) => match[1]);

      // クラス定義の無い区画（rmmz_core.js 先頭の標準オブジェクトへの追加など）にも名前を付け、classes で指定できるようにする
      if (names.length === 0 && /prototype\.\w+ = function/.test(source)) {
        names.push(file === 'core' ? 'JsExtensions' : `${file}#${start + 1}`);
      }

      const section = { file, fileIndex, filename, lineOffset: start, source, names };

      for (const name of names) {
        sectionsByName.set(name, section);
      }
    };

    let start = 0;

    lines.forEach((line, index) => {
      if (SECTION_SEPARATOR.test(line)) {
        addSection(start, index);
        start = index;
      }
    });

    addSection(start, lines.length);
  });

  sectionCache.set(root, sectionsByName);

  return sectionsByName;
}

/**
 * 切り出すクラス名を決める。classes と stubDrawing が衝突していないかも確かめる
 *
 * @param {string[]} classes 指定されたクラス名
 * @param {{stubDrawing: boolean, hasParameters: boolean, hasDatabase: boolean}} needs オプションから決まる要否
 * @returns {Set<string>} 切り出すクラス名
 */
function resolveClassNames(classes, needs) {
  const classNames = new Set(['JsExtensions', ...classes]);

  if (needs.hasParameters) {
    classNames.add('PluginManager');
  }

  if (needs.hasDatabase) {
    classNames.add('DataManager');
  }

  if (needs.stubDrawing) {
    for (const name of ['Window', 'Bitmap']) {
      if (classNames.has(name)) {
        throw new Error(`stubDrawing は ${name} を代用するため、classes に ${name} を入れない`);
      }
    }

    // Point と Rectangle は実物を使う（継承元の PIXI は代用品）
    classNames.add('Point');
    classNames.add('Rectangle');
  }

  return classNames;
}

/**
 * クラス名から区画を選び、コアでの定義順に並べる
 *
 * @param {Map<string, object>} sectionsByName クラス名から区画への対応
 * @param {Set<string>} classNames 切り出すクラス名
 * @returns {object[]} 実行する順の区画
 */
function selectSections(sectionsByName, classNames) {
  const selectedSections = new Set();

  for (const name of classNames) {
    const section = sectionsByName.get(name);

    if (section === undefined) {
      throw new Error(`${name} がコアスクリプトに見つからない。node mz_core_env.cjs list で名前を確かめる`);
    }

    selectedSections.add(section);
  }

  return [...selectedSections].sort((a, b) => a.fileIndex - b.fileIndex || a.lineOffset - b.lineOffset);
}

/**
 * 継承元がそろっているかを確かめる
 * 無いと Object.create(undefined.prototype) で分かりにくいエラーになるため、実行前に名前を挙げる
 * PIXI.Sprite のような継承元は、代用品の PIXI にその名前があるかまで確かめる
 *
 * @param {object[]} orderedSections 実行する区画
 * @param {Set<string>} definedNames 区画で定義されるクラス名
 * @param {vm.Context} context 代用品を置いたコンテキスト
 * @returns {void}
 */
function assertParentsDefined(orderedSections, definedNames, context) {
  for (const section of orderedSections) {
    for (const [, child, parent] of section.source.matchAll(INHERITANCE_PATTERN)) {
      const [parentGlobal, ...members] = parent.split('.');

      // コアのクラス（Tilemap.Layer の Tilemap など）は、これから実行するので中身までは確かめない
      if (definedNames.has(parentGlobal)) {
        continue;
      }

      const resolved = members.reduce((value, member) => value?.[member], context[parentGlobal]);

      if (resolved !== undefined) {
        continue;
      }

      if (members.length > 0) {
        throw new Error(`${child} は ${parent} を継承している。prelude で ${parent} の代用品を定義する`);
      }

      throw new Error(`${child} は ${parent} を継承している。classes に ${parent} を加えるか、prelude で代用品を定義する`);
    }
  }
}

/**
 * クラス単位より細かく切り出した範囲を実行する。範囲は from の先頭から、to の直前まで（to は含まない）
 *
 * @param {vm.Context} context 実行先のコンテキスト
 * @param {string} root リポジトリのルート
 * @param {{file: string, from: string, to: string}[]} snippets 切り出す範囲
 * @returns {void}
 */
function runSnippets(context, root, snippets) {
  for (const { file, from, to } of snippets) {
    const filename = coreFilePath(root, file);
    const source = fs.readFileSync(filename, 'utf8');

    const start = source.indexOf(from);
    const end = source.indexOf(to, start + from.length);

    if (start < 0 || end < 0) {
      throw new Error(`rmmz_${file}.js に「${from}」から「${to}」の直前までの範囲が見つからない`);
    }

    const lineOffset = source.slice(0, start).split('\n').length - 1;

    vm.runInContext(source.slice(start, end), context, { filename, lineOffset });
  }
}

//-----------------------------------------------------------------------------
// プラグインの読み込み

/**
 * コミット時点のファイルを git show で読む
 *
 * @param {string} root リポジトリのルート
 * @param {string} relative リポジトリのルートからの相対パス
 * @param {string} rev コミット
 * @returns {{source: string, filename: string}} ソースとエラー表示に使う名前
 */
function readFromRevision(root, relative, rev) {
  if (relative.startsWith('..')) {
    throw new Error(`${relative} はリポジトリの外にあるため、コミットを指定して読めない`);
  }

  const revisionPath = `${rev}:${relative.split(path.sep).join('/')}`;

  // rev が - で始まっても git のオプションとして扱わせない
  const source = execFileSync('git', ['show', '--end-of-options', revisionPath], { cwd: root, encoding: 'utf8' });

  return { source, filename: revisionPath };
}

/**
 * 環境変数で指定された差し替え先を読む
 *
 * @param {string} root リポジトリのルート
 * @param {string} relative リポジトリのルートからの相対パス
 * @returns {{source: string, filename: string}|null} ソースとエラー表示に使う名前。差し替えなければ null
 */
function readOverrideSource(root, relative) {
  const sourceOverride = process.env.MZ_VERIFY_SOURCE;

  if (isGiven(sourceOverride)) {
    const filename = path.resolve(sourceOverride);

    return { source: fs.readFileSync(filename, 'utf8'), filename };
  }

  const revOverride = process.env.MZ_VERIFY_REV;

  if (isGiven(revOverride)) {
    return readFromRevision(root, relative, revOverride);
  }

  return null;
}

/**
 * プラグインのソースを読む。修正前のコードなど別の版で検証するときは、次の優先順で読む先を差し替える
 * 1. 引数 rev: そのコミットの file
 * 2. 環境変数 MZ_VERIFY_SOURCE: そのパスのファイル（未コミットの修正前のコピーや、わざと壊したコピー）
 * 3. 環境変数 MZ_VERIFY_REV: そのコミットの file
 * 環境変数での差し替えは override: false で止められる。差し替えたときは読んだ先を標準エラーに 1 回出す
 *
 * @param {string} file リポジトリのルートからの相対パス、または絶対パス
 * @param {{root?: string, rev?: string, override?: boolean}} [options] ルート、読むコミット、環境変数で差し替えるか
 * @returns {{source: string, filename: string}} ソースとエラー表示に使う名前
 */
function readPluginSource(file, options = {}) {
  const root = options.root ?? findRoot();
  const relative = path.isAbsolute(file) ? path.relative(root, file) : file;

  if (isGiven(options.rev)) {
    return readFromRevision(root, relative, options.rev);
  }

  const override = options.override === false ? null : readOverrideSource(root, relative);

  if (override !== null) {
    noticeOnce(`[mz-core-verify] ${relative} の代わりに ${override.filename} を読む`);

    return override;
  }

  const filename = path.resolve(root, file);

  return { source: fs.readFileSync(filename, 'utf8'), filename };
}

/**
 * プラグインパラメータの値を、プラグイン管理から届くときと同じ文字列にする
 * 末端の値はすべて文字列になり、構造体と配列は中身を文字列にしてから JSON 文字列にする
 * （例 [{ volume: 90 }] → '["{\"volume\":\"90\"}"]'）。値が空のときと同じく、null と undefined は空文字列にする
 *
 * @param {*} value パラメータの値
 * @returns {string} 文字列にした値
 */
function toPluginParameterString(value) {
  if (typeof value === 'string') {
    return value;
  }

  if (value == null) {
    return '';
  }

  if (Array.isArray(value)) {
    return JSON.stringify(value.map(toPluginParameterString));
  }

  if (typeof value === 'object') {
    return JSON.stringify(toPluginParameters(value));
  }

  return String(value);
}

/**
 * パラメータ名から値への対応の、値をすべて文字列にする
 *
 * @param {object} parameters パラメータ名から値への対応
 * @returns {object} 値を文字列にした対応
 */
function toPluginParameters(parameters) {
  const entries = Object.entries(parameters).map(([key, value]) => [key, toPluginParameterString(value)]);

  return Object.fromEntries(entries);
}

//-----------------------------------------------------------------------------
// 代用品

const stubs = {
  /**
   * 画面サイズと座標変換だけを持つ Graphics の代用品
   * ページ座標とキャンバス座標は同じものとして扱う
   *
   * @param {object} [options] width, height, boxWidth, boxHeight
   * @returns {object} Graphics の代用品
   */
  graphics(options = {}) {
    const width = options.width ?? 816;
    const height = options.height ?? 624;

    return {
      width,
      height,
      boxWidth: options.boxWidth ?? width,
      boxHeight: options.boxHeight ?? height,
      pageToCanvasX: (x) => x,
      pageToCanvasY: (y) => y,
      isInsideCanvas(x, y) {
        return x >= 0 && x < this.width && y >= 0 && y < this.height;
      },
    };
  },

  /**
   * どのメソッドを呼んでも記録だけする代用品。SoundManager や AudioManager に使う
   * 戻り値が必要なメソッドは overrides で与える。与えていないメソッドは undefined を返す
   *
   * @param {object} [overrides] 中身を与えるメソッドやプロパティ
   * @returns {Proxy} 代用品。calls に [メソッド名, ...引数] が記録される
   */
  recorder(overrides = {}) {
    const calls = [];

    return new Proxy(overrides, {
      get(target, property, receiver) {
        if (property === 'calls') {
          return calls;
        }

        // toString など Object.prototype から継承した名前は記録しない
        if (Object.hasOwn(target, property)) {
          const value = target[property];

          if (typeof value !== 'function') {
            return value;
          }

          return (...args) => {
            calls.push([property, ...args]);

            return Reflect.apply(value, receiver, args);
          };
        }

        // then を持つと Promise と誤認され、Symbol.toPrimitive などを持つと console.log や文字列への変換が壊れる
        if (typeof property === 'symbol' || property === 'then') {
          return undefined;
        }

        return (...args) => {
          calls.push([property, ...args]);
        };
      },
    });
  },
};

/**
 * stubDrawing のとき、ウィンドウの初期化が参照するグローバルの代用品を作る
 *
 * @param {vm.Context} context 代用の Bitmap を作るコンテキスト
 * @returns {object} $gameSystem、ImageManager、ColorManager の代用品
 */
function createDrawingDefaultGlobals(context) {
  // 画像は読み込まず、空の代用の Bitmap を返す。顔画像の大きさなどを参照する処理が動くように
  const loadBitmap = () => new context.Bitmap();

  // コアの ImageManager.getIconSize と getFaceSize と同じく、$dataSystem に指定があればそれを使う
  const systemSize = (key, standard) => {
    const system = context.$dataSystem;

    return system != null && key in system ? system[key] : standard;
  };

  return {
    $gameSystem: {
      windowPadding: () => 12,
      windowOpacity: () => 192,
      windowTone: () => [0, 0, 0],
      mainFontFace: () => 'rmmz-mainfont',
      numberFontFace: () => 'rmmz-numberfont',
      mainFontSize: () => 26,
    },

    ImageManager: stubs.recorder({
      get iconWidth() {
        return systemSize('iconSize', 32);
      },
      get iconHeight() {
        return systemSize('iconSize', 32);
      },
      get faceWidth() {
        return systemSize('faceSize', 144);
      },
      get faceHeight() {
        return systemSize('faceSize', 144);
      },
      standardIconWidth: 32,
      standardIconHeight: 32,
      standardFaceWidth: 144,
      standardFaceHeight: 144,
      loadSystem: loadBitmap,
      loadFace: loadBitmap,
      loadCharacter: loadBitmap,
      loadSvActor: loadBitmap,
      loadSvEnemy: loadBitmap,
      loadEnemy: loadBitmap,
      loadPicture: loadBitmap,

      // コアと同じく、ファイル名の先頭の記号に $ があれば 1 キャラクターの画像として扱う
      isBigCharacter: (filename) => /^[!$]*\$/.test(path.basename(filename)),
    }),

    ColorManager: stubs.recorder(),
  };
}

//-----------------------------------------------------------------------------
// 実行環境

/**
 * コンテキストを作り、コアより先に置く代用品と prelude を実行する
 * 代用品の優先順は globals、描画の代用品の順。classes で ImageManager などを読み込むと、コアの定義がどちらも上書きする
 *
 * @param {object} options createCoreEnv の設定
 * @param {boolean} stubDrawing 描画の土台を代用するか
 * @returns {{context: vm.Context, globals: object}} コンテキストと、置いた代用品
 */
function prepareContext(options, stubDrawing) {
  // ブラウザの window と navigator は、入力処理が参照する最小限だけ用意する
  const context = vm.createContext({ console, navigator: {} });
  context.window = context;

  if (stubDrawing) {
    context.__mzVerifyRecorder = stubs.recorder;
    vm.runInContext(fs.readFileSync(DRAWING_PRELUDE_FILE, 'utf8'), context, { filename: DRAWING_PRELUDE_FILE });
  }

  const globals = { ...(stubDrawing ? createDrawingDefaultGlobals(context) : {}), ...options.globals };
  Object.assign(context, globals);

  if (options.prelude != null) {
    vm.runInContext(options.prelude, context, { filename: 'prelude' });
  }

  return { context, globals };
}

/**
 * コアの実行で null に置き換わった代用品を置き直す
 * DataManager の区画は $gameParty などを null で宣言し直すため
 *
 * @param {vm.Context} context コンテキスト
 * @param {object} globals コアより先に置いた代用品
 * @returns {void}
 */
function restoreNulledGlobals(context, globals) {
  for (const [name, value] of Object.entries(globals)) {
    if (context[name] === null) {
      context[name] = value;
    }
  }
}

/**
 * コアの一部とプラグインを動かす実行環境を作る
 *
 * @param {object} options 設定
 * @param {string[]} [options.classes] コアから切り出すクラス名。書く順によらず、コアでの定義順に実行する
 * @param {{file: string, from: string, to: string}[]} [options.snippets] クラス単位より細かく切り出す範囲。classes の後に実行する
 * @param {object} [options.globals] コアより先に置く代用品（Node 側で作った値）
 * @param {string} [options.prelude] コアより先にコンテキスト内で実行するコード。代用のクラスはここで定義する
 * @param {object} [options.database] $dataStates などのデータベース。DataManager.onLoad でメモ欄を meta にする
 * @param {object} [options.pluginParameters] プラグイン名からパラメータへの対応。PluginManager.setParameters で登録する
 * @param {boolean} [options.stubDrawing] 描画の土台（PIXI、Bitmap、core の Window）を代用し、ウィンドウを new で作れるようにする
 * @param {string} [options.root] リポジトリのルート
 * @returns {object} 実行環境
 */
function createCoreEnv(options = {}) {
  const root = options.root ?? findRoot();
  const stubDrawing = options.stubDrawing === true;
  const pluginParameters = options.pluginParameters ?? {};
  const database = options.database ?? {};

  const classNames = resolveClassNames(options.classes ?? [], {
    stubDrawing,
    hasParameters: Object.keys(pluginParameters).length > 0,
    hasDatabase: Object.keys(database).length > 0,
  });

  const orderedSections = selectSections(loadSections(root), classNames);
  const definedNames = new Set(orderedSections.flatMap((section) => section.names));

  const { context, globals } = prepareContext(options, stubDrawing);

  // prelude で定義した代用品も継承元として数えるため、prelude の後に確かめる
  assertParentsDefined(orderedSections, definedNames, context);

  for (const section of orderedSections) {
    vm.runInContext(section.source, context, { filename: section.filename, lineOffset: section.lineOffset });
  }

  runSnippets(context, root, options.snippets ?? []);

  // Input.initialize と TouchInput.initialize から、DOM のイベント登録を除いた初期化だけをおこなう
  for (const name of ['Input', 'TouchInput']) {
    if (definedNames.has(name)) {
      context[name].clear();
    }
  }

  restoreNulledGlobals(context, globals);

  for (const [name, parameters] of Object.entries(pluginParameters)) {
    context.PluginManager.setParameters(name, toContextValue(context, toPluginParameters(parameters)));
  }

  const env = createEnvApi(root, context);

  // DataManager の区画は $dataActors などを null で宣言するため、コアの実行後に置く
  env.setDatabase(database);

  return env;
}

/**
 * 値をコンテキスト内の JSON.parse で作り直し、コンテキスト側の Array や Object にする
 * コアの Array.prototype.contains などはコンテキスト側にだけ追加されるため
 *
 * @param {vm.Context} context 実行先のコンテキスト
 * @param {*} value 変換する値（JSON にできるもの）
 * @returns {*} コンテキスト側の値
 */
function toContextValue(context, value) {
  if (value === undefined) {
    return undefined;
  }

  return vm.runInContext('JSON.parse', context)(JSON.stringify(value));
}

/**
 * 検証スクリプトから使う実行環境の操作をまとめる
 *
 * @param {string} root リポジトリのルート
 * @param {vm.Context} context コアを実行したコンテキスト
 * @returns {object} 実行環境
 */
function createEnvApi(root, context) {
  const env = {
    root,
    context,

    /**
     * コンテキスト内でコードを実行する
     *
     * @param {string} code 実行するコード
     * @param {string} [filename] エラー表示に使う名前
     * @returns {*} 最後の式の値
     */
    run(code, filename = 'verify') {
      return vm.runInContext(code, context, { filename });
    },

    /**
     * データベースを置き換え、実際の読み込みと同じく DataManager.onLoad でメモ欄を meta にする
     *
     * @param {object} entries $dataStates などの名前から内容への対応
     * @returns {void}
     */
    setDatabase(entries) {
      const names = Object.keys(entries);

      // DataManager が無いとメモ欄が meta にならず、タグが無いものとして黙って進むため止める
      if (names.length > 0 && context.DataManager === undefined) {
        throw new Error('setDatabase には DataManager が要る。createCoreEnv の classes に DataManager を加えるか、database を渡す');
      }

      for (const name of names) {
        context[name] = toContextValue(context, entries[name]);

        if (context[name] != null) {
          context.DataManager.onLoad(context[name]);
        }
      }
    },

    /**
     * Node 側の値をコンテキスト側の配列やオブジェクトに作り直す
     *
     * @param {*} value JSON にできる値
     * @returns {*} コンテキスト側の値
     */
    toContext(value) {
      return toContextValue(context, value);
    },

    /**
     * コンテキスト側で作られた配列やオブジェクトを Node 側に作り直す
     * assert.deepStrictEqual はプロトタイプも比べるため、そのままでは中身が同じでも一致しない
     *
     * @param {*} value JSON にできる値
     * @returns {*} Node 側の値
     */
    fromContext(value) {
      return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
    },

    /**
     * プラグインを実行する。読む版の差し替えは readPluginSource を参照
     *
     * @param {string} file リポジトリのルートからの相対パス、または絶対パス
     * @param {{rev?: string, override?: boolean}} [loadOptions] 読むコミット、環境変数で差し替えるか
     * @returns {void}
     */
    loadPlugin(file, loadOptions = {}) {
      const { source, filename } = readPluginSource(file, { ...loadOptions, root });

      vm.runInContext(source, context, { filename });
    },

    /**
     * 初期化処理を通さずにインスタンスを作り、必要なプロパティだけ与える
     * stubDrawing を使っても initialize を呼べないクラス（スプライトなど）に使う
     *
     * @param {string} className クラス名
     * @param {object} [props] 与えるプロパティ
     * @returns {object} インスタンス
     */
    instance(className, props = {}) {
      return Object.assign(Object.create(context[className].prototype), props);
    },

    /**
     * 1 フレーム進める。SceneManager.updateMain と同じく入力を先に更新し、続けて updaters を順に呼ぶ
     * Input や TouchInput を globals の代用品で与えた場合も、update があれば呼ぶ
     *
     * @param {...Function} updaters ウィンドウの update など、フレームごとに呼ぶ処理
     * @returns {void}
     */
    frame(...updaters) {
      if (typeof context.Input?.update === 'function') {
        context.Input.update();
      }

      if (typeof context.TouchInput?.update === 'function') {
        context.TouchInput.update();
      }

      for (const update of updaters) {
        update();
      }
    },

    /**
     * frame を指定回数繰り返す
     *
     * @param {number} count 進めるフレーム数
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    advance(count, ...updaters) {
      for (let i = 0; i < count; i++) {
        env.frame(...updaters);
      }
    },
  };

  env.keys = createKeyboard(env);
  env.mouse = createMouse(env);
  env.touch = createTouch(env);

  return env;
}

//-----------------------------------------------------------------------------
// 入力操作

/**
 * 実物の Input のキーイベント処理にキーを渡す操作をまとめる
 *
 * @param {object} env 実行環境
 * @returns {object} キー操作
 */
function createKeyboard(env) {
  const keyCodeOf = (name) => {
    // cancel と menu は escape として扱われる（Input._isEscapeCompatible）
    const buttonName = name === 'cancel' || name === 'menu' ? 'escape' : name;
    const entry = Object.entries(env.context.Input.keyMapper).find(([, mapped]) => mapped === buttonName);

    if (entry === undefined) {
      throw new Error(`Input.keyMapper に ${name} のキーが無い`);
    }

    return Number(entry[0]);
  };

  const keyEvent = (name) => ({ keyCode: keyCodeOf(name), preventDefault() {} });

  const keyboard = {
    /**
     * キーを押す
     *
     * @param {string} name ok や left などのボタン名
     * @returns {void}
     */
    down(name) {
      env.context.Input._onKeyDown(keyEvent(name));
    },

    /**
     * キーを離す
     *
     * @param {string} name ok や left などのボタン名
     * @returns {void}
     */
    up(name) {
      env.context.Input._onKeyUp(keyEvent(name));
    },

    /**
     * キーを押して 1 フレーム進め、離して 1 フレーム進める
     * 離した後のフレームが無いと、続けて同じキーを押しても押した瞬間として扱われない
     *
     * @param {string} name ok や left などのボタン名
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    press(name, ...updaters) {
      keyboard.down(name);
      env.frame(...updaters);

      keyboard.up(name);
      env.frame(...updaters);
    },
  };

  return keyboard;
}

/**
 * 実物の TouchInput のマウスイベント処理に座標を渡す操作をまとめる
 * 座標は Graphics.pageToCanvasX などで変換されるため、Graphics の代用品には stubs.graphics() を使う
 *
 * @param {object} env 実行環境
 * @returns {object} マウス操作
 */
function createMouse(env) {
  const mouseEvent = (x, y, button = 0) => ({ pageX: x, pageY: y, button, preventDefault() {} });

  const mouse = {
    /**
     * 左ボタンを押す
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    down(x, y) {
      env.context.TouchInput._onMouseDown(mouseEvent(x, y));
    },

    /**
     * マウスを動かす
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    move(x, y) {
      env.context.TouchInput._onMouseMove(mouseEvent(x, y));
    },

    /**
     * 左ボタンを離す
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    up(x, y) {
      env.context.TouchInput._onMouseUp(mouseEvent(x, y));
    },

    /**
     * 右ボタンを押して 1 フレーム進める
     * コアは押した時点でキャンセルとして扱い、右ボタンを離す処理は無視するため、離す操作は送らない
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    rightClick(x, y, ...updaters) {
      env.context.TouchInput._onMouseDown(mouseEvent(x, y, 2));
      env.frame(...updaters);
    },

    /**
     * 左ボタンを押して 1 フレーム進め、同じ位置で離して 1 フレーム進める
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    click(x, y, ...updaters) {
      mouse.down(x, y);
      env.frame(...updaters);

      mouse.up(x, y);
      env.frame(...updaters);
    },
  };

  return mouse;
}

/**
 * 実物の TouchInput のタッチイベント処理に座標を渡す操作をまとめる
 *
 * @param {object} env 実行環境
 * @returns {object} タッチ操作
 */
function createTouch(env) {
  // 置いている指。イベントの touches には、その時点で画面に残っている指を渡す
  const touching = [];

  const touchEvent = (point) => ({
    changedTouches: [{ pageX: point.x, pageY: point.y }],
    touches: touching.map(({ x, y }) => ({ pageX: x, pageY: y })),
    preventDefault() {},
  });

  const touch = {
    /**
     * 指を置く。すでに置いている指があれば 2 本目以降として扱われ、コアではキャンセル操作になる
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    start(x, y) {
      const point = { x, y };
      touching.push(point);

      env.context.TouchInput._onTouchStart(touchEvent(point));
    },

    /**
     * 最後に置いた指を動かす。指を置いていなければ、その位置での移動として渡す
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    move(x, y) {
      const point = touching.at(-1);

      if (point !== undefined) {
        point.x = x;
        point.y = y;
      }

      env.context.TouchInput._onTouchMove(touchEvent({ x, y }));
    },

    /**
     * 最後に置いた指を離す。touches に離した指を含めないよう、先に取り除く
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    end(x, y) {
      touching.pop();

      env.context.TouchInput._onTouchEnd(touchEvent({ x, y }));
    },

    /**
     * 指を置いて 1 フレーム進め、同じ位置で離して 1 フレーム進める
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    tap(x, y, ...updaters) {
      touch.start(x, y);
      env.frame(...updaters);

      touch.end(x, y);
      env.frame(...updaters);
    },
  };

  return touch;
}

//-----------------------------------------------------------------------------
// データの雛形

// 使用効果と特徴のコード（Game_Action.EFFECT_*, Game_BattlerBase.TRAIT_* と同じ値）
const codes = {
  EFFECT_RECOVER_HP: 11,
  EFFECT_RECOVER_MP: 12,
  EFFECT_GAIN_TP: 13,
  EFFECT_ADD_STATE: 21,
  EFFECT_REMOVE_STATE: 22,
  TRAIT_XPARAM: 22,
  TRAIT_SPARAM: 23,
  TRAIT_ATTACK_ELEMENT: 31,
};

/**
 * アイテムとスキルのダメージ欄。一部の項目だけ上書きしても、残りは既定値になる
 *
 * @param {object} [overrides] 上書きする項目
 * @returns {object} ダメージ欄
 */
function damage(overrides = {}) {
  return { critical: false, elementId: 0, formula: '0', type: 0, variance: 20, ...overrides };
}

// データベースの 1 件分。エディタで新規作成したときの値を既定にし、必要な項目だけ上書きする
const data = {
  state: (overrides = {}) => ({
    id: 1, name: '', iconIndex: 0, autoRemovalTiming: 0, chanceByDamage: 100, maxTurns: 1, minTurns: 1,
    message1: '', message2: '', message3: '', message4: '', messageType: 1, motion: 0, note: '', overlay: 0,
    priority: 50, releaseByDamage: false, removeAtBattleEnd: false, removeByDamage: false, removeByRestriction: false,
    removeByWalking: false, restriction: 0, stepsToRemove: 100, traits: [],
    ...overrides,
  }),

  item: (overrides = {}) => ({
    id: 1, name: '', animationId: 0, consumable: true, description: '', effects: [],
    hitType: 0, iconIndex: 0, itypeId: 1, note: '', occasion: 0, price: 0, repeats: 1, scope: 7, speed: 0,
    successRate: 100, tpGain: 0,
    ...overrides,
    damage: damage(overrides.damage),
  }),

  skill: (overrides = {}) => ({
    id: 1, name: '', animationId: -1, description: '', effects: [], hitType: 0, iconIndex: 0, message1: '',
    message2: '', messageType: 1, mpCost: 0, note: '', occasion: 1, repeats: 1, requiredWtypeId1: 0,
    requiredWtypeId2: 0, scope: 1, speed: 0, stypeId: 1, successRate: 100, tpCost: 0, tpGain: 0,
    ...overrides,
    damage: damage(overrides.damage),
  }),

  enemy: (overrides = {}) => ({
    id: 1, name: '', battlerHue: 0, battlerName: '', dropItems: [], exp: 0, gold: 0, note: '',
    actions: [{ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 }],
    params: [200, 0, 30, 30, 30, 30, 30, 30],
    traits: [
      // 命中率 95%、回避率 5%、攻撃時属性 物理
      { code: codes.TRAIT_XPARAM, dataId: 0, value: 0.95 },
      { code: codes.TRAIT_XPARAM, dataId: 1, value: 0.05 },
      { code: codes.TRAIT_ATTACK_ELEMENT, dataId: 1, value: 0 },
    ],
    ...overrides,
  }),

  /**
   * $dataSystem のうち、用語（TextManager）が参照する部分
   * 文言は仮のもの。検証で文言を比べる場合は overrides.terms.messages で与える
   *
   * @param {object} [overrides] terms.messages などの上書き
   * @returns {object} $dataSystem の代用品
   */
  system: (overrides = {}) => ({
    ...overrides,
    terms: {
      basic: ['レベル', 'Lv', 'ＨＰ', 'HP', 'ＭＰ', 'MP', 'ＴＰ', 'TP', '経験値', 'EXP'],
      commands: Array(26).fill(''),
      params: ['最大ＨＰ', '最大ＭＰ', '攻撃力', '防御力', '魔法力', '魔法防御', '敏捷性', '運', '命中率', '回避率'],
      ...overrides.terms,
      messages: {
        actorGain: '%1の%2が %3 増えた！',
        actorLoss: '%1の%2が %3 減った！',
        enemyGain: '%1の%2が %3 増えた！',
        enemyLoss: '%1の%2が %3 減った！',
        actorDamage: '%1は %2 のダメージを受けた！',
        actorNoDamage: '%1はダメージを受けていない！',
        enemyDamage: '%1に %2 のダメージを与えた！',
        enemyNoDamage: '%1にダメージを与えられない！',
        alwaysDash: '常時ダッシュ',
        commandRemember: 'コマンド記憶',
        touchUI: 'タッチUI',
        bgmVolume: 'BGM 音量',
        bgsVolume: 'BGS 音量',
        meVolume: 'ME 音量',
        seVolume: 'SE 音量',
        ...overrides.terms?.messages,
      },
    },
  }),
};

module.exports = { createCoreEnv, readPluginSource, findRoot, stubs, data, codes };

//-----------------------------------------------------------------------------
// コマンドライン

/**
 * list コマンド: 切り出せるクラス名をコアスクリプトの種類ごとに表示する
 *
 * @param {string} [fileFilter] core や objects など。省略するとすべて
 * @returns {void}
 */
function printClassNames(fileFilter) {
  const classNamesByFile = new Map();

  for (const [name, section] of loadSections(findRoot())) {
    if (fileFilter !== undefined && section.file !== fileFilter) {
      continue;
    }

    const classNames = classNamesByFile.get(section.file) ?? [];
    classNames.push(name);
    classNamesByFile.set(section.file, classNames);
  }

  for (const [file, classNames] of classNamesByFile) {
    console.log(`${file}: ${classNames.join(' ')}`);
  }
}

if (require.main === module) {
  const [command, fileFilter] = process.argv.slice(2);
  const isValidFilter = fileFilter === undefined || CORE_FILES.includes(fileFilter);

  if (command === 'list' && isValidFilter) {
    printClassNames(fileFilter);
  } else {
    console.log(`使い方: node mz_core_env.cjs list [${CORE_FILES.join('|')}]`);
  }
}
