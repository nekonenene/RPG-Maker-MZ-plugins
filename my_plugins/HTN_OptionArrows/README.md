# HTN_OptionArrows

RPGツクールMZ用のプラグインです。

オプション画面の音量と ON/OFF の項目に ◀ ▶ を表示し、タップやクリックで値を増減できるようにします。

## 🛠️ 導入方法

**[【ここを右クリックして「名前を付けてリンク先を保存」みたいな項目を選んでダウンロード】](https://raw.githubusercontent.com/nekonenene/RPG-Maker-MZ-plugins/main/my_plugins/HTN_OptionArrows/HTN_OptionArrows.js)**

ダウンロードした `HTN_OptionArrows.js` を、プロジェクト内の `js/plugins` フォルダーに入れてください。  
プラグインの導入方法は、[ツクール公式サイトの講座ページ](https://rpgmakerofficial.com/product/mz/plugin/start/dounyu.html)をご参考に！

## 🧭 使い方

「プラグイン管理」画面で、このプラグインを追加して有効にしてください。  
値の欄の左半分（◀ 側）をタップ・クリックすると値が 1 段階下がり、右半分（▶ 側）で 1 段階上がります。  
選択していない項目も、値の欄を 1 回押すと選択と値の変更ができます。

## 🧩 機能詳細

音量は下げると 0%、上げると 100% で止まります。ON/OFF の項目は左側で OFF、右側で ON になります。  
これ以上増減できない方向の矢印は半透明になり、その側を押しても値は変わりません。

値の欄を長押しすると、値を繰り返し増減できます。  
指やポインターが押し始めた側の範囲から外れると、押し直すまで繰り返しが止まります。

値の種類を判定できない項目は元の表示と操作を使います。

### プラグインパラメータ

音量と ON/OFF の項目では、決定キーを押したときや、選択中の行で項目名をタップ・クリックしたときの動作を「決定時の動作」（`OkAction`）で選べます。

- **上限で止める**（`stopAtLimit`、既定）  
    音量は 1 段階上がり、100% で止まります。ON/OFF の項目は切り替わります。
- **ループする**（`loop`）  
    ツクール標準どおり、音量を 1 段階上げて 100% を超える場合は 0% に戻ります。ON/OFF の項目は切り替わります。
- **値を変更しない**（`none`）  
    音量と ON/OFF の値をそのままにします。

## 📝 作者情報

ハトネコエ  
**[X : @nekonenene](https://x.com/nekonenene)**  
HP : [https://hato-neko.x0.com](https://hato-neko.x0.com)

バグ報告や要望などは [X](https://x.com/nekonenene) にメンションでお寄せください。

## 📄 ライセンス

MIT License ( https://opensource.org/license/mit )
