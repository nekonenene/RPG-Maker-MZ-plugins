// --------------------------------------------------------------------------
//
// HTN_OptionArrows.js
//
// Copyright (c) 2026 hatonekoe
// This software is released under the MIT License.
// https://opensource.org/license/mit
//
// 2026/11/28 v1.0.0 First release
//
// --------------------------------------------------------------------------

/*:
 * @target MZ
 * @plugindesc Adds tappable and clickable arrows to change values on the options screen (v1.0.0)
 * @author hatonekoe - https://hato-neko.x0.com
 * @url https://github.com/nekonenene/RPG-Maker-MZ-plugins/tree/main/my_plugins/HTN_OptionArrows
 *
 * @param OkAction
 * @text OK action
 * @desc For volume and ON/OFF options, sets the action when you press OK or tap or click the selected row outside the arrows’ tap and click areas.
 * @type select
 * @default stopAtLimit
 * @option Stop at the limit
 * @value stopAtLimit
 * @option Loop
 * @value loop
 * @option Keep the current value
 * @value none
 *
 * @help
 * Enable this plugin in the Plugin Manager to add arrows to volume and ON/OFF
 * options. Other options use their original display and controls.
 *
 * Tap or click the left arrow to decrease the value by one step or the right
 * arrow to increase it by one step. You can also tap or click the area around
 * each arrow. Tapping or clicking an arrow also selects its option. Volume
 * stops at 0% or 100% when using the arrows. For ON/OFF options, the left arrow
 * sets OFF and the right arrow sets ON. When the value reaches its limit in
 * one direction, the corresponding arrow dims and leaves the value unchanged
 * when pressed.
 *
 * Hold down an arrow to repeat the change. If your finger or pointer leaves
 * that arrow’s tap and click area, the changes stop until you press an arrow
 * again.
 *
 * For volume and ON/OFF options, OK action (OkAction) controls what happens
 * when you press OK or tap or click the selected row outside the arrows’
 * tap and click areas.
 * - Stop at the limit (stopAtLimit, default): raises volume by one step up to
 *   100%. ON/OFF options toggle.
 * - Loop (loop): uses the default RPG Maker MZ behavior. If increasing the
 *   volume by one step would take it above 100%, it wraps to 0%.
 *   ON/OFF options toggle.
 * - Keep the current value (none): keeps the volume or ON/OFF value.
 */

/*:ja
 * @target MZ
 * @plugindesc オプション画面に、タップ・クリックで値を増減できる矢印を追加します (v1.0.0)
 * @author ハトネコエ - https://hato-neko.x0.com
 * @url https://github.com/nekonenene/RPG-Maker-MZ-plugins/tree/main/my_plugins/HTN_OptionArrows
 *
 * @param OkAction
 * @text 決定時の動作
 * @desc 音量と ON/OFF の項目で、決定キーを押したときや、選択中の行で矢印の操作範囲の外をタップ・クリックしたときの動作
 * @type select
 * @default stopAtLimit
 * @option 上限で止める
 * @value stopAtLimit
 * @option ループする
 * @value loop
 * @option 値を変更しない
 * @value none
 *
 * @help
 * プラグイン管理で有効にすると、オプション画面の音量と ON/OFF の項目に
 * 矢印が付きます。値の種類を判定できない項目は元の表示と操作を使います。
 *
 * ◀ をタップ・クリックすると値が 1 段階下がり、▶ で 1 段階上がります。
 * 矢印の周りを押しても同じように操作できます。
 * 選択していない項目も、矢印を 1 回押すだけで選べます。
 * 矢印で音量を下げると 0%、上げると 100% で止まります。
 * ON/OFF の項目は ◀ で OFF、▶ で ON になります。
 * これ以上増減できない方向の矢印は半透明になり、押しても値は変わりません。
 *
 * 矢印を長押しすると、値を繰り返し増減できます。
 * 指やポインターが、押し始めた矢印の操作範囲から外れると、押し直すまで
 * 繰り返しが止まります。
 *
 * 音量と ON/OFF の項目では、決定キーを押したときや、選択中の行で
 * 矢印の操作範囲の外をタップ・クリックしたときの動作を
 * 「決定時の動作」（OkAction）で選べます。
 * - 上限で止める（stopAtLimit、既定）では、音量は 1 段階上がり、100% で
 *   止まります。ON/OFF の項目は切り替わります。
 * - ループする（loop）では、ツクール標準どおり、音量を 1 段階上げて
 *   100% を超える場合は 0% に戻ります。ON/OFF の項目は切り替わります。
 * - 値を変更しない（none）では、音量と ON/OFF の値をそのままにします。
 */

