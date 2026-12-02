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

`mz_scripts/rmmz_*.js` から必要なクラスだけを切り出し、`vm.createContext` で作ったグローバル変数の空間（以下コンテキスト）で、コア → プラグインの順に実行する。描画・音・画像読み込みなど検証に関係しない部分は代用品にし、入力と計算は実物を動かして結果を `node:assert` で確かめる。

AGENTS.md に従う。`mz_scripts/` は読むだけで変更しない。

**vm は隔離の仕組みではない。** 読み込んだコードは `node` と同じ権限で動き、ファイルの読み書きもコマンドの実行もできる。自分たちが書いたプラグインと公式のコアスクリプト以外（外部からの PR、`mz_scripts/plugins/` の第三者のプラグインなど）は、コードを読んでから動かすか、ユーザーに確認する。検証に合格しても、コードを読んだことの代わりにはならない。

## 使いどころ

| 向き不向き | 対象 |
|---|---|
| 向く | ダメージ・TP・ステートなどの計算（`rmmz_objects.js`）、プラグインパラメータとメモ欄タグの解釈、セーブデータへの保存と復元、キー・マウス・タッチの入力からウィンドウの操作までの流れ、フレーム単位のタイミング |
| 手間がかかる | 戦闘の進行（`BattleManager`）やマップ・イベントの処理。用意するデータと代用品が多い。確かめたい場面に絞り、`Game_Action.apply` などを直接呼ぶ |
| 向かない | 見た目、演出、アニメーション、実機での操作感、ほかのプラグインとの組み合わせ |

ツクールで動作確認できる場合も、実機では再現しにくい細かなタイミングや境界値の確認に使える。

## 共通スクリプト

`scripts/` に次の 2 つを置いている。

- `mz_core_env.cjs`: コアの切り出し、実行環境の作成、データベースとパラメータの登録、フレーム送り、キー・マウス・タッチ操作、データの雛形
- `drawing_prelude.js`: 描画の土台の代用品（`stubDrawing: true` で読み込まれる）

`.claude/skills/mz-core-verify` は `.agents/skills/mz-core-verify` へのリンクで、どちらのパスから `require` してもよい。共通スクリプトは、それ自身が置かれたリポジトリのルートにある `mz_scripts/` を使う。

切り出せるクラス名は次で一覧できる。

```sh
node .claude/skills/mz-core-verify/scripts/mz_core_env.cjs list objects
```

## 検証スクリプトの置き場所

- 検証スクリプトはリポジトリに入れない。Git 管理外の `mz_scripts/` に依存し、保守する仕組みも無いため。セッションのスクラッチパッド（無ければ `mktemp -d` で作ったディレクトリ）に置く。リポジトリに残すべきだと考えたときはユーザーに聞く
- 共通スクリプトは絶対パスで `require` する（例 `require('<リポジトリ>/.claude/skills/mz-core-verify/scripts/mz_core_env.cjs')`）
- 報告には検証スクリプトのパスと実行コマンドを書き、レビュアーや監督が同じ検証を再実行できるようにする
- ほかの作業者が書いた検証スクリプトを再実行する前に中身を読み、`require` しているのが共通スクリプトと `node:` の組み込みモジュールだけで、ファイルの書き込み、ネットワーク、子プロセスを使っていないことを確かめる

## 代用品の決め方

確かめたい処理と、そこから呼ばれる処理は実物を使う。迷ったら実物を読み込み、動かない原因が描画・音・DOM にあるときだけ代用する。

実物を使うもの:

- プラグインがエイリアスするクラスと、その継承元のうち処理に関わるもの
- `Input`、`TouchInput`
- 計算に使う `Game_*` のクラス、`TextManager`、`PluginManager`、`DataManager` のメモ欄の解釈
- `Window_Base` 以下のウィンドウのクラス（`initialize` も含む）
- データベース（雛形 `data.*` から必要な項目だけ上書きする）

代用するもの:

- PIXI、`Bitmap`、`Window`（core）など描画の土台（`stubDrawing: true`）
- `Graphics`（座標変換と画面サイズだけ。`stubs.graphics()`）
- `SoundManager`、`AudioManager`、`ImageManager`、`ColorManager`（`stubs.recorder()` で呼び出しを記録する）
- `ConfigManager` の保存と、`$gameParty` などのうち検証の対象でない部分

**代用しすぎない。** 代用品は本物と違う動きをしうるので、代用した部分の挙動は確かめたことにならない。たとえば `Input` を代用すると、キーのリピート間隔や押下の判定がコアと違っても気づけない。代用した理由を検証スクリプトのコメントに残し、報告にも書く。

