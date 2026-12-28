# 結びの型の台帳

調査日：2026-12-26（相生は2026-12-27、立体・叶・総角・華結び・花淡路は2026-12-28に追加）。型は `src/knots.mjs` の54種で、一覧に出すのは53種。変わり梅は梅と正面の見た目が同じなので出さない（使っている作品は開ける）。実物で結んだ確認はどの型も未実施で、`NEEDS_HUMAN_VALIDATION` とする。

## 確かめ方

1. 資料の写真や図で束の中心を端からたどり、交差の上下を1か所ずつ読む（`knots/drawings.mjs`）。
2. 同じ交差を2回通り、一方が上、他方が下になることを自動で確かめる。
3. 線を写真に重ね、上下を図にして見比べる。写真は収録しない。
4. `knots/draw.mjs` が、交差の順を変えずに線を整える。1〜7本のどれでも、紐の表面が触れず、型にない交差が出ない太さを測る。

根拠の区分は次のとおり。

- **写真・図**：上の1〜3で照合した。
- **構造**：組みの式や既知の構造から線を作り、写真と上下・向きを見比べた。
- **手順**：手順の写真・図・説明文から、束を通す順と前後を読んだ。立体の型に使う。
- **組み立て**：対応する図がなく、確かめた結びから手順を延ばして作った。

## 収録した型

| 系統 | 型（別名） | 根拠 |
| --- | --- | --- |
| あわじ | あわじ（あわび）、抱きあわじ、連続抱きあわじ | 写真：水引ライナー [あわじ][l-awaji] |
| | 連続あわじ 五連（あわじつなぎ） | 写真：同上 |
| | 連続あわじ 三連 | 構造：五連の数を変えた |
| | 花淡路 | 図：政華流水引アート [華・花淡路][m-hana]。交差はすべて上下交互と読めた |
| | 逆あわじ（逆あわび） | 図：[小林一夫、転載PDF 42ページ][tora]。筒を通す前 |
| 梅・花・葉 | 梅、変わり梅、自立梅 一・二 | 写真：水引ライナー [梅1][l-ume1] |
| | 平梅、希有な梅 | 写真：[梅2][l-ume2] |
| | 追いかけ梅 | 写真：[梅3][l-ume3] |
| | 菜の花 | 構造：[菜の花][l-nano] の写真と照合 |
| | 華 | 図：[華・花淡路][m-hana]。交差はすべて上下交互と読めた |
| | 葉（葉っぱ） | 手順の図と説明：[mizuhiki-kaka.com][kaka]。右側の説明を左にも当てはめた |
| 松 | 松、松 二束 | 写真：[松1][l-matsu1] |
| | 変幻自在松、古典松 あわじ・抜き | 写真：[松2][l-matsu2]。端の巻き飾りは省いた |
| 亀・袈裟 | 亀の子（亀・亀甲）、連続亀の子 三連 | 写真：[亀の子][l-kame] |
| | 袈裟 小・袈裟 | 写真：[袈裟][l-kesa] |
| 相生・籠目 | 相生（相老・永遠）、相生 大 | 図：政華流水引アート [相生の手順][m-aioi] の④と⑦。二束で、端が四つの角から出る形 |
| | 籠目 十・十五、抜き籠目 十・十五 | 構造：[五角][l-kagome] の写真と照合 |
| | 相生 閉じ（髪飾り）、二重相生 閉じ | 写真：[相生][l-aioi] |
| | かけ結び | 写真：[幾何][l-geo] |
| 立体 | 玉（あわじ玉・水引玉） | 手順と構造：[daruma808][daruma]。菜の花と同じ3周・8交差の組みを球の面に置いた |
| | 三つ編みの輪（ナプキンリング） | 構造：三つ編みを輪にする例は[ハンドカフェ][napkin]。実物は三束を編んでつなぐが、一束でひと続きになる段数（1〜3本は13山、4本以上は11山）にした |
| | 丸四つ畳み（四つ組み） | 手順：政華流水引アート [四つ組み][m-yotsu]。同じ回りを重ねる |
| | 角四つ畳み | 手順：[knot-open][kaku]。一段ごとに回りを逆にする。紐の手順 |
| | 丸四つ編み | 手順：[misamisa.me][misa]。紐の手順 |
| | 平四つ編み | 手順：[YouTube][plait]。左の端を下・上・下と通す。始めの折り返しは作図 |
| | 平結び、ねじり結び | 手順：水引ライナー [七宝の回][l-shippo]。左右交互なら平結び、同じ側だけならねじり。ねじれは一段32度の目安 |
| | 折りたたむ花 立ち・平 | 構造：水引ライナー [折りたたむ花][l-hana]。五角の組みと五枚の輪。花びらの大きさは作図 |
| | 老いの波（くるくる） | 構造：水引ライナー [小さな花][l-hana2]。棒に巻いたらせん。太さと長さは目安 |
| 叶・総角 | 叶 一つ輪 | 写真：水引ライナー [叶][l-kanou] の表と裏 |
| | 叶 三つ輪（竹・石菖・シトラスリボン） | 手順：[polalop][kanou3]、[五條市の手引き][gojo]。紐の手順 |
| | 総角（入型） | 手順：[polalop][agemaki]。紐の手順 |
| 結び切り・蝶 | こま（真結び・本結び・結び切り） | 図：[Animated Knots][reef]。ロープの図 |
| | 蝶（もろわな・両わな・花結び）、片わな | 組み立て：こまの最後を輪にした |
| | ひとつ（ひとえ） | 構造：最も単純な3交差の結び。名前は[基礎][l-easy]による |
| | 8の字 | 写真：[水引和紙ラボ][lab] |

