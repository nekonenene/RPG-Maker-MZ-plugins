// --------------------------------------------------------------------------
//
// HTN_OptionArrows.js
//
// Copyright (c) 2026 hatonekoe
// This software is released under the MIT License.
// https://opensource.org/license/mit
//
// 2026/12/15 v0.0.1 開発中...
//
// --------------------------------------------------------------------------

/*:
 * @target MZ
 * @plugindesc Adds tappable and clickable arrows to change values on the options screen (v1.0.0)
 * @author hatonekoe - https://hato-neko.x0.com
 * @url https://github.com/nekonenene/RPG-Maker-MZ-plugins/tree/main/my_plugins/HTN_OptionArrows
 *
 * @param RespondToOptionNameTap
 * @text Respond to Option Name Taps
 * @desc Whether volume and ON/OFF options respond to taps or clicks on their names.
 * @type boolean
 * @default false
 * @on Respond
 * @off Ignore
 *
 * @param IsLoopNumValue
 * @text Allow Numeric Wraparound
 * @desc Whether pressing an arrow past the minimum or maximum wraps the value, such as from 100% to 0%.
 * @type boolean
 * @default false
 * @on Loop
 * @off Do Not Loop
 *
 * @help
 * On the RPG Maker MZ options screen, tapping or clicking a volume option
 * normally steps the volume up. This plugin adds ◀ and ▶ arrows so players
 * can adjust the value in either direction.
 *
 * Settings
 *
 * Respond to Option Name Taps
 *   Choose what happens when a player taps or clicks a label on the left,
 *   such as BGM Volume. Respond uses RPG Maker MZ's standard behavior.
 *   We recommend leaving this set to Ignore so tapping the label leaves
 *   the setting alone.
 *
 * Allow Numeric Wraparound
 *   Choose whether pressing the right arrow at 100% wraps volume to 0%
 *   and pressing the left arrow at 0% wraps it to 100%.
 *
 *   This setting applies to numeric options such as volume. For ON/OFF
 *   options, pressing either arrow toggles the value.
 *
 *   With Respond enabled, tapping the name of a selected option uses
 *   RPG Maker MZ's standard OK action. Volume still wraps to 0% if the next
 *   step would take it over 100%, even with Do Not Loop selected.
 *
 * This plugin changes how options are drawn. It may be incompatible with
 * other plugins that change how the options screen looks.
 */

/*:ja
 * @target MZ
 * @plugindesc オプション画面にタップやクリックで値を操作できる矢印を追加 (v1.0.0)
 * @author ハトネコエ - https://hato-neko.x0.com
 * @url https://github.com/nekonenene/RPG-Maker-MZ-plugins/tree/main/my_plugins/HTN_OptionArrows
 *
 * @param RespondToOptionNameTap
 * @text 項目名のタップに反応するか
 * @desc 音量や ON/OFF の項目名をタップ・クリックしたときの動作
 * @type boolean
 * @default false
 * @on 反応する
 * @off 反応しない
 *
 * @param IsLoopNumValue
 * @text 数値のループを許可
 * @desc 矢印を押したときに数値がループするか（100%→0% のようにつながるか）
 * @type boolean
 * @default false
 * @on ループする
 * @off ループしない
 *
 * @help
 * ツクールMZのオプション画面では、タップやクリックだと値の上昇しかできませんが、
 * このプラグインを導入すると ◀ ▶ の矢印が表示され、値の変更がおこないやすくなります。
 *
 * 【設定】
 * 項目名のタップに反応するか：
 *   「BGM 音量」など、オプション左側の項目名が書かれているところを
 *   タップやクリックしたときに反応するかの設定です。
 *
 *   ツクールMZの標準の挙動は「反応する」ですが、
 *   このプラグインとしては「反応しない」に設定しておくほうが
 *   プレイヤーにとって違和感が少なそうでオススメです。
 *
 * 数値のループを許可：
 *   値が 100% のときに右を押したら 0% に、
 *   逆に 0% のときに左を押したら 100% になるかという設定です。
 *
 *   この設定は音量のような数値の項目に適用されます。
 *   ON/OFF の項目は、左右どちらの矢印を押しても値が切り替わります。
 *
 *   「項目名のタップに反応するか」を「反応する」に設定している場合は、
 *   ツクール標準の決定動作に合わせるため、これを「ループしない」の設定にしていても
 *   音量は 100% を超える際に 0% に戻ります。
 *
 * ※このプラグインはオプション項目の描画を置き換えるため、
 *   オプションの見た目を変える他のプラグインとは併用できない可能性があります。
 */

