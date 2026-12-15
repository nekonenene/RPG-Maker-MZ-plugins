# HTN_OptionArrows

RPGツクールMZ用のプラグインです。

オプション画面の項目に ◀ ▶ を表示し、タップやクリックで値を変更できるようになります。

## 🛠️ 導入方法

**[【ここを右クリックして「名前を付けてリンク先を保存」みたいな項目を選んでダウンロード】](https://raw.githubusercontent.com/nekonenene/RPG-Maker-MZ-plugins/main/my_plugins/HTN_OptionArrows/HTN_OptionArrows.js)**

プラグインの導入方法については、[ツクール公式サイトの講座ページ](https://rpgmakerofficial.com/product/mz/plugin/start/dounyu.html)をご参考に！  
ダウンロードした `HTN_xxx.js` のような名前のファイルを、プロジェクト内の `js/plugins` フォルダーの中に入れてください。

## 🧭 使い方

「プラグイン管理」画面で、このプラグインを追加してください。

## 🧩 機能詳細o

以下の設定が可能です。

### 項目名のタップに反応するか

「BGM 音量」など、オプション左側の項目名が書かれているところを  
タップやクリックしたときに反応するかの設定です。

ツクールMZの標準の挙動は「反応する」ですが、  
このプラグインとしては「反応しない」に設定しておくほうが  
プレイヤーにとって違和感が少なそうでオススメです。

### 数値のループを許可

値が 100% のときに右を押したら 0% に、  
逆に 0% のときに左を押したら 100% になるかという設定です。

この設定は音量のような数値の項目に適用されます。  
ON/OFF の項目は、左右どちらの矢印を押しても値が切り替わります。

「項目名のタップに反応するか」を「反応する」に設定している場合は、  
ツクール標準の決定動作に合わせるため、これを「ループしない」の設定にしていても  
音量は 100% を超える際に 0% に戻ります。

## 💡 参考情報

音量の増減を 10 刻みなどに変更したい場合は、  
DarkPlasmaさん制作の「[DarkPlasma_MasterVolume](https://elleonard.github.io/DarkPlasma-MZ-Plugins/2022/08/07/master-volume/)」や  
トリアコンタンさん制作の「[MasterVolumeOption](https://github.com/triacontane/RPGMakerMV/blob/mz_master/MasterVolumeOption.js)」をお使いください。

マスターボリュームを追加できるとともに、変更幅を設定できます。

## ⚠️ 注意点

このプラグインはオプション項目の描画を置き換えるため、オプションの見た目を変える他のプラグインとは併用できない可能性があります。

## 📝 作者情報

ハトネコエ  
**[X : @nekonenene](https://x.com/nekonenene)**  
HP : [https://hato-neko.x0.com](https://hato-neko.x0.com)

バグ報告や要望などは [X](https://x.com/nekonenene) にメンションでお寄せください。

## 📄 ライセンス

MIT License ( https://opensource.org/license/mit )
