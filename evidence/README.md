# 検証証拠

L5の [14モデルの計測](catalog-measurements.json) と [平四つ編み・真結びの組み合わせ](catalog-new-combination.png) は、`node experiments/catalog/reproduce.mjs --write` と `node tests/browser-smoke.mjs` で再生成する。

D15–D16の [局所束の3D操作](design-local-bundles.png) と [数値証拠](local-bundle-measurements.json) は、`node tests/browser-smoke.mjs` と `node experiments/scene/evaluate-local-bundles.mjs --write` で再生成する。

- [単線正面](awaji-one-front.png) — 公開図と可視の交差を照合する画像。
- 2本モデルの [表](awaji-two-front.png)、[裏](awaji-two-back.png)、[側面](awaji-two-side.png)、[斜め拡大・M1のみ緑](awaji-two-recolored-detail.png)。[幅390pxでの表示](awaji-mobile-front.png)。
- [ブラウザーログ](browser-smoke.json) — Chromeのバージョン、全相互16交差の表裏画素、操作の確認結果。 [保存例](awaji-two-recolored.json) はデモのJSON読込で再表示できる。
- [中心線の計測ログ](measurements.json) — 交差数、深さ差、非局所自己隙間、紐間隙間、負例および固定描画順の不一致数。

`node tests/browser-smoke.mjs` と `node experiments/awaji/measure.mjs --write` で更新する。画像はデモ出力で、出典の図版や実物写真は含まない。

## 継続研究

- [独立写真由来のあわじ・交差番号あり](awaji-photo-numbered.png)。
- 8の字の [正面](eight-front.png)、[裏](eight-back.png)、[4交差の拡大](eight-numbered-detail.png)。
- [継続研究の数値](research-measurements.json) — 元資料の交差座標、幾何の最接近点、厚み・深さの変更、16〜128分割の局所曲げ比、梅結び候補の未確定交差。 `node experiments/awaji/research-measure.mjs --write` で更新する。

上段のあわじ画像とブラウザー試験の画素は継続研究の既定形状で再生成した。`measurements.json` は初回条件の計測を再現する。


## 3D構成データ

- 朝顔の [斜め](scene-morning-glory-oblique.png)、[正面](scene-morning-glory-front.png)、[側面](scene-morning-glory-side.png)、[JSON](scenes/morning-glory.json)。
- オリジナル結びの [画面](scene-original.png) と [JSON](scenes/original-knot.json)。
- あわじとオリジナルを紐1本で連結した [画面](scene-assembly.png) と [JSON](scenes/awaji-and-original.json)、左右を入れ替えた [画面](scene-assembly-swapped.png) と [JSON](scenes/awaji-and-original-swapped.json)。
- [中心線の測定](scene-measurements.json) と [操作ログ](browser-smoke.json)。

## 結びの資料集

- [9モデルで絞った資料集](catalog-models.png)、[逆淡路](catalog-reverse-awaji-tora.png)、[津田折型の独立2本](catalog-awaji-two-tsuda.png)、[こまの表側](catalog-koma-front.png)。
- [ひとつ結びの模式形](catalog-overhand.png)、[8の字の細い2本](catalog-eight-narrow.png)、[別の構成に部品を追加](catalog-reused.png)。
- [採点座標・通過列・寸法と接触の試験](catalog-measurements.json)、[固定候補の試験JSON](scenes/attachment-trial.json)、[操作ログ](browser-smoke.json)。

## 東京水引と束の展開

- [計測JSON](tokyo-bundle-measurements.json) は3資料×1〜9本、固定寸法の負例と淡路2配置の連続経路。node experiments/tokyo/reproduce.mjs --write で再生成。
- [淡路5本](tokyo-five-awaji.png)、[8の字5本の斜め視点](tokyo-five-eight-oblique.png)、[幅390px](tokyo-bundle-mobile.png) はブラウザーで撮影。node tests/browser-smoke.mjs で再生成。

- [平梅5本の表側モデル](tokyo-five-plum-front.png) と [抱き淡路の照合モデル](tokyo-hugging-awaji-reference.png) は描画証拠。前者は裏面と固定を未検証、後者はRasenの反復に使われる標準部品。商品94件の根拠と不足資料は [計測JSON](tokyo-bundle-measurements.json) の `products` に収録。

