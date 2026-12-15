# RPGツクールMZ プラグイン開発における注意点・前提知識

プラグイン開発の中で実際に踏んだ落とし穴や、知っておくと実装効率が上がる知識をまとめたドキュメント。

## インデックス

実装を始める前にこの一覧を確認し、作業内容と関連する項目があれば該当セクションを読むこと。

| セクション | 関連キーワード |
|---|---|
| [既存バトラーの独自プロパティは `initMembers` で初期化されない](#既存バトラーの独自プロパティは-initMembers-で初期化されない) | バトラー, カスタムプロパティ, セーブデータ |
| [バトル中だけの独自プロパティもセーブデータに残り得る](#バトル中だけの独自プロパティもセーブデータに残り得る) | バトラー, カスタムプロパティ, 一時プロパティ, onBattleStart, onBattleEnd, delete, セーブデータ |
| [独自プロパティに `Set` や `Map` を使う場合は保存対象にしない](#独自プロパティに-set-や-map-を使う場合は保存対象にしない) | Set, Map, JSON, セーブデータ, onBattleStart, onBattleEnd |
| [`removeState` はゲーム開始時にも呼ばれる](#removeState-はゲーム開始時にも呼ばれる) | ステート, removeState, null チェック |
| [`Game_Action.prototype.apply` はバトル外でも呼ばれる](#Game_Actionprototypeapply-はバトル外でも呼ばれる) | アクション, スキル, アイテム, inBattle |
| [ターン制バトルでのダメージポップアップは直接呼べない](#ターン制バトルでのダメージポップアップは直接呼べない) | ポップアップ, ダメージ表示, ターン制, TPB |
| [ステートの `meta` はすべて文字列](#ステートの-meta-はすべて文字列) | ステート, メモ欄, meta, タグ, 型変換, 大文字小文字 |
| [通常攻撃によるステート付与の検出](#通常攻撃によるステート付与の検出) | ステート付与, 通常攻撃, effects, dataId |
| [エネミーの識別はインデックスでおこなう](#エネミーの識別はインデックスでおこなう) | エネミー, 識別, インデックス, actorId |
| [エネミーは `level` を持たない](#エネミーは-level-を持たない) | エネミー, level, ダメージ計算式, NaN |
| [アクターの並び順は actorId とは異なる](#アクターの並び順は-actorId-とは異なる) | アクター, パーティ, 並び順, findIndex |
| [死亡後のステート解除メッセージを正しい順序で表示する](#死亡後のステート解除メッセージを正しい順序で表示する) | 死亡, ステート解除, メッセージ順序, displayBattlerStatus |
| [`displayRegeneration` はダメージ音を鳴らさない](#displayRegeneration-はダメージ音を鳴らさない) | リジェネ, ダメージ音, SE, performDamage |
| [`gainTp` だけフックしても TP 変化を完全には捕捉できない](#gainTp-だけフックしても-TP-変化を完全には捕捉できない) | TP, setTp, gainTp, フック, 他プラグイン対応 |
| [ダメージ音のカスタマイズは SoundManager フックでおこなう](#ダメージ音のカスタマイズは-SoundManager-フックでおこなう) | ダメージ音, SE, SoundManager, performDamage |
| [押下中の `TouchInput` 座標は移動量が 10 px を超えるまで追従しない](#押下中の-touchinput-座標は移動量が-10-px-を超えるまで追従しない) | TouchInput, moveThreshold, 座標, 当たり判定 |
| [`TouchInput.isRepeated()` は押し続けていれば最初のフレームも真になる](#touchinputisrepeated-は押し続けていれば最初のフレームも真になる) | TouchInput, isTriggered, isRepeated, 長押し |
| [2 本指タップのキャンセルは押下より後のフレームにも届く](#2-本指タップのキャンセルは押下より後のフレームにも届く) | TouchInput, isTriggered, isCancelled, マルチタッチ, 設定値の復元 |
| [`Window_Options` の左右キーと決定は音量以外の項目に真偽値を書き込む](#window_options-の左右キーと決定は音量以外の項目に真偽値を書き込む) | Window_Options, ConfigManager, 設定値, 音量 |
| [戻るボタンとウィンドウのクリックは反映されるタイミングがずれる](#戻るボタンとウィンドウのクリックは反映されるタイミングがずれる) | Sprite_Button, Input, TouchInput, virtualClick, isClicked, タッチ UI |
| [複数フレームにまたがる操作ではコマンドのシンボルを保持する](#複数フレームにまたがる操作ではコマンドのシンボルを保持する) | Window_Command, refresh, commandSymbol, findSymbol, 行番号 |

---

## 既存バトラーの独自プロパティは `initMembers` で初期化されない

**`initMembers` はセーブデータ読み込み時には呼ばれない。**

`initMembers` が呼ばれるのは `new Game_Actor()` / `new Game_Enemy()` のタイミングのみ。  
プロジェクト途中からプラグインを追加した場合や、セーブデータを読み込んで戦闘を開始した場合は、  
すでに生成済みのバトラーインスタンスに対して `initMembers` は実行されない。  
その結果、独自プロパティが `undefined` のままになり、実行時エラーになる。

独自プロパティを追加する場合は、`initMembers` だけに依存せず、  
そのプロパティを使う処理の前に `undefined` の可能性を考慮して初期化する。

```javascript
if (this._myCustomData === undefined) {
  this._myCustomData = {};
}
```

---

## バトル中だけの独自プロパティもセーブデータに残り得る

`Game_Battler` / `Game_Actor` は戦闘終了時に作り直されるわけではない。  
アクターは `$gameActors` / `$gameParty` 側に保持され続けるため、  
バトル中だけのつもりで追加した独自プロパティも、残したままだとセーブデータに入る可能性がある。

バトル中だけ使う一時プロパティは、`onBattleStart` で初期化し、`onBattleEnd` で削除する。  
`null` 代入でも実行時の参照事故は避けられるが、セーブデータに不要な値を残さない目的では `delete` が明確。

```javascript
const _Game_Battler_onBattleStart = Game_Battler.prototype.onBattleStart;
Game_Battler.prototype.onBattleStart = function(advantageous) {
  _Game_Battler_onBattleStart.call(this, advantageous);

  this._myPlugin_TemporaryData = {};
};

const _Game_Battler_onBattleEnd = Game_Battler.prototype.onBattleEnd;
Game_Battler.prototype.onBattleEnd = function() {
  _Game_Battler_onBattleEnd.call(this);

  delete this._myPlugin_TemporaryData;
};
```

既存セーブデータや戦闘中セーブ系プラグインとの併用を考慮する場合は、  
使用直前にも型チェックを入れて初期化し直すと安全。

```javascript
if (this._myPlugin_TemporaryData == null) {
  this._myPlugin_TemporaryData = {};
}
```

---

## 独自プロパティに `Set` や `Map` を使う場合は保存対象にしない

RPGツクールMZのセーブデータはJSONとして保存される。  
`Set` や `Map` はJSON化しても中身が保存されず、ロード後に通常のオブジェクト `{}` になり得る。

```javascript
JSON.stringify(new Set([1, 2, 3])); // "{}"
```

そのため、`Set` として保存したつもりの独自プロパティに対して、  
ロード後に `.has()` / `.add()` / `.clear()` を呼ぶとエラーになる。

```javascript
this._myPlugin_StateIds = new Set();

// ロード後に {} になっていると TypeError
this._myPlugin_StateIds.has(stateId);
```

`Set` / `Map` は、保存されない一時データとして使う場合に限る。  
使う場合は `onBattleStart` など確実なタイミングで初期化し、`onBattleEnd` などで `delete` する。

```javascript
const _Game_Battler_onBattleStart = Game_Battler.prototype.onBattleStart;
Game_Battler.prototype.onBattleStart = function(advantageous) {
  _Game_Battler_onBattleStart.call(this, advantageous);

  this._myPlugin_StateIds = new Set();
};

const _Game_Battler_onBattleEnd = Game_Battler.prototype.onBattleEnd;
Game_Battler.prototype.onBattleEnd = function() {
  _Game_Battler_onBattleEnd.call(this);

  delete this._myPlugin_StateIds;
};
```

セーブデータに残す必要があるデータは、配列や通常オブジェクトなどJSONで正しく復元できる形にする。

---

## `removeState` はゲーム開始時にも呼ばれる

`setupNewGame` → `Game_Battler.prototype.refresh` の流れで、**ゲーム開始時にも `removeState` が呼ばれる**。

`removeState` をフックする場合、独自プロパティがまだ初期化されていない可能性があるため、  
必ず `null` チェックを入れること。

```javascript
const _Game_Battler_removeState = Game_Battler.prototype.removeState;
Game_Battler.prototype.removeState = function(stateId) {
  _Game_Battler_removeState.call(this, stateId);

  // _myCustomData はゲーム開始時には undefined の可能性があるため null チェック必須
  if (this._myCustomData != null) {
    delete this._myCustomData[stateId];
  }
};
```

---

## `Game_Action.prototype.apply` はバトル外でも呼ばれる

メニュー画面でのアイテム使用や、イベントスクリプトからのスキル実行など、  
`apply` は**戦闘中以外でも呼ばれる**。

バトル専用の処理（ドレイン実行者の記録、バトルログへの書き込みなど）をフックする場合は、  
冒頭に `$gameParty.inBattle()` チェックを入れること。

```javascript
const _Game_Action_apply = Game_Action.prototype.apply;
Game_Action.prototype.apply = function(target) {
  _Game_Action_apply.call(this, target);

  if (!$gameParty.inBattle()) return; // バトル外は何もしない
  // バトル専用の処理...
};
```

---

## ターン制バトルでのダメージポップアップは直接呼べない

`regenerateAll`（ターン終了時の自然回復）の中でバトラーの `result` を設定して  
`startDamagePopup()` を呼んでも、**ターン制バトルではポップアップが表示されない**。

**原因：** `endAllBattlersTurn()` → `onTurnEnd()` → `clearResult()` が同期的に走るため、  
スプライト層がポップアップを処理する前に `result` が空になってしまう。  
（TPBでは処理タイミングが異なるため問題は起きない）

**解決策：** `Window_BattleLog.push('メソッド名', ...)` でキューに積み、  
キュー処理のタイミングで `result` を再セットする。

```javascript
// Window_BattleLog に独自メソッドを追加
Window_BattleLog.prototype.showMyPopup = function(battler, amount) {
  battler._result.hpAffected = true;
  battler._result.hpDamage = -amount; // 負の値 = 回復
  battler.startDamagePopup();
};

// キュー経由で呼び出す
this.push('showMyPopup', battler, amount);
```

---

## ステートの `meta` はすべて文字列

RPGツクールMZはメモ欄のタグを自動パースして `state.meta` に格納するが、  
**値はすべて文字列型**で返ってくる。数値・真偽値への変換は自分でおこなう必要がある。

```javascript
// <MyTag: 50>  →  state.meta.MyTag === '50'  (文字列)
const value = Number(state.meta.MyTag ?? 0);

// <MyFlag: true>  →  state.meta.MyFlag === 'true'  (文字列)
const flag = String(state.meta.MyFlag).toLowerCase() === 'true';

// <MyTag>  →  state.meta.MyTag === ''  (空文字列、または true の場合もある)
const exists = state.meta.MyTag != null;
```

タグ内の `<` や `>` はHTMLエンティティ（`&lt;` / `&gt;`）でエスケープして書かれる場合があり、  
RPGツクールMZは自動変換しないため、`eval` などで使う前に手動で置換が必要。

```javascript
const formula = String(state.meta.MyFormula ?? '').replace('&lt;', '<').replace('&gt;', '>');
```

また、`state.meta` のキーはメモ欄に書かれたタグ名そのままになるため、  
**大文字小文字も含めて完全一致で参照する必要がある**。

```javascript
// <Plugin_Ids: 2>  →  state.meta.Plugin_Ids
// <Plugin_IDs: 2>  →  state.meta.Plugin_IDs
```

`Ids` と `IDs` のような表記ゆれを許可したい場合は、  
プラグイン側で別名タグとして明示的に読み取る必要がある。

---

## 通常攻撃によるステート付与の検出

`item().effects` の各要素には `{ code, dataId, value1, value2 }` が入っている。  
`code === Game_Action.EFFECT_ADD_STATE`（= 21）がステート付与を意味するが、  
**`dataId === 0` は「通常攻撃のステート付与特性」を意味し、具体的なステートIDではない**。

通常攻撃でのステート付与を検出したい場合は `subject().attackStates()` で実際のステートIDを確認する。

```javascript
const hasAddDrainState = this.item().effects.some(
  (e) =>
    e.code === Game_Action.EFFECT_ADD_STATE &&
    (e.dataId === state.id || (e.dataId === 0 && this.subject().attackStates().includes(state.id)))
);
```

---

## エネミーの識別はインデックスでおこなう

エネミーはアクターの `actorId` のような永続IDを持たない。  
**`$gameTroop.members()` 内のインデックス**（0始まり）で識別する。

```javascript
// 保存
const enemyIndex = battler.index(); // Game_Enemy.prototype.index()

// 復元
const enemy = $gameTroop.members()[enemyIndex];
```

同名のエネミーが複数いる場合でもインデックスで区別できる。

---

## エネミーは `level` を持たない

`Game_Actor` は `level` プロパティを持つが、**`Game_Enemy` には `level` が存在しない**（`undefined`）。

`formula` タイプのダメージ計算式など、`drainer.level` や `drainTarget.level` を参照する処理では、  
対象がエネミーの場合に `undefined` が返り、計算結果が `NaN` になったりエラーが発生したりする。

ドキュメントやヘルプテキストで `level` を使える変数として紹介する場合は、  
「エネミーには `level` がないため注意」と明記すること。  
式の中で使いたい場合は `battler.level ?? 1` のようにフォールバックを設けると安全。

```javascript
// 危険：drainer がエネミーのとき undefined になる
drainer.level * 10

// 安全：フォールバックを設ける
(drainer.level ?? 1) * 10
```

---

## アクターの並び順は actorId とは異なる

`actor.actorId()` はデータベース上の固定IDだが、  
**パーティーでの並び順は `$gameParty.members()` のインデックス**であり、これは動的に変わる。

表示順などでパーティー順に並べたい場合は `findIndex` を使う。

```javascript
const partyOrder = $gameParty.members().findIndex(m => m.actorId() === info.actorId);
```

---

## 死亡後のステート解除メッセージを正しい順序で表示する

`die()` のフックの中で `displayAutoAffectedStatus` を直接呼ぶと、  
**ダメージ表示や「〇〇は倒れた」メッセージより先にキューへ積まれてしまい**、順序が逆転する。

`BattleManager.displayBattlerStatus` をフックし、死亡バトラーの表示処理が済んだ直後に  
ペンディングリストを処理するパターンが有効。

```javascript
const _displayBattlerStatus = BattleManager.displayBattlerStatus;
BattleManager.displayBattlerStatus = function(battler, current) {
  _displayBattlerStatus.call(this, battler, current);

  const pending = BattleManager._myPendingBattlers;
  if (pending == null || pending.length === 0) return;

  BattleManager._myPendingBattlers = [];
  for (const b of pending) {
    _displayBattlerStatus.call(this, b, false);
  }
};
```

また、解除メッセージだけを表示したい（付与メッセージを出したくない）場合は、  
`result.addedStates` を一時的に空にしてから呼び出す。

```javascript
const saved = battler._result.addedStates;
battler._result.addedStates = [];
_displayBattlerStatus.call(this, battler, false);
battler._result.addedStates = saved;
```

---

## `displayRegeneration` はダメージ音を鳴らさない

スキル・アイテムによるHP変化は `displayHpDamage` → `push("performDamage")` → `target.performDamage()` の流れで  
ダメージ音（`playActorDamage` / `playEnemyDamage`）が鳴る。

一方、ターン終了時のリジェネは `displayRegeneration` → `push("popupDamage")` のみで、  
**`performDamage` は呼ばれない。つまりダメージ音は鳴らない。**

リジェネに対してカスタムな音を鳴らしたい場合は、`displayRegeneration` をフックして  
`Window_BattleLog.push` 経由で独自メソッドを積む。

```javascript
Window_BattleLog.prototype.mySound = function() {
  SoundManager.playEnemyDamage(); // 任意の音
};

const _displayRegeneration = Window_BattleLog.prototype.displayRegeneration;
Window_BattleLog.prototype.displayRegeneration = function(subject) {
  if (/* 対象バトラーへの条件 */) {
    this.push('mySound'); // ポップアップより前に積む
  }
  _displayRegeneration.call(this, subject);
};
```

---

## `gainTp` だけフックしても TP 変化を完全には捕捉できない

`gainTp` / `gainSilentTp` を経由せず `setTp` を直接呼んでTPを変化させるプラグインが存在する  
（例：`NRP_RecoverAfterAction`）。

TP変化を全パターンで捕捉したい場合は `setTp` 自体をフックする必要がある。  
ただし `initTp`（バトル開始時のTP初期化）も `setTp` を呼ぶため、  
`initTp` フックでバイパスフラグを設定して除外する。

```javascript
// initTp の setTp 呼び出しを除外するフラグ
const _Game_Battler_initTp = Game_Battler.prototype.initTp;
Game_Battler.prototype.initTp = function() {
  this._myIgnoreSetTp = true;

  _Game_Battler_initTp.call(this);

  this._myIgnoreSetTp = false;
};

const _Game_BattlerBase_setTp = Game_BattlerBase.prototype.setTp;
Game_BattlerBase.prototype.setTp = function(tp) {
  if (tp > this._tp && !this._myIgnoreSetTp && /* 条件 */) {
    // TP が増加する呼び出しへの処理
  }

  _Game_BattlerBase_setTp.call(this, tp);
};
```

`gainTp` → `setTp(this.tp + value)` と `gainSilentTp` → `setTp(this.tp + value)` も  
この `setTp` フックを通るが、`gainTp` / `gainSilentTp` 側で先に値を反転していれば  
`tp <= this._tp`（減少）になるためフックを素通りする。

---

## ダメージ音のカスタマイズは SoundManager フックでおこなう

`performDamage` 内で呼ばれる `playActorDamage` / `playEnemyDamage` を差し替えたい場合、  
`performDamage` 自体をオーバーライドすると音以外のアニメーション処理も複製する必要があり保守が難しい。

代わりに `SoundManager.playActorDamage` / `playEnemyDamage` を一時フラグで抑制し、  
カスタム音を後から鳴らすパターンが簡潔。

```javascript
let _suppress = false;

const _SoundManager_playActorDamage = SoundManager.playActorDamage;
SoundManager.playActorDamage = function() {
  if (_suppress) { _suppress = false; return; }

  _SoundManager_playActorDamage.call(this);
};

const _Game_Actor_performDamage = Game_Actor.prototype.performDamage;
Game_Actor.prototype.performDamage = function() {
  if (/* 条件 */) {
    _suppress = true;
    _Game_Actor_performDamage.call(this); // アニメーションは通常通り、音は抑制
    SoundManager.playEnemyDamage();       // 代わりの音
  } else {
    _Game_Actor_performDamage.call(this);
  }
};
```

---

## 押下中の `TouchInput` 座標は移動量が 10 px を超えるまで追従しない

`TouchInput._onMove` は、押下位置からの移動量が X・Y のどちらか一方で `moveThreshold`（標準は 10 px）を超えると、移動中と判定して `_x` / `_y` を更新する。  
一度移動中になると、その押下の間は押下位置の近くに戻っても移動のたびに座標が更新される。

`_onRelease` は解放位置を `_x` / `_y` に書き込む。押下と解放が同じフレームに入り、解放が最後の座標更新なら、`isTriggered()` が真でも、そのフレームで読む `TouchInput.x` / `TouchInput.y` は解放位置になる。

小さなボタンの当たり判定などで押下位置やしきい値以内の移動が必要なら、`_onTrigger` と `_onMove` をエイリアスし、引数のキャンバス座標をプラグイン側で記録する。

長押しで、値の欄の左半分・右半分のうち押し始めた側や元の行から一度でも外れたら繰り返しを止める場合は、最後の位置だけでは同じフレーム内の往復を検出できない。  
`TouchInput.update()` を境に、`_onMove` が受け取った座標をまとめてそのフレームのウィンドウ処理に渡す。最後の位置は残しておくと、指やマウスカーソルが動かずスクロールで行がずれた場合も検出できる。

---

## `TouchInput.isRepeated()` は押し続けていれば最初のフレームも真になる

`TouchInput.isRepeated()` は、押した最初のフレーム（`isTriggered()` が真のフレーム）では、押下が続いている場合だけ真になる。長押し中は、押下時間が `keyRepeatWait` 以上で `keyRepeatInterval` の倍数になったフレームでも真になる。  
押下と長押しを独立した `if` 文で処理すると、最初のフレームに両方が実行される。

最初の 1 回と長押しで別の処理をおこなう場合は、`else if` を使って長押し側から押下フレームを除く。

```javascript
if (TouchInput.isTriggered()) {
  // 押下直後の処理
} else if (TouchInput.isRepeated()) {
  // 長押し中のリピート処理
}
```

---

## 2 本指タップのキャンセルは押下より後のフレームにも届く

スマートフォンの 2 本指タップはキャンセル入力になる。`TouchInput._onTouchStart` は、キャンバス内で始まったタッチを処理するとき、`event.touches.length` が 1 なら `_onTrigger`、2 以上なら `_onCancel` を呼ぶ。  
1 本目と 2 本目が別々のイベントとして同じ `TouchInput.update()` までに届くと、押下とキャンセルの両方のフラグがそのフレームで真になる。

標準の `Window_Selectable.processTouch()` は、`isClicked()` と `isCancelled()` が同じフレームで真になると、クリックを優先して `onTouchOk()` を呼ぶ。`onTouchOk()` で決定が成立しない場合も、キャンセル処理には進まない。独自の `onTouchOk()` がクリックを抑える場合は、同じフレームのキャンセルを確認して `onTouchCancel()` に渡せる。  
独自の押下操作でキャンセルを優先する場合は、解放や決定より先にキャンセルを判定する。押下とキャンセルが同じフレームなら、記録した押下位置で独自操作の対象かを判定し、初回の操作を省いて `onTouchCancel()` を呼ぶ。  
2 本目が後のフレームに届くと、最初のフレームでは `isCancelled()` が偽なので、独自の押下処理が先に実行される。その処理で設定値を変えていると、後からキャンセルで画面が閉じたときに変更だけが残ることがある。

押した瞬間に値を変える場合は、元の値と、独自操作が実際に設定した最後の値を記録する。押下中にキャンセルが届いたら、独自操作で設定した値が残っている場合だけ元に戻してから `onTouchCancel()` を呼ぶ。  
標準のオプション画面では、画面を閉じるときに `Scene_Options.terminate()` が `ConfigManager.save()` を呼ぶ。標準のキャンセル処理に渡す前に設定値を戻しておけば、保存データには戻した値が入る。

---

## `Window_Options` の左右キーと決定は音量以外の項目に真偽値を書き込む

標準の `Window_Options` は、項目のシンボルに `Volume` が含まれるかを `isVolumeSymbol` で判定する。  
音量以外と判定した項目では、`cursorRight` が `true`、`cursorLeft` が `false`、`processOk` が現在値を `!` で反転した真偽値を `ConfigManager` に書き込む。別のプラグインが追加した数値項目やサブメニューの項目にも、これらの標準処理を呼ぶと真偽値を書き込みうる。

音量の `processOk` は 1 段階上げた値が 100 を超えると 0 に戻す。左右キーでは値を 0〜100 に収めるため、右キーを 100% で押しても 100% のままになる。

独自の操作を追加する場合は、シンボルと設定値の型（数値・真偽値）を確認して対象項目を決める。扱いが分からない項目は、その項目を追加したプラグインの処理に任せる。

---

## 戻るボタンとウィンドウのクリックは反映されるタイミングがずれる

戻るボタンのキャンセルは解放した次のフレームに、ウィンドウのクリックは解放したフレームに反映される。

標準の戻るボタンは、ボタン上での解放を検出したときに `Sprite_Button.onClick` から `Input.virtualClick("cancel")` を呼ぶ。  
シーンがボタンを更新する前に、そのフレームの通常の入力更新は済んでいる。予約された `cancel` は次の `Input.update()` で反映される。  
ウィンドウが参照する `TouchInput.isClicked()` は、移動と判定されずに解放したフレームで真になる。

戻るボタンとウィンドウの項目が重なっていると、見た目ではボタンが手前にあっても、同じタップで両方が反応しうる。たとえば、選択中のオプション項目と重なっている場合、その項目への決定で設定値が変わったあとに、戻る操作が反映されることがある。  
ウィンドウの位置や大きさを変える場合は、戻るボタンと重ならないように配置する。

---

## 複数フレームにまたがる操作ではコマンドのシンボルを保持する

`Window_Command.refresh()` は `clearCommandList()` でコマンド一覧を空にし、`makeCommandList()` で作り直す。  
押下から解放までの間などに他のプラグインが `refresh()` を呼び、項目の並びや数が変わると、押下時に記録した行番号が別の項目を指したり、範囲外になったりする。  
`commandSymbol(index)` は `this._list[index].symbol` を直接読むため、範囲外の行番号を渡すと `TypeError` になる。

操作の開始時に対象のシンボルを記録し、値の読み書きはそのシンボルでおこなう。たとえば `Window_Options` の `getConfigValue(symbol)` と `setConfigValue(symbol, value)` は、シンボルを `ConfigManager` のキーとして使う。  
再描画などで行番号が必要になったら `findSymbol(symbol)` で現在の一覧から引き直す。`findSymbol()` は最初に一致する行番号を返す。見つからなければ `-1` を返すので、その場合は再描画などを省く。
