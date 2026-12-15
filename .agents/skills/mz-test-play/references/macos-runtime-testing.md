# macOS での実行時テスト

[実行時テストの共通手順](runtime-testing.md)で用意した検証専用のコピーを使う。

## 起動

インストール先から RPGツクールMZ のアプリバンドルを探し、同梱の NW.js 実行ファイルの実パスと起動権限を確かめる。Steam 版でのバンドル内のパスは `RPGMZ.app/Contents/Resources/nwjs-mac/nwjs.app/Contents/MacOS/nwjs`。

コピーを作業ディレクトリにし、`nwjs` と `profile` に各絶対パスを設定して直接起動する。エディタの起動は不要。

```sh
"$nwjs" . test "--user-data-dir=$profile"
```

## 表示先のモニター

表示先の指定がある場合は、`nw.Screen.Init()` の後に `nw.Screen.screens` を読み、指定された画面を特定する。対象画面の `work_area` とウィンドウ位置・サイズを同じ座標系で比較し、共通手順に従って配置と表示をおこなう。配置確認まで非表示にする場合は、起動引数の末尾に `--disable-raf-throttling` を付ける。画面を一意に特定できない場合は非表示のまま終了して報告する。

画面一覧とウィンドウ操作の仕様は [NW.js の Screen API](https://docs.nwjs.io/References/Screen/) と [Window API](https://docs.nwjs.io/References/Window/) を参照する。

## 非表示で実行する場合

ゲーム内の判定やイベント順など、実際のフォーカスや画面表示を検証しないケースでは、コピーの `package.json` の `window.show` を `false` にして実行できる。

非表示のままテストする場合は、起動時に `--mute-audio` を付けて NW.js の音声出力を消音する。

```sh
"$nwjs" . test "--user-data-dir=$profile" --mute-audio
```

MZ の `SceneManager.isGameActive()` はウィンドウのフォーカスを参照するため、`--disable-raf-throttling` を付けるだけでは、シーンの更新が進まない場合がある。

1. 対象バージョンのコアを確認し、検証用 JS の中でだけ `SceneManager.isGameActive()` が真を返すようにする。非表示でもシーンと入力の更新が進むことを確かめる
2. `requestAnimationFrame` の更新が十分に進まない場合は、起動引数に `--disable-raf-throttling` と `--disable-background-timer-throttling` を追加し、MZ の起動後に `Graphics.stopGameLoop()` で標準のループを止める。検証用のタイマーから `Graphics._onTick(1)` を呼び、通常のループと二重に更新しない。入力を送る前に対象シーンの準備ができていることと、`Graphics.frameCount` が進むことを確かめる
3. 報告書には、非表示・消音で実行したことと、フォーカス判定の差し替えや検証用タイマーの使用を記録する。実際のフォーカス、物理入力、画面の見え方、通常の更新間隔での動作を確認するケースでは、検証用の差し替えとタイマーを外して表示起動する。音声出力自体を確認するケースでは `--mute-audio` を付けずに起動する
