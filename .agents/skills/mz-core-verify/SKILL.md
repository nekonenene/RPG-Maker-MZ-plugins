---
name: mz-core-verify
description: >-
    RPGツクールMZ を起動せずに、mz_scripts/ のコアスクリプトとプラグインを Node.js の vm で一緒に動かし、
    計算・ステート・TP・セーブデータ・入力の流れを node:assert で確かめる。
    ツクールで動作確認できないとき、動作確認担当を立てないとき、
    フレーム単位のタイミングや計算結果を細かく確かめたいときに使う。
    「コアスクリプトで確認して」「Node で検証して」「ツクールを起動せずに確かめて」と依頼されたときにも使う。
---

# コアスクリプトでの検証（RPGツクールMZ プラグイン用）

`mz_scripts/rmmz_*.js` から必要なクラスだけを切り出し、`vm.createContext` で作った専用のグローバル空間でコア → プラグインの順に実行する。描画・音・画像読み込みなど検証に関係しない部分は代用品にし、入力と計算は実物を動かして結果を `node:assert` で確かめる。

AGENTS.md に従う。`mz_scripts/` は読むだけで変更しない。

## 使いどころ

| 向き不向き | 対象 |
|---|---|
| 向く | ダメージ・TP・ステートなどの計算（`rmmz_objects.js`）、プラグインパラメータとメモ欄タグの解釈、セーブデータへの保存と復元、キー・マウス・タッチの入力からウィンドウの操作までの流れ、フレーム単位のタイミング |
| 手間がかかる | 戦闘の進行（`BattleManager`）やマップ・イベントの処理。用意するデータと代用品が多い。必要な場面だけ `Game_Action.apply` などを直接呼ぶ形に絞る |
| 向かない | 見た目、演出、アニメーション、実機での操作感、ほかのプラグインとの組み合わせ |

ツクールで動作確認できる場合も、ツクールでは再現しにくい細かなタイミングや境界値の確認に併用できる。

## 共通スクリプト

`scripts/mz_core_env.cjs` に、コアの切り出し、実行環境の作成、データベースとパラメータの登録、描画の土台の代用品、フレーム送り、キー・マウス・タッチ操作、データの雛形をまとめている。

スキルの中に置くのは、スキルの手順と一緒に使う道具で、プラグイン（`my_plugins/`）でもリポジトリの利用者向けのファイルでもないため。`.claude/skills/mz-core-verify` は `.agents/skills/mz-core-verify` へのリンクで、どちらのパスから `require` してもよい。共通スクリプトは自分の位置から上へ `mz_scripts/rmmz_core.js` を探すので、検証スクリプトがリポジトリの外にあっても動く。

切り出せるクラス名は次で一覧できる。

```sh
node .claude/skills/mz-core-verify/scripts/mz_core_env.cjs list objects
```

## 検証スクリプトの置き場所

- 検証スクリプトはリポジトリに入れず、作業用の場所（セッションのスクラッチパッドや `/tmp` 以下）に置く。Git 管理外の `mz_scripts/` に依存し、特定の修正の細部に合わせた内容で、プラグインの変更に合わせて保守する仕組みも無いため。リポジトリに残したい場合はユーザーに聞く
- 共通スクリプトは絶対パスで `require` する（例 `require('<リポジトリ>/.claude/skills/mz-core-verify/scripts/mz_core_env.cjs')`）
- 報告には検証スクリプトのパスと実行コマンドを書き、レビュアーや監督が同じ検証を再実行できるようにする

## 代用品の決め方

確かめたい処理と、その処理が呼ぶ処理は実物を使う。迷ったら実物を読み込み、動かない原因が描画・音・DOM にあるときだけ代用する。

| 実物を使う | 代用する |
|---|---|
| プラグインがエイリアスするクラスと、その継承元のうち処理に関わるもの | PIXI、`Bitmap`、`Window`（core）など描画の土台（`stubDrawing: true`） |
| `Input`、`TouchInput` | `Graphics`（座標変換と画面サイズだけ。`stubs.graphics()`） |
| 計算に使う `Game_*` のクラス、`TextManager`、`PluginManager`、`DataManager` のメモ欄の解釈 | `SoundManager`、`AudioManager`、`ImageManager`、`ColorManager`（`stubs.recorder()` で呼び出しを記録） |
| `Window_Base` 以下のウィンドウのクラス（`initialize` も含む） | `ConfigManager` の保存、`$gameParty` などのうち検証の対象でない部分 |
| データベース（雛形 `data.*` から必要な項目だけ上書き） | |

**代用しすぎない。** 代用品は本物と違う動きをしうるので、代用した部分の挙動は確かめたことにならない。たとえば `Input` を代用すると、キーのリピート間隔や押下の判定がコアと違っても気づけない。代用した理由を検証スクリプトのコメントに残し、報告にも書く。

代用品はコアに合わせる。メソッドを代用するときはコアの該当メソッドを読み、プラグインと検証に関係する戻り値と副作用をそろえる。

## 書き方の型