## 締めた姿

`knots/tighten.mjs` が、本数（1〜7）ごとに求める。紐はつぶれない丸い棒とし、束は触れ合って平らに並ぶものとする。

1. 交差の順序と上下を変えずに、中心線を短くする。交差の間には、紐が上から下へ移る長さを残す。交差していない束どうしは重ねない。
2. 紐1本ずつの高さを、どの二本の中心も直径より近づかないように決める。
3. できた形を立体のまま測る。食い込みや無理な曲がりがあれば、その場所だけに余地を足して1からやり直す。
4. 3本と5本をこうして求め、ほかの本数は、いちばん締まった隣の本数の形を束の幅に合わせて広げ、そこから余地を詰める。

結果は `knots/tight/<key>.bin`。保存の丸めで間隔が最大4.5%縮むため、描く紐をその分だけ細くして重なりをなくす。テストは全種・全本数で、紐の間隔、曲がり、交差の上下を測る。

力、摩擦、紐の硬さ、つぶれは扱わない。実物はつぶれてこれより締まることも、硬さのために隙間が残ることもある。寸法や作り方の根拠には使わない（`NEEDS_HUMAN_VALIDATION`）。梅の仲間は、手で形を整えながら締める結びなので、図の五弁の釣り合いを保って縮める。裏へ回す端は、別の束の下で切る。

蝶と片わなは、輪を残して中央だけを締める結びのため、締めた姿を持たない。変わり梅は、実物では締めると形が崩れるとされる（[梅1][l-ume1]）が、この計算では再現しない。

## 立体の型

折り重ねる、巻く、球にする結びは、平らな線と交差の上下では表せない。紐1本ずつの通り道を、本数（1〜7）ごとに空間の線として持つ。

1. `knots/solids.mjs` に、束の中心の通り道と、束の幅の向きを書く。通す順と前後は資料から読む。
2. `knots/settle.mjs` が、紐をつぶれない丸い棒として、食い込みを少しずつ解く。棒の硬さで曲がりをならし、束の紐を隣り合わせに保ち、余った長さを端へ逃がす。
3. 巻く・畳む・編む型は、全体を少しずつ縮めては解くことを繰り返し、紐どうしが触れる所か、曲がりの上限か、決めた大きさで止める。
4. 結果は `knots/solid/<key>.bin`。テストは全種・全本数で、紐の間隔と曲がりを測る。閉じた結びは、隣り合う紐の絡み数が、書いた通り道から変わらないことも確かめる。

摩擦、重さ、つぶれは扱わない。輪や花びらの大きさ、端の長さ、締まり具合は作図の値で、寸法の根拠には使わない（`NEEDS_HUMAN_VALIDATION`）。もとから締まった形なので、「締めた姿」への切り替えはない。形の編集では、交差の一覧に上下を登録しない。

