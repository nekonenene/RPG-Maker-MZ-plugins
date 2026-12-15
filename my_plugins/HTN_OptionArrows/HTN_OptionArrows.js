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
 * @param OptionNameTap
 * @text Tap Option Name
 * @desc What happens when you tap or click the name of a volume or ON/OFF option.
 * @type select
 * @default doNothing
 * @option Do Nothing
 * @value doNothing
 * @option Default Tap Behavior
 * @value defaultTap
 *
 * @param ValueAreaLoop
 * @text Value Loop
 * @desc Whether to loop when tapping or clicking the value area at either end.
 * @type select
 * @default stop
 * @option Do Not Loop
 * @value stop
 * @option Loop
 * @value loop
 *
 * @help
 * Enable this plugin in the Plugin Manager to add arrows to volume and ON/OFF
 * options. The arrow layout reserves 100 px for the option name. Other options
 * and rows too narrow for that space, the value and both arrows use their
 * original display and controls.
 *
 * Tap or click the left half of the value area (the "◀ value ▶" part) to
 * decrease the value by one step, or its right half to increase it by one
 * step. For ON/OFF options, the left half sets OFF and the right half sets ON.
 * If the option is not selected, it is selected and changed at the same time.
 *
 * Value Loop (ValueAreaLoop) controls what happens when you press
 * the half of the value area toward the end the value has already reached
 * (for example, the right half at 100%).
 * - Do Not Loop (stop, default): the value stays unchanged, and the arrow
 *   on that side dims.
 * - Loop (loop): the value moves to the other end. Pressing the right half at
 *   100% sets volume to 0%, and pressing the left half at 0% sets it to 100%.
 *   ON/OFF options toggle. Holding down moves to the other end only once,
 *   when you press. Repeated changes stop at the end.
 *
 * Hold down either half of the value area to repeat the change. If your finger
 * or pointer leaves the starting half or row, the changes stop until you press
 * again, even if you move back while still pressing.
 * Tapping the screen with a second finger while holding down the value area
 * (the default cancel gesture) undoes changes made by the arrows during that
 * press and closes the options screen. If a value change from another input is
 * detected, that value is kept.
 *
 * For volume and ON/OFF options, tapping or clicking left of the value area
 * (the name area) follows Tap Option Name (OptionNameTap).
 * - Do Nothing (doNothing, default): the tap or click has no action.
 *   Standard mouse hover can still select a row before clicking.
 * - Default Tap Behavior (defaultTap): tapping an unselected option selects it.
 *   Tapping a selected option performs the default OK action.
 *
 * Note: Value Loop applies only to taps and clicks in the value area.
 * The OK button and tapping a selected option name with Default Tap Behavior
 * both use RPG Maker's default OK action. For volume, this adds one step
 * and wraps to 0% if it would exceed 100%, even with Do Not Loop.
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
 * @param OptionNameTap
 * @text 項目名のタップ
 * @desc 音量や ON/OFF の項目名をタップ・クリックしたときの動作
 * @type select
 * @default doNothing
 * @option 何もしない
 * @value doNothing
 * @option 標準のタップ操作
 * @value defaultTap
 *
 * @param ValueAreaLoop
 * @text 値のループ
 * @desc 値の欄（◀ 値 ▶）をタップ・クリックしたときの、両端での動作
 * @type select
 * @default stop
 * @option ループしない
 * @value stop
 * @option ループする
 * @value loop
 *
 * @help
 * プラグイン管理で有効にすると、オプション画面の音量と ON/OFF の項目に
 * 矢印が付きます。矢印のある行では、項目名に 100 px を確保します。
 * それ以外の項目や、その 100 px・値・両方の矢印を収める幅が足りない行は、
 * 元の表示と操作になります。
 *
 * 値の欄（◀ 値 ▶ の部分）の左半分をタップ・クリックすると、
 * 値が 1 段階下がり、右半分で 1 段階上がります。
 * ON/OFF の項目は左半分で OFF、右半分で ON になります。
 * 未選択の項目でも、選択と同時に値が変わります。
 *
 * 値が端にあるときに、その端に向かう値の欄の半分（100% なら右半分）を
 * 押した場合の動作は、「値のループ」（ValueAreaLoop）で選べます。
 * - ループしない（stop、デフォルト）では、値は変わらず、
 *   端に達した側の矢印が半透明になります。
 * - ループする（loop）では、反対の端へ移ります。
 *   音量は 100% で右半分を押すと 0%、0% で左半分を押すと 100% になり、
 *   ON/OFF の項目は切り替わります。
 *   長押ししても、反対の端へ移るのは押したときの 1 回だけで、
 *   繰り返しでは端で止まります。
 *
 * 値の欄の左右どちらか半分を長押しすると、値を繰り返し増減できます。
 * 指やマウスカーソルが押し始めた側や行から外れると、
 * 押したまま戻しても、押し直すまで増減が止まります。
 * 値の欄を押したまま 2 本目の指でタップする（標準のキャンセル操作）と、
 * その押下中の矢印による変更を取り消して、オプション画面が閉じます。
 * 別の入力による値の変化を検出した場合は、その値が残ります。
 *
 * 音量と ON/OFF の項目では、値の欄より左（項目名の部分）を
 * タップ・クリックしたときの動作を「項目名のタップ」（OptionNameTap）で選べます。
 * - 何もしない（doNothing、デフォルト）では、タップ・クリックによる操作を
 *   おこないません。マウスを重ねると、標準の動作で行が選ばれることがあります。
 * - 標準のタップ操作（defaultTap）では、未選択の行をタップすると選択し、
 *   選択中の行をタップするとツクール標準の決定動作になります。
 *
 * 注意：「値のループ」は値の欄のタップ・クリックにだけ適用されます。
 * 決定キーや「標準のタップ操作」で選択中の項目名をタップした場合は、
 * ツクール標準の決定動作になります。音量は「ループしない」設定でも
 * 1 段階上がり、100% を超える場合は 0% に戻ります。
 *
 * このプラグインは音量と ON/OFF の項目の描画を置き換えます。
 * 同じ項目の描画を変える他のプラグインとは、併用できない場合があります。
 */

