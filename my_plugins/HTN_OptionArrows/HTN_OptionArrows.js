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
 * @desc What happens when you press the arrow on the side of the end the value has already reached.
 * @type select
 * @default stop
 * @option Stop at the end
 * @value stop
 * @option Loop
 * @value loop
 *
 * @help
 * Enable this plugin in the Plugin Manager to add arrows to volume and ON/OFF
 * options. Other options keep their original display and controls.
 *
 * Tap or click the left half of the value area (the "◀ value ▶" part) to
 * decrease the value by one step, or its right half to increase it by one
 * step. For ON/OFF options, the left half sets OFF and the right half sets ON.
 * If the option is not selected, it is selected and changed at the same time.
 *
 * Behavior at the ends (EdgeBehavior) controls what happens when you press
 * the arrow on the side of the end the value has already reached
 * (for example, ▶ at 100%).
 * - Stop at the end (stop, default): the value stays unchanged, and the arrow
 *   on that side dims.
 * - Loop (loop): the value moves to the other end. Pressing ▶ at 100% sets
 *   volume to 0%, and pressing ◀ at 0% sets it to 100%. ON/OFF options
 *   toggle. Holding down moves to the other end only once, when you press;
 *   repeated changes stop at the end.
 *
 * Hold down either side of the value area to repeat the change. If your finger
 * or pointer leaves the side where you started, the changes stop until you
 * press again.
 * Tapping the screen with a second finger while holding down the value area
 * (the default cancel gesture) restores the value you started with and then
 * closes the options screen.
 *
 * For volume and ON/OFF options, tapping or clicking left of the value area
 * (the name area) only selects the option and leaves its value unchanged.
 *
 * Key controls are unchanged. As in the default behavior, pressing the OK key
 * on a volume option raises it by one step and sets it to 0% when it would
 * exceed 100%. Behavior at the ends does not apply to the OK key.
 *
 * This plugin replaces how volume and ON/OFF options are drawn. It may not
 * work with other plugins that change how those options are drawn.
 */

/*:ja
 * @target MZ
 * @plugindesc オプション画面に、タップ・クリックで値を増減できる矢印を追加します (v1.0.0)
 * @author ハトネコエ - https://hato-neko.x0.com
 * @url https://github.com/nekonenene/RPG-Maker-MZ-plugins/tree/main/my_plugins/HTN_OptionArrows
 *
 * @param EdgeBehavior
 * @text 両端での動作
 * @desc 値が端にあるときに、その端の側の矢印を押した場合の動作
 * @type select
 * @default stop
 * @option 端で止める
 * @value stop
 * @option ループする
 * @value loop
 *
 * @help
 * プラグイン管理で有効にすると、オプション画面の音量と ON/OFF の項目に
 * 矢印が付きます。それ以外の項目は、元の表示と操作のままです。
 *
 * 値の欄（◀ 値 ▶ の部分）の左半分をタップ・クリックすると、
 * 値が 1 段階下がり、右半分で 1 段階上がります。
 * ON/OFF の項目は左半分で OFF、右半分で ON になります。
 * 未選択の項目でも、選択と同時に値が変わります。
 *
 * 値が端にあるときに、その端の側の矢印（100% なら ▶）を押した場合の
 * 動作は、「両端での動作」（EdgeBehavior）で選べます。
 * - 端で止める（stop、デフォルト）では、値は変わらず、
 *   端に達した側の矢印が半透明になります。
 * - ループする（loop）では、反対の端へ移ります。
 *   音量は 100% で ▶ を押すと 0%、0% で ◀ を押すと 100% になり、
 *   ON/OFF の項目は切り替わります。
 *   長押ししても、反対の端へ移るのは押したときの 1 回だけで、
 *   繰り返しでは端で止まります。
 *
 * 値の欄を長押しすると、値を繰り返し増減できます。
 * 押したまま指やマウスカーソルが押し始めた側から外れると、
 * 押し直すまで増減が止まります。
 * 値の欄を押したまま 2 本目の指でタップする（標準のキャンセル操作）と、
 * 押す前の値に戻ってからオプション画面が閉じます。
 *
 * 音量と ON/OFF の項目では、値の欄より左（項目名の部分）を
 * タップ・クリックしても、選択されるだけで値は変わりません。
 *
 * キー操作は変わりません。決定キーを押すと標準どおり音量が 1 段階上がり、
 * 100% を超える場合は 0% になります。
 * 「両端での動作」は決定キーには効きません。
 *
 * このプラグインは音量と ON/OFF の項目の描画を置き換えます。
 * 同じ項目の描画を変える他のプラグインとは、併用できない場合があります。
 */

