# 水引の構成データ形式 v1

`mizuhiki-scene` は、水引1本の経路を基準にした研究用のJSON形式。曲線の定義、部品の配置、紐の連続性、交差の指定を別々に編集できる。形式は [JSON Schema](../experiments/scene/scene.schema.json)、参照と幾何の検査は [format.mjs](../experiments/scene/format.mjs) に定義する。

## 構成

| 項目 | 意味 | 一意なIDの範囲 |
| --- | --- | --- |
| `format`、`version`、`units` | `mizuhiki-scene`、`1`。寸法が校正されていない値は `design`、mmで定義する座標は `mm`。 | 文書 |
| `parts[].paths[]` | 部品のローカル座標で始点と順序付き区間を指定。各区間は直線 `line` または3次ベジェ `cubic`。ベジェには制御点2個が必要。各区間の始点は前区間の終点。 | 部品・経路・区間それぞれの所属先 |
| `parts[].provenance` | 任意。資料採点の `source-trace`、手で定義した `authored`、計算生成の `generated`。資料採点には出典が必要。 | 部品 |
| `instances[]` | 部品の再利用と配置。3Dの平行移動、単位クォータニオン `[x,y,z,w]` の回転、正の一様倍率。右手系で、倍率→回転→移動の順。 | 文書 |
| `cords[]` | 紐1本のID、半径、色、開閉、順序付き `route`。経路を配置IDと経路IDで参照し、`reverse:true` なら逆向きにつなぐ。紐の半径は文書の単位で指定。部品の倍率は中心線に適用する。 | 文書 |
| `parts[].crossings[]` / `crossings[]` | 前後を指定する交差。部品内は経路ID、区間ID、区間内パラメーター `t`、ローカル単位軸 `axis`。部品間は各参照に配置IDを付け、軸を文書座標で指定。 | 部品内または文書内 |

配置内の各経路には紐を1本だけ割り当てる。紐の連結部では、世界座標に変換した始点と終点を `1e-5` 文書単位以内で一致させる。経路を逆向きに使っても、交差の位置は部品の区間と `t` を参照し続ける。分岐は別の紐として書き、つないで1本と宣言した経路の間には切れ目や分岐を置けない。

交差は軸に直交する平面で2点が整列し、接線が横切り、`over` が軸方向に手前にあることを検査する。部品を回すとその交差軸も回る。画面の遮蔽はカメラと深度バッファで計算する。指定交差リストは設計者が記録した交差で、すべての視点で見える重なりの列挙は行わない。

## 最小例

次を検証デモの「JSONで経路や配置を編集」に貼り付け、「構成を適用」を押すと、3DのZ軸に沿う紐1本を表示できる。

```json
{
  "format": "mizuhiki-scene",
  "version": 1,
  "units": "design",
  "parts": [
    {
      "id": "sample",
      "paths": [
        {
          "id": "line",
          "start": [0, 0, 0],
          "segments": [{"id": "s1", "kind": "line", "to": [0, 0, 30]}]
        }
      ],
      "crossings": []
    }
  ],
  "instances": [
    {"id": "a", "part": "sample", "translation": [0, 0, 0], "rotation": [0, 0, 0, 1], "scale": 1}
  ],
  "cords": [
    {"id": "m1", "color": "#6655b9", "radius": 1, "closed": false, "route": [{"instance": "a", "path": "line"}]}
  ],
  "crossings": []
}
```

## 組み替えと新しい形の作り方

1. 部品の `paths` で実空間の曲線を編集する。同じ部品を複製するには別IDの `instance` を追加する。
2. 結びの位置や向きを `instances` で変える。独立した紐なら元の `route` で再表示できる。1本につないだ部品を動かす場合は、接続区間の端も移動先に合わせる。構成例は端の接線から3次ベジェの連結区間を作り直す。
3. 交差を追加する場合は区間IDと `t`、基準軸を記録する。形状を変えて交差点がずれた場合は交差の参照も更新する。
4. 配色は `cords[].color` を変更する。連結を含む全経路が同じ色で描画される。適用後の構成はJSONとして保存できる。

```powershell
node experiments/awaji/serve.mjs
node experiments/scene/reproduce.mjs --check evidence/scenes/morning-glory.json
```

[構成実験](http://127.0.0.1:4173/scene/) を開く。[朝顔](../evidence/scenes/morning-glory.json)、[オリジナル結び](../evidence/scenes/original-knot.json)、[連結](../evidence/scenes/awaji-and-original.json)、[入れ替え後](../evidence/scenes/awaji-and-original-swapped.json) のデータ例を読み込める。コマンドの測定値には指定交差の深さ差から半径和を引いた隙間、標本化した線分同士の最小距離、簡易曲げ比がある。

円断面のチューブを使い、閉じた経路は端のキャップを付けずに描画する。閉じた曲線の実物での留め方、複数の紐の結束・接着、施工手順、材料特性、自由曲線全体の衝突と製作成立性は今後の検証対象として残る。

## 固定候補の静的な距離検査

任意で文書直下の `attachments` を追加できる。各要素は `id`、`kind`（`tie`、`adhesive`、`contact`）、`a`・`b`（配置ID・経路ID・区間ID・区間内 `t`）、`gap:[最小,最大]`（文書単位）を持つ。2点の中心線間距離から両方の半径を引き、範囲内、近すぎ、遠すぎを記録する。同じ部品を移動しても点の参照は維持される。判定は指定点の距離の条件で、接着面・耐久・周囲への干渉は実測の対象として残る。[固定候補の試験JSON](../evidence/scenes/attachment-trial.json)
