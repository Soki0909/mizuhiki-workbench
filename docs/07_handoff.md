# 引継ぎ

L5の4モデルは `node experiments/catalog/reproduce.mjs --write` で再生成する。本結びと半結びは採点入力、三つ編み・平四つ編みは `experiments/catalog/plaits.mjs` の編み順が原本。L6の優先候補は平結びの芯、蝶結びの輪の根元、玉結びの締め込み。各候補で紐の連続性と投影の上下を読める資料を採点する。[資料集と再現](10_knot_catalog.md)

2026-12-03時点の企画は作業スナップショットに反映済み。D15〜D16は `node experiments/scene/evaluate-local-bundles.mjs --write` と `--timings` で再現する。D13の再編集の課題には基準形状からの試行で対処し、編集意図の永続化は引き続き研究する。次は全長束のレーンを明示した物理紐へ変換し、交差、固定、配色を引き継げる条件を調べる。[企画スナップショット](00_product_context.md) · [方式と計測](12_design_engine.md)

- M0〜M3・M5は完了。M4は実物制作待ち。参照図の単線経路、並走計算した2本、描画・配色の証拠は [実験結果](03_findings.md) にある。
- 実装は [実験ディレクトリ](../experiments/awaji/)。正常系は `node experiments/awaji/serve.mjs` から起動し、`node --test tests/awaji.test.mjs`（9件）と `node tests/browser-smoke.mjs`（新規Chromeプロファイル）で追試できる。 `node experiments/awaji/measure.mjs --write` で数値を更新する。
- 1本の元データは津田水引折型の図から採点した。2本は1本から計算したモデル。材質、寸法、工程、締め込み、形状の保持時間の実測は未取得。企画のDrive正本は認証が必要なため未照合。
- 次の操作は [実物検証票](06_human_validation.md) に沿って1本を制作し、全交差の上下と撮影3方向を記録すること。差が構造由来なら中心線と交差表を修正し、寸法の差なら尺度や太さを再推定する。物理由来なら材料・固定・接触条件を測ってから弾性ロッド方式を比較する。
- Gitで差分を確認できる。再開時は `PLANS.md`、実装、テスト、証拠を照合する。

## 継続研究後の状態

- R1〜R4完了。8の字の単線、独立写真由来のあわじ、調整したあわじ2本をデモで比較できる。旧あわじの表示・保存からの読み込みも維持した。
- `node --test tests/awaji.test.mjs tests/research.test.mjs`（16件）、`node tests/browser-smoke.mjs`、`node experiments/awaji/research-measure.mjs --write` で再現する。
- 束オフセットが崩れた8の字は、次に交差周辺の個別経路を調整する比較ケースに使える。梅結びは追加の裏面資料が必要。完成形・材質・製作可否の評価には [実物検証票](06_human_validation.md) を使う。

## 3D構成データ

- S1〜S3完了。[形式 v1](09_scene_format.md) と [4つのJSON例](../evidence/README.md) を追加。`node experiments/awaji/serve.mjs` で起動し `/scene/` を開く。
- 組み替えの確認には「あわじ ＋ オリジナル結び」を選び、左右を入れ替えてJSONを保存・再読込する。任意の形の確認には「JSONで経路や配置を編集」を開く。
- `node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs` は24件。`node tests/browser-smoke.mjs` と `node experiments/scene/reproduce.mjs --write` で証拠を更新できる。
- 実物での次の確認は、朝顔の花部品と茎をどう固定するか、輪をつなぐ加工が納まるか、素材の曲げ半径で形が保てるか。寸法が採れた時点で `mm` 単位の比較データを作れる。

## 結び資料集

- L1〜L4完了。[資料集](10_knot_catalog.md) の48項目、9モデル。 `node experiments/catalog/reproduce.mjs --write`、`node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs tests/catalog.test.mjs`（32件）、`node tests/browser-smoke.mjs` で再現する。
- 逆淡路・2本あわじ・こま表側は、今後の追試でも採点対象の工程と範囲を維持する。梅結びとかごめは、隠れた側・末端が両方見える資料を優先する。
- 8の字2本の成立条件は設計単位。材料の実径と曲げ半径が得られた段階で実寸比較し、固定位置・方法は試作で確認する。

