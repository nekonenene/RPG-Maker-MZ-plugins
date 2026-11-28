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
// 使い方は同じディレクトリの ../SKILL.md を参照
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

/**
 * mz_scripts/rmmz_core.js がある階層を、このファイルの位置から上へ探す
 *
 * @param {string} start 探し始めるディレクトリ
 * @returns {string} リポジトリのルート
 */
function findRoot(start = __dirname) {
  let dir = path.resolve(start);

  for (;;) {
    if (fs.existsSync(path.join(dir, 'mz_scripts', 'rmmz_core.js'))) {
      return dir;
    }

    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(`mz_scripts/rmmz_core.js が ${start} より上の階層に見つからない。root を指定するか、コアスクリプトを mz_scripts/ に置く`);
    }

    dir = parent;
  }
}

// stubDrawing で使う描画の土台の代用品。コンテキスト内で実行する
// 大きさ、座標、開閉、カーソル位置の計算はコアの Window と同じにし、描画は Bitmap の calls に記録するだけにする
const DRAWING_PRELUDE = `
var PIXI = {
  Container: function() {},
  Point: function(x, y) {
    this.x = x || 0;
    this.y = y || 0;
  },
  Rectangle: function(x, y, width, height) {
    this.x = x || 0;
    this.y = y || 0;
    this.width = width || 0;
    this.height = height || 0;
  },
};
PIXI.Point.prototype.set = function(x, y) {
  this.x = x || 0;
  this.y = y === undefined ? this.x : y;
};
PIXI.Rectangle.prototype.contains = function(x, y) {
  return this.width > 0 && this.height > 0 &&
    x >= this.x && x < this.x + this.width && y >= this.y && y < this.y + this.height;
};

function __mzVerifyRecorder(target) {
  const calls = [];
  return new Proxy(target, {
    get(object, property) {
      if (property === 'calls') {
        return calls;
      }
      if (property in object) {
        return object[property];
      }
      if (typeof property === 'symbol' || property === 'then') {
        return undefined;
      }
      return (...args) => {
        calls.push([property, ...args]);
      };
    },
  });
}

function Bitmap(width, height) {
  this.width = Math.max(width || 0, 1);
  this.height = Math.max(height || 0, 1);
  this.fontFace = 'sans-serif';
  this.fontSize = 16;
  this.fontBold = false;
  this.fontItalic = false;
  this.textColor = '#ffffff';
  this.outlineColor = 'rgba(0, 0, 0, 0.5)';
  this.outlineWidth = 3;
  this.paintOpacity = 255;
  this.smooth = true;
  this.calls = [];
  this.context = __mzVerifyRecorder({ globalAlpha: 1 });
  this.baseTexture = __mzVerifyRecorder({});
}
for (const name of ['blt', 'clear', 'clearRect', 'fillRect', 'fillAll', 'gradientFillRect', 'strokeRect', 'drawCircle', 'drawText', 'resize']) {
  Bitmap.prototype[name] = function(...args) {
    this.calls.push([name, ...args]);
  };
}
Bitmap.prototype.measureTextWidth = function(text) {
  // 文字幅は概算。フォントによる違いは確かめられない
  return String(text).length * this.fontSize;
};
Bitmap.prototype.isReady = function() {
  return true;
};
Bitmap.prototype.isError = function() {
  return false;
};
Bitmap.prototype.addLoadListener = function(listener) {
  listener(this);
};
Bitmap.prototype.destroy = function() {};

function Window() {
  this.initialize(...arguments);
}
Window.prototype = Object.create(PIXI.Container.prototype);
Window.prototype.constructor = Window;
Window.prototype.initialize = function() {
  this.x = 0;
  this.y = 0;
  this.visible = true;
  this.children = [];
  this._innerChildren = [];
  this._width = 0;
  this._height = 0;
  this._cursorRect = new Rectangle();
  this._openness = 255;
  this._animationCount = 0;
  this._padding = 12;
  this._margin = 4;
  this._colorTone = [0, 0, 0, 0];
  this.windowskin = null;
  this.contents = null;
  this.contentsBack = null;
  this.opacity = 255;
  this.backOpacity = 255;
  this.contentsOpacity = 255;
  this.origin = new Point();
  this.active = true;
  this.frameVisible = true;
  this.cursorVisible = true;
  this.downArrowVisible = false;
  this.upArrowVisible = false;
  this.pause = false;
};
for (const name of ['width', 'height', 'padding', 'margin']) {
  Object.defineProperty(Window.prototype, name, {
    get: function() {
      return this['_' + name];
    },
    set: function(value) {
      this['_' + name] = value;
    },
    configurable: true,
  });
}
Object.defineProperty(Window.prototype, 'openness', {
  get: function() {
    return this._openness;
  },
  set: function(value) {
    this._openness = value.clamp(0, 255);
  },
  configurable: true,
});
Object.defineProperty(Window.prototype, 'innerWidth', {
  get: function() {
    return Math.max(0, this._width - this._padding * 2);
  },
  configurable: true,
});
Object.defineProperty(Window.prototype, 'innerHeight', {
  get: function() {
    return Math.max(0, this._height - this._padding * 2);
  },
  configurable: true,
});
Object.defineProperty(Window.prototype, 'innerRect', {
  get: function() {
    return new Rectangle(this._padding, this._padding, this.innerWidth, this.innerHeight);
  },
  configurable: true,
});
// 親（ウィンドウレイヤー）は画面の左上にあり、拡大縮小しないものとして画面座標をウィンドウ内の座標に直す
Object.defineProperty(Window.prototype, 'worldTransform', {
  get: function() {
    return { applyInverse: (point) => new Point(point.x - this.x, point.y - this.y) };
  },
  configurable: true,
});
Window.prototype.update = function() {
  if (this.active) {
    this._animationCount++;
  }
  for (const child of this.children) {
    if (child.update) {
      child.update();
    }
  }
};
Window.prototype.move = function(x, y, width, height) {
  this.x = x || 0;
  this.y = y || 0;
  this._width = width || 0;
  this._height = height || 0;
};
Window.prototype.isOpen = function() {
  return this._openness >= 255;
};
Window.prototype.isClosed = function() {
  return this._openness <= 0;
};
Window.prototype.setCursorRect = function(x, y, width, height) {
  this._cursorRect.x = Math.floor(x || 0);
  this._cursorRect.y = Math.floor(y || 0);
  this._cursorRect.width = Math.floor(width || 0);
  this._cursorRect.height = Math.floor(height || 0);
};
Window.prototype.moveCursorBy = function(x, y) {
  this._cursorRect.x += x;
  this._cursorRect.y += y;
};
Window.prototype.moveInnerChildrenBy = function(x, y) {
  for (const child of this._innerChildren) {
    child.x += x;
    child.y += y;
  }
};
Window.prototype.setTone = function(r, g, b) {
  this._colorTone = [r, g, b, 0];
};
Window.prototype.addChild = function(child) {
  this.children.push(child);
  return child;
};
Window.prototype.addChildToBack = Window.prototype.addChild;
Window.prototype.addInnerChild = function(child) {
  this._innerChildren.push(child);
  return child;
};
Window.prototype.removeChild = function(child) {
  this.children = this.children.filter((item) => item !== child);
  return child;
};
Window.prototype.destroy = function() {};
`;