代用品はコアに合わせる。メソッドを代用するときはコアの該当メソッドを読み、プラグインと検証に関係する戻り値と副作用をそろえる。`stubs.recorder()` は、与えていないメソッドを呼ぶと `undefined` を返す。`$gameTemp.isPlaytest()` のように戻り値で分岐するメソッドは、`stubs.recorder({ isPlaytest: () => false })` のように引数で与える。

`$game*` と `$data*` の代用品は `prelude` ではなく `globals` で与える。`DataManager` を読み込むとこれらが `null` で宣言し直され、置き直されるのは `globals` の値だけのため。

## 書き方の型

`node <検証スクリプト>` で実行すると、`node:test` がケースごとの成否を表示し、失敗があれば終了コードが 0 以外になる。ケースごとに `createCoreEnv` で環境を作り直し、前のケースの状態を持ち越さない。

### 計算系（例 ステートで TP の回復を止めるプラグイン）

```js
'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createCoreEnv, stubs, data, codes } = require('<リポジトリ>/.claude/skills/mz-core-verify/scripts/mz_core_env.cjs');

function setup(parameters = {}) {
  const env = createCoreEnv({
    // 実物で動かすクラス。書く順によらず、コアでの定義順に実行される
    classes: [
      'TextManager', 'Game_Item', 'Game_Action', 'Game_ActionResult',
      'Game_BattlerBase', 'Game_Battler', 'Game_Enemy', 'Window_Base', 'Window_BattleLog',
    ],

    // 代用: 描画の土台、パーティと一時データ
    stubDrawing: true,
    globals: { $gameParty: { inBattle: () => true }, $gameTemp: stubs.recorder() },

    // @default と同じ値を並べる。プラグイン管理で追加したときに届く値
    pluginParameters: { HTN_Xxx: { ItemRecover: false, SkillRecover: false, ...parameters } },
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

  // Game_Action.subject() は、敵の使用者を $gameTroop から引く
  env.context.$gameTroop = { members: () => [user, target] };

  const useItem = (itemId) => {
    const action = new Game_Action(user);
    action.setItem(itemId);
    action.apply(target);
  };

  // 行動の結果を表示したときに、バトルログに積まれる文言（BattleManager.invokeNormalAction と同じ呼び方）
  const actionResultTexts = () => {
    const log = new Window_BattleLog(new Rectangle(0, 0, 816, 360));
    log.displayActionResults(user, target);

    const texts = log._methods.filter((method) => method.name === 'addText').map((method) => method.params[0]);

    return env.fromContext(texts);
  };

  return { env, target, useItem, actionResultTexts };
}

test('タグ付きステート中は、アイテムの「TP増加」が止まり、無効メッセージが出る', () => {
  const { target, useItem, actionResultTexts } = setup();
  target.setTp(10);
  target.addState(2);

  useItem(1);

  assert.equal(target.tp, 10);
  assert.deepEqual(actionResultTexts(), ['スライムのＴＰを回復できない！']);
});
```

### 入力系（例 オプション画面に矢印を足すプラグイン）

`stubDrawing: true` を付けると、ウィンドウをコアの `initialize` ごと `new` で作れる。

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

    // 代用: 描画の土台、画面、音、設定の保存
    stubDrawing: true,
    globals: { Graphics: stubs.graphics(), SoundManager: sound, ConfigManager: config },
    // Scene_Options はプラグインのエイリアス先として要るだけなので、継承元の Scene_MenuBase を空の関数で代用する
    prelude: 'function Scene_MenuBase() {}',

    pluginParameters: { HTN_Xxx: { OkAction: 'stopAtLimit', ...parameters } },
    database: { $dataSystem: data.system() },
  });

  env.loadPlugin('my_plugins/HTN_Xxx/HTN_Xxx.js');

  const { Window_Options, Rectangle } = env.context;
  const optionsWindow = new Window_Options(new Rectangle(100, 40, 480, 332));
  const updateWindow = () => optionsWindow.update();

  // 行の中の位置（ウィンドウの内側の座標）を画面座標にする
  const toScreen = (row, xInLine) => {
    const line = optionsWindow.itemLineRect(row);

    return [
      optionsWindow.x + optionsWindow.padding + line.x + xInLine - optionsWindow.origin.x,
      optionsWindow.y + optionsWindow.padding + line.y + line.height / 2 - optionsWindow.origin.y,
    ];
  };

  return { env, config, sound, optionsWindow, updateWindow, toScreen };
}

