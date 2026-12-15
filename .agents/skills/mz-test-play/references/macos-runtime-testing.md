# macOS での実行時テスト

[共通の起動手順](runtime-testing.md#起動して試験の前提を確かめる)に沿って、起動前に表示方法を決める。

## 起動

インストール先から RPGツクールMZ のアプリバンドルを探し、同梱の NW.js 実行ファイルの実パスと起動権限を確かめる。Steam 版でのバンドル内のパスは `RPGMZ.app/Contents/Resources/nwjs-mac/nwjs.app/Contents/MacOS/nwjs`。

コピーしたプロジェクトを作業ディレクトリにする。`nwjs` に実行ファイル、`profile` にシナリオ専用の一時プロファイルの絶対パスを設定する。

```sh
"$nwjs" . test "--user-data-dir=$profile"
```

## 表示先のモニター

表示先の指定がある場合は、`nw.Screen.Init()` の後に `nw.Screen.screens` を読み、対象画面の `work_area` を取得する。画面を一意に特定できない場合は非表示のまま終了し、報告する。

画面一覧とウィンドウ操作の仕様は [NW.js の Screen API](https://docs.nwjs.io/References/Screen/) と [Window API](https://docs.nwjs.io/References/Window/) を参照する。

## 非表示で実行する場合

ゲーム内の状態や描画結果を取得して判定できるケースは、`window.show` を `false` にして非表示で実行できる。起動引数に `--mute-audio` を付けて消音する。

```sh
"$nwjs" . test "--user-data-dir=$profile" --mute-audio
```

MZ の `SceneManager.isGameActive()` はウィンドウのフォーカスを参照するため、`--disable-raf-throttling` を付けるだけでは、シーンの更新が進まない場合がある。

1. 対象バージョンのコアを確認し、検査用 JS の中で `SceneManager.isGameActive()` が真を返すようにする
2. `requestAnimationFrame` で更新が進まない場合は、`--disable-raf-throttling` と `--disable-background-timer-throttling` を追加して起動する。Graphics の初期化後、対象シーンを待つ前に `Graphics.stopGameLoop()` で標準ループを止め、検証用タイマーから `Graphics._onTick(1)` を呼ぶ。`SceneManager.catchException()` で MZ がエラー停止した場合はタイマーも止め、失敗として記録する
3. 入力前に対象シーンが開始し、`Graphics.frameCount` が進むことを確かめる。報告書には非表示・消音と、フォーカス判定の差し替えやタイマーの使用を記録する

フォーカス、物理入力、OS 上のウィンドウ表示、通常の更新間隔を確認する場合は、検査用の差し替えとタイマーを外して表示起動する。音声出力を確認する場合は消音を解除する。