`node <検証スクリプト>` で実行すると、`node:test` がケースごとの成否を表示し、失敗があれば終了コードが 0 以外になる。1 ケースごとに `createCoreEnv` で環境を作り直し、前のケースの状態を持ち越さない。

### 計算系（例 ステートで TP の回復を止めるプラグイン）

```js
'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCoreEnv, stubs, data, codes } = require('<リポジトリ>/.claude/skills/mz-core-verify/scripts/mz_core_env.cjs');

function setup(parameters = {}) {
  const env = createCoreEnv({
    // 実物: 確かめる処理と、その処理が呼ぶクラス（コアでの定義順に並べて実行される）
    classes: [
      'TextManager', 'Game_Item', 'Game_Action', 'Game_ActionResult',
      'Game_BattlerBase', 'Game_Battler', 'Game_Enemy', 'Window_Base', 'Window_BattleLog',
    ],
    // 代用: 描画の土台、パーティと一時データ
    stubDrawing: true,
    globals: { $gameParty: { inBattle: () => true }, $gameTemp: stubs.recorder() },
    pluginParameters: { HTN_Xxx: { ItemRecover: false, ...parameters } },
    database: {
      $dataSystem: data.system(),
      // ID 1 は戦闘不能として参照される
      $dataStates: [null, data.state({ id: 1, name: '戦闘不能' }), data.state({ id: 2, note: '<Xxx>' })],
      $dataItems: [null, data.item({ id: 1, effects: [{ code: codes.EFFECT_GAIN_TP, dataId: 0, value1: 20, value2: 0 }] })],
      // アイテムかスキルかの判定（DataManager.isSkill）で、使わない側も参照される
      $dataSkills: [null],
      $dataEnemies: [null, data.enemy({ id: 1, name: 'スライム' })],
    },
  });
  env.loadPlugin('my_plugins/HTN_Xxx/HTN_Xxx.js');

  const { Game_Enemy, Game_Action, Window_BattleLog, Rectangle } = env.context;
  const user = new Game_Enemy(1, 0, 0);
  const target = new Game_Enemy(1, 0, 0);
  env.context.$gameTroop = { members: () => [user, target] };

  const useItem = (itemId) => {
    const action = new Game_Action(user);
    action.setItem(itemId);
    action.apply(target);
  };
  const battleLog = () => {
    const log = new Window_BattleLog(new Rectangle(0, 0, 816, 360));
    log.displayTpDamage(target);
    const texts = log._methods.filter((method) => method.name === 'addText').map((method) => method.params[0]);

    return env.fromContext(texts);
  };

  return { env, target, useItem, battleLog };
}

test('タグ付きステート中は、アイテムの「TP増加」が止まり、無効メッセージが出る', () => {
  const { target, useItem, battleLog } = setup();
  target.setTp(10);
  target.addState(2);

  useItem(1);
  assert.equal(target.tp, 10);
  assert.deepEqual(battleLog(), ['スライムのＴＰを回復できない！']);
});
```

### 入力系（例 オプション画面に矢印を足すプラグイン）

`stubDrawing: true` を付けると、ウィンドウをコアの `initialize` ごと `new` で作れる。1 フレームは `env.frame(updater)` で進め、キー・マウス・タッチは `env.keys`・`env.mouse`・`env.touch` でコアのイベント処理に渡す。

```js
function setup(parameters = {}) {
  const config = {
    alwaysDash: false, commandRemember: false, touchUI: true,
    bgmVolume: 80, bgsVolume: 100, meVolume: 100, seVolume: 20,
  };
  const sound = stubs.recorder();
  const env = createCoreEnv({
    classes: [
      'Input', 'TouchInput', 'TextManager',
      'Window_Base', 'Window_Scrollable', 'Window_Selectable', 'Window_Command', 'Window_Options', 'Scene_Options',
    ],
    // Scene_Options はプラグインのエイリアスに要るだけなので、継承元を空のクラスで代用する
    stubDrawing: true,
    prelude: 'function Scene_MenuBase() {}',
    globals: { Graphics: stubs.graphics(), SoundManager: sound, ConfigManager: config },
    pluginParameters: { HTN_Xxx: parameters },
    database: { $dataSystem: data.system() },
  });
  env.loadPlugin('my_plugins/HTN_Xxx/HTN_Xxx.js');

  const { Window_Options, Rectangle } = env.context;
  const win = new Window_Options(new Rectangle(100, 40, 480, 332));
  const update = () => win.update();

  // 行の中の位置（ウィンドウの内側の座標）を画面座標にする
  const toScreen = (row, xInLine) => {
    const line = win.itemLineRect(row);

    return [
      win.x + win.padding + line.x + xInLine - win.origin.x,
      win.y + win.padding + line.y + line.height / 2 - win.origin.y,
    ];
  };

  return { env, config, sound, win, update, toScreen };
}

test('長押しすると、24 フレーム後から 6 フレームごとに値が上がる', () => {
  const { env, config, win, update, toScreen } = setup();
  const bgm = win.findSymbol('bgmVolume');
  win.select(bgm);
  config.bgmVolume = 0;

  env.mouse.down(...toScreen(bgm, win.itemLineRect(bgm).width - 20));
  env.frame(update);
  assert.equal(config.bgmVolume, 20);
  env.advance(23, update);
  assert.equal(config.bgmVolume, 40);
});
```