// stubDrawing で、ウィンドウの初期化が参照するものの既定の代用品。globals で与えたものが優先する
const DRAWING_DEFAULT_GLOBALS = () => ({
  $gameSystem: {
    windowPadding: () => 12,
    windowOpacity: () => 192,
    windowTone: () => [0, 0, 0],
    mainFontFace: () => 'rmmz-mainfont',
    numberFontFace: () => 'rmmz-numberfont',
    mainFontSize: () => 26,
  },
  ImageManager: stubs.recorder({ loadSystem: () => null, loadFace: () => null, loadCharacter: () => null }),
  ColorManager: stubs.recorder(),
});

const sectionCache = new Map();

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

  const sections = new Map();

  CORE_FILES.forEach((file, fileIndex) => {
    const filename = path.join(root, 'mz_scripts', `rmmz_${file}.js`);
    const lines = fs.readFileSync(filename, 'utf8').split('\n');
    let start = 0;

    const addSection = (end) => {
      const source = lines.slice(start, end).join('\n');
      const names = [...source.matchAll(DEFINITION_PATTERN)].map((match) => match[1]);

      // rmmz_core.js の先頭区画は Array や Number などの標準オブジェクトへの追加
      if (names.length === 0 && /prototype\.\w+ = function/.test(source)) {
        names.push(file === 'core' ? 'JsExtensions' : `${file}#${start + 1}`);
      }

      const section = { file, fileIndex, filename, lineOffset: start, source, names };
      for (const name of names) {
        sections.set(name, section);
      }
    };

    lines.forEach((line, index) => {
      if (SECTION_SEPARATOR.test(line)) {
        addSection(index);
        start = index;
      }
    });

    addSection(lines.length);
  });

  sectionCache.set(root, sections);

  return sections;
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
 * プラグインのソースを読む。修正前のコードなど別の版で検証するときは、次の順で読む先を差し替える
 * 1. 環境変数 MZ_VERIFY_SOURCE: そのパスのファイル（未コミットの修正前のコピーや、わざと壊したコピー）
 * 2. 引数 rev か環境変数 MZ_VERIFY_REV: そのコミットの file を git show で読む
 *
 * @param {string} file リポジトリのルートからの相対パス、または絶対パス
 * @param {{root?: string, rev?: string}} options ルートと読むコミット
 * @returns {string} プラグインのソース
 */