## 東京水引の継続調査

[東京水引の実験記録](11_tokyo_mizuhiki.md)に入力、証拠、再現方法を追加した。/tokyo/ で本数を変え、3Dシーンを /scene/ で閲覧できる。次は商品・制作実績の個別確認を進め、一次資料にある交差・寸法・固定部を照合する。

T4〜T5 の追試入力は `experiments/tokyo/hiraume-front.json` と `experiments/catalog/traces/hugging-awaji.json`。図版は同梱せず、資料のURLと該当コマを入力に収録した。次は平梅の両端を示す別工程図の採点、抱き淡路の独立束とRasenの継ぎ目の検証。

抱き淡路2束のv2設定は [計測ログ](../evidence/tokyo-bundle-measurements.json) の `paired` から再読込できる。梅結びの表側モデルは津田を根拠とし、東京水引の平梅結びとは未照合。作品固有の組立にはHanagasaneの層間固定、Rasenの端と吊り方、Umeのタイピン台との結合が未確定。

梅結びの両端を含む基準図は `experiments/tokyo/ume-walker.json`、3層の試験出力は `experiments/tokyo/layered-ume-study.json`。計測ログの `sharedPlum` で津田図との照合箇所、`layeredUme` で外形と隙間を再確認できる。Rasenの連結と裏留めは引き続き未照合。

T8 の抱き淡路連続出力は `experiments/tokyo/rasen-study.json`。試作の端部は断線・貫通がなく、Rasen現物の紐端・壁支持・花の挿し方は確認が必要。接続の負例と異なる標本数の結果は計測ログに残した。

T9 の写真台帳は `experiments/tokyo/product-photos.json`。タッセルの観察入力、生成シーンは同じフォルダーの `tassel-observation.json`、`tassel-visible.json`。代表写真の確認だけで背面や接合を判定せず、作品の追加結果は各商品行へ追記する。

T10 の入力は `experiments/tokyo/clef-upper.json`、`experiments/tokyo/wave-cross.json`。商品索引とデモから開ける。青海波を大きく拡張する場合は固定寸法で成立したかを設定・画面から確認する。奥の渡り方は別資料待ち。

T11 の写真採点は `experiments/tokyo/tamago-band.json`、寸法を使った試作は `tamago-support.json`。Sushi 4品の白い土台が同じ構造かと、帯の裏は未照合。

T12 の写真採点は `experiments/tokyo/leaf-outer-arc.json`。外側の弧が別々の区間と交差する。次の段への渡りと金具につながる紐端の同一性を、工程・別角度で確認する。

## 汎用設計規格

研究の優先対象を共通規格と処理へ移した。[規格・再現方法](12_design_engine.md)を起点に、`node experiments/scene/evaluate-design.mjs --write` で互換性と新しいデータの計測を追試する。D3で交差・固定参照と閉路の束を検証した。次は交点候補が複数になる形状と、適応分割による距離・曲率の検査を比較する。

D5の試験入力は `experiments/scene/derived-design.json`。局所窓が複数候補を持つ負例は `tests/design.test.mjs`。次は、元の交差が消えた場合に近傍の別の唯一の候補を採用するかを検査し、途中の変形の追跡と比較する。

D6の交差の反例は `experiments/scene/guarded-design.json`、輪と固定の追試は `tests/fixtures/guarded-aperture.json`。D7〜D10の時間・空間近似の反例は `experiments/scene/swept-design.json` と `tests/fixtures/swept-*.json`。`node experiments/scene/evaluate-edit.mjs --write` で再現する。[計測と再現手順](12_design_engine.md#d7d10-移動中の紐間干渉と迂回)

D12の `sculptDesignPoint` は、移動させる曲線上の点から既存規格の設計を返す。`node experiments/scene/evaluate-sculpt.mjs --write` の `repeatedPoint` で、区間分割に伴って操作点が移る現象を確認できる。D13では同じ基準形状を使った複数点の指定と再編集から始める。[計測と再現手順](12_design_engine.md#d12-曲線上の一点から形を編集)
