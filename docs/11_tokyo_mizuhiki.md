# 東京水引の調査と本数の展開

調査日 2026-11-24。研究状態は `GEOMETRICALLY_PLAUSIBLE`（36条件の離散形状）と `NEEDS_HUMAN_VALIDATION`（実作品の寸法・材料・通し方・固定・制作後の保持）。

## T1 公開ページの棚卸し

東京水引の[サイトマップ](https://tokyomizuhiki.com/sitemap.xml)と子サイトマップ6件から、URLを重複排除して175件を登録した。うち商品94件、制作実績13件、ガイド20件、ニュース16件。作品を複数ページで掲載しているケースと、材料・道具・催事を含む。サイトマップ未掲載、ページ内の画像だけに現れる作品、同一商品内の造形バリエーションは件数未確定。

- [公開URL一覧](../experiments/tokyo/inventory.json)にURL、カテゴリ、画像登録数、取得日を保持する。取得処理は写真や記事本文を保存しない。
- [個別確認した42ページ](../experiments/tokyo/cases.json)に個別所見を記録した。制作実績13件はすべて本文を読み、造形候補と不足資料を記録した。商品は22件の個別所見と、全94件のサイトマップ写真の所見を収録。サイト記載の結びと既存部品の関連は、引用元の作品を厳密に再現したことを意味しない。
- 淡路はストラップと衣装にも使われる。G7のテーブルランナーは24 mで、公式記録に淡路結びの連続がある。全体配置・実寸の断面・固定・裏面の経路は追加確認が必要。[G7広島サミットの制作実績](https://tokyomizuhiki.com/blogs/works/g7-hiroshima-summit-mizuhiki-table-runner) · [ハチ公衣装](https://tokyomizuhiki.com/blogs/works/shibuya-hachiko-mizuhiki-costume) · [淡路結びストラップ](https://tokyomizuhiki.com/blogs/news/meguro-miyage-awaji-strap)
- ガイドは、本数を変えても紐の並び順を保つと説明している。淡路・平梅・箸置き、梅結びの工程を掲載。梅は中央の投影で複数の経路が重なるため、上からの写真に加えて裏面と途中工程が必要。立体作品は、底や裏の経路と他部品への接続根拠も採る。[水引の作り方](https://tokyomizuhiki.com/blogs/blog/made) · [梅結び](https://tokyomizuhiki.com/blogs/blog/ume) · [桜の立体作例](https://tokyomizuhiki.com/blogs/works/nescafe-harajuku-sakura-mizuhiki-art)

検証対象の完全性は公開URLの取得についてのみ **SUPPORTED**。作品単位の重複・バリエーション同定と、全作品の幾何の検証は **NOT_TESTED**。次は残りの商品、各制作実績に含まれる複数作例、展示品と商品ページの重複について、写真・工程の有無と見えていない経路を個別索引へ記録する。東京水引の工程と既存出典の淡路が同じ符号付き順序かは、独立トレースで比較する。

## T2 設定と3D構成のデータ

`mizuhiki-bundle` v1 は [JSON Schema](../experiments/tokyo/bundle.schema.json) と [読込・生成コード](../experiments/tokyo/bundle.mjs)で定義。保存例は計測ログの各 `recipe` に含む。

| 項目 | 役割 |
| --- | --- |
| `template` | 基準資料と交差順の版を識別するID。経路や交差順を更新する場合は新しいIDへ登録する |
| `count` | 実験の本数 1〜9 |
| `diameter`, `gap` | 直径 0.2〜6 と面間隔の目標 0.1〜4。設計単位で指定する。実測最小間隔は別途算出する |
| `fit` | `fixed` は基準中心線をそのまま使用。`grow` は中心線の一様拡大を段階的に試す |
| `colors` | 経路ID `M1` から順に割り当てる。減らした分の配色も保存。束全体が中心線にそろうよう位置を再計算する |

設定の再編集には基準資料が必要。生成後の `mizuhiki-scene` v1 は、経路・交差・紐を一式保持する。既存の [3D構成形式](09_scene_format.md) で開いて、配置、部品の組み合わせ、紐の配色を変更できる。出自は `generated`。初期の設定v1は単一の開いた経路に二枝の交差がある平面資料を対象とする。T6で複数の開いた基準経路を持つ設定v2に拡張した。並走順の入れ替え、分岐、輪、芯、局所的な本数差、結び自体が立体に広がる例には、3D構成形式で個々の経路、交差軸、接合を与える。朝顔と創作結びは既存の3D構成デモで動作する。本数変更の適用は個別検証が必要。

仮説は、基準の上下順を各紐の同じ通過区間へ写せば、別の本数でも同じ結び方を保てること。基準を横へオフセットし、基準1交差につき上側と下側の各紐の組が1回交差することを確認した。投影の訪問順、交差の上下と隙間、3D区間の衝突、局所曲げを検査する。失敗時は固定モードなら不成立。拡張モードは倍率1〜17.0859375の8候補で検査する。倍率は最小解の保証を持たない。見かけの輪郭固定・実寸校正・材料別曲げ制約・連続曲線での厳密距離は今後の検証項目。

| 基準 | 1本 | 5本 | 9本 |
| --- | --- | --- | --- |
| 淡路・津田水引折型 | 8件・1倍 | 200件・1倍 | 648件・1.5倍 |
| 淡路・和紙ラボTOKYO | 8件・1倍 | 200件・1倍 | 648件・1倍 |
| 8の字・和紙ラボTOKYO | 4件・1倍 | 100件・5.0625倍 | 324件・7.59375倍 |

上表は同じ直径0.8と間隔0.25。1〜9本すべてで正の隙間と曲げ比が1未満。8の字5本の固定は交差検査で不成立。同じ8の字でも直径0.24、間隔0.1なら3本の固定で36交差を確認できた。大きな拡張倍率が必要なため、サイズ上限がある髪飾りなどは不成立の判定が選択に影響する。幅・高さ・奥行は計測ログおよびデモに出る。固定は中心線が基準の寸法を維持する意味で、外周幅は本数や直径で変化する。既存資料の出典は各トレースと [計測ログ](../evidence/tokyo-bundle-measurements.json) に記録した。

G7の公表された構成を参考に、津田の淡路部品を2配置し、その間を曲線で接続する実験を実施。3本が連続し、144交差、紐間の最小隙間0.075052（設計単位）。単純に横へ平行移動した案は接続区間で隙間−0.081976となり **REJECTED**。終端の高さに次の始端を合わせる案は **SUPPORTED**。2配置の寸法と経路は実験で決めた値。[接続コード](../experiments/tokyo/repeat.mjs)

## T3 ブラウザーで再現する

```powershell
node experiments/awaji/serve.mjs
```

[本数の展開実験](http://127.0.0.1:4173/tokyo/)を開く。淡路を3本から5本に変更して反映し、M2の色を選ぶ。8の字5本で「基準の大きさを維持」を選ぶと直前の成立形状が残る。「必要に応じて広げる」では拡張された形状と寸法が表示される。「設定を保存」は本数と配色を再編集するファイル。「3Dシーンを保存」と「連続配置を保存」は [3D構成実験](http://127.0.0.1:4173/scene/) で読める。連続配置は津田水引折型の淡路で試せる。

```powershell
node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs tests/catalog.test.mjs tests/bundle.test.mjs
node experiments/tokyo/reproduce.mjs --write
node tests/browser-smoke.mjs
python experiments/tokyo/inventory.py --date 2026-11-24
```

Node v22.15.0、Chrome 157.0.8103.79。単体43件とブラウザー検証が通過。ヘッドレス実行では初回ローカル遷移がタイムアウトし、プロキシを使わない起動で解消した。5本の淡路、8の字の斜め視点、幅390pxの描画を保存して目視を行った。[ブラウザー検証ログ](../evidence/browser-smoke.json) · [淡路5本](../evidence/tokyo-five-awaji.png) · [8の字5本](../evidence/tokyo-five-eight-oblique.png) · [モバイル](../evidence/tokyo-bundle-mobile.png)





## T4 商品全件の調査票

サイトマップの商品94件に、公開名称から用途と観察項目を割り当てた。内訳は髪飾り30、耳飾り21、壁掛け・立体作品17、ブローチ・留め具13、指輪5、箸置き4、腕飾り2、首飾り2。掲載タイトルだけの分類86件、写真または商品資料の個別確認8件。作品の重複排除は未確定。Rasen、Double Flowers、Swallowtail、Sushi、番号付きUntitledはシリーズ候補として検索でき、各商品ページは個別に保持する。ケース名とURLスラッグが食い違う場合は公開名称を使った。

商品HTMLは2026-11-24に選んだ3件がHTTP 429を返したため、追加の一括取得は行わず、取得済みの公開索引と個別確認を用いた。分類から結び名を推定してモデルを割り当てる方式は採らない。商品ごとの状態と不足資料は、[再生成可能な調査・計測ログ](../evidence/tokyo-bundle-measurements.json) の `products` に記録した。ワークショップの装身具、葉っぱ結び、箸置きを対象に加えた。[東京水引ワークショップ](https://tokyomizuhiki.com/pages/workshop)

## T5 梅結びの表側と抱き淡路1部品

梅結びは津田水引折型の工程5と6を比較した。前回の経路案の末尾3制御点は青側の下へ入る区間を含み、中心付近に根拠不十分な2交差を生んでいた。採点範囲を潜り込みの手前までに限定し、図の途切れで上下が読める11交差を記録した。工程6の完成写真でも帯の上下と5つの輪を確認した。基準交差の観測座標との誤差2px未満を4段階の補間密度で確認。直径0.8・間隔0.25の1〜9本を基準中心線の1倍で生成し、5本で275交差、9本で891交差。開放端が露出する表側の部分モデルで、裏面への通過と固定は未検証。次の候補は別資料の工程3に描かれた2端を採点し、津田図の切り出しに対応する区間を照合すること。[津田水引折型の工程図](https://mizuhiki.jp/mizuhikiasobi/img/umemusubi_musubikata.jpg) · [両端を追える別工程図](https://www.walkerplus.com/article/1006504/) · [梅結び5本の3D描画](../evidence/tokyo-five-plum-front.png)

抱き淡路は東京ウォーカーの実作記事に掲載された工程3を、紫と赤紫の独立した2本として採点した。自己交差は各1、紐間は6。補間8・16・24で観測点との最大誤差5局所px未満（元図から4倍）、最小表面間隔1.4設計単位、最大曲げ比0.048未満。端の向きと紐の並びを正規化すると津田の独立2本図と同じ符号付き交差順になり、単線を平行に束ねた2本版は別の通過列を持つ。Rasen / Silverは商品説明に抱き淡路の連なりを記載しており、調査欄からこの標準部品を開ける。Rasen固有の反復方向、継ぎ目、立体配置、付属花、裏面の固定は未照合。実物の追試は `NEEDS_HUMAN_VALIDATION`。[Rasen / Silverの商品説明](https://tokyomizuhiki.com/collections/tokyo-mizuhiki-by-emi/products/%E5%A3%81%E6%8E%9B%E3%81%91%E9%A3%BE%E3%82%8A-%E8%9E%BA%E6%97%8B-wall-decoration-rasen-tokyo-mizuhiki-by-emi) · [抱き淡路の工程](https://www.walkerplus.com/article/1006504/) · [3D描画](../evidence/tokyo-hugging-awaji-reference.png)

```powershell
node experiments/catalog/reproduce.mjs --write
node experiments/tokyo/reproduce.mjs --write
node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs tests/catalog.test.mjs tests/bundle.test.mjs
node tests/browser-smoke.mjs
```


## T6 抱き淡路の2束を独立に展開する

仮説は、単線オフセットの考え方を基準経路ごとに適用すると、束の本数と太さが左右で異なる場合も、資料から採点した交差順を保てること。既存の単線用 `mizuhiki-bundle` v1に加え、v2は `groups` に基準経路の固有IDと `count`、`diameter`、`gap`、`colors` を持つ。紐IDは `purple.M1`、`magenta.M1` のように基準経路を含む。束の順を入れ替えて設定を読んだ場合や片方の本数を減らした場合も、もう一方の紐IDと色を保持する。既存のv1設定と `mizuhiki-scene` v1の読込を検証した。[設定スキーマ](../experiments/tokyo/bundle.schema.json)

基準図の8交差は各経路の自己交差1件ずつと、経路間6件。2束の本数を a、b とすると a²＋b²＋6ab 件となる。1＋1、3＋2、1＋4、5＋3、9＋9について、各組の上下を実際の紐IDで照合した。直径1.2と0.8、間隔0.3と0.25を併用しても、試した5条件では基準中心線を拡大せず、正の表面間隔を保った。3＋2では49交差、最小の紐間隔約0.249827設計単位。5＋3で124交差、9＋9で648交差。数値は標本化した形状の計算値。既存の横並び接続をこの3＋2に適用すると、必要な98交差に対し150の投影交差が生じ、自己接触も検出し棄却した。Rasenの継ぎ目には、端方向と接続先の別の観察・試験が必要。[計測・負例ログ](../evidence/tokyo-bundle-measurements.json)

[抱き淡路2束](http://127.0.0.1:4173/tokyo/?template=hugging-awaji)では各束の本数・直径・間隔を編集し、各紐の配色を変えられる。Chromeで3＋2への変更、赤紫側M2の配色と設定の保存・再読込を確認した。[5本の描画](../evidence/tokyo-hugging-awaji-unequal.png)

### 東京水引の作品との照合

- Rasen / Silverの幅10 cm、高さ30 cm、ソラフラワー付属、金具なしを商品資料で確認した。立体の断面、紐端と次の部品の対応、吊り方は未確定。[公式商品説明](https://tokyomizuhiki.com/collections/tokyo-mizuhiki-by-emi/products/%E5%A3%81%E6%8E%9B%E3%81%91%E9%A3%BE%E3%82%8A-%E8%9E%BA%E6%97%8B-wall-decoration-rasen-tokyo-mizuhiki-by-emi)
- Hanagasaneは約6 × 6 cmで梅結びの重ね、Hanagasane Swingは約5 × 10 cmで揺れる玉結び、Umeタイピンは梅結びを使用。商品索引に個別の不足資料を追加した。掲載された正面写真だけではHanagasaneの各層の端や接合を確定できない。[Hanagasane](https://tokyomizuhiki.com/products/brooch-hanagasane-%E3%83%96%E3%83%AD%E3%83%BC%E3%83%81-tokyo-mizuhiki-by-emi) · [Hanagasane Swing](https://tokyomizuhiki.com/products/brooch-spring-firework-%E6%98%A5%E3%81%AE%E8%8A%B1%E7%81%AB%E3%83%96%E3%83%AD%E3%83%BC%E3%83%81-tokyo-mizuhiki-by-emi%E3%81%AE%E3%82%B3%E3%83%94%E3%83%BC) · [Ume](https://tokyomizuhiki.com/products/plum-tie-clip-%E6%A2%85%E3%82%BF%E3%82%A4%E3%83%94%E3%83%B3-tokyo-mizuhiki-original)
- 東京水引の結び方一覧は梅結びと平梅結び（椿結び）を別に説明し、それぞれの写真を掲載している。前段階で「平梅」と表示した津田のモデルは、津田資料の名称に合わせて「梅結びの表側」に修正済み。既存設定の参照IDは `hiraume-tsuda-front-01` のままとした。東京水引の平梅に対応する全経路の照合は引き続き必要。[東京水引の結び方一覧](https://tokyomizuhiki.com/blogs/blog/mizuhiki-knot-types)
- 小村雪岱展のミュージアムショップ掲載の叶結びリボンストラップを調査対象に追加した。商品と既存作品の同一性、表裏、留め具は未確認。[東京水引の実績記事](https://tokyomizuhiki.com/blogs/news/komura-settai-abeno-harukas-museum-shop-mizuhiki)

テスト実行はT5と同じ。再生成ログにはv2の設定、正例5件と連続化の負例を含む。実物の再制作、保持、摩耗、金具の取り付けは `NEEDS_HUMAN_VALIDATION`。

## T7 梅結びの両端と重ねの検証

東京ウォーカーの梅結び工程図3を、黄の端から桃の端まで1本の経路として採点した。中央上の三重部分は、工程1で見える2本の上下を確認し、工程2と3で手前を通る桃側の経路を重ねて3段に分けた。見えない区間の平面位置と奥行きは計算値。津田の表側モデルは別データで残し、17交差の図で同じ通過列を持つ11交差を比較した。図中の4、5、6、8、9、10、11、12、13、15、16番を残すと、端の向きと交差番号を正規化した上下の列が一致した。両図の制作手順全体が同じかは未判定。[東京ウォーカーの工程図](https://news.walkerplus.com/article/1006504/10048455_615.jpg) · [津田水引折型の工程図](https://mizuhiki.jp/mizuhikiasobi/img/umemusubi_musubikata.jpg) · [採点データ](../experiments/tokyo/ume-walker.json)

三重部分では、中央の経路を交差11の上側と交差12の下側に割り当て、両者を中間層に置いた。交差16は最上層と最下層。同一層のわずかに重なる交差区間は連続した区間として扱う。層の矛盾と未知の交差IDは拒否する。8・16・32の補間密度で交差数17と上下の通過順が一致。指定値の直径0.8・間隔0.25で1〜9本を生成し、5本は425交差、9本は1377交差。5本で中心線5.0625倍を要し、元の大きさでは失敗した。表側のみの以前の図と拡大倍率が異なるのは、今回の図では中央の交差間隔と紐の端までの経路を検査するため。倍率は段階探索で得た値で、最小値と実物の必要寸法は未測定。[両端の3D実験](http://127.0.0.1:4173/tokyo/?template=ume-walker-01) · [計測結果](../evidence/tokyo-bundle-measurements.json)

Hanagasaneの正面写真は大きさの異なる弧と中心の飾りを示す。商品公表の約6×6 cmを外形目安に、津田図の梅結び表側を1部品として、角度・大きさ・高さを変えた3層の配置試験を作った。3配置・15本・825の指定交差、外形は幅60.0×高さ55.36×奥行6.91 mm、最小紐間隔0.02172 mm。層数・本数、相対寸法、色、厚みは実験設定。各層の裏留め、金具、中央の飾り、実作品の高さと正確な輪郭は未採点。`NEEDS_HUMAN_VALIDATION`。[公式商品説明](https://tokyomizuhiki.com/products/brooch-hanagasane-%E3%83%96%E3%83%AD%E3%83%BC%E3%83%81-tokyo-mizuhiki-by-emi) · [3層の配置試験](http://127.0.0.1:4173/scene/?work=layered-ume) · [生成されたシーン](../experiments/tokyo/layered-ume-study.json)

`node experiments/tokyo/reproduce.mjs --write` で両端を含む梅結びの1〜9本、11交差の照合結果、3層のシーンと計測を再生成する。単体47件とChrome検証で、設定、正負例、作品調査から配置試験へのリンク、表・側面を確認した。


## T8 抱き淡路の立体反復

Rasen / Silverの商品説明で抱き淡路と高さ30 cm・幅10 cmを確認した。公開された水引ライナーの講座は2色以上で連続する抱き淡路を示す。公開作業動画には6本＋6本で結ぶ例もある。これらの本数、反復数や継ぎ方がRasenのものかは未照合。今回、工程図の抱き淡路1部品を使い、反復中も元の上下と各紐のIDが続くかを実験した。[Rasen / Silver](https://tokyomizuhiki.com/products/rasen-01-silver-wall-art) · [水引ライナー No.14](https://mizuhikiliner.com/online-seminar1-awaji/) · [6本＋6本の作業動画](https://www.youtube.com/watch?v=Gre2LX_KkUs)

基準経路の一方は上から下、他方は下から上へ進む。各部品内部は資料の採点方向のまま、接続先への訪問順だけを逆向きにした。高さ方向に4部品を156設計単位ずつ配置し、同じ軸の周りに1段あたり約25.71°回転。部品ごとの交差軸も一緒に回転する。

同じ配置で紐ごとに独立した3次Bézier曲線を作る方式は、接続中に束が縮み、最小紐間隔−0.18611 mmを測定した。共通の中心線に沿って束の幅方向を平行移動し、次部品の端の向きに徐々に回す方式では、3＋2本を4つの部品に通し、15接続と196指定交差を確認した。各紐の接続点は出力経路の端に一致する。高さを300 mmに揃え、幅90.20 mm・奥行90.30 mm・最小紐間隔0.12236 mm。奥行と幅は試作の計算値。接続の標本数32・64・128で隙間が正（0.11558〜0.12406 mm）であることを確認した。

資料の別例に対応する6＋6本は2部品で試し、576交差と正の隙間を確認した。高さ300 mmへ換算すると幅191.0 mmのため、幅10 cmを目安とするRasenの試験には3＋2本・4部品を使った。どの試験も離散幾何の結果。`NEEDS_HUMAN_VALIDATION`。Rasenの実物の反復数、端の経路、外形・奥行、壁面への支持、付属花の取り付けは引き続き未確認。

[本数の展開実験](http://127.0.0.1:4173/tokyo/?template=hugging-awaji)の「連続配置を保存」から、変更した本数・寸法・配色で検証し、紐IDを保つ `mizuhiki-scene` を保存できる。[立体反復の3D試験](http://127.0.0.1:4173/scene/?work=rasen-study)は標準の3＋2本。生成と負例の再実行は `node experiments/tokyo/reproduce.mjs --write`。計測ログの `rasen`、`rasenVariants`、`rasenIndividualError` を参照。[正面寄りの描画](../evidence/tokyo-rasen-repeat.png) · [側面](../evidence/tokyo-rasen-repeat-side.png) · [計測と負例](../evidence/tokyo-bundle-measurements.json)

### 商品資料の追加

- 花盛りは結びを重ねた髪飾りで、金約5×10 cm、銀約6×11 cm。どちらも金具を除く。結びの同定と金具側の固定を未確認。[商品資料](https://tokyomizuhiki.com/products/flowering-hair-accessory-%E8%8A%B1%E7%9B%9B%E3%82%8A%E9%AB%AA%E9%A3%BE%E3%82%8A-tokyo-mizuhiki-original)
- Mizuhiki Laceは立体的なレース状の簪で13×10 cmの表記。採寸範囲、軸への接続、裏面の交差順を未確認。[商品資料](https://tokyomizuhiki.com/collections/tokyo-mizuhiki-by-emi/products/3-6-hair-accessory-%E3%80%87%E3%80%87-%E3%80%87%E3%80%87-%E9%AB%AA%E9%A3%BE%E3%82%8A-tokyo-mizuhiki-by-emi)
- Biorhythmは白金色の水引の不規則な編み込み。ページ内でバングルとピアスの表記が混在するため、形状の分類と内径は写真・寸法で再照合が必要。Cocoonも不規則な編み込み。左右の経路と耳金具への固定が未確認。[Biorhythm](https://tokyomizuhiki.com/products/%E3%83%86%E3%82%AD%E3%82%B9%E3%83%88%E3%83%86%E3%82%AD%E3%82%B9%E3%83%88%E3%83%86%E3%82%AD%E3%82%B9%E3%83%88-platinum-color-mizuhiki-tokyo-mizuhiki-by-emi-6) · [Cocoon](https://tokyomizuhiki.com/products/cocoon-pierce-pair-platinum-color-mizuhiki-tokyo-mizuhiki-by-emi)


## T9 全商品94件の公開代表写真とタッセルの観察経路

サイトマップ製品94件について、各ページに出された代表画像1件を読み、大まかな外形、主要部品、写真で確認できない経路・寸法・接合を1件ずつ記録。例として「青海波」は波状の反復と鎖が見え、後ろ半分の送り方と鎖への固定が必要。「Tetra」はコームに金のループを重ねているが、各上下と歯への固定を読み取れない。「Hane / Maru」と「Hane / Tongari」は同じ用途で、端の丸みと尖りを別の作例として保持した。Sushi / Tamagoは黄の結び・黒い帯・白い土台が見え、商品説明の約40×25×20 mmを追加した。Biorhythmは写真にC字形の金属台を確認し、本文の表記との不一致を索引に残した。[東京水引サイトマップ](https://tokyomizuhiki.com/sitemap.xml) · [Sushi / Tamagoの商品資料](https://tokyomizuhiki.com/products/tamago-osushi-hashioki-%E3%81%8A%E5%AF%BF%E5%8F%B8%E7%AE%B8%E7%BD%AE%E3%81%8D-%E7%8E%89%E5%AD%90-tokyo-mizuhiki-original) · [写真観察台帳](../experiments/tokyo/product-photos.json)

この観察はページごとの代表画像から得た情報。画像数の違う商品ページ、裏面や途中工程が必要な作品は引き続き別資料で確認する。公開ページ識別子を維持したため、同じシリーズ名や見た目の作品も個別に追える。台帳には写真を複製せず、原URL、観察所見、不足資料を収録。3Dデモ内の「写真を確認した商品」で絞り込める。

「水引のかけらタッセル」は写真の右側で黒2、緑2、銀1の可視経路を採点した。黒1本は根元付近で隠れるため、見える点から始める。座標は横900 pxの方向補正済み原写真で (443,157) を原点に3倍した画像座標。円形断面の半径・奥行き・色は幾何チェックとプレビュー用に付与した。補間8、16、32で開いた5経路、投影交差0、非局所の隙間が正。補間16の最小紐間隔は約0.225設計単位。左側、かしめ内部、耳金具、素材加工・実寸はモデルの観察範囲外。制作試験は `NEEDS_HUMAN_VALIDATION`。[原写真](https://cdn.shopify.com/s/files/1/0534/3490/8826/products/IMG_7856.jpg?v=1653813741) · [右側の可視経路](http://127.0.0.1:4173/scene/?work=tassel-visible) · [採点データ](../experiments/tokyo/tassel-observation.json) · [出力シーン](../experiments/tokyo/tassel-visible.json)

```powershell
python experiments/tokyo/inventory.py --date 2026-11-24 --check-product-photos
node experiments/tokyo/reproduce.mjs --write
node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs tests/catalog.test.mjs tests/bundle.test.mjs
node tests/browser-smoke.mjs
```

写真の照合コマンドは台帳の作品パスと写真URLが取得時点のサイトマップと一致するかを検査し、変更・追加・削除を知らせる。写真所見の正誤は各行の出典から追試する。


## T10 ト音記号の上の輪と青海波の前側交差

商品一覧・商品画像・前の写真台帳から2箇所の部分経路を採点。個別の商品本文を直接取得する試行は2商品ともHTTP 429を返したため、代表写真と確認済みのコレクション表示を根拠とした。公開されているト音記号とハープの別作品も、今回の上の輪と同じ物として扱わない。19商品の個別所見にそれぞれの根拠を記録した。[ブローチのコレクション](https://tokyomizuhiki.com/collections/brooch) · [Violinschlüssel 102 + Harp](https://tokyomizuhiki.com/collections/brooch/products/brooch-pro-series-violinschlussel_102-harp) · [作品ライン](https://tokyomizuhiki.com/collections/tokyo-mizuhiki-by-emi)

### Violinschlüsselの上の輪

代表写真の金色のブローチから、上端で折り返す輪を片側の切り出し点から他方の点まで追跡した。折返しから下がる帯が、輪へ上がる帯の手前を通る1交差。輪の帯を代表中心線に置き換え、3Dモデルでは観察した上下を保って高さを計算する。補間密度8・16・32で1交差、観測位置との差は局所6px未満。1〜9本で検証し、5本では25交差を維持した。中央の編み環、下の玉、中央から玉への経路と金具は未採点。元の帯の総本数、実寸と奥行も未確認。[代表写真](https://cdn.shopify.com/s/files/1/0534/3490/8826/files/FullSizeRender_2fe8a332-5dc8-4054-b28d-fe06e39d52db.heic?v=1791524683) · [上の輪の3D実験](http://127.0.0.1:4173/tokyo/?template=clef-upper-01) · [採点データ](../experiments/tokyo/clef-upper.json)

### 青海波の正面中央

代表写真の手前側で、曲がった帯が、左から右へ向かう帯の手前を通る交差を採点。奥側の帯は手前の帯の下まで補間した。2つの帯の代表中心線を別の開放区間として表現し、隠れた区間で両者が同じ紐か、どの波へ連続するかは判定しない。補間密度8・16・32で観測位置との差は局所2px未満。前3＋奥2では6組すべての上下を確認。5＋5では25交差、9＋9では中心線を1.5倍して81交差を確認。材料の直径・奥行、元の紐本数、奥の反復、鎖は未採点。試作の奥行きと太さは計算条件。`NEEDS_HUMAN_VALIDATION`。[代表写真](https://cdn.shopify.com/s/files/1/0534/3490/8826/files/IMG_4716.jpg?v=1743908229) · [正面1交差の3D実験](http://127.0.0.1:4173/tokyo/?template=wave-visible-cross) · [採点データ](../experiments/tokyo/wave-cross.json)

入力・生成経路・交差の採点はT9と同じ再現コマンドで検証する。計測ログに `photoLandmarks`、`waveBundles` と、`cases` のト音記号の本数条件を追加。[計測JSON](../evidence/tokyo-bundle-measurements.json)


## T11 Sushiシリーズの比較と公表寸法の接地試験

Sushi 4品の代表写真を原画像で比較した。Tamagoは黄の格子状の上面と黒帯、Ebiは橙・白の上部編みと尾の余端、Toroは赤白の格子状の上面と白い台の端処理、Takoは赤褐色の巻きと白い小輪が見える。4品の白い台が同じ経路かは未判定。代表写真は別々の品なので、同一物の複数視点として位置合わせできない。着付け体験用の椿箸置きは公式記事の上面と使用例を別記録にした。Tamagoの商品HTMLを直接取得した試行はHTTP 429。ウェブで確認できた本文の公表寸法とサイトマップにある代表写真を採用。[Tamagoの商品説明](https://tokyomizuhiki.com/products/tamago-osushi-hashioki-%E3%81%8A%E5%AF%BF%E5%8F%B8%E7%AE%B8%E7%BD%AE%E3%81%8D-%E7%8E%89%E5%AD%90-tokyo-mizuhiki-original) · [椿箸置きの公式記事](https://tokyomizuhiki.com/blogs/news/collaboration-tekutekukimonomichi-tokyomizuhiki) · [商品別記録](../experiments/tokyo/cases.json)

Tamagoの黒帯と黄の帯が交差する上面の1か所を採点した。補間密度8・16・32で観測位置との差4局所px未満。黒3＋黄2の6交差を保った。指定の直径0.8・間隔0.25では中心線を2.25倍にする必要があり、固定寸法では失敗した。写真では黒帯の裏側と白い台への接続を追えない。帯を代表中心線に置き換え、交差の深さ、本数、断面寸法は試験設定。[代表写真](https://cdn.shopify.com/s/files/1/0534/3490/8826/files/FullSizeRender_c6056a11-9422-4972-861f-aed233144254.jpg?v=1776580765) · [採点データ](../experiments/tokyo/tamago-band.json) · [帯の3D実験](http://127.0.0.1:4173/tokyo/?template=tamago-band-cross)

公表約40×25×20 mmを座標系の外形として、黒帯と黄の帯の可視部品2経路を上面位置に置き、白い4輪の試験台を生成した。下の4輪は、水平面 Z=0 に対する接地の検証用。作品固有の形・結び・台の連続経路とは未照合。0.05 mm以内の中心線標本と各紐半径から水平面への近接を判定し、断面の投影点の凸包を求めた。試験の4輪は面に接し、凸包面積624 mm²に原点の検査点が入った。検査点は重心測定値ではない。面を0.1 mm上げると貫通、0.1 mm下げると浮きを検出した。白い輪の支持強度、上面の固定、滑り止め、実作品の奥行きと底面は未検証。`NEEDS_HUMAN_VALIDATION`。[断面配置の3D試験](http://127.0.0.1:4173/scene/?work=tamago-support) · [出力シーン](../experiments/tokyo/tamago-support.json)

T9 のコマンドで `tamago-support.json` と計測JSONの `tamagoLandmarks`、`tamagoBundles`、`tamagoSupport`、`tableTrials` を再生成できる。写真の一交差と接地試験の表示は、商品調査から別々に開ける。

## T12 葉っぱ結びの可視交差と3区間の編集

東京水引のワークショップ案内で、淡路から葉っぱ結びへ展開する記述を確認した。予約ページの集合写真では、左・上中央の銀金系2点、中央・左下の金系2点、右上・右下の青金系2点を識別した。右上の青金系の作例を採点し、別の5点は色と外見のみを確認した。水引工房花果の公開工程には、淡路から余端を交差させて輪をくぐらせ、長さを変えながら4段へ増やした例がある。東京水引の作例に同じ通し方・段数が使われたかは未照合。参照日は2026-11-24。[東京水引の案内](https://tokyomizuhiki.com/pages/workshop) · [東京水引の作例写真](https://tokyomizuhiki.com/pages/workshop?lang=en&view=tm-booking) · [水引工房花果の工程](https://mizuhiki-kaka.com/happa-knot/)

右上の耳飾りでは、外側の弧が上から降りる区間の上を通り、右下へ戻る区間の下を通る。青系の帯を代表中心線に置き、元写真の4倍の局所座標で2点を別に記録した。補間密度8・16・32で両点との差が6局所px未満だった。画面の3束の色と断面は検証値。作品全体を復元するには、折返しと次段の連続性を追える背面と側面、金具の根元と内部、スケール入り写真が必要。実物制作は `NEEDS_HUMAN_VALIDATION`。[採点データ](../experiments/tokyo/leaf-outer-arc.json)

設定v2のグループ数から寸法欄を作る方式に変更した。3束は個別に本数・太さ・間隔・色を変更できる。外側3本、上2本、戻り4本を同じ基準外形で生成し、外側が上を通る6交差と下を通る12交差を確認した。同じ太さ・間隔で9本ずつにすると、固定外形では基準にない交点が発生し、中心線を2.25倍に拡張すると162交差が成立した。`node experiments/tokyo/reproduce.mjs --write` で `leafLandmarks`、`leafBundles`、`leafFixedError` を更新する。Chromeでは3束から単束に切り替え、保存設定を再読込して3束の値と18交差を復帰させた。[3D実験](http://127.0.0.1:4173/tokyo/?template=leaf-outer-arc) · [描画](../evidence/tokyo-leaf-three-groups.png) · [計測](../evidence/tokyo-bundle-measurements.json)

## T13 葉っぱ結びの段を増やす連続経路の試験

水引工房花果の手順1〜4では、淡路の余端を左が上になるよう交差させ、上側の端を右の輪の裏から表へ通し、新しい輪の下へ入れて幅を整える。手順5〜8には段の追加と輪の大小が載る。工程写真に手で隠れる区間があり、全体の符号付き通過順は確認できていない。参照日は2026-11-24。[水引工房花果の手順](https://mizuhiki-kaka.com/happa-knot/)

仮説は、淡路の中心経路を固定し、同じ紐の両端を続けて延ばせば、段数を変えても連続性と淡路の上下を保てること。和紙ラボTOKYOの淡路を180°回し、両端に段を足した。試作の各段では2区間を3回交差させ、段を渡るたび左右の割当を交換する。第3段が最も広くなる幅の比と各交差の奥行きは試験値。東京水引の作例で採点した外側の弧は2か所で上・下を切り替えるが、相手の区間が同じ紐か、試作のどの段に対応するかは未確認。現物の接続・締まり・金具取付は `NEEDS_HUMAN_VALIDATION`。[淡路の工程写真](https://mizuhiki-washilabo.com/wp-content/uploads/2022/12/15-1024x576.png) · [東京水引の作例](https://tokyomizuhiki.com/pages/workshop?lang=en&view=tm-booking) · [生成コード](../experiments/tokyo/leaf-repeat.mjs)

前の輪へ通す操作を、この試作では幾何拘束に含めていない。試作では淡路と各段の輪郭が離れ、公式写真の詰まった編み目とは形が異なる。次に調べるのは段をまたぐ通過箇所と、通過位置を移動した場合の経路・接触への影響。

1〜4段の単線で11・14・17・20交差。標本密度8・16・32の計12条件で通過列が一致し、淡路の8交差は独立に記録してあった座標から最大8.1 px未満。4段2本では固定外形で基準にない交点が生じ、中心線を2.25倍にすると80交差が成立した。4段3本は5.0625倍で180交差。各紐は端から端まで1本の経路として保存される。`node experiments/tokyo/reproduce.mjs --write` の `leafRepeat` に各段の符号付き列、基準点との差、本数ごとの結果を記録した。[4段の3D試験](http://127.0.0.1:4173/tokyo/?template=leaf-row-study-4) · [計測](../evidence/tokyo-bundle-measurements.json)

## T14 前段の輪をくぐる3D判定

水引工房花果の手順2・3を読み、端が前の輪を裏から表へ通り、新しい輪の下へ進む動作を確認した。T14では前の輪の穴を通る条件を取り出し、平面の円弧を交互に90°回した試験形状で調べた。開いた円弧の端を計算上の線分で結んで測定境界とする。次の経路が輪の平面を横切った点で、境界の内外、通過方向、紐の半径を引いた隙間を求める。全経路では非局所接触と標本間の曲げも検査する。参照日は2026-11-24。[公開工程](https://mizuhiki-kaka.com/happa-knot/) · [計測コード](../experiments/tokyo/leaf-passage.mjs)

同じ記事の埋め込み動画は取得時にキャッシュミスとなり、この試験の根拠は記事の工程写真と注記に限る。

輪の半径10、紐の半径0.4を設計単位とした。4段は4円弧と3接続区間で1本の連続経路。間隔14では隣接する3か所で輪の内側を1回ずつ通り、折り返す側は輪の外側を通った。穴の境界に対する3か所の隙間は各5.18377。接続の標本密度16・32・64で全体の最小自己隙間は0.80185・0.69665・0.59645。段数を2・3にしても同じ通過条件を満たした。ひとつ前の輪を通ることに加え、経路全体の非接触を必要とした。

| 間隔 | 輪の判定 | 全体の最小自己隙間（密度32） |
| ---: | --- | ---: |
| 8 | 通るが、離れた区間で接触 | −0.80000 |
| 14 | 3か所すべて通る | +0.69665 |
| 18 | 3か所すべて通る | +0.60781 |
| 19.5 | 輪の縁に接触 | −0.31622 |
| 21 | 輪を外れる | +0.21621 |

紐の半径を0.8にした負例は穴を通り非接触だったが、接続区間の曲げ比が1を超えた。輪の境界は平面を前提とし、計算上閉じた辺は実際の紐とは区別する。東京水引の作例との照合、手で通す途中の動き、締まり方、金具は未検証。現物は `NEEDS_HUMAN_VALIDATION`。計測は `node experiments/tokyo/reproduce.mjs --write` の `leafPassage` で再生成できる。[通る配置](http://127.0.0.1:4173/scene/?work=leaf-passage) · [外れる配置](http://127.0.0.1:4173/scene/?work=leaf-passage-miss) · [計測](../evidence/tokyo-bundle-measurements.json)
