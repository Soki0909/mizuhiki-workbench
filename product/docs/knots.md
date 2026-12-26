# 結びの型の台帳

調査日：2026-12-26（相生は2026-12-27に追加）。型は `src/knots.mjs` の38種で、一覧に出すのは37種。変わり梅は梅と正面の見た目が同じなので出さない（使っている作品は開ける）。実物で結んだ確認はどの型も未実施で、`NEEDS_HUMAN_VALIDATION` とする。

## 確かめ方

1. 資料の写真や図で束の中心を端からたどり、交差の上下を1か所ずつ読む（`knots/drawings.mjs`）。
2. 同じ交差を2回通り、一方が上、他方が下になることを自動で確かめる。
3. 線を写真に重ね、上下を図にして見比べる。写真は収録しない。
4. `knots/draw.mjs` が、交差の順を変えずに線を整える。1〜7本のどれでも、紐の表面が触れず、型にない交差が出ない太さを測る。

根拠の区分は次のとおり。

- **写真・図**：上の1〜3で照合した。
- **構造**：組みの式や既知の構造から線を作り、写真と上下・向きを見比べた。
- **組み立て**：対応する図がなく、確かめた結びから手順を延ばして作った。

## 収録した型

| 系統 | 型（別名） | 根拠 |
| --- | --- | --- |
| あわじ | あわじ（あわび）、抱きあわじ、連続抱きあわじ | 写真：水引ライナー [あわじ][l-awaji] |
| | 連続あわじ 五連（あわじつなぎ） | 写真：同上 |
| | 連続あわじ 三連 | 構造：五連の数を変えた |
| | 逆あわじ（逆あわび） | 図：[小林一夫、転載PDF 42ページ][tora]。筒を通す前 |
| 梅・花・葉 | 梅、変わり梅、自立梅 一・二 | 写真：水引ライナー [梅1][l-ume1] |
| | 平梅、希有な梅 | 写真：[梅2][l-ume2] |
| | 追いかけ梅 | 写真：[梅3][l-ume3] |
| | 菜の花 | 構造：[菜の花][l-nano] の写真と照合 |
| | 葉（葉っぱ） | 手順の図と説明：[mizuhiki-kaka.com][kaka]。右側の説明を左にも当てはめた |
| 松 | 松、松 二束 | 写真：[松1][l-matsu1] |
| | 変幻自在松、古典松 あわじ・抜き | 写真：[松2][l-matsu2]。端の巻き飾りは省いた |
| 亀・袈裟 | 亀の子（亀・亀甲）、連続亀の子 三連 | 写真：[亀の子][l-kame] |
| | 袈裟 小・袈裟 | 写真：[袈裟][l-kesa] |
| 相生・籠目 | 相生（相老・永遠）、相生 大 | 図：政華流水引アート [相生の手順][m-aioi] の④と⑦。二束で、端が四つの角から出る形 |
| | 籠目 十・十五、抜き籠目 十・十五 | 構造：[五角][l-kagome] の写真と照合 |
| | 相生 閉じ（髪飾り）、二重相生 閉じ | 写真：[相生][l-aioi] |
| | かけ結び | 写真：[幾何][l-geo] |
| 結び切り・蝶 | こま（真結び・本結び・結び切り） | 図：[Animated Knots][reef]。ロープの図 |
| | 蝶（もろわな・両わな・花結び）、片わな | 組み立て：こまの最後を輪にした |
| | ひとつ（ひとえ） | 構造：最も単純な3交差の結び。名前は[基礎][l-easy]による |
| | 8の字 | 写真：[水引和紙ラボ][lab] |

## 締めた姿

`knots/tighten.mjs` は、交差の順序と上下を変えずに線を短くし、束どうしが重ならないぎりぎりまで詰める。結果は `knots/shapes/tight.json`、描くときの上下は `src/tight.mjs` が紐ごとに決める。力や紐の硬さは計算しないので、締め上がりを確かめるためのイメージであり、実物の寸法ではない（`NEEDS_HUMAN_VALIDATION`）。蝶と片わなは、輪を残して中央だけを締める結びのため、締めた姿を持たない。変わり梅は、実物では締めると形が崩れるとされる（[梅1][l-ume1]）が、この計算では再現しない。

## もとからあった型の検証