(() => {
  'use strict';

  const parameters = PluginManager.parameters('HTN_OptionArrows');
  // 旧パラメータだけを持つプロジェクトでも保存済みの設定を使う
  const ignoresNameTap = (parameters.OptionNameTap ?? parameters.NameTap) !== 'defaultTap';
  const stopsAtEdge = (parameters.ValueAreaLoop ?? parameters.EdgeBehavior) !== 'loop';
  const arrowAreaWidth = 40;
  const minimumNameWidth = 100;

  // 既存クラスに独自プロパティを足さないよう、押下状態はウィンドウごとに外で持つ
  const optionPressByWindow = new WeakMap();
  let touchStartPosition;
  let releasedAfterTouchStart = false;
  let pendingCancelBeforeRelease = false;
  let cancelBeforeRelease = false;
  let touchPosition;
  let pendingTouchMoves = [];
  let touchMoves = [];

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
    releasedAfterTouchStart = false;
    pendingCancelBeforeRelease = false;
    touchPosition = touchStartPosition;
    pendingTouchMoves = [];
  };

  /**
   * 同じフレームに残る前の解放と区別するため、最後の押下後に届いた解放を記録する
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onRelease = TouchInput._onRelease;
  TouchInput._onRelease = function(x, y) {

    _TouchInput_onRelease.call(this, x, y);

    releasedAfterTouchStart = true;
  };

  /**
   * 解放前のキャンセルを記録し、同じフレームの解放後のキャンセルでも保持する
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onCancel = TouchInput._onCancel;
  TouchInput._onCancel = function(x, y) {

    _TouchInput_onCancel.call(this, x, y);

    pendingCancelBeforeRelease = pendingCancelBeforeRelease || releasedAfterTouchStart === false;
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
    pendingTouchMoves.push(touchPosition);
  };

  /**
   * 前回の更新以降に記録した移動と解放前のキャンセルをウィンドウ処理に渡す
   *
   * @returns {void}
   */
  const _TouchInput_update = TouchInput.update;
  TouchInput.update = function() {

    _TouchInput_update.call(this);

    touchMoves = pendingTouchMoves;
    pendingTouchMoves = [];
    cancelBeforeRelease = pendingCancelBeforeRelease;
    pendingCancelBeforeRelease = false;
  };

  /**
   * 矢印で操作できる行の値と描画・当たり判定に共通の位置を取得する
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {number} index 項目の行番号
   * @returns {?{symbol: string, type: string, value: number|boolean, rect: Rectangle, valueAreaLeft: number, valueAreaRight: number, valueAreaCenterX: number}} 行の情報。矢印の対象外なら null
   */
  function arrowRow(optionsWindow, index) {
    // 他のプラグインが見出しなどの行をシンボルなしで追加していても、
    // 他のプラグインが拡張した getConfigValue などで例外にならないよう先に除く
    const symbol = optionsWindow.commandSymbol(index);
    if (typeof symbol !== 'string') {
      return null;
    }

    const value = optionsWindow.getConfigValue(symbol);
    const type = optionsWindow.isVolumeSymbol(symbol) ? 'volume' : 'boolean';
    const isSupported = type === 'volume' ? Number.isFinite(value) : typeof value === 'boolean';
    if (isSupported === false) {
      return null;
    }

    const rect = optionsWindow.itemLineRect(index);
    const valueAreaRight = rect.x + rect.width;
    const valueAreaLeft = valueAreaRight - optionsWindow.statusWidth() - arrowAreaWidth * 2;
    if (valueAreaLeft - rect.x < minimumNameWidth) {
      return null;
    }

    const valueAreaCenterX = (valueAreaLeft + valueAreaRight) / 2;

    return { symbol, type, value, rect, valueAreaLeft, valueAreaRight, valueAreaCenterX };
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
   * 対象外の項目や項目名の幅を確保できない行は元の描画に任せる
   *
   * @param {number} index 描画する行のインデックス
   * @returns {void}
   */
  const _Window_Options_drawItem = Window_Options.prototype.drawItem;
  Window_Options.prototype.drawItem = function(index) {
    const row = arrowRow(this, index);
    if (row === null) {

      _Window_Options_drawItem.call(this, index);

      return;
    }

    const { type, value, rect, valueAreaLeft, valueAreaRight } = row;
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
   * 入力位置の行、操作する側、項目のシンボルを判定する
   * 項目名は 0、値の欄の中央より左は -1、中央から行の右端までは 1 を返す
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {Point} touchPos キャンバス上の入力位置
   * @returns {?{index: number, direction: number, symbol: string, type: string, value: number|boolean}} 行、向き、シンボル、種類、値。矢印のある行以外では null
   */
  function touchedOptionSide(optionsWindow, touchPos = new Point(TouchInput.x, TouchInput.y)) {
    const localPos = optionsWindow.worldTransform.applyInverse(touchPos);

    // 行の右端は、右余白も含む itemRect で判定する hitTest に任せる
    const index = optionsWindow.hitTest(localPos.x, localPos.y);

    if (index < 0) {
      return null;
    }

    const row = arrowRow(optionsWindow, index);
    if (row === null) {
      return null;
    }

    const contentsX = optionsWindow.origin.x + localPos.x - optionsWindow.padding;
    const { symbol, type, value, valueAreaLeft, valueAreaCenterX } = row;
    const direction = contentsX < valueAreaLeft ? 0 : (contentsX < valueAreaCenterX ? -1 : 1);

    return { index, direction, symbol, type, value };
  }

  /**
   * 矢印のある行では、標準のタップ操作で同じ項目名を押して離したときだけ決定を許す
   * 決定を抑えたクリックにキャンセルが重なっていれば、標準のキャンセル処理を呼ぶ
   *
   * @returns {void}
   */
  const _Window_Options_onTouchOk = Window_Options.prototype.onTouchOk;
  Window_Options.prototype.onTouchOk = function() {
    const end = touchedOptionSide(this);
    if (end !== null) {
      const start = releasedAfterTouchStart && touchStartPosition !== undefined
        ? touchedOptionSide(this, touchStartPosition)
        : null;
      if (ignoresNameTap || end.direction !== 0 || start === null || start.direction !== 0 ||
          start.index !== end.index || start.symbol !== end.symbol) {
        if (TouchInput.isCancelled()) {
          this.onTouchCancel();
        }

        return;
      }
    }

    _Window_Options_onTouchOk.call(this);
  };

  /**
   * @typedef {object} ValuePress
   * @property {'value'} kind 値の欄の押下
   * @property {number} index 押し始めた行
   * @property {number} direction 左は -1、右は 1
   * @property {string} symbol 項目のシンボル
   * @property {string} type 値の種類
   * @property {number|boolean} valueBeforePress 元の値
   * @property {number|boolean} latestValue 矢印で操作した直後の値
   * @property {boolean} canRestoreValue 矢印で変更し、キャンセルで元に戻せるか
   * @property {boolean} canRepeat 長押しで繰り返せるか
   */

  /**
   * 押し始めた項目が同じ行で選択中のときだけ、押した側へ値を 1 段階変える
   * 押した側の端にあるときは、canWrap が true で ValueAreaLoop が loop なら反対の端へ移し、
   * それ以外は値を変えない
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {ValuePress} press 値の欄の押下状態
   * @param {boolean} canWrap 反対の端へ移ってよいか
   * @returns {void}
   */
  function changeByValueSide(optionsWindow, press, canWrap) {
    const { index, direction, symbol, type, latestValue } = press;

    // cursorLeft と cursorRight は選択中の行の値を変えるため、行番号とシンボルの両方を照合する
    const isPressedOptionSelected = optionsWindow.index() === index && optionsWindow.currentSymbol() === symbol;
    if (isPressedOptionSelected === false || optionsWindow.isCommandEnabled(index) === false) {
      return;
    }

    if (isAtEdge(type, latestValue, direction)) {
      if (canWrap === false || stopsAtEdge) {
        return;
      }

      optionsWindow.changeValue(symbol, wrappedValue(type, direction));
      // 反対の端へ移った後は、同じ長押しで続けて増減しない
      press.canRepeat = false;
    } else if (direction < 0) {
      // 増減の幅などを変える他のプラグインの拡張を引き継ぐため、標準の左右キーの処理を使う
      optionsWindow.cursorLeft();
    } else {
      optionsWindow.cursorRight();
    }

    press.latestValue = optionsWindow.getConfigValue(symbol);
    press.canRestoreValue = press.canRestoreValue || press.latestValue !== latestValue;
  }

  /**
   * 押下を無視する項目名を記録するか、値の欄を押した行を選択して値を変える
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {{index: number, direction: number, symbol: string, type: string, value: number|boolean}} hit 押し始めた位置の項目
   * @returns {void}
   */
  function beginOptionPress(optionsWindow, hit) {
    const { index, direction, symbol, type, value } = hit;
    if (direction === 0) {
      optionPressByWindow.set(optionsWindow, { kind: 'ignoredName' });

      return;
    }

    // 標準のタッチ選択と同じく、カーソルを動かせないときは別の行を選ばない
    const isRowChanged = optionsWindow.index() !== index;
    if (isRowChanged && optionsWindow.isCursorMovable() === false) {
      return;
    }

    const press = {
      kind: 'value', index, direction, symbol, type,
      valueBeforePress: value, latestValue: value, canRestoreValue: false, canRepeat: true
    };
    optionPressByWindow.set(optionsWindow, press);
    if (isRowChanged) {
      optionsWindow.select(index);
    }

    const canWrap = true;
    changeByValueSide(optionsWindow, press, canWrap);

    // 標準のタッチ選択と同じく、行が変わったらカーソル音を鳴らす
    // 値が変わったときは changeValue が鳴らすため、二重に鳴らさない
    if (isRowChanged && press.canRestoreValue === false) {
      optionsWindow.playCursorSound();
    }
  }

  /**
   * 指やポインターが押し始めた行の同じ側にある間、値を繰り返し変える
   * 一度外れたら、押し直すまで繰り返さない
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {ValuePress} press 値の欄の押下状態
   * @returns {void}
   */
  function repeatValuePress(optionsWindow, press) {
    // キー操作などで値が変わったら、以降の繰り返しと復元をやめる
    if (optionsWindow.getConfigValue(press.symbol) !== press.latestValue) {
      press.canRepeat = false;
      press.canRestoreValue = false;
    }

    if (press.canRepeat === false) {
      return;
    }

    const isOnPressedSide = position => {
      const hit = touchedOptionSide(optionsWindow, position);

      return hit !== null && hit.index === press.index && hit.direction === press.direction && hit.symbol === press.symbol;
    };

    // 最後の位置も照合し、ポインターが動かずスクロールで行がずれた場合も止める
    if (optionsWindow.index() !== press.index || touchMoves.every(isOnPressedSide) === false ||
        isOnPressedSide(touchPosition) === false) {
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
   * 押下を破棄し、解放前のキャンセルで矢印による変更が残っていれば元に戻す
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @returns {void}
   */
  function cancelOptionPress(optionsWindow) {
    const press = optionPressByWindow.get(optionsWindow);
    optionPressByWindow.delete(optionsWindow);

    if (cancelBeforeRelease && press?.kind === 'value' && press.canRestoreValue &&
        optionsWindow.getConfigValue(press.symbol) === press.latestValue) {
      const { symbol, valueBeforePress } = press;
      optionsWindow.setConfigValue(symbol, valueBeforePress);

      // 押下後に項目の並びが変わることがあるため、戻した項目の現在の行を探す
      const index = optionsWindow.findSymbol(symbol);
      if (index >= 0) {
        optionsWindow.redrawItem(index);
      }
    }
  }

  /**
   * 値の欄の操作や無視する項目名の押下から解放までは標準の選択や決定を抑える
   * これらの押下にキャンセルが重なったら、クリックより優先して標準のキャンセル処理を呼ぶ
   *
   * @returns {void}
   */
  const _Window_Options_processTouch = Window_Options.prototype.processTouch;
  Window_Options.prototype.processTouch = function() {
    // 他のウィンドウに操作が移ったら、値を戻さずに押下状態だけを破棄する
    if (this.isOpenAndActive() === false) {
      optionPressByWindow.delete(this);

      _Window_Options_processTouch.call(this);

      return;
    }

    const triggered = TouchInput.isTriggered();
    const hit = triggered ? touchedOptionSide(this, touchStartPosition) : null;
    const startsManagedPress = hit !== null && (hit.direction !== 0 || ignoresNameTap);

    // 前の押下の解放と次の押下・キャンセルが同じフレームに重なっても、前の操作の値は戻さない
    if (triggered) {
      optionPressByWindow.delete(this);
    }

    // 押下とキャンセルが同じフレームなら、キャンセルを先に扱い初回の増減を省く
    if (TouchInput.isCancelled() && (optionPressByWindow.has(this) || startsManagedPress)) {
      cancelOptionPress(this);
      this.onTouchCancel();

      return;
    }

    if (startsManagedPress) {
      beginOptionPress(this, hit);
    }

    const press = optionPressByWindow.get(this);
    if (press === undefined) {

      _Window_Options_processTouch.call(this);

      return;
    }

    // 解放したフレームも標準処理を呼ばず、クリックによる決定やホバーによる選択と重ならないようにする
    if (TouchInput.isPressed() === false) {
      optionPressByWindow.delete(this);

      return;
    }

    if (press.kind === 'value') {
      repeatValuePress(this, press);
    }
  };

  /**
   * 同じウィンドウレイヤーにあるオプションウィンドウと戻るボタンの重なりを判定する
   *
   * @param {Rectangle} rect オプションウィンドウの矩形
   * @param {Sprite_Button} button 戻るボタン
   * @param {number} x 調べるウィンドウの X 座標
   * @param {number} width 調べるウィンドウの幅
   * @returns {boolean} 重なっているか
   */
  function overlapsCancelButton(rect, button, x = rect.x, width = rect.width) {
    return x < button.x + button.width && x + width > button.x &&
      rect.y < button.y + button.height && rect.y + rect.height > button.y;
  }

  /**
   * 値の欄を押し始めたときはタッチスクロールを抑える
   * 標準の更新順では processTouch がタッチスクロール処理より先に実行されるため、
   * そこで記録した押下状態を使う
   *
   * @returns {void}
   */
  const _Window_Options_onTouchScrollStart = Window_Options.prototype.onTouchScrollStart;
  Window_Options.prototype.onTouchScrollStart = function() {
    const press = optionPressByWindow.get(this);
    if (press?.kind === 'value') {
      // OS の touchcancel などで解放を検出できなかったスクロールを終了する
      if (this._scrollTouching === true) {
        this.onTouchScrollEnd();
      }

      // 慣性スクロールで押した行がずれないよう、標準の押下時と同じく加速度を止める
      this.setScrollAccel(0, 0);

      return;
    }

    _Window_Options_onTouchScrollStart.call(this);
  };

  /**
   * 項目名の幅を確保するため、ウィンドウ幅に矢印 2 つ分を足す
   * UI エリアの幅を上限に中心をそろえて広げ、UI エリアからはみ出す分は内側へ寄せる
   * 広げると戻るボタンと重なる場合は元の幅を使う
   * 元の矩形も重なる場合はボタンの下に移し、UI エリアに収まる高さにする
   *
   * @returns {Rectangle} UI エリアと戻るボタンに合わせた矩形
   */
  const _Scene_Options_optionsWindowRect = Scene_Options.prototype.optionsWindowRect;
  Scene_Options.prototype.optionsWindowRect = function() {

    const rect = _Scene_Options_optionsWindowRect.call(this);
    const cancelButton = this._cancelButton;

    if (rect.width > Graphics.boxWidth) {
      rect.x = 0;
      rect.width = Graphics.boxWidth;
    }

    // 同じタップで項目と戻るボタンが反応しないように、標準の矩形でも重なりを調べる
    if (cancelButton != null && overlapsCancelButton(rect, cancelButton)) {
      rect.y = cancelButton.y + cancelButton.height;
      rect.height = Math.min(rect.height, Math.max(0, Graphics.boxHeight - rect.y));

      return rect;
    }

    const width = Math.min(rect.width + arrowAreaWidth * 2, Graphics.boxWidth);
    // すでに UI エリア全体の幅を使っていれば広げない
    if (width <= rect.width) {
      return rect;
    }

    const x = (rect.x - (width - rect.width) / 2).clamp(0, Graphics.boxWidth - width);
    if (cancelButton != null && overlapsCancelButton(rect, cancelButton, x, width)) {
      return rect;
    }

    rect.x = x;
    rect.width = width;

    return rect;
  };
})();