function pluginSource(file, options = {}) {
  const root = options.root ?? findRoot();
  const rev = options.rev ?? process.env.MZ_VERIFY_REV;
  const replacement = process.env.MZ_VERIFY_SOURCE;

  if (replacement != null && replacement !== '') {
    return fs.readFileSync(path.resolve(replacement), 'utf8');
  }

  if (rev != null && rev !== '') {
    const relative = path.isAbsolute(file) ? path.relative(root, file) : file;

    return execFileSync('git', ['show', `${rev}:${relative.split(path.sep).join('/')}`], { cwd: root, encoding: 'utf8' });
  }

  return fs.readFileSync(path.resolve(root, file), 'utf8');
}

/**
 * コアの一部とプラグインを動かす実行環境を作る
 *
 * @param {object} options 設定
 * @param {string[]} [options.classes] コアから切り出すクラス名。コアでの定義順に実行する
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
  const sections = loadSections(root);
  const pluginParameters = options.pluginParameters ?? {};
  const database = options.database ?? {};

  const classNames = new Set(['JsExtensions', ...(options.classes ?? [])]);
  if (Object.keys(pluginParameters).length > 0) {
    classNames.add('PluginManager');
  }

  if (Object.keys(database).length > 0) {
    classNames.add('DataManager');
  }

  if (options.stubDrawing === true) {
    for (const name of ['Window', 'Bitmap']) {
      if (classNames.has(name)) {
        throw new Error(`stubDrawing は ${name} を代用するため、classes に ${name} を入れない`);
      }
    }

    // Point と Rectangle は PIXI の代用品を継承元にして実物を使う
    classNames.add('Point');
    classNames.add('Rectangle');
  }

  const selected = new Set();
  for (const name of classNames) {
    const section = sections.get(name);
    if (section === undefined) {
      throw new Error(`コアスクリプトに ${name} の区画が見つからない。node mz_core_env.cjs list で名前を確かめる`);
    }

    selected.add(section);
  }

  // ブラウザの window と navigator は、入力処理が参照する最小限だけ用意する
  const context = vm.createContext({ console, navigator: {} });
  context.window = context;
  const globals = { ...(options.stubDrawing === true ? DRAWING_DEFAULT_GLOBALS() : {}), ...options.globals };
  Object.assign(context, globals);

  if (options.stubDrawing === true) {
    vm.runInContext(DRAWING_PRELUDE, context, { filename: 'stubDrawing' });
  }

  if (options.prelude != null) {
    vm.runInContext(options.prelude, context, { filename: 'prelude' });
  }

  const ordered = [...selected].sort((a, b) => a.fileIndex - b.fileIndex || a.lineOffset - b.lineOffset);
  const defined = new Set(ordered.flatMap((section) => section.names));

  // 継承元が無いと Object.create(undefined.prototype) で分かりにくいエラーになるため先に確かめる
  for (const section of ordered) {
    for (const [, child, parent] of section.source.matchAll(INHERITANCE_PATTERN)) {
      const parentRoot = parent.split('.')[0];
      if (defined.has(parentRoot) === false && context[parentRoot] === undefined) {
        throw new Error(`${child} は ${parent} を継承している。classes に ${parentRoot} を加えるか、prelude で代用品を定義する`);
      }
    }
  }

  for (const section of ordered) {
    vm.runInContext(section.source, context, { filename: section.filename, lineOffset: section.lineOffset });
  }

  for (const { file, from, to } of options.snippets ?? []) {
    const filename = path.join(root, 'mz_scripts', `rmmz_${file}.js`);
    const source = fs.readFileSync(filename, 'utf8');
    const start = source.indexOf(from);
    const end = source.indexOf(to, start + from.length);
    if (start < 0 || end < 0) {
      throw new Error(`rmmz_${file}.js に「${from}」から「${to}」までの範囲が見つからない`);
    }

    const lineOffset = source.slice(0, start).split('\n').length - 1;
    vm.runInContext(source.slice(start, end), context, { filename, lineOffset });
  }

  // 起動時の Input.initialize と TouchInput.initialize のうち、DOM のイベント登録を除いた状態の初期化
  for (const name of ['Input', 'TouchInput']) {
    if (defined.has(name)) {
      context[name].clear();
    }
  }

  // DataManager の区画は $gameParty などを null で宣言するため、代用品を置き直す
  for (const [name, value] of Object.entries(globals)) {
    if (context[name] === null) {
      context[name] = value;
    }
  }

  for (const [name, parameters] of Object.entries(pluginParameters)) {
    const stringified = Object.fromEntries(Object.entries(parameters).map(([key, value]) => {
      // 実際のプラグインパラメータは文字列で届き、構造体や配列は JSON 文字列になる
      return [key, typeof value === 'string' ? value : JSON.stringify(value)];
    }));
    context.PluginManager.setParameters(name, toContextValue(context, stringified));
  }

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
      for (const [name, value] of Object.entries(entries)) {
        context[name] = toContextValue(context, value);
        if (context.DataManager !== undefined && context[name] != null) {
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
     * プラグインを実行する。修正前のコードは rev か環境変数 MZ_VERIFY_REV で指定する
     *
     * @param {string} file リポジトリのルートからの相対パス、または絶対パス
     * @param {{rev?: string}} [loadOptions] 読むコミット
     * @returns {void}
     */
    loadPlugin(file, loadOptions = {}) {
      const source = pluginSource(file, { root, rev: loadOptions.rev });
      vm.runInContext(source, context, { filename: path.resolve(root, file) });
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

  // DataManager の区画は $dataActors などを null で宣言するため、コアの実行後に置く
  env.setDatabase(database);

  return env;
}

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
  const event = (name) => ({ keyCode: keyCodeOf(name), preventDefault() {} });

  return {
    down(name) {
      env.context.Input._onKeyDown(event(name));
    },
    up(name) {
      env.context.Input._onKeyUp(event(name));
    },

    /**
     * キーを押して 1 フレーム進め、離す
     *
     * @param {string} name ok や left などのボタン名
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    press(name, ...updaters) {
      this.down(name);
      env.frame(...updaters);
      this.up(name);
    },
  };
}

/**
 * 実物の TouchInput のマウスイベント処理に座標を渡す操作をまとめる
 * 座標は Graphics.pageToCanvasX などで変換されるため、Graphics の代用品には stubs.graphics() を使う
 *
 * @param {object} env 実行環境
 * @returns {object} マウス操作
 */
function createMouse(env) {
  const event = (x, y, button = 0) => ({ pageX: x, pageY: y, button, preventDefault() {} });

  return {
    down(x, y) {
      env.context.TouchInput._onMouseDown(event(x, y));
    },
    move(x, y) {
      env.context.TouchInput._onMouseMove(event(x, y));
    },
    up(x, y) {
      env.context.TouchInput._onMouseUp(event(x, y));
    },
    rightClick(x, y) {
      env.context.TouchInput._onMouseDown(event(x, y, 2));
    },

    /**
     * 押して 1 フレーム進め、同じ位置で離して 1 フレーム進める
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @param {...Function} updaters フレームごとに呼ぶ処理
     * @returns {void}
     */
    click(x, y, ...updaters) {
      this.down(x, y);
      env.frame(...updaters);
      this.up(x, y);
      env.frame(...updaters);
    },
  };
}

/**
 * 実物の TouchInput のタッチイベント処理に座標を渡す操作をまとめる
 *
 * @param {object} env 実行環境
 * @returns {object} タッチ操作
 */
function createTouch(env) {
  const touching = [];
  const event = (point) => ({
    changedTouches: [{ pageX: point.x, pageY: point.y }],
    touches: touching.map(({ x, y }) => ({ pageX: x, pageY: y })),
    preventDefault() {},
  });

  return {
    /**
     * 指を置く。すでに置いている指があれば 2 本目以降として扱われ、コアではキャンセルになる
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    start(x, y) {
      const point = { x, y };
      touching.push(point);
      env.context.TouchInput._onTouchStart(event(point));
    },
    move(x, y) {
      const point = touching.at(-1) ?? { x, y };
      Object.assign(point, { x, y });
      env.context.TouchInput._onTouchMove(event(point));
    },

    /**
     * 最後に置いた指を離す
     *
     * @param {number} x キャンバス上の X 座標
     * @param {number} y キャンバス上の Y 座標
     * @returns {void}
     */
    end(x, y) {
      touching.pop();
      env.context.TouchInput._onTouchEnd(event({ x, y }));
    },
    tap(x, y, ...updaters) {
      this.start(x, y);
      env.frame(...updaters);
      this.end(x, y);
      env.frame(...updaters);
    },
  };
}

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
   * 戻り値が必要なメソッドは overrides で与える
   *
   * @param {object} [overrides] 中身を与えるメソッドやプロパティ
   * @returns {Proxy} 代用品。calls に [メソッド名, ...引数] が記録される
   */
  recorder(overrides = {}) {
    const calls = [];

    return new Proxy(overrides, {
      get(target, property) {
        if (property === 'calls') {
          return calls;
        }

        if (property in target) {
          const value = target[property];

          return typeof value === 'function'
            ? (...args) => {
              calls.push([property, ...args]);

              return value(...args);
            }
            : value;
        }

        // Promise と誤認されないよう then などの記号は持たない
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

const damage = (overrides = {}) => ({ critical: false, elementId: 0, formula: '0', type: 0, variance: 20, ...overrides });

// データベースの 1 件分。エディタで新規作成したときの値を既定にし、必要な項目だけ上書きする
const data = {
  state: (overrides = {}) => ({
    id: 1, name: '', iconIndex: 0, autoRemovalTiming: 0, chanceByDamage: 100, maxTurns: 1, minTurns: 1,
    message1: '', message2: '', message3: '', message4: '', messageType: 1, motion: 0, note: '', overlay: 0,
    priority: 50, releaseByDamage: false, removeAtBattleEnd: false, removeByDamage: false, removeByRestriction: false,
    removeByWalking: false, restriction: 0, stepsToRemove: 100, traits: [], ...overrides,
  }),
  item: (overrides = {}) => ({
    id: 1, name: '', animationId: 0, consumable: true, description: '', effects: [],
    hitType: 0, iconIndex: 0, itypeId: 1, note: '', occasion: 0, price: 0, repeats: 1, scope: 7, speed: 0,
    successRate: 100, tpGain: 0, ...overrides, damage: damage(overrides.damage),
  }),
  skill: (overrides = {}) => ({
    id: 1, name: '', animationId: -1, description: '', effects: [], hitType: 0, iconIndex: 0, message1: '',
    message2: '', messageType: 1, mpCost: 0, note: '', occasion: 1, repeats: 1, requiredWtypeId1: 0,
    requiredWtypeId2: 0, scope: 1, speed: 0, stypeId: 1, successRate: 100, tpCost: 0, tpGain: 0,
    ...overrides, damage: damage(overrides.damage),
  }),
  enemy: (overrides = {}) => ({
    id: 1, name: '', actions: [{ conditionParam1: 0, conditionParam2: 0, conditionType: 0, rating: 5, skillId: 1 }],
    battlerHue: 0, battlerName: '', dropItems: [], exp: 0, gold: 0, note: '',
    params: [200, 0, 30, 30, 30, 30, 30, 30],
    traits: [{ code: 22, dataId: 0, value: 0.95 }, { code: 22, dataId: 1, value: 0.05 }, { code: 31, dataId: 1, value: 0 }],
    ...overrides,
  }),

  /**
   * $dataSystem のうち、用語（TextManager）が参照する部分
   * 文言は仮のもの。検証で文言を比べる場合は messages で与える
   *
   * @param {object} [overrides] terms.messages などの上書き
   * @returns {object} $dataSystem の代用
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

// 使用効果と特徴のコード（Game_Action.EFFECT_*, Game_BattlerBase.TRAIT_* と同じ値）
const codes = {
  EFFECT_RECOVER_HP: 11, EFFECT_RECOVER_MP: 12, EFFECT_GAIN_TP: 13, EFFECT_ADD_STATE: 21, EFFECT_REMOVE_STATE: 22,
  TRAIT_XPARAM: 22, TRAIT_SPARAM: 23, TRAIT_ATTACK_ELEMENT: 31,
};

module.exports = { createCoreEnv, pluginSource, findRoot, stubs, data, codes };

if (require.main === module) {
  const [command, file] = process.argv.slice(2);

  if (command === 'list') {
    const byFile = new Map();
    for (const [name, section] of loadSections(findRoot())) {
      if (file === undefined || section.file === file) {
        byFile.set(section.file, [...(byFile.get(section.file) ?? []), name]);
      }
    }

    for (const [name, classes] of byFile) {
      console.log(`${name}: ${classes.join(' ')}`);
    }
  } else {
    console.log('使い方: node mz_core_env.cjs list [core|managers|objects|scenes|sprites|windows]');
  }
}