test('長押しすると、押してから 24 フレーム目に値が上がり、その後 6 フレームごとに上がる', () => {
  const { env, config, optionsWindow, updateWindow, toScreen } = setup();
  const bgm = optionsWindow.findSymbol('bgmVolume');
  optionsWindow.select(bgm);
  config.bgmVolume = 0;

  // 値の欄の右端にある、値を上げる矢印
  const rightArrowX = optionsWindow.itemLineRect(bgm).width - 20;

  env.mouse.down(...toScreen(bgm, rightArrowX));
  env.frame(updateWindow);
  assert.equal(config.bgmVolume, 20);

  // 以下は押してから 23、24、29、30 フレーム目の値
  env.advance(22, updateWindow);
  assert.equal(config.bgmVolume, 20);

  env.advance(1, updateWindow);
  assert.equal(config.bgmVolume, 40);

  env.advance(5, updateWindow);
  assert.equal(config.bgmVolume, 40);

  env.advance(1, updateWindow);
  assert.equal(config.bgmVolume, 60);
});
```

### 手順

1. 仕様（ヘルプ、README、依頼）から、確かめる挙動をケースに分ける。通常の使い方に加え、パラメータの既定値と変更後、境界値、`docs/mz_plugin_pitfalls.md` に挙がっている場面のうちプラグインに関係するもの（戦闘外、ロード後など）を含める
2. プラグインの分岐（if 文、三項演算子、早期 return、パラメータとタグの解釈）を列挙し、どのケースがどの分岐を通るかを対応づける。対応するケースが無い分岐はケースを足すか、確かめていない範囲として報告する
3. 確かめる処理がコアのどこを通るかを `mz_scripts/` で読み、`classes` と代用品を決める
4. 検証スクリプトを書いて実行する。`ReferenceError: X is not defined` はコアが参照するグローバルが無いことを示す。上の「代用品の決め方」で実物か代用かを決めて足す
5. **修正前のコードで失敗することを確かめる。** 次のどれかで同じ検証を動かし、修正に対応するケースが、例外ではなく assert の値の食い違い（例 `60 !== 80`）で失敗するのを見る
    - 修正前のコミット: `MZ_VERIFY_REV=<コミット> node <検証スクリプト>`（`loadPlugin` が `git show` で読む）。修正と関係ないケースまですべて失敗する場合は、読み込みや代用品の誤りを疑う
    - 未コミットの修正前のコピーや、修正箇所をわざと壊したコピー: `MZ_VERIFY_SOURCE=<ファイル> node <検証スクリプト>`
    - 新規プラグインなら、プラグインを読み込まない状態（空のファイルを `MZ_VERIFY_SOURCE` に渡す）。この状態でも通るケースはコアの挙動を確かめているだけで、プラグインの検証にはならない。報告でそう明記する
    - 手順 2 で対応づけた分岐ごとに、その分岐だけを壊したコピー（条件を反転する、早期 return を消す、パラメータを無視する）を `MZ_VERIFY_SOURCE` で読ませ、対応するケースが失敗するのを見る。どのケースも失敗しない分岐は、確かめていない範囲として報告する
6. 修正後のコードですべてのケースが通ることを確かめる

環境変数はコマンドの前に付けて指定する。`export` すると環境変数が残り、手順 6 で修正後ではなく差し替えた版を検証してしまう。差し替えたときは、読んだ版が標準エラーに出る。

### 確かめ方のこつ

- 内部のプロパティではなく、ユーザーに見える結果（設定値、TP、バトルログに積まれた文言、効果音の呼び出し、再描画した行）を確かめる
- 既定値と同じ値を渡すケースは、パラメータを無視する実装でも通る。既定値と違う値を渡すケースも含める
- パラメータやタグの効果は、それが効く側（タグ付きステートが付いた対象など）で確かめる。効かない側だけを見るケースは、プラグインが無くても通る
- コンテキストの中で作られた配列やオブジェクトは、`assert.deepEqual`（strict）に渡す前に `env.fromContext()` で Node 側の値にする。プロトタイプが違うため、中身が同じでも一致しない
- 逆に、実行中にデータの配列やオブジェクトを差し替えるときは `env.toContext()` を通す。コアの `Array.prototype.contains` などはコンテキスト側の配列にだけある
- データベースは `database` か `env.setDatabase()` で渡す。実際の読み込みと同じく `DataManager.onLoad` でメモ欄が `meta` になる。`env.setDatabase()` だけを使う場合は `classes` に `DataManager` を加える
- ダメージを与える行動を使うときは、`globals` に `$gameVariables: { _data: [] }` を置く。ダメージ計算式が参照し、無いと例外が握りつぶされてダメージが黙って 0 になる
- 乱数が入る処理は、成功率 100% のスキルなど結果が決まるデータを使うか、`env.run('Math.random = () => 0')` で固定する
- `env.frame(updater)` は `SceneManager.updateMain` と同じく `Input.update()` と `TouchInput.update()` を先に呼び、続けて渡した処理を呼ぶ
- 入力は次の操作でコアのイベント処理に渡す
    - キー: `env.keys.press('ok', updater)`、`down`・`up`
    - マウス: `env.mouse.click(x, y, updater)`、`down`・`move`・`up`、`rightClick`
    - タッチ: `env.touch.tap(x, y, updater)`、`start`・`move`・`end`
- `press`・`click`・`tap` は、押して 1 フレーム、離して 1 フレーム進める。`rightClick` は押して 1 フレーム進める
- 2 本目の指の `touch.start` は、コアではキャンセル操作（`TouchInput.isCancelled()`）として扱われる
- スプライトなど `stubDrawing` でも `initialize` を通せないクラスは、`env.instance('クラス名', { ... })` で初期化を通さずに作り、処理に必要なプロパティだけ与える。`Sprite` は `stubDrawing: true` なら `classes` に加えて読み込める
- 継承元が読み込まれていないと、`createCoreEnv` が継承元の名前を挙げてエラーにする。`classes` に加えるか、`prelude` で代用品を定義する。`prelude` で定義する名前は `function` 宣言か `var` で書く。`class` や `const` はコンテキストのプロパティにならず、継承元の確認で見つからない
- 環境変数による差し替えは、すべての `loadPlugin` に効く。複数のプラグインを読み込むときは、差し替えたくないもの（依存先のプラグインなど）を `env.loadPlugin(file, { override: false })` で読む

### 共通スクリプトが自動でおこなうこと

- `JsExtensions`（`Number.prototype.clamp`、`String.prototype.format` など）を常に読み込む
- `pluginParameters` があれば `PluginManager` を、`database` があれば `DataManager` を読み込む
- パラメータは、プラグイン管理から届くときと同じ形にして登録する。値はすべて文字列にし、構造体と配列は中身を文字列にしてから JSON 文字列にする。`null` と `undefined` は空文字列にする。`@default` は補わないので、既定値のケースでもパラメータを明示して渡す
- `stubDrawing: true` なら、PIXI・`Bitmap`・`Window`（core）を代用し、`Point` と `Rectangle` を実物で読み込む。ウィンドウの初期化が参照する `$gameSystem`・`ImageManager`・`ColorManager` も、`globals` や `classes` で与えなければ代用する
    - 代用の `Window` は大きさ、座標、開閉、不透明度、カーソル位置をコアと同じに計算する。描画は `Bitmap` の `calls` に記録するだけで、描いたときの色や不透明度は残らない
    - `Bitmap.context` の `fillStyle` や `globalAlpha` への代入は記録されず、`save`・`restore` でも戻らない。描画の状態は確かめられない
    - `ImageManager` の代用品は画像を読み込まず、空の代用の `Bitmap` を返す。アイコンと顔画像の大きさは `$dataSystem` に従う
    - 前提: ウィンドウレイヤーは画面の左上にあって拡大縮小しない。文字幅は文字数 × フォントサイズの概算
- `Input` と `TouchInput` を読み込んだら `clear()` で状態を初期化する
- `DataManager` を読み込むと `$gameParty` などが `null` で宣言し直されるため、`globals` の値を置き直す
- エラーの位置に、コアのファイル名と行番号を出す

## 報告

報告には次を書く。

- 検証スクリプトのパスと実行コマンド、結果（ケースごとの成否）
- 確かめた範囲: ケースの一覧と、実物で動かしたクラス
- 確かめていない範囲: 代用した部分とその理由、対応するケースが無い分岐。見た目、演出、実機での操作感、ほかのプラグインとの組み合わせは未確認と必ず明記する
- 修正前のコードで失敗したケースと失敗の内容（例 `60 !== 80`）。プラグインを読み込まなくても通る（コアの挙動だけを確かめている）ケース
- コアスクリプトを読んで分かった挙動のうち、AGENTS.md の「ドキュメントの更新に関する指示」に当てはまるもの