(() => {
  'use strict';

  const stopsAtEdge = PluginManager.parameters('HTN_OptionArrows').EdgeBehavior !== 'loop';
  const arrowAreaWidth = 40;

  // 既存クラスに独自プロパティを足さないよう、押下状態はウィンドウごとに外で持つ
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
   * 標準では移動と判定されない小さな移動も記録し、長押し中の位置判定に使う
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
   * 矢印を含む値の欄の左端と右端、左右の操作を分ける中央を求める
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {Rectangle} rect 項目の文字描画領域
   * @returns {{valueAreaLeft: number, valueAreaRight: number, valueAreaCenterX: number}} 値の欄の左端、右端、中央
   */
  function valueAreaBounds(optionsWindow, rect) {
    const valueAreaRight = rect.x + rect.width;
    const valueAreaLeft = valueAreaRight - optionsWindow.statusWidth() - arrowAreaWidth * 2;
    const valueAreaCenterX = (valueAreaLeft + valueAreaRight) / 2;

    return { valueAreaLeft, valueAreaRight, valueAreaCenterX };
  }

  /**
   * オプション項目の値の種類を判定する
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {*} symbol 項目のシンボル
   * @returns {?('volume'|'boolean')} 値の種類。判定できなければ null
   */
  function optionType(optionsWindow, symbol) {
    // 他のプラグインが見出しなどの行をシンボルなしで追加していても、
    // 他のプラグインが拡張した getConfigValue などで例外にならないよう先に除く
    if (typeof symbol !== 'string') {
      return null;
    }

    const value = optionsWindow.getConfigValue(symbol);
    if (optionsWindow.isVolumeSymbol(symbol)) {
      return Number.isFinite(value) ? 'volume' : null;
    }

    return typeof value === 'boolean' ? 'boolean' : null;
  }

  /**
   * 矢印を付けて操作する項目かを判定する
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {*} symbol 項目のシンボル
   * @returns {boolean} 音量か ON/OFF の項目か
   */
  function hasArrows(optionsWindow, symbol) {
    return optionType(optionsWindow, symbol) !== null;
  }

  /**
   * 値が矢印の示す方向の端に達しているかを判定する
   *
   * @param {string} type 値の種類
   * @param {*} value 現在の値
   * @param {number} direction 左は -1、右は 1
   * @returns {boolean} 端に達しているか
   */
  function isAtEdge(type, value, direction) {
    if (type === 'volume') {
      return direction < 0 ? value <= 0 : value >= 100;
    }

    if (type === 'boolean') {
      return direction < 0 ? value === false : value === true;
    }

    return false;
  }

  /**
   * ループする設定で、端から反対の端へ移ったときの値を求める
   *
   * @param {string} type 値の種類
   * @param {number} direction 左は -1、右は 1
   * @returns {number|boolean} 反対の端の値
   */
  function wrappedValue(type, direction) {
    if (type === 'volume') {
      return direction < 0 ? 100 : 0;
    }

    // ON/OFF は OFF で左を押すと ON、ON で右を押すと OFF にする
    return direction < 0;
  }

  /**
   * 値の欄の片側に三角形の矢印を描く
   *
   * @param {CanvasRenderingContext2D} context 描画先のコンテキスト
   * @param {number} x 矢印の中心 X 座標
   * @param {number} y 矢印の中心 Y 座標
   * @param {number} direction 左は -1、右は 1
   * @param {boolean} dim 半透明で描くか
   * @returns {void}
   */
  function drawArrow(context, x, y, direction, dim) {
    context.save();
    context.fillStyle = ColorManager.normalColor();
    if (dim) {
      // 無効な項目の changePaintOpacity による半透明と重ねる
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
   * 種類を判定できない項目は元の描画に任せる
   *
   * @param {number} index 描画する行のインデックス
   * @returns {void}
   */
  const _Window_Options_drawItem = Window_Options.prototype.drawItem;
  Window_Options.prototype.drawItem = function(index) {
    const symbol = this.commandSymbol(index);
    const type = optionType(this, symbol);

    if (type === null) {

      _Window_Options_drawItem.call(this, index);

      return;
    }

    const value = this.getConfigValue(symbol);
    const rect = this.itemLineRect(index);
    const { valueAreaLeft, valueAreaRight } = valueAreaBounds(this, rect);
    const valueTextLeft = valueAreaLeft + arrowAreaWidth;

    this.resetTextColor();
    this.changePaintOpacity(this.isCommandEnabled(index));
    this.drawText(this.commandName(index), rect.x, rect.y, valueAreaLeft - rect.x, 'left');
    this.drawText(this.statusText(index), valueTextLeft, rect.y, this.statusWidth(), 'center');

    // ループする設定では端でも押せるため、矢印を半透明にしない
    const dimsLeftArrow = stopsAtEdge && isAtEdge(type, value, -1);
    const dimsRightArrow = stopsAtEdge && isAtEdge(type, value, 1);
    const context = this.contents.context;
    const centerY = rect.y + rect.height / 2;
    drawArrow(context, valueAreaLeft + arrowAreaWidth / 2, centerY, -1, dimsLeftArrow);
    drawArrow(context, valueAreaRight - arrowAreaWidth / 2, centerY, 1, dimsRightArrow);

    // Canvas に直接描いた矢印をテクスチャに反映する
    this.contents.baseTexture.update();
  };

  /**
   * 入力位置の行、増減の向き、項目のシンボルを判定する
   * 対象は値の欄の左端から行の右端（右余白を含む）まで。値の欄の中央から右を増加側とする
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {Point} touchPos キャンバス上の入力位置
   * @returns {?{index: number, direction: number, symbol: string}} 行、向き、シンボル。操作範囲の外や種類不明の行では null
   */
  function touchedValueSide(optionsWindow, touchPos = new Point(TouchInput.x, TouchInput.y)) {
    const localPos = optionsWindow.worldTransform.applyInverse(touchPos);

    // 行の右端は、右余白も含む itemRect で判定する hitTest に任せる
    const index = optionsWindow.hitTest(localPos.x, localPos.y);

    if (index < 0) {
      return null;
    }

    const symbol = optionsWindow.commandSymbol(index);

    if (hasArrows(optionsWindow, symbol) === false) {
      return null;
    }

    const contentsX = optionsWindow.origin.x + localPos.x - optionsWindow.padding;
    const rect = optionsWindow.itemLineRect(index);
    const { valueAreaLeft, valueAreaCenterX } = valueAreaBounds(optionsWindow, rect);

    if (contentsX < valueAreaLeft) {
      return null;
    }

    return { index, direction: contentsX < valueAreaCenterX ? -1 : 1, symbol };
  }

  /**
   * 押し始めた項目が同じ行で選択中のときだけ、押した側へ値を 1 段階変える
   * 押した側の端にあるときは、canWrap が true で EdgeBehavior が loop なら反対の端へ移し、
   * それ以外は値を変えない
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {{index: number, direction: number, symbol: string}} hit 行、向き、項目のシンボル
   * @param {boolean} canWrap 反対の端へ移ってよいか
   * @returns {boolean} 反対の端へ移したか
   */
  function changeByValueSide(optionsWindow, hit, canWrap) {
    const { index, direction, symbol } = hit;

    // cursorLeft と cursorRight は選択中の行の値を変えるため、行番号とシンボルの両方を照合する
    const isPressedOptionSelected = optionsWindow.index() === index && optionsWindow.currentSymbol() === symbol;
    if (isPressedOptionSelected === false || optionsWindow.isCommandEnabled(index) === false) {
      return false;
    }

    const type = optionType(optionsWindow, symbol);

    if (type === null) {
      return false;
    }

    const value = optionsWindow.getConfigValue(symbol);

    if (isAtEdge(type, value, direction)) {
      const wraps = canWrap && stopsAtEdge === false;
      if (wraps) {
        optionsWindow.changeValue(symbol, wrappedValue(type, direction));
      }

      return wraps;
    }

    // 増減の幅などを変える他のプラグインの拡張を引き継ぐため、標準の左右キーの処理を使う
    if (direction < 0) {
      optionsWindow.cursorLeft();
    } else {
      optionsWindow.cursorRight();
    }

    return false;
  }

  /**
   * 押した項目と押す前の値を記録し、値の欄を押した行を選択して値を変える
   * 前回の押下の記録は破棄する
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @returns {void}
   */
  function beginValuePress(optionsWindow) {
    valuePressByWindow.delete(optionsWindow);

    const hit = touchedValueSide(optionsWindow, touchStartPosition);
    if (hit === null) {
      return;
    }

    // 標準のタッチ選択と同じく、カーソルを動かせないときは別の行を選ばない
    const isRowChanged = optionsWindow.index() !== hit.index;
    if (isRowChanged && optionsWindow.isCursorMovable() === false) {
      return;
    }

    const valueBeforePress = optionsWindow.getConfigValue(hit.symbol);
    const press = { ...hit, valueBeforePress, canRepeat: true };
    valuePressByWindow.set(optionsWindow, press);
    if (isRowChanged) {
      optionsWindow.select(hit.index);
    }

    const canWrap = true;
    const wrapped = changeByValueSide(optionsWindow, hit, canWrap);

    // 反対の端へ移った値が、長押しの繰り返しで同じ向きへ進まないようにする
    if (wrapped) {
      press.canRepeat = false;
    }

    // 標準のタッチ選択と同じく、行が変わったらカーソル音を鳴らす
    // 値が変わったときは changeValue が鳴らすため、二重に鳴らさない
    if (isRowChanged && optionsWindow.getConfigValue(hit.symbol) === valueBeforePress) {
      optionsWindow.playCursorSound();
    }
  }

  /**
   * 指やポインターが押し始めた行の同じ側にある間、値を繰り返し変える
   * 一度外れたら、押し直すまで繰り返さない
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {{index: number, direction: number, symbol: string, valueBeforePress: *, canRepeat: boolean}} press 押下状態
   * @returns {void}
   */
  function repeatValuePress(optionsWindow, press) {
    if (press.canRepeat === false) {
      return;
    }

    // キー操作などで選択が移ったときも繰り返しをやめる
    const isPressedRowSelected = optionsWindow.index() === press.index;
    const hit = touchedValueSide(optionsWindow, touchPosition);
    const isOnPressedSide =
      hit !== null && hit.index === press.index && hit.direction === press.direction && hit.symbol === press.symbol;
    if (isPressedRowSelected === false || isOnPressedSide === false) {
      // 押下状態は解放まで残し、標準処理によるタッチ選択を抑える
      press.canRepeat = false;

      return;
    }

    // isRepeated() は押下の初回も含むため、処理済みの初回を除く
    if (TouchInput.isTriggered() === false && TouchInput.isRepeated()) {
      // 押し続けている間に端を越えて回り続けないよう、繰り返しでは端で止める
      const canWrap = false;
      changeByValueSide(optionsWindow, press, canWrap);
    }
  }

  /**
   * 値の欄の押下を取り消し、記録した値へカーソル音なしで戻す
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @returns {void}
   */
  function cancelValuePress(optionsWindow) {
    const press = valuePressByWindow.get(optionsWindow);
    if (press === undefined) {
      return;
    }

    const { symbol, valueBeforePress } = press;
    if (optionsWindow.getConfigValue(symbol) !== valueBeforePress) {
      optionsWindow.setConfigValue(symbol, valueBeforePress);

      // 押下後に項目の並びが変わることがあるため、戻した項目の現在の行を探す
      const index = optionsWindow.findSymbol(symbol);
      if (index >= 0) {
        optionsWindow.redrawItem(index);
      }
    }

    valuePressByWindow.delete(optionsWindow);
  }

  /**
   * 値の欄の押下から解放までは標準処理を呼ばず、タッチによる選択や決定と重ならないようにする
   * 押下中は値を繰り返し変え、キャンセルされたら押下前の値に戻してから標準処理に渡す
   *
   * @returns {void}
   */
  const _Window_Options_processTouch = Window_Options.prototype.processTouch;
  Window_Options.prototype.processTouch = function() {
    // 他のウィンドウに操作が移ったら、値を戻さずに押下状態だけを破棄する
    if (this.isOpenAndActive() === false) {
      valuePressByWindow.delete(this);

      _Window_Options_processTouch.call(this);

      return;
    }

    // キャンセルのフレームでは押下を始めない。2 本指で押下とキャンセルが同じフレームに入ったときも値を変えない
    if (TouchInput.isCancelled()) {
      // 標準処理はクリックとキャンセルが重なるとクリックを優先するため、キャンセルとして扱われるときだけ値を戻す
      if (TouchInput.isClicked() === false) {
        cancelValuePress(this);
      }
    } else if (TouchInput.isTriggered()) {
      beginValuePress(this);
    }

    const press = valuePressByWindow.get(this);
    if (press === undefined) {

      _Window_Options_processTouch.call(this);

      return;
    }

    // 解放したフレームも標準処理を呼ばず、クリックによる決定やホバーによる選択と重ならないようにする
    if (TouchInput.isPressed() === false) {
      valuePressByWindow.delete(this);

      return;
    }

    repeatValuePress(this, press);
  };

  /**
   * 値の欄を押し始めたときはタッチスクロールを始めない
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
   * 音量と ON/OFF の行では、タッチによる決定をおこなわない
   * 値の欄の操作は processTouch で扱うため、項目名の部分をタップしても値が変わらないようにする
   * 種類を判定できない行は標準の処理に任せる
   *
   * @returns {void}
   */
  const _Window_Options_onTouchOk = Window_Options.prototype.onTouchOk;
  Window_Options.prototype.onTouchOk = function() {
    if (hasArrows(this, this.currentSymbol())) {
      return;
    }

    _Window_Options_onTouchOk.call(this);
  };

  /**
   * 項目名の幅を確保するため、ウィンドウ幅に矢印 2 つ分を足す
   * UI エリアの幅を上限に中心をそろえて広げ、UI エリアからはみ出す分は内側へ寄せる
   * 広げられない場合や、広げると戻るボタンと重なる場合は元の矩形を使う
   *
   * @returns {Rectangle} 幅と横位置を調整した矩形
   */
  const _Scene_Options_optionsWindowRect = Scene_Options.prototype.optionsWindowRect;
  Scene_Options.prototype.optionsWindowRect = function() {

    const rect = _Scene_Options_optionsWindowRect.call(this);

    const width = Math.min(rect.width + arrowAreaWidth * 2, Graphics.boxWidth);

    // 他のプラグインなどで、すでに UI エリアの幅まで広がっていれば縮めない
    if (width <= rect.width) {
      return rect;
    }

    const x = (rect.x - (width - rect.width) / 2).clamp(0, Graphics.boxWidth - width);

    // 標準では戻るボタンを先に生成し、オプションウィンドウと同じウィンドウレイヤーに置くため、
    // 座標をそのまま比較できる
    const cancelButton = this._cancelButton;

    if (cancelButton != null) {
      const overlapsCancelButton =
        x < cancelButton.x + cancelButton.width && x + width > cancelButton.x &&
        rect.y < cancelButton.y + cancelButton.height && rect.y + rect.height > cancelButton.y;

      // 重なると、1 回のタップで項目と戻るボタンの両方が反応しうる
      if (overlapsCancelButton) {
        return rect;
      }
    }

    rect.x = x;
    rect.width = width;

    return rect;
  };
})();