(() => {
  'use strict';

  const parameters = PluginManager.parameters('HTN_OptionArrows');
  const ignoresNameTap = parameters.RespondToOptionNameTap !== 'true';
  const stopsVolumeAtEdge = parameters.IsLoopNumValue !== 'true';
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
   * 押した側の端から反対の端へ移ったときの値を求める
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

    // ON/OFF の項目は左右どちらの矢印でも切り替わるため、音量の項目だけ半透明にする
    const dimsAtEdge = type === 'volume' && stopsVolumeAtEdge;
    const dimsLeftArrow = dimsAtEdge && isAtEdge(type, value, -1);
    const dimsRightArrow = dimsAtEdge && isAtEdge(type, value, 1);
    const context = this.contents.context;
    const centerY = rect.y + rect.height / 2;
    drawArrow(context, valueAreaLeft + arrowAreaWidth / 2, centerY, -1, dimsLeftArrow);
    drawArrow(context, valueAreaRight - arrowAreaWidth / 2, centerY, 1, dimsRightArrow);

    // Canvas に直接描いた矢印をテクスチャに反映する
    this.contents.baseTexture.update();
  };

  /**
   * 入力位置の行、操作する側、項目のシンボルを判定する
   * direction は項目名なら 0、値の欄の左側なら -1、右側なら 1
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
    const press = optionPressByWindow.get(this);
    const end = touchedOptionSide(this);
    if (press?.kind === 'name' || end !== null) {
      // 標準の決定処理は現在選択中の項目を変更するため、押した項目と選択中の項目を照合する
      const confirmsPressedName = releasedAfterTouchStart && press?.kind === 'name' && end?.direction === 0 &&
        press.index === end.index && press.symbol === end.symbol && this.index() === end.index;
      if (confirmsPressedName === false) {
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
   * 押した側の端では、ループできる場合に反対の端へ移す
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
      if (canWrap === false || (type === 'volume' && stopsVolumeAtEdge)) {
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
   * 項目名の押下を記録するか、値の欄を押した行を選択して値を変える
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {{index: number, direction: number, symbol: string, type: string, value: number|boolean}} hit 押し始めた位置の項目
   * @returns {void}
   */
  function beginOptionPress(optionsWindow, hit) {
    const { index, direction, symbol, type, value } = hit;
    if (direction === 0) {
      const kind = ignoresNameTap ? 'ignoredName' : 'name';
      optionPressByWindow.set(optionsWindow, { kind, index, symbol });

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
   * 矢印のある行の押下にキャンセルが重なったら、標準のキャンセル処理を優先する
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

    // 前の押下の解放と次の押下・キャンセルが同じフレームに重なっても、前の操作の値は戻さない
    if (triggered) {
      optionPressByWindow.delete(this);
    }

    // 押下とキャンセルが同じフレームなら、キャンセルを先に扱い初回の増減を省く
    if (TouchInput.isCancelled() && (optionPressByWindow.has(this) || hit !== null)) {
      cancelOptionPress(this);
      this.onTouchCancel();

      return;
    }

    if (hit !== null) {
      beginOptionPress(this, hit);
    }

    const press = optionPressByWindow.get(this);
    if (press === undefined || press.kind === 'name') {

      _Window_Options_processTouch.call(this);

      if (press !== undefined && TouchInput.isPressed() === false) {
        optionPressByWindow.delete(this);
      }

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
   * 元の矩形も重なる場合はボタンの上下で広い側に収める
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
      const aboveBottom = Math.max(0, cancelButton.y);
      const belowTop = Math.min(cancelButton.y + cancelButton.height, Graphics.boxHeight);
      const fitsBetterAbove = aboveBottom > Graphics.boxHeight - belowTop;
      const areaTop = fitsBetterAbove ? 0 : belowTop;
      const areaBottom = fitsBetterAbove ? aboveBottom : Graphics.boxHeight;

      rect.height = Math.min(rect.height, areaBottom - areaTop);
      rect.y = rect.y.clamp(areaTop, areaBottom - rect.height);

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