### 手順

1. 仕様（ヘルプ、README、依頼）から、確かめる挙動をケースに分ける。通常の使い方に加え、パラメータの既定値と変更後、境界値、`docs/mz_plugin_pitfalls.md` の関連場面（戦闘外、ロード後など）を含める
2. 確かめる処理がコアのどこを通るかを `mz_scripts/` で読み、`classes` と代用品を決める
3. 検証スクリプトを書いて実行する。`ReferenceError: X is not defined` はコアが参照するグローバルが無いことを示す。上の表で実物か代用かを決めて足す
4. **修正前のコードで失敗することを確かめる。** 検証が問題を見逃していないことを示すため、次のどれかで同じ検証を動かし、確かめたい修正に対応するケースが期待どおりの理由で失敗することを見る。すべてのケースが失敗する場合は、読み込みや代用品の誤りを疑う
    - 修正前のコミット: `MZ_VERIFY_REV=<コミット> node <検証スクリプト>`（`loadPlugin` が `git show` で読む）
    - 未コミットの修正前のコピーや、修正箇所をわざと壊したコピー: `MZ_VERIFY_SOURCE=<ファイル> node <検証スクリプト>`
    - 新規プラグインなら、プラグインを読み込まない状態（空のファイルを `MZ_VERIFY_SOURCE` に渡す）
5. 修正後のコードですべてのケースが通ることを確かめる

### 確かめ方のこつ

- 内部のプロパティではなく、ユーザーに見える結果（設定値、TP、バトルログに積まれた文言、効果音の呼び出し、再描画した行）を確かめる
- コンテキストの中で作られた配列やオブジェクトを `assert.deepEqual`（strict）で比べるときは、`env.fromContext()` で Node 側の値にしてから比べる。プロトタイプが違うため、中身が同じでも一致しない
- 逆に、実行中にデータの配列やオブジェクトを差し替えるときは `env.toContext()` を通す。コアの `Array.prototype.contains` などはコンテキスト側の配列にだけある
- データベースは `database` か `env.setDatabase()` で渡す。実際の読み込みと同じく `DataManager.onLoad` でメモ欄が `meta` になる
- 乱数が入る処理は、成功率 100% のスキルなど結果が決まるデータを使うか、`env.run('Math.random = () => 0')` で固定する
- `env.frame(updater)` は `SceneManager.updateMain` と同じく `Input.update()` と `TouchInput.update()` を先に呼び、続けて渡した処理を呼ぶ
- キーは `env.keys.press('ok', updater)`、マウスは `env.mouse.click(x, y, updater)` や `down`・`move`・`up`、タッチは `env.touch.start(x, y)`・`move`・`end`・`tap` を使う。2 本目の指の `touch.start` はコアではキャンセルになる
- スプライトなど `stubDrawing` でも `initialize` を通せないクラスは、`env.instance('クラス名', { ... })` で初期化を通さずに作り、処理に必要なプロパティだけ与える
- 継承元が読み込まれていないと、`createCoreEnv` が継承元の名前を挙げてエラーにする。`classes` に足すか、`prelude` で代用品を定義する。`prelude` で定義する名前は `function` 宣言か `var` で書く（`class` や `const` はほかのスクリプトから見えない）

### 共通スクリプトが自動でおこなうこと

- `JsExtensions`（`Number.prototype.clamp`、`String.prototype.format` など）を常に読み込む
- `pluginParameters` があれば `PluginManager` を、`database` があれば `DataManager` を読み込む。パラメータの値は実際と同じく文字列にして登録する（構造体と配列は JSON 文字列）
- `stubDrawing: true` なら、PIXI・`Bitmap`・`Window`（core）を代用し、`Point` と `Rectangle` を実物で読み込む。ウィンドウの初期化が参照する `$gameSystem`・`ImageManager`・`ColorManager` も、`globals` や `classes` で与えなければ代用する。代用の `Window` は大きさ、座標、開閉、カーソル位置をコアと同じに計算し、描画は `Bitmap` の `calls` に記録するだけ。ウィンドウレイヤーは画面の左上にあり拡大縮小しないものとし、文字幅は概算
- `Input` と `TouchInput` を読み込んだら `clear()` で状態を初期化する
- `DataManager` の区画が `$gameParty` などを `null` にするため、`globals` の値を置き直す
- コアのファイル名と行番号をエラーの位置に出す

## 報告

報告には次を書く。

- 検証スクリプトのパスと実行コマンド、結果（ケースごとの成否）
- 確かめた範囲: ケースの一覧と、実物で動かしたクラス
- 確かめていない範囲: 代用した部分とその理由。見た目、演出、実機での操作感、ほかのプラグインとの組み合わせは未確認と必ず明記する
- 修正前のコードで失敗したケースと失敗の内容（例 `60 !== 80`）
- コアスクリプトを読んで分かった挙動のうち、AGENTS.md の「ドキュメントの更新に関する指示」に当てはまるもの
