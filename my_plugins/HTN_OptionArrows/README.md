# HTN_OptionArrows

RPG ツクール MZ 用のプラグインです。

オプション画面の値の左右に ◀ ▶ を表示し、タップやクリックで値を増減できるようにします。

## 🛠️ 導入方法

**[【ここを右クリックして「名前を付けてリンク先を保存」みたいな項目を選んでダウンロード】](https://raw.githubusercontent.com/nekonenene/RPG-Maker-MZ-plugins/main/my_plugins/HTN_OptionArrows/HTN_OptionArrows.js)**

ダウンロードした `HTN_OptionArrows.js` を、プロジェクト内の `js/plugins` フォルダーに入れてください。  
プラグインの導入方法は、[ツクール公式サイトの講座ページ](https://rpgmakerofficial.com/product/mz/plugin/start/dounyu.html)をご参考に！

## 🧭 使い方

「プラグイン管理」画面で、このプラグインを追加して有効にしてください。  
オプション画面で ◀ をタップ・クリックすると値が 1 段階下がり、▶ で 1 段階上がります。  
別の行の矢印も、1 回の操作で行の選択と値の変更ができます。

## 🧩 機能詳細

音量は 0% または 100% で止まります。ON/OFF の項目は ◀ で OFF、▶ で ON になります。  
これ以上増減できない方向の矢印は半透明になります。

矢印を押し続けると、キーリピートと同じ間隔で増減します。  
押している位置が同じ矢印の範囲から外れると、連続操作が止まります。

### プラグインパラメータ

「決定時の動作」（`OkAction`）で、矢印以外の部分をタップ・クリックしたときや、決定キーを押したときの動作を選べます。

- **上限で止める**（`stopAtLimit`、既定）  
    音量は 1 段階上がり、100% で止まります。ON/OFF の項目は切り替わります。
- **ループする**（`loop`）  
    ツクール標準どおり、音量は 100% の次に 0% に戻ります。ON/OFF の項目は切り替わります。
- **何もしない**（`none`）  
    音量と ON/OFF の値をそのままにします。

値の種類を判定できない項目では、どの設定でも元の決定処理が実行されます。

## 📝 作者情報

ハトネコエ  
**[X : @nekonenene](https://x.com/nekonenene)**  
HP : [https://hato-neko.x0.com](https://hato-neko.x0.com)

バグ報告や要望などは [X](https://x.com/nekonenene) にメンションでお寄せください。

## 📄 ライセンス

MIT License ( https://opensource.org/license/mit )
