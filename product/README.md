# 水引工房 · 製品候補

ルート（このフォルダの一つ上）から Node.js 22 以上で起動します。

```powershell
node product/build.mjs
node product/serve.mjs
```

Chromeで http://127.0.0.1:4180/product/ を開きます。WebGLが必要です。配布に同梱する構築済みの product/dist/ を使う場合は1行目を省略できます。ポートを変える場合は `node product/serve.mjs 4181`。終了はサーバーを起動した端末で Ctrl+C。サーバーはループバックに接続し、外部公開はしません。

## 同じ課題で評価する

1. 「あわじ結び」で水引2を選び、藍へ変更して「案を残す」。
2. 「構成」で独立した葉を置き、方向ボタンで移す。観察で正面・裏面、ドラッグ、拡大を試す。
3. 「比較」で同じ尺度の現在案と保存案を見る。狭い画面では片方ずつの切替も使える。「編集」で戻り、直前の操作を戻す・やり直す。
4. 「構成」の「分離・再合流を開く」。水引2・4を選び、表示された区間で「奥へ曲げる」。検査欄で連続性・固定・束と未確認項目を確認する。
5. 制作欄から経路長を確認。任意で尺度、余長を入力し、書き出し→開くで復元する。尺度と材料条件の入力は検査の仮定です。

観察はビューをドラッグするか、PCでは観察モードのビューにフォーカスして矢印キーを使います。配色対象はビューのクリック／タップと名前一覧から選べます。形の局所変更や部品配置は操作欄から数値を指定できます。

自動保存はブラウザのプロファイルとポート（オリジン）ごとに保持します。ポートが変わる場合や別端末に渡す場合は作品を書き出します。案の比較は最大4件、Undoは現在のセッションの20変更まで。保存失敗時は書き出して保管できます。

## 評価と再現

- `node --test product/tests/domain.test.mjs`
- `node product/tests/browser.mjs`（Chromeの実行ファイルを自動検出。必要なら `CHROME_PATH`）
- `npm exec --ignore-scripts --yes --registry https://registry.npmjs.org --package @google/design.md@0.5.0 -- designmd lint DESIGN.md` を product/ 内で実行
- 型のチェックは product/ 内で `npm exec --ignore-scripts --yes --package typescript@5.9.3 -- tsc --allowJs --checkJs --strict --noEmit --target es2022 src/history.mjs src/inspection.mjs`
- 設計の正本対応と制約は REQUIREMENTS.md。製品の実行時に追加パッケージは不要。

技術検査は、入力資料と設定された条件の範囲です。実物の色、手で通す順序、保持力、必要な購入量は現時点では未確認。品番別の材料仕様や販売数との連携、任意の交差を登録する専用UI、複数部品に連続する水引の切り出しUIは未実装です。正式なMVPと実機評価は未承認です。