玉は、実物では一束で同じ道を何周もたどって隙間を埋める。ここでは周の数を本数で表すため、7本なら7周ぶんの玉になる。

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
| 叶 二つ輪・四つ輪 | 名前と写真はあるが、輪の付け根の通り方を確かめられる資料がない |
| 総角（人型）、几帳、菊 | 人型は手順を読んでいない。几帳と菊は輪が多く、水引での手順が見つかっていない |
| たで結び（蓼） | 政華流水引アートに[手順][m-tade]がある。図から読んだ折り方では紐どうしが絡まず、読みが正しいと言えない |
| 籠編みの玉 | 放射状の縦芯に1本を編み込む。芯の本数と編む紐を別に扱う必要がある |
| 組む花、二重梅、牡丹 | 複数の部品の組み合わせ |
| 七宝 | 平結びを束を分けながらつなぐ編み地。一つの束を割る形を扱っていない |
| 三つ編み | 3束の編み。色の画面は2束まで（輪にしたものは一束で組めるので収録） |
| 変りリーフ編み | [手順][m-leaf]はあるが、段が進んだ後の端の通り方を図だけでは決めきれない |
| あわじの縦横連続 | 束を割って3束以上で組む |
| 抜きあわじ、抜き抱きあわじ | 記事に名前はあるが、最終形と端の通り道を読める図がない |
| はじまり、古典梅、古典フラット梅、袈裟の輪だけの形 | 写真の解像度や重なりで、上下と順を確定できない |
| 日の出、ひねり松、包みの松（古図） | 包みの裏側や端のつながりが図に出ていない |
| 宝、宮、胡蝶、片縄、輪、リング、あわじ返し、あわじくずし | [東京水引][tokyo] などに名前はあるが、交差を読める資料が見つかっていない |
| 袈裟 大、縦の連続あわじ、縦の相生 | 収録済みの型と同じ構造で、数や向きだけが違う |
| 鶴・亀などの細工、熨斗の飾り | 結びではなく、複数の結びを合わせた作品 |

飯田水引協同組合の手順図（`http://www.iidamizuhiki.jp/make2/index.html`）は2回とも接続できず、未確認。鮑・逆鮑・亀・玉・横連続の照合に使える可能性がある。

名前は水引の工房・教材の公開ページから集めた。地域や教室ごとの呼び名、書籍だけに載る結びは調べきれていない。研究時の51項目は [結び資料集](../../docs/10_knot_catalog.md) にある。

## 型を足す

1. `knots/drawings.mjs` に線と上下を書き、`src/knots.mjs` の `knotTypes` に名前・系統・出典を足す。
2. `node product/knots/draw.mjs <key>`（数十秒〜数分）、`node product/knots/tighten.mjs <key>`（締めた姿。型により数分〜数時間。`KEEP=<フォルダー>` を付けると、止まっても続きから計算できる）、`node product/knots/pack.mjs` の順に実行する。
   立体の型は、`knots/solids.mjs` に通り道を書いて `solid:true` を付け、`node product/knots/solid.mjs <key>`、`node product/knots/pack.mjs` の順に実行する。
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
[m-hana]: http://mizuhikiart.jp/2025/01/05/kiso-hana-and-hana_awaji/
[m-yotsu]: http://mizuhikiart.jp/2023/09/19/kiso-yotu_gumi/
[m-tade]: http://mizuhikiart.jp/2024/09/26/kiso-tade_musubi/
[m-leaf]: http://mizuhikiart.jp/2022/07/05/kiso-kawarileaf/
[daruma]: https://daruma808.com/mizuhiki-tamamusubi/
[napkin]: https://handcafe.jp/note/new-year-napkin-ring-mizuhiki/
[kaku]: https://ameblo.jp/knot-open/entry-12817594992.html
[misa]: https://misamisa.me/324
[plait]: https://www.youtube.com/watch?v=KxE_43lkBuk
[l-shippo]: https://mizuhikiliner.com/shippo_pattern/
[l-hana]: https://mizuhikiliner.com/flower-knot1/
[l-hana2]: https://mizuhikiliner.com/flower-knot2/
[l-kanou]: https://mizuhikiliner.com/square-cross-knot/
[kanou3]: https://polalop.com/2023/06/01/chinese-flower-knot-3-petal/
[gojo]: https://www.city.gojo.lg.jp/material/files/group/12/musubikata.pdf
[agemaki]: https://polalop.com/2025/01/28/japanese-agemaki-knot-iri-gata/
