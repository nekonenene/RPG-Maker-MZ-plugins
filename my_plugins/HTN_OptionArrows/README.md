# HTN_OptionArrows

RPGツクールMZ用のプラグインです。

オプション画面の音量と ON/OFF の項目に ◀ ▶ を表示し、タップやクリックで値を増減できるようにします。

## 🛠️ 導入方法

**[【ここを右クリックして「名前を付けてリンク先を保存」みたいな項目を選んでダウンロード】](https://raw.githubusercontent.com/nekonenene/RPG-Maker-MZ-plugins/main/my_plugins/HTN_OptionArrows/HTN_OptionArrows.js)**

ダウンロードした `HTN_OptionArrows.js` を、プロジェクト内の `js/plugins` フォルダーに入れてください。  
プラグインの導入方法は、[ツクール公式サイトの講座ページ](https://rpgmakerofficial.com/product/mz/plugin/start/dounyu.html)をご参考に！

## 🧭 使い方

「プラグイン管理」画面で、このプラグインを追加して有効にしてください。  
値の欄には、矢印と値の文字が含まれます。  
左半分（◀ 側）をタップ・クリックすると値が 1 段階下がり、右半分（▶ 側）で 1 段階上がります。  
値の欄を押すと、未選択の項目もその場で選択されます。

## 🧩 機能詳細

値の欄で音量を調整すると、0% と 100% で止まります。ON/OFF の項目は左側で OFF、右側で ON になります。  
これ以上増減できない方向の矢印は半透明になり、その側を押しても値は変わりません。

値の欄を長押しすると、値を繰り返し増減できます。  
指やポインターが押し始めた行の同じ側から外れると、押し直すまで繰り返しが止まります。  
値の欄を押したまま、もう 1 本の指で画面をタップすると、押す前の値に戻り、オプション画面が閉じます。

音量と ON/OFF の項目では、項目名の欄をタップ・クリックしても項目が選択されるだけで、値は変わりません。  
項目名の欄は、値の欄より左の部分です。

決定キーと左右キーの動作は、ツクール標準のままです。  
値の種類を判定できない項目は元の表示と操作を使います。

## 📝 作者情報

ハトネコエ  
**[X : @nekonenene](https://x.com/nekonenene)**  
HP : [https://hato-neko.x0.com](https://hato-neko.x0.com)

バグ報告や要望などは [X](https://x.com/nekonenene) にメンションでお寄せください。

## 📄 ライセンス

MIT License ( https://opensource.org/license/mit )
