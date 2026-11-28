// HTN_OptionArrows の検証（入力系の例）
// node .claude/skills/mz-core-verify/examples/verify_option_arrows.cjs
//
// プラグインが main に無いブランチでは、読み込む版を指定する
//   MZ_VERIFY_REV=nekonenene/bakekujira node ...
// 修正前の版で失敗することを確かめる（2 本指キャンセルの修正 6d43cbc の直前）
//   MZ_VERIFY_REV=6d43cbc^ node ...

'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCoreEnv, stubs } = require('../scripts/mz_core_env.cjs');

const PLUGIN = 'my_plugins/HTN_OptionArrows/HTN_OptionArrows.js';

// PIXI は Point と Rectangle の継承元だけ代用する。contains は PIXI の判定と同じ
const PRELUDE = `
var PIXI = {
  Point: function(x = 0, y = 0) { this.x = x; this.y = y; },
  Rectangle: function(x = 0, y = 0, width = 0, height = 0) {
    this.x = x; this.y = y; this.width = width; this.height = height;
  },
};
PIXI.Point.prototype.set = function(x, y = x) { this.x = x; this.y = y; };
PIXI.Rectangle.prototype.contains = function(x, y) {
  return this.width > 0 && this.height > 0 &&
    x >= this.x && x < this.x + this.width && y >= this.y && y < this.y + this.height;
};
function Window() {}
Window.prototype.isOpen = function() { return this._openness >= 255; };
function Scene_MenuBase() {}
`;

/**
 * オプション画面のウィンドウを、描画と開閉だけ代用して作る
 *
 * @param {object} [parameters] プラグインパラメータ
 * @returns {object} 実行環境と操作
 */
function setup(parameters = {}) {
  const config = { alwaysDash: false, bgmVolume: 80, seVolume: 20 };
  const sound = stubs.recorder();
  const env = createCoreEnv({
    // 代用しない: 入力、選択・スクロール・決定の流れ、オプション項目の値の変更
    classes: [
      'Point', 'Rectangle', 'Input', 'TouchInput',
      'Window_Base', 'Window_Scrollable', 'Window_Selectable', 'Window_Command', 'Window_Options', 'Scene_Options',
    ],
    // 代用する: PIXI と Window（描画の土台）、効果音、色、設定の保存先
    prelude: PRELUDE,
    globals: {
      Graphics: stubs.graphics(),
      SoundManager: sound,
      ColorManager: stubs.recorder(),
      ConfigManager: config,
    },
    pluginParameters: { HTN_OptionArrows: parameters },
  });

  // Window_Base.update は開閉と色調のフレーム処理なので、何もしない処理に置き換える
  env.run('Window_Base.prototype.update = function() {};');
  env.loadPlugin(PLUGIN);

  const { Point, Rectangle } = env.context;
  const win = env.instance('Window_Options', {
    x: 100, y: 40, padding: 12, innerWidth: 456, innerHeight: 230,
    active: true, visible: true, _openness: 255, _index: 0, _handlers: {}, cursorVisible: true,
    _scrollX: 0, _scrollY: 0, _scrollBaseX: 0, _scrollBaseY: 0, origin: new Point(0, 0),
    contents: stubs.recorder({ context: stubs.recorder({ globalAlpha: 1 }), baseTexture: stubs.recorder() }),
    contentsBack: stubs.recorder(),
    setCursorRect() {},
  });
  win.innerRect = new Rectangle(win.padding, win.padding, win.innerWidth, win.innerHeight);
  win.worldTransform = { applyInverse: (point) => new Point(point.x - win.x, point.y - win.y) };
  win.clearScrollStatus();
  win.clearCommandList();
  win.addCommand('Dash', 'alwaysDash');
  win.addCommand('BGM', 'bgmVolume');
  win.addCommand('SE', 'seVolume');

  const update = () => win.update();

  /**
   * 行の部位の中心を画面座標で返す。left と right は値の欄の左右の矢印
   *
   * @param {number} row 行
   * @param {string} part name, left, right
   * @returns {number[]} 画面座標
   */
  const at = (row, part) => {
    const line = win.itemLineRect(row);
    const lineRight = line.x + line.width;
    const x = { name: line.x + 10, left: lineRight - win.statusWidth() - 60, right: lineRight - 20 }[part];
    const y = line.y + line.height / 2;

    return [win.x + win.padding + x - win.origin.x, win.y + win.padding + y - win.origin.y];
  };
  const cursorSounds = () => sound.calls.filter(([name]) => name === 'playCursor').length;

  return { env, config, sound, win, update, at, cursorSounds };
}