| 型 | 結果 |
| --- | --- |
| あわじ、抱きあわじ | 交差の順は正しい。形を整え直した |
| 梅 | **誤り**。端が前面に出ており、表に見える分しか描いていなかった。13交差に直し、端は裏へ回した |
| こま | **不足**。包みの表側だけだった。左右の輪が掛け合う6交差の結びに替えた |
| 8の字 | 交差の順は正しい。資料と同じ横長の向きに直した |
| 真結び（編集の追加欄） | こまと同じ結びなので追加欄から外した。以前の作品の本数変更には使える |

以前の作品の形はそのまま残る。梅とこまは、編集で本数を変えると直した型で作り直される。水引のIDと色は保つ。

## 収録していない名前

| 名前 | 理由 |
| --- | --- |
| 叶（一つ輪〜四つ輪、竹・石菖、総角、几帳）、玉（あわじ玉） | 帯が折り重なる、または球になる。いまの型は平らに組む結びだけを扱う |
| 折りたたむ花、組む花、二重梅、牡丹 | 折り重ねや複数の部品の組み合わせ |
| 平結び、七宝 | 芯に巻く編み地。芯の周りの重なりを平らな型では表せない |
| 三つ編み、平四つ編み | 3束以上の編み。色の画面は2束まで |
| 抜きあわじ、抜き抱きあわじ | 記事に名前はあるが、最終形と端の通り道を読める図がない |
| はじまり、古典梅、古典フラット梅、袈裟の輪だけの形 | 写真の解像度や重なりで、上下と順を確定できない |
| 日の出、ひねり松、包みの松（古図） | 包みの裏側や端のつながりが図に出ていない |
| 宝、宮、胡蝶、片縄、輪、リング、あわじ返し、あわじくずし | [東京水引][tokyo] などに名前はあるが、交差を読める資料が見つかっていない |
| 袈裟 大、縦の連続あわじ、縦の相生 | 収録済みの型と同じ構造で、数や向きだけが違う |
| 鶴・亀などの立体、熨斗の飾り | 結びではなく、複数の結びを合わせた作品 |

飯田水引協同組合の手順図（`http://www.iidamizuhiki.jp/make2/index.html`）は2回とも接続できず、未確認。鮑・逆鮑・亀・玉・横連続の照合に使える可能性がある。

名前は水引の工房・教材の公開ページから集めた。地域や教室ごとの呼び名、書籍だけに載る結びは調べきれていない。研究時の51項目は [結び資料集](../../docs/10_knot_catalog.md) にある。

## 型を足す

1. `knots/drawings.mjs` に線と上下を書き、`src/knots.mjs` の `knotTypes` に名前・系統・出典を足す。
2. `node product/knots/draw.mjs <key>`（数十秒〜数分）、`node product/knots/tighten.mjs <key>`（締めた姿。約1分）、`node product/knots/pack.mjs` の順に実行する。
3. 新しい文字を使ったら `product/fonts/subset.py` で書体を作り直す。

[l-awaji]: https://mizuhikiliner.com/online-seminar1-awaji/
[l-nano]: https://mizuhikiliner.com/online-seminar1-nanohana/
[l-easy]: https://mizuhikiliner.com/online-seminar1-easy/
[l-ume1]: https://mizuhikiliner.com/plum-flower-knot1/
[l-ume2]: https://mizuhikiliner.com/plum-flower-knot2/
[l-ume3]: https://mizuhikiliner.com/plum-flower-knot3/
[l-matsu1]: https://mizuhikiliner.com/pine_tree_knot1/
[l-matsu2]: https://mizuhikiliner.com/pine_tree_knot2/
[l-kame]: https://mizuhikiliner.com/turtle-knot/
[l-kesa]: https://mizuhikiliner.com/sutra-knot/
[l-kagome]: https://mizuhikiliner.com/pentagonal-knot/
[l-aioi]: https://mizuhikiliner.com/conjugate_knot/
[m-aioi]: http://mizuhikiart.jp/2023/03/08/kiso-aioi-musubi/
[l-geo]: https://mizuhikiliner.com/geometric-knot/
[kaka]: https://mizuhiki-kaka.com/happa-knot
[lab]: https://mizuhiki-washilabo.com/
[reef]: https://www.animatedknots.com/square-knot
[tora]: https://files.eric.ed.gov/fulltext/ED429023.pdf#page=42
[tokyo]: https://tokyomizuhiki.com/blogs/blog/mizuhiki_type
