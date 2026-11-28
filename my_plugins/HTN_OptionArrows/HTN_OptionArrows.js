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
 * @param EdgeBehavior
 * @text Behavior at the ends
 * @desc What happens when you tap or click an arrow while the value is already at that end.
 * @type select
 * @default stop
 * @option Stop at the end
 * @value stop
 * @option Loop
 * @value loop
 *
 * @help
 * Enable this plugin in the Plugin Manager to add arrows to volume and ON/OFF
 * options. Other options use their original display and controls.
 *
 * The value area includes the arrows and the displayed value. Tap or click
 * its left half to decrease the value by one step, or its right half to
 * increase it by one step. This also selects the option if needed.
 * For ON/OFF options, the left side sets OFF and the right side sets ON.
 *
 * Behavior at the ends (EdgeBehavior) controls what happens when you press
 * the side whose end the value has already reached.
 * - Stop at the end (stop, default): the value stays unchanged. Volume stops
 *   at 0% or 100%, and the arrow on that side dims.
 * - Loop (loop): the value moves to the other end. Volume goes from 100% to
 *   0% or from 0% to 100%, and ON/OFF options toggle.
 *
 * Hold down either side of the value area to repeat the change. If your finger
 * or pointer leaves the side of the row where you started, the changes stop
 * until you press the value area again.
 * While holding down the value area with one finger, tap the screen with
 * another finger. This restores the value you started with and closes the
 * options screen.
 *
 * For volume and ON/OFF options, tapping or clicking the name area only
 * selects the option and leaves its value unchanged. The name area is the
 * part of the row to the left of the value area.
 *
 * The OK key and the left and right keys keep the default RPG Maker MZ
 * behavior, regardless of Behavior at the ends.
 */

/*:ja
 * @target MZ
 * @plugindesc オプション画面に、タップ・クリックで値を増減できる矢印を追加します (v1.0.0)
 * @author ハトネコエ - https://hato-neko.x0.com
 * @url https://github.com/nekonenene/RPG-Maker-MZ-plugins/tree/main/my_plugins/HTN_OptionArrows
 *
 * @param EdgeBehavior
 * @text 両端での動作
 * @desc 値がすでに端にあるとき、その側の矢印をタップ・クリックしたときの動作
 * @type select
 * @default stop
 * @option 端で止める
 * @value stop
 * @option ループする
 * @value loop
 *
 * @help
 * プラグイン管理で有効にすると、オプション画面の音量と ON/OFF の項目に
 * 矢印が付きます。値の種類を判定できない項目は元の表示と操作を使います。
 *
 * 値の欄には、矢印と値の文字が含まれます。
 * 左半分（◀ 側）をタップ・クリックすると値が 1 段階下がり、
 * 右半分（▶ 側）で 1 段階上がります。
 * 値の欄を押すと、未選択の項目もその場で選択されます。
 * ON/OFF の項目は左側で OFF、右側で ON になります。
 *
 * 値がすでに端にあるとき、その側を押したときの動作は
 * 「両端での動作」（EdgeBehavior）で選べます。
 * - 端で止める（stop、デフォルト）では、値は変わりません。音量は 0% と
 *   100% で止まり、その側の矢印は半透明になります。
 * - ループする（loop）では、反対の端へ移ります。音量は 100% の次が
 *   0%、0% の次が 100% になり、ON/OFF の項目は切り替わります。
 *
 * 値の欄を長押しすると、値を繰り返し増減できます。
 * 指やポインターが押し始めた行の同じ側から外れると、押し直すまで
 * 繰り返しが止まります。
 * 値の欄を押したまま、もう 1 本の指で画面をタップすると、
 * 押す前の値に戻り、オプション画面が閉じます。
 *
 * 音量と ON/OFF の項目では、項目名の欄をタップ・クリックしても
 * 項目が選択されるだけで、値は変わりません。
 * 項目名の欄は、値の欄より左の部分です。
 *
 * 決定キーと左右キーの動作は、「両端での動作」に関係なく
 * ツクール標準のままです。
 */

