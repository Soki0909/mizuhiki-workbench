# テスト

- `node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs tests/catalog.test.mjs` で構造、交差、寸法の負例、色とJSON、メッシュと回転を検証。
- `node tests/browser-smoke.mjs` でヘッドレスChromeの描画、交差画素、操作と保存・読込を検証し、`evidence/` に結果を出力。

必要な環境と起動手順は [README](../docs/13_research_readme.md) を参照。



`experiments/catalog/` のテストには資料・3Dモデル間の対応、交差の採点、部品の再利用と固定位置の正負例を含む。