(() => {
  'use strict';

  const configuredOkAction = PluginManager.parameters('HTN_OptionArrows').OkAction;
  const okAction = configuredOkAction === 'loop' || configuredOkAction === 'none'
    ? configuredOkAction
    : 'stopAtLimit';
  const arrowAreaWidth = 40;
  const arrowPressByWindow = new WeakMap();
  let touchStartPosition;
  let touchPosition;

  /**
   * 押下と解放が同じフレームに入っても押下位置を使えるようにする
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onTrigger = TouchInput._onTrigger;
  TouchInput._onTrigger = function(x, y) {

    _TouchInput_onTrigger.call(this, x, y);

    touchStartPosition = new Point(x, y);
    touchPosition = touchStartPosition;
  };

  /**
   * 標準のドラッグ判定に満たない移動も矢印の長押し判定に使う
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onMove = TouchInput._onMove;
  TouchInput._onMove = function(x, y) {

    _TouchInput_onMove.call(this, x, y);

    touchPosition = new Point(x, y);
  };

  /**
   * 値と左右の矢印を含む領域の左右端を求める
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {Rectangle} rect 項目の文字描画領域
   * @returns {{statusLeft: number, statusRight: number}} 左矢印領域の左端と右矢印領域の右端
   */
  function statusAreaBounds(window, rect) {
    const statusRight = rect.x + rect.width;
    const statusLeft = statusRight - window.statusWidth() - arrowAreaWidth * 2;

    return { statusLeft, statusRight };
  }

  /**
   * オプション項目の値の種類を判定する
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {string} symbol 項目のシンボル
   * @param {*} value 現在の値
   * @returns {?string} 音量、真偽値、または種類不明
   */
  function optionType(window, symbol, value) {
    if (window.isVolumeSymbol(symbol)) {
      return Number.isFinite(value) ? 'volume' : null;
    }

    return typeof value === 'boolean' ? 'boolean' : null;
  }

  /**
   * 値が矢印の示す方向の上限または下限に達しているかを判定する
   *
   * @param {?string} type 値の種類
   * @param {*} value 現在の値
   * @param {number} direction 左は -1、右は 1
   * @returns {boolean} 増減の限界に達しているか
   */
  function isAtLimit(type, value, direction) {
    if (type === 'volume') {
      return direction < 0 ? value <= 0 : value >= 100;
    }

    if (type === 'boolean') {
      return value === (direction > 0);
    }

    return false;
  }

  /**
   * 値欄の片側に三角形の矢印を描く
   *
   * @param {CanvasRenderingContext2D} context 描画先のコンテキスト
   * @param {number} x 矢印欄の中心 X 座標
   * @param {number} y 矢印欄の中心 Y 座標
   * @param {number} direction 左は -1、右は 1
   * @param {boolean} dim 半透明で描くか
   * @returns {void}
   */
  function drawArrow(context, x, y, direction, dim) {
    context.save();
    context.fillStyle = ColorManager.normalColor();
    if (dim) {
      context.globalAlpha *= 0.5;
    }

    context.beginPath();
    context.moveTo(x + 6 * direction, y);
    context.lineTo(x - 6 * direction, y - 7);
    context.lineTo(x - 6 * direction, y + 7);
    context.closePath();
    context.fill();
    context.restore();
  }

  /**
   * 項目名の幅と値の位置を調整し、値の左右に矢印を描く
   * 値の種類が不明な項目は元の描画に任せる
   *
   * @param {number} index 描画する行のインデックス
   * @returns {void}
   */
  const _Window_Options_drawItem = Window_Options.prototype.drawItem;
  Window_Options.prototype.drawItem = function(index) {
    const symbol = this.commandSymbol(index);
    const value = this.getConfigValue(symbol);
    const type = optionType(this, symbol, value);

    if (type === null) {

      _Window_Options_drawItem.call(this, index);

      return;
    }

    const rect = this.itemLineRect(index);
    const { statusLeft, statusRight } = statusAreaBounds(this, rect);
    const valueLeft = statusLeft + arrowAreaWidth;
    const valueWidth = statusRight - arrowAreaWidth - valueLeft;

    this.resetTextColor();
    this.changePaintOpacity(this.isCommandEnabled(index));
    this.drawText(this.commandName(index), rect.x, rect.y, statusLeft - rect.x, 'left');
    this.drawText(this.statusText(index), valueLeft, rect.y, valueWidth, 'center');

    const context = this.contents.context;
    const centerY = rect.y + rect.height / 2;
    drawArrow(context, statusLeft + arrowAreaWidth / 2, centerY, -1, isAtLimit(type, value, -1));
    drawArrow(context, statusRight - arrowAreaWidth / 2, centerY, 1, isAtLimit(type, value, 1));

    // Canvas に直接描いた矢印をテクスチャに反映する
    this.contents.baseTexture.update();
  };

  /**
   * 入力位置が左右の矢印の判定領域に入っているか調べる
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {Point} touchPos キャンバス上の入力位置
   * @returns {?{index: number, direction: number}} 矢印の行と向き
   */
  function touchedArrow(window, touchPos = new Point(TouchInput.x, TouchInput.y)) {
    const localPos = window.worldTransform.applyInverse(touchPos);
    const index = window.hitTest(localPos.x, localPos.y);

    if (index < 0) {
      return null;
    }

    const symbol = window.commandSymbol(index);

    if (optionType(window, symbol, window.getConfigValue(symbol)) === null) {
      return null;
    }

    const x = window.origin.x + localPos.x - window.padding;
    const rect = window.itemLineRect(index);
    const { statusLeft, statusRight } = statusAreaBounds(window, rect);

    if (x >= statusLeft && x < statusLeft + arrowAreaWidth) {
      return { index, direction: -1 };
    }

    if (x >= statusRight - arrowAreaWidth && x < statusRight) {
      return { index, direction: 1 };
    }

    return null;
  }

  /**
   * 選択中の項目を矢印の向きに 1 段階変更する
   * 押した矢印の行が選択済みであることを前提とする
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {{index: number, direction: number}} arrow 行と向き
   * @returns {void}
   */
  function changeByArrow(window, arrow) {
    const { index, direction } = arrow;

    if (window.isCommandEnabled(index) === false) {
      return;
    }

    const symbol = window.commandSymbol(index);
    const value = window.getConfigValue(symbol);
    const type = optionType(window, symbol, value);

    if (type === null || isAtLimit(type, value, direction)) {
      return;
    }

    if (direction < 0) {
      window.cursorLeft();
    } else {
      window.cursorRight();
    }
  }

  /**
   * 押し始めた矢印の行を選択し、値を変更する
   *
   * @param {Window_Options} window オプションウィンドウ
   * @returns {void}
   */
  function beginArrowPress(window) {
    arrowPressByWindow.delete(window);
    if (window.isOpenAndActive() === false) {
      return;
    }

    // 2 本指操作で押下とキャンセルが同じフレームに入ったときは値を変更しない
    if (TouchInput.isCancelled()) {
      return;
    }

    const arrow = touchedArrow(window, touchStartPosition);
    if (arrow === null || (window.index() !== arrow.index && window.isCursorMovable() === false)) {
      return;
    }

    arrowPressByWindow.set(window, { ...arrow, canRepeat: true });
    if (window.index() !== arrow.index) {
      window.select(arrow.index);
    }

    changeByArrow(window, arrow);
  }

  /**
   * 矢印の押下から解放までタップ・クリックによる決定を抑え、長押しで値を繰り返し変更する
   *
   * @returns {void}
   */
  const _Window_Options_processTouch = Window_Options.prototype.processTouch;
  Window_Options.prototype.processTouch = function() {
    if (TouchInput.isTriggered()) {
      beginArrowPress(this);
    }

    const press = arrowPressByWindow.get(this);

    // 標準処理はクリックを優先するため、クリックを伴わないキャンセルだけを委ねる
    const shouldHandleTouchCancel = TouchInput.isCancelled() && TouchInput.isClicked() === false;
    if (press === undefined || shouldHandleTouchCancel) {

      _Window_Options_processTouch.call(this);

      return;
    }

    // 矢印から外れた後も、解放時の決定を防ぐため押下状態を保持する
    if (TouchInput.isPressed() === false) {
      arrowPressByWindow.delete(this);

      return;
    }

    if (press.canRepeat === false) {
      return;
    }

    const arrow = touchedArrow(this, touchPosition);
    const isPressRowSelected = this.index() === press.index;
    const isPointerOnPressedArrow = arrow !== null && arrow.index === press.index && arrow.direction === press.direction;
    if (this.isOpenAndActive() === false || isPressRowSelected === false || isPointerOnPressedArrow === false) {
      press.canRepeat = false;

      return;
    }

    // isRepeated() は押下の初回も含むため、処理済みの初回を除く
    if (TouchInput.isTriggered() === false && TouchInput.isRepeated()) {
      changeByArrow(this, press);
    }
  };

  /**
   * 矢印を押し始めたときはタッチスクロールを始めない
   * 標準の更新順では processTouch がタッチスクロール処理より先に実行されるため、
   * そこで記録した押下状態を使う
   *
   * @returns {void}
   */
  const _Window_Options_onTouchScrollStart = Window_Options.prototype.onTouchScrollStart;
  Window_Options.prototype.onTouchScrollStart = function() {
    if (arrowPressByWindow.has(this)) {
      // 慣性スクロールで押した矢印がずれないよう、標準の押下時と同じく加速度を止める
      this.setScrollAccel(0, 0);

      return;
    }

    _Window_Options_onTouchScrollStart.call(this);
  };

  /**
   * 決定キーを押したときや、選択中の行で矢印の操作範囲の外をタップ・クリックしたときの動作を切り替える
   *
   * @returns {void}
   */
  const _Window_Options_processOk = Window_Options.prototype.processOk;
  Window_Options.prototype.processOk = function() {
    const symbol = this.currentSymbol();
    if (symbol !== null && okAction !== 'loop') {
      const type = optionType(this, symbol, this.getConfigValue(symbol));
      if (okAction === 'none' && type !== null) {
        return;
      }

      if (okAction === 'stopAtLimit' && type === 'volume') {
        const increase = true;
        const wrap = false;
        this.changeVolume(symbol, increase, wrap);

        return;
      }
    }

    // stopAtLimit でも ON/OFF の切り替えは標準の決定処理に任せる
    _Window_Options_processOk.call(this);
  };

  /**
   * 項目名の幅を確保するため、ウィンドウ幅に矢印 2 つ分を足す
   * UI エリアの幅を上限とし、横方向の中心を保つ
   * 拡幅後に戻るボタンと重なる場合は元の矩形を使う
   *
   * @returns {Rectangle} 幅と横位置を調整した矩形
   */
  const _Scene_Options_optionsWindowRect = Scene_Options.prototype.optionsWindowRect;
  Scene_Options.prototype.optionsWindowRect = function() {

    const rect = _Scene_Options_optionsWindowRect.call(this);

    const width = Math.min(rect.width + arrowAreaWidth * 2, Graphics.boxWidth);
    const x = rect.x - (width - rect.width) / 2;

    // 標準では戻るボタンを先に生成し、オプションウィンドウと同じウィンドウレイヤーに置くため、
    // 座標をそのまま比較できる
    const cancelButton = this._cancelButton;

    if (width > rect.width && cancelButton != null) {
      const overlapsCancelButton =
        x < cancelButton.x + cancelButton.width && x + width > cancelButton.x &&
        rect.y < cancelButton.y + cancelButton.height && rect.y + rect.height > cancelButton.y;

      // 拡幅したウィンドウと戻るボタンが重なると、1 回のタップで項目と戻るボタンの
      // 両方が反応することがあるため、元の配置を使う
      if (overlapsCancelButton) {
        return rect;
      }
    }

    rect.x = x;
    rect.width = width;

    return rect;
  };
})();