(() => {
  'use strict';

  const stopsAtEdge = PluginManager.parameters('HTN_OptionArrows').EdgeBehavior !== 'loop';
  const arrowAreaWidth = 40;
  const valuePressByWindow = new WeakMap();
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
   * 標準のドラッグ判定に満たない移動も値欄の長押し判定に使う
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
   * 矢印を含む値欄の描画範囲と、左右の操作を分ける中央位置を求める
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {Rectangle} rect 項目の文字描画領域
   * @returns {{statusLeft: number, statusRight: number, statusDrawCenter: number}} 描画範囲の左端、右端、中央
   */
  function statusAreaBounds(window, rect) {
    const statusRight = rect.x + rect.width;
    const statusLeft = statusRight - window.statusWidth() - arrowAreaWidth * 2;
    const statusDrawCenter = (statusLeft + statusRight) / 2;

    return { statusLeft, statusRight, statusDrawCenter };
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
   * 値が矢印の示す方向の端に達しているかを判定する
   *
   * @param {?string} type 値の種類
   * @param {*} value 現在の値
   * @param {number} direction 左は -1、右は 1
   * @returns {boolean} 端に達しているか
   */
  function isAtEdge(type, value, direction) {
    if (type === 'volume') {
      return direction < 0 ? value <= 0 : value >= 100;
    }

    if (type === 'boolean') {
      return value === (direction > 0);
    }

    return false;
  }

  /**
   * ループする設定で、端から反対側へ移ったときの値を求める
   *
   * @param {string} type 値の種類
   * @param {number} direction 左は -1、右は 1
   * @returns {number|boolean} 反対側の端の値
   */
  function wrappedValue(type, direction) {
    if (type === 'volume') {
      return direction < 0 ? 100 : 0;
    }

    // ON/OFF は OFF で左を押すと ON、ON で右を押すと OFF にする
    return direction < 0;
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
    // ループする設定では、端でも押せるため矢印を薄くしない
    drawArrow(context, statusLeft + arrowAreaWidth / 2, centerY, -1, stopsAtEdge && isAtEdge(type, value, -1));
    drawArrow(context, statusRight - arrowAreaWidth / 2, centerY, 1, stopsAtEdge && isAtEdge(type, value, 1));

    // Canvas に直接描いた矢印をテクスチャに反映する
    this.contents.baseTexture.update();
  };

  /**
   * 入力位置の行、増減の向き、設定のシンボルを判定する
   * 対象は値欄の左端から行の右端まで
   * 値欄の描画範囲の中央から右を増加側とし、行の右余白も含める
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {Point} touchPos キャンバス上の入力位置
   * @returns {?{index: number, direction: number, symbol: string}} 行、向き、シンボル。操作範囲の外や種類不明の行では null
   */
  function touchedValueSide(window, touchPos = new Point(TouchInput.x, TouchInput.y)) {
    const localPos = window.worldTransform.applyInverse(touchPos);

    // 行の右端は itemRect を使う hitTest に任せ、項目の右余白も右側の操作範囲に含める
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
    const { statusLeft, statusDrawCenter } = statusAreaBounds(window, rect);

    if (x < statusLeft) {
      return null;
    }

    return { index, direction: x < statusDrawCenter ? -1 : 1, symbol };
  }

  /**
   * 押し始めた設定が同じ行で選択されているときだけ、押した側に応じて値を 1 段階変える
   * 値がすでに押した側の端にあるときは、設定に応じて止めるか反対の端へ移す
   *
   * @param {Window_Options} window オプションウィンドウ
   * @param {{index: number, direction: number, symbol: string}} hit 行、向き、設定のシンボル
   * @returns {void}
   */
  function changeByValueSide(window, hit) {
    const { index, direction, symbol } = hit;

    // 左右キーの処理は現在の選択行の設定値を変えるため、行番号とシンボルの両方を照合する
    if (window.index() !== index || window.currentSymbol() !== symbol || window.isCommandEnabled(index) === false) {
      return;
    }

    const value = window.getConfigValue(symbol);
    const type = optionType(window, symbol, value);

    if (type === null) {
      return;
    }

    if (isAtEdge(type, value, direction)) {
      if (stopsAtEdge === false) {
        window.changeValue(symbol, wrappedValue(type, direction));
      }

      return;
    }

    if (direction < 0) {
      window.cursorLeft();
    } else {
      window.cursorRight();
    }
  }

  /**
   * 設定のシンボルと押す前の値を記録し、値欄を押した行を選択して値を変更する
   *
   * @param {Window_Options} window オプションウィンドウ
   * @returns {void}
   */
  function beginValuePress(window) {
    valuePressByWindow.delete(window);
    if (window.isOpenAndActive() === false) {
      return;
    }

    // 2 本指操作で押下とキャンセルが同じフレームに入ったときは値を変更しない
    if (TouchInput.isCancelled()) {
      return;
    }

    const hit = touchedValueSide(window, touchStartPosition);
    if (hit === null || (window.index() !== hit.index && window.isCursorMovable() === false)) {
      return;
    }

    const valueBeforePress = window.getConfigValue(hit.symbol);
    valuePressByWindow.set(window, { ...hit, valueBeforePress, canRepeat: true });
    if (window.index() !== hit.index) {
      window.select(hit.index);
    }

    changeByValueSide(window, hit);
  }

  /**
   * 値欄の押下を取り消し、記録した値へカーソル音なしで戻す
   *
   * @param {Window_Options} window オプションウィンドウ
   * @returns {void}
   */
  function cancelValuePress(window) {
    const press = valuePressByWindow.get(window);
    if (press === undefined) {
      return;
    }

    const { symbol, valueBeforePress } = press;
    if (window.getConfigValue(symbol) !== valueBeforePress) {
      window.setConfigValue(symbol, valueBeforePress);

      // 押下後に項目の並びが変わることがあるため、復元した設定の現在の行を探す
      const index = window.findSymbol(symbol);
      if (index >= 0) {
        window.redrawItem(index);
      }
    }

    valuePressByWindow.delete(window);
  }

  /**
   * 値欄の押下から解放までタップ・クリックによる決定を抑える
   * 押し始めた設定が同じ行で選択され、指やポインターがその行の同じ側にある間は値を繰り返し変更する
   * 一度その範囲から外れたら、押し直すまで繰り返さない
   * 値欄の押下中にキャンセルされたら、押下前の値に戻してから標準処理に渡す
   *
   * @returns {void}
   */
  const _Window_Options_processTouch = Window_Options.prototype.processTouch;
  Window_Options.prototype.processTouch = function() {
    // 標準処理はクリックを優先するため、クリックを伴わないキャンセルで値を戻す
    const isTouchCancelWithoutClick = TouchInput.isCancelled() && TouchInput.isClicked() === false;
    if (isTouchCancelWithoutClick) {
      cancelValuePress(this);
    } else if (TouchInput.isTriggered()) {
      beginValuePress(this);
    }

    const press = valuePressByWindow.get(this);
    if (press === undefined) {

      _Window_Options_processTouch.call(this);

      return;
    }

    // 押し始めた側の範囲から外れた後も、解放時の決定を防ぐため押下状態を保持する
    if (TouchInput.isPressed() === false) {
      valuePressByWindow.delete(this);

      return;
    }

    if (press.canRepeat === false) {
      return;
    }

    const hit = touchedValueSide(this, touchPosition);
    const isPressRowSelected = this.index() === press.index;
    const isPointerOnPressedOptionSide =
      hit !== null && hit.index === press.index && hit.direction === press.direction && hit.symbol === press.symbol;
    if (this.isOpenAndActive() === false || isPressRowSelected === false || isPointerOnPressedOptionSide === false) {
      press.canRepeat = false;

      return;
    }

    // isRepeated() は押下の初回も含むため、処理済みの初回を除く
    if (TouchInput.isTriggered() === false && TouchInput.isRepeated()) {
      changeByValueSide(this, press);
    }
  };

  /**
   * 値欄を押し始めたときはタッチスクロールを始めない
   * 標準の更新順では processTouch がタッチスクロール処理より先に実行されるため、
   * そこで記録した押下状態を使う
   *
   * @returns {void}
   */
  const _Window_Options_onTouchScrollStart = Window_Options.prototype.onTouchScrollStart;
  Window_Options.prototype.onTouchScrollStart = function() {
    if (valuePressByWindow.has(this)) {
      // 慣性スクロールで押した行がずれないよう、標準の押下時と同じく加速度を止める
      this.setScrollAccel(0, 0);

      return;
    }

    _Window_Options_onTouchScrollStart.call(this);
  };

  /**
   * 音量と ON/OFF の行では、項目名の欄をタップ・クリックしても値を変えない
   * 値を変える操作を値の欄に限り、触れた場所と結果を一致させる
   * 値の種類を判定できない行は標準の処理に任せる
   *
   * @returns {void}
   */
  const _Window_Options_onTouchOk = Window_Options.prototype.onTouchOk;
  Window_Options.prototype.onTouchOk = function() {
    const symbol = this.currentSymbol();
    if (symbol !== null && optionType(this, symbol, this.getConfigValue(symbol)) !== null) {
      return;
    }

    _Window_Options_onTouchOk.call(this);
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