test('値の欄の矢印をクリックすると、その行が選ばれて 1 段階変わる', () => {
  const { env, config, win, update, at, cursorSounds } = setup();

  env.mouse.click(...at(1, 'left'), update);
  assert.equal(win.index(), 1);
  assert.equal(config.bgmVolume, 60);

  env.mouse.click(...at(1, 'right'), update);
  env.mouse.click(...at(1, 'right'), update);
  assert.equal(config.bgmVolume, 100);
  assert.equal(cursorSounds(), 3, '値の変更ごとに 1 回。行の選択の音は重ねない');

  env.mouse.click(...at(1, 'right'), update);
  assert.equal(config.bgmVolume, 100, '100% の右矢印では変わらず、0% にも戻らない');

  env.mouse.click(...at(0, 'right'), update);
  assert.equal(config.alwaysDash, true, 'ON/OFF の項目は右で ON');
});

test('長押しすると、TouchInput のリピート間隔（24 フレーム後から 6 フレームごと）で値が変わる', () => {
  const { env, config, win, update, at } = setup();
  win.select(1);
  config.bgmVolume = 0;

  env.mouse.down(...at(1, 'right'));
  env.frame(update);
  assert.equal(config.bgmVolume, 20, '押した直後に 1 回');

  env.advance(22, update);
  assert.equal(config.bgmVolume, 20);
  env.frame(update);
  assert.equal(config.bgmVolume, 40, '押下から 24 フレーム目で 2 回目');
  env.advance(6, update);
  assert.equal(config.bgmVolume, 60);

  env.mouse.up(...at(1, 'right'));
  env.frame(update);
  assert.equal(config.bgmVolume, 60, '離したときに決定として扱われない');
});

test('キーボードの左右と決定は標準の操作のまま', () => {
  const { env, config, win, update } = setup();
  win.select(1);

  env.keys.press('left', update);
  assert.equal(config.bgmVolume, 60);
  env.keys.press('right', update);
  assert.equal(config.bgmVolume, 80);

  config.bgmVolume = 100;
  env.keys.press('ok', update);
  assert.equal(config.bgmVolume, 100, '既定の OkAction（stopAtLimit）では 100% から 0% に戻らない');
});

test('OkAction が loop なら、100% で決定すると標準どおり 0% に戻る', () => {
  const { env, config, win, update } = setup({ OkAction: 'loop' });
  win.select(1);
  config.bgmVolume = 100;

  env.keys.press('ok', update);
  assert.equal(config.bgmVolume, 0);
});

test('値の欄を押したまま 2 本目の指でタップすると、押す前の値に戻して画面を閉じる', () => {
  const { env, config, sound, win, update, at } = setup();
  const saved = [];
  win.setHandler('cancel', () => saved.push({ ...config }));
  win.select(1);

  env.touch.start(...at(1, 'left'));
  env.frame(update);
  assert.equal(config.bgmVolume, 60, '1 本目の指で値が下がる');

  env.touch.start(...at(2, 'name'));
  env.frame(update);

  assert.deepEqual(sound.calls.filter(([name]) => name === 'playCancel'), [['playCancel']]);
  assert.equal(win.active, false);
  assert.equal(saved.length, 1, 'キャンセルの処理が 1 回呼ばれる');
  assert.equal(saved[0].bgmVolume, 80, '画面を閉じる（設定を保存する）時点で押す前の値に戻っている');
});
