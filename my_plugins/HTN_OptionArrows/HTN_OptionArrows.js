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
 *   This setting applies only to volume options.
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
 *   この設定は、数値で指定をおこなう音量項目に適用されます。
 *   ON/OFF の項目には効きません。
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

  // 押下状態を既存クラスのプロパティから分離し、ウィンドウと同じ寿命で管理する
  const optionPressByWindow = new WeakMap();
  let touchStartPosition;
  let touchReleasePosition;
  let pendingCancelBeforeRelease = false;
  let cancelBeforeRelease = false;
  let touchPosition;
  let pendingTouchMoves = [];
  let touchMoves = [];

  /**
   * 押下位置を記録し、追跡状態を初期化する
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onTrigger = TouchInput._onTrigger;
  TouchInput._onTrigger = function(x, y) {

    _TouchInput_onTrigger.call(this, x, y);

    // 同じフレームに解放が届くと TouchInput の座標が更新されるため、押下位置を別に保持する
    touchStartPosition = new Point(x, y);
    // 同じフレームに前の解放が残る場合もあるため、押下ごとに解放位置を初期化する
    touchReleasePosition = undefined;
    pendingCancelBeforeRelease = false;
    touchPosition = touchStartPosition;
    pendingTouchMoves = [];
  };

  /**
   * 解放時の座標を記録する
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onRelease = TouchInput._onRelease;
  TouchInput._onRelease = function(x, y) {

    _TouchInput_onRelease.call(this, x, y);

    // 同じフレームに解放後のホバーが届くと TouchInput の座標が変わるため、解放位置を別に保持する
    touchReleasePosition = new Point(x, y);
  };

  /**
   * 解放前に届いたキャンセルを記録する
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onCancel = TouchInput._onCancel;
  TouchInput._onCancel = function(x, y) {

    _TouchInput_onCancel.call(this, x, y);

    // 1 フレームに複数のキャンセルが届く場合があるため、解放前のキャンセルの記録を保持する
    pendingCancelBeforeRelease = pendingCancelBeforeRelease || touchReleasePosition === undefined;
  };

  /**
   * 移動イベントの座標を記録する
   *
   * @param {number} x キャンバス上の X 座標
   * @param {number} y キャンバス上の Y 座標
   * @returns {void}
   */
  const _TouchInput_onMove = TouchInput._onMove;
  TouchInput._onMove = function(x, y) {

    _TouchInput_onMove.call(this, x, y);

    // TouchInput は移動量がしきい値を超えてから座標を更新するため、引数の座標を使う
    touchPosition = new Point(x, y);
    pendingTouchMoves.push(touchPosition);
  };

  /**
   * 移動とキャンセルの記録をフレームごとに引き渡す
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
   * 矢印の描画と当たり判定に使う行の情報を取得する
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {number} index 項目の行番号
   * @returns {?{symbol: string, type: string, value: number|boolean, rect: Rectangle, valueAreaLeft: number, valueAreaRight: number, valueAreaCenterX: number}} 矢印の対象外なら null
   */
  function arrowRow(optionsWindow, index) {
    // 併用プラグインが追加した見出しなどに備え、値を読む前にシンボルを確かめる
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
   * @param {number|boolean} value 現在の値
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
   * ループで反対の端に移ったときの値を返す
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
   * 対象項目の値の左右に矢印を描く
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

    // ON/OFF は左右どちらでも切り替わるため、端で止まる音量の矢印だけをさらに薄くする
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
   * 入力位置にある行と、その行のどこを押したかを調べる
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {Point} touchPos キャンバス上の入力位置
   * @returns {?{index: number, direction: number, symbol: string, type: string, value: number|boolean}} 矢印の対象外なら null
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
    // direction の 0 は項目名、-1 は値の欄の左側、1 は右側
    const direction = contentsX < valueAreaLeft ? 0 : (contentsX < valueAreaCenterX ? -1 : 1);

    return { index, direction, symbol, type, value };
  }

  /**
   * 項目名のクリックを処理するフレームの解放位置を返す
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @returns {Point|undefined} 項目名のクリックがある場合の解放位置
   */
  function nameClickPosition(optionsWindow) {
    const press = optionPressByWindow.get(optionsWindow);

    return press?.kind === 'name' && TouchInput.isClicked() ? touchReleasePosition : undefined;
  }

  /**
   * 項目名のクリックを処理している間はホバーによる選択を遅らせる
   *
   * @returns {boolean} ホバーによる選択が有効か
   */
  const _Window_Options_isHoverEnabled = Window_Options.prototype.isHoverEnabled;
  Window_Options.prototype.isHoverEnabled = function() {
    // 標準処理は決定より先にホバーで選択を変えるため、クリックの処理が終わってからホバーを扱う
    if (nameClickPosition(this) !== undefined) {
      return false;
    }

    return _Window_Options_isHoverEnabled.call(this);
  };

  /**
   * 項目名のクリックでは解放位置から行番号を求める
   *
   * @returns {number} 入力位置の行番号（範囲外なら -1）
   */
  const _Window_Options_hitIndex = Window_Options.prototype.hitIndex;
  Window_Options.prototype.hitIndex = function() {
    const position = nameClickPosition(this);
    if (position === undefined) {
      return _Window_Options_hitIndex.call(this);
    }

    const localPos = this.worldTransform.applyInverse(position);

    return this.hitTest(localPos.x, localPos.y);
  };

  /**
   * 矢印のある行で項目名へのタップを決定として扱う
   *
   * @returns {void}
   */
  const _Window_Options_onTouchOk = Window_Options.prototype.onTouchOk;
  Window_Options.prototype.onTouchOk = function() {
    const press = optionPressByWindow.get(this);
    const release = nameClickPosition(this);
    const end = touchedOptionSide(this, release);
    if (press?.kind === 'name' || end !== null) {
      // 標準の決定処理は現在選択中の項目を変更するため、押した項目と選択中の項目を照合する
      const confirmsPressedName = release !== undefined && end?.direction === 0 &&
        press.index === end.index && press.symbol === end.symbol && this.index() === end.index;
      if (confirmsPressedName === false) {
        // 標準処理はクリックを優先するため、決定を抑えた場合はここでキャンセルを処理する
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
   * 選択中の項目の値を、押した側に 1 段階変える
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @param {ValuePress} press 値の欄の押下状態
   * @param {boolean} canWrap 反対の端へ移ってよいか
   * @returns {void}
   */
  function changeByValueSide(optionsWindow, press, canWrap) {
    const { index, direction, symbol, type, latestValue } = press;

    // 増減幅の拡張を引き継ぐため、通常の増減には cursorLeft と cursorRight を使う。
    // どちらも選択中の項目を変更するため、押した行の番号とシンボルを照合する。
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
      optionsWindow.cursorLeft();
    } else {
      optionsWindow.cursorRight();
    }

    press.latestValue = optionsWindow.getConfigValue(symbol);
    press.canRestoreValue = press.canRestoreValue || press.latestValue !== latestValue;
  }

  /**
   * 押下を記録し、値の欄を押した場合は対象行を選択して値を変える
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

    // 値が変わると changeValue が音を鳴らすため、行だけが変わった場合にここで鳴らす
    if (isRowChanged && press.canRestoreValue === false) {
      optionsWindow.playCursorSound();
    }
  }

  /**
   * 押し始めた行の同じ側にとどまる間、長押しで値を繰り返し変える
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

    // 同じフレーム内に範囲外へ出て戻る場合もあるため、移動の途中の座標をすべて照合する。
    // ポインターが動かなくてもスクロールで行がずれる場合があるため、最後の位置も確認する。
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
   * キャンセル時に押下を終了し、確定前の変更を戻す
   *
   * @param {Window_Options} optionsWindow オプションウィンドウ
   * @returns {void}
   */
  function cancelOptionPress(optionsWindow) {
    const press = optionPressByWindow.get(optionsWindow);
    optionPressByWindow.delete(optionsWindow);

    // 他の入力による変更を保つため、矢印で最後に設定した値を照合する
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
   * 矢印のある行のタッチ操作とキャンセルを処理する
   *
   * @returns {void}
   */
  const _Window_Options_processTouch = Window_Options.prototype.processTouch;
  Window_Options.prototype.processTouch = function() {
    // ウィンドウが入力を受け付けなくなった場合は、変更済みの値を保って押下状態を破棄する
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
      const clickPosition = nameClickPosition(this);

      _Window_Options_processTouch.call(this);

      if (press !== undefined && TouchInput.isPressed() === false) {
        optionPressByWindow.delete(this);
        if (clickPosition !== undefined && TouchInput.isHovered() && this.isOpenAndActive() && this.isHoverEnabled()) {
          this.onTouchSelect(false);
        }
      }

      return;
    }

    // 値の欄や反応しない設定の項目名では、解放時も標準の選択と決定を抑える
    if (TouchInput.isPressed() === false) {
      optionPressByWindow.delete(this);

      return;
    }

    if (press.kind === 'value') {
      repeatValuePress(this, press);
    }
  };

  /**
   * オプションウィンドウと戻るボタンの重なりを判定する
   *
   * @param {Rectangle} rect オプションウィンドウの矩形
   * @param {Sprite_Button} button 戻るボタン
   * @param {number} [x=rect.x] 調べるウィンドウの X 座標
   * @param {number} [width=rect.width] 調べるウィンドウの幅
   * @returns {boolean} 重なっているか
   */
  function overlapsCancelButton(rect, button, x = rect.x, width = rect.width) {
    // 同じウィンドウレイヤーにあるため、親を基準にした座標で比較できる
    return x < button.x + button.width && x + width > button.x &&
      rect.y < button.y + button.height && rect.y + rect.height > button.y;
  }

  /**
   * 値の欄を押したときはタッチスクロールを抑える
   *
   * @returns {void}
   */
  const _Window_Options_onTouchScrollStart = Window_Options.prototype.onTouchScrollStart;
  Window_Options.prototype.onTouchScrollStart = function() {
    // 標準の更新順では processTouch が先に実行されるため、そこで記録した押下状態を使う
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
   * 矢印を描く幅を確保し、戻るボタンを避けてオプションウィンドウを配置する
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

    // 項目と戻るボタンが重なると、同じタップで両方が反応する。
    // 標準の矩形が重なる場合は、ボタンの上下で広い側に収める。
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
    if (width <= rect.width) {
      return rect;
    }

    // 元の中心にそろえて広げ、UI エリアからはみ出す分は内側へ寄せる
    const x = (rect.x - (width - rect.width) / 2).clamp(0, Graphics.boxWidth - width);
    if (cancelButton != null && overlapsCancelButton(rect, cancelButton, x, width)) {
      return rect;
    }

    rect.x = x;
    rect.width = width;

    return rect;
  };
})();
