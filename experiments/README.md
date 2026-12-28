# 実験

[awaji/](awaji/) に公開図に基づく1本の経路と計算した2本の経路の技術デモがある。手採点の入力は `trace.json`。 `model.mjs` は構造の生成・検査、`geometry.mjs` は投影交差・隙間・チューブ、`renderer.mjs` は視点・遮蔽を担当する。[再現手順](../docs/13_research_readme.md) · [実験結果](../docs/03_findings.md)

継続研究の比較対象は `trace-awaji-photo.json` と `trace-eight.json`。 `research-measure.mjs` は資料別の交差照合・密度・深さ・半径を計測する。 `rejected-ume-observation.json` は描画モデルに採用していない梅結びの経路候補。