- [抱き淡路3本＋2本](tokyo-hugging-awaji-unequal.png) は2束の設定v2による描画。計測JSONの `paired` は5条件、`pairedRepeatError` は横並び連結の負例。

- [梅結びの両端を含む3本](tokyo-ume-complete.png) と [3層配置の斜め](tokyo-layered-ume.png)・[側面](tokyo-layered-ume-side.png) はT7の描画証拠。採点範囲と固定の未検証条件は [実験記録](../docs/11_tokyo_mizuhiki.md#t7-梅結びの両端と重ねの検証)。

- [抱き淡路の立体反復](tokyo-rasen-repeat.png) と [側面](tokyo-rasen-repeat-side.png) はT8の描画証拠。5本が4部品を通る試験と個別曲線の失敗は [計測結果](tokyo-bundle-measurements.json) の `rasen` と `rasenIndividualError`。

- [タッセルの可視経路](tokyo-tassel-visible.png) は右側の5経路を撮影。写真の出典と全94商品の所見は [台帳](../experiments/tokyo/product-photos.json)。

- [ト音記号の上の輪](tokyo-clef-upper.png) と [青海波の局所交差](tokyo-wave-cross.png) はT10の描画証拠。[採点と部分範囲](../docs/11_tokyo_mizuhiki.md#t10-ト音記号の上の輪と青海波の前側交差)。

- [Tamagoの帯](tokyo-tamago-band.png) と [断面配置](tokyo-tamago-support.png) はT11の描画証拠。実物の土台と試験の範囲は[記録](../docs/11_tokyo_mizuhiki.md#t11-sushiシリーズの比較と公表寸法の接地試験)。
- [葉っぱ結びの3束](tokyo-leaf-three-groups.png) はT12で設定を保存して開き直した画面。採点誤差・3束の計測・固定寸法の負例は [計測JSON](tokyo-bundle-measurements.json) の `leafLandmarks`、`leafBundles`、`leafFixedError`。
- [淡路を起点にした4段の試作](tokyo-leaf-four-rows.png) はT13で2本へ増やした画面。1〜4段の通過列と採点誤差は [計測JSON](tokyo-bundle-measurements.json) の `leafRepeat`。
- T14 の [輪をくぐる配置](tokyo-leaf-passage.png) と [輪を外れる配置](tokyo-leaf-passage-miss.png)。通過点と隙間、衝突と曲げの負例は [計測JSON](tokyo-bundle-measurements.json) の `leafPassage`。
## 汎用設計規格

- [計測](design-measurements.json) は21既存シーンの互換性と、14条件×4分割密度の比較結果。 `node experiments/scene/evaluate-design.mjs --write` で再生成。
- [配置を変更して5本へ展開](design-spatial-five.png) · [未登録の閉路と縦方向の束](design-holdout.png)。共通ビューアーへの保存・編集・読込を確認した。[規格と検証手順](../docs/12_design_engine.md)
- [異なる軸の交差と固定点](design-crossing-lanes.png) · [継ぎ目で交差する閉路の束](design-closed-bundle.png)。D3のChrome描画と読み込み結果。
- [自動計算した接続と交差](design-derived-edited.png) はD5で部品配置と本数を変更した3D結果。画面で幅と接続長を再計算し、JSONには省略状態を保持した。
- [構造を調べながら変形](design-guarded-crossing.png) はD6の交差の反例で停止した3D画面。交差・輪への通過・固定点の [変形計測](design-edit-measurements.json) は `node experiments/scene/evaluate-edit.mjs --write` で再生成。
- [迂回後の3D画面](design-swept-detour.png) は直線移動を拒否した後、Z方向に0.25 mm迂回して同じ目標位置に到達した結果。時間・接続・曲線近似の対照実験を上記コマンドで再生成できる。[変形計測](design-edit-measurements.json)
- 曲線上の位置を指定した後の [局所編集画面](design-sculpt-point.png)。接続、固定、交差、閉じた束、輪の通過、曲げ条件と再編集の [比較計測](design-sculpt-measurements.json) は `node experiments/scene/evaluate-sculpt.mjs --write` で再生成。
