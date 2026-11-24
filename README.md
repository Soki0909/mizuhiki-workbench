# 水引デザイン支援：技術研究・プロトタイプ用リポジトリ

> 2026-11-24 初期ハーネス。**アプリの製品仕様・技術方式・MVPを決定するものではありません。**

このリポジトリは、Codexに長時間の自律的な「調査→仮説→実験→評価→記録」を委ねるための独立した検証環境です。
研究用の水引3Dデモをこのフォルダで起動できます。

## 技術デモを起動する

Node.js 22以上とWebGL対応ブラウザーを用意する。追加パッケージのインストールは不要。

```powershell
node experiments/awaji/serve.mjs
```

サーバーを起動したまま [http://127.0.0.1:4173](http://127.0.0.1:4173) を開く。ポートが使用中なら `node experiments/awaji/serve.mjs 4174` で変更できる。

- 「参照資料」で、あわじ結びの工程図・別資料の写真・8の字結びの工程写真を切り替える。工程図のモデルは1本8交差と2本32交差、写真のモデルは各1本であわじ8交差、8の字4交差。
- 1本の正面では交差番号を表示できる。番号ごとの上下と元資料上の座標は [比較ログ](evidence/research-measurements.json) を参照。
- ドラッグかスライダーで回転・拡大する。「表」「裏」「側面」で固定視点へ戻せる。
- M1とM2の色を個別に変更し、「JSONを保存」で構造と配色を保存する。「JSONを読み込む」で保存したモデルを復元する。 [配色済みの保存例](evidence/awaji-two-recolored.json)

### 3D構成データを編集する

[自由設計の試験](http://127.0.0.1:4173/scene/?work=spatial-design)では、任意の3D部品の接続、連続した束の本数と配色、材料の曲げ条件をJSONで編集できる。[交差と固定点の試験](http://127.0.0.1:4173/scene/?work=spatial-crossing)では、束ごとの交差と固定先を検証できる。[規格説明と再現手順](docs/12_design_engine.md)

同じサーバーの [3D構成実験](http://127.0.0.1:4173/scene/) で、朝顔モチーフ、オリジナル結び、あわじとオリジナルの連結を試せる。左右の入れ替え、1本ごとの配色、JSONの編集・読込に対応する。任意の経路を作る方法と保存形式は [構成データ形式 v1](docs/09_scene_format.md) を参照。

### 結びの資料集を検索する

[結びの資料集](http://127.0.0.1:4173/catalog/) には48項目・10モデルを登録。名前、別名、出典、確認状況から検索できる。3Dで開き、同じ部品を別の構成に追加したり、JSONとして保存できる。採点範囲と今後必要な資料は [資料集の記録](docs/10_knot_catalog.md) を参照。

### 本数を変更して東京水引の資料と照らし合わせる

[本数の展開実験](http://127.0.0.1:4173/tokyo/)で、あわじ・8の字・梅結びの表側を1〜9本に展開し、太さ、間隔、配色を比較できる。抱き淡路は2束を独立に編集できる。再編集用設定、3Dシーン、淡路・抱き淡路の連続配置を保存できる。梅結びは両端を含む別工程図も試せ、[梅結びを重ねる3D配置](http://127.0.0.1:4173/scene/?work=layered-ume)も閲覧できる。東京水引の公開175ページの索引と全94商品の写真所見、出典、未検証箇所は[調査・検証記録](docs/11_tokyo_mizuhiki.md)を参照。

### 検証を再実行する

```powershell
node --test tests/awaji.test.mjs tests/research.test.mjs tests/scene.test.mjs tests/catalog.test.mjs tests/bundle.test.mjs
node experiments/awaji/measure.mjs --write
node experiments/awaji/research-measure.mjs --write
node experiments/scene/reproduce.mjs --write
node experiments/catalog/reproduce.mjs --write
node experiments/tokyo/reproduce.mjs --write
node tests/browser-smoke.mjs
Get-ChildItem experiments/awaji/*.mjs,experiments/scene/*.mjs,experiments/catalog/*.mjs,experiments/tokyo/*.mjs,tests/*.mjs | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE) { throw "構文チェック失敗" } }
```

単体テスト78件、計測ログ、描画画像51枚とブラウザーログが得られる。ブラウザー検証は別のローカルポートと新規プロファイルを使用する。Chrome / Chromium が自動検出されない場合は PowerShell で `$env:CHROME_PATH = 'ブラウザー実行ファイルの絶対パス'` を設定する。共通規格の比較計測は `node experiments/scene/evaluate-design.mjs --write`、変形の計測は `node experiments/scene/evaluate-edit.mjs --write`、曲線編集の計測は `node experiments/scene/evaluate-sculpt.mjs --write` で再生成する。実物制作、寸法、材質、保持は [実物検証票](docs/06_human_validation.md) に従って評価する。[実験結果](docs/03_findings.md) · [証拠一覧](evidence/README.md)

異なる紐の移動中の干渉と、同じ目標位置へ迂回する操作を3Dで試せる。[変形・迂回デモ](http://127.0.0.1:4173/scene/?work=swept-design) · [操作と検証手順](docs/12_design_engine.md#d7d10-移動中の紐間干渉と迂回)

曲線上の点を指定し、接続点や交差の基準を維持する局所編集を試せる。[曲線上の点の編集デモ](http://127.0.0.1:4173/scene/?work=spatial-design) · [方式と操作手順](docs/12_design_engine.md#d12-曲線上の一点から形を編集)

## 最初に読むもの

1. `AGENTS.md` — Codexの恒久的なルール（短く保つ）
2. `GOALS.md` — 検証の目的、非目的、成功状態
3. `PLANS.md` — 研究開発の段階、各段階の出口条件
4. `docs/00_product_context.md` — ヒアリングから確認した提供価値
5. `docs/01_technical_questions.md` — 技術的な論点
6. `docs/02_evaluation_protocol.md` — 実験と証拠の要件
7. `prompts/START_AUTONOMOUS.md` — 初回のCodexへの依頼文

## Codexの初回起動（例：Windows PowerShell）

ZIPを展開して、展開後の `mizuhiki-codex-research-kit` フォルダを作業ディレクトリにする。

```powershell
cd .\mizuhiki-codex-research-kit
# 任意：Gitで差分を追跡する（ローカルのみ）
git init
# インタラクティブなCodex CLIまたはCodexのIDE/アプリでフォルダを開く
codex
```

対話型なら `prompts/START_AUTONOMOUS.md` の文章をそのまま渡す。
非対話型のCLIを使う場合の一例：

```powershell
$promptText = Get-Content -Raw -Encoding UTF8 .\prompts\START_AUTONOMOUS.md
codex exec --full-auto $promptText
```

PowerShellスクリプトでも起動できます。ログは `logs/` に保存し、セッションが中断してもあとから確認できます。

```powershell
.\scripts\launch_codex.ps1 -Mode start
# 別セッションで再開する場合
.\scripts\launch_codex.ps1 -Mode continue
```

※ 実行ポリシーや環境によってはPowerShellスクリプトを直接起動できない場合があります。その場合は上の `codex exec` コマンドで起動してください。これは1回のセッションを起動する補助スクリプトであり、失敗時に無制限に再試行するものではありません。

`--full-auto` の詳細な挙動は利用環境の現行ヘルプで確認すること。CLIが未設定なら `codex --help` と `codex exec --help` を確認する。
デフォルトのサンドボックスでは外部ネットワークが制限されることがある。調査や依存パッケージ取得にアクセスが必要な場合、必要なドメイン・権限だけ人間が許可する。**無制限のアクセスを初期状態で与えない。**

> セッションが途切れた場合は `prompts/CONTINUE.md` を渡す。実装済み・未実施の判定は会話履歴ではなく、リポジトリと証拠ログに従う。

## 期待する成果

- 実際に結べることが確認された水引の例を起点とする、構造データの仮説と比較
- 紐1本単位の色と、3D上の経路を整合して扱える検証コード
- 360°から観察できる動作デモ（実現した場合）
- ユニット/プロパティテスト、再現手順、画像/録画等の証拠
- 何が確認でき、何が未確認かの技術レポート（憶測を成果と書かない）
- 制作者に実物で確認してもらうための検証手順

## 調査の状態を確認する場所

- `PLANS.md`：フェーズの状態と次の作業
- `docs/04_progress.md`：実施したこと、実行コマンド、テスト結果、ブロッカー
- `docs/03_findings.md`：仮説・証拠・結論
- `docs/05_decisions.md`：技術上の選択と理由
- `docs/06_human_validation.md`：実物評価の依頼事項、結果（当初は未実施）
- `docs/07_handoff.md`：引継ぎ・再開メモ

## 情報の出所

`docs/00_product_context.md` はユーザーのヒアリング結果を要約した、2026-11-24時点の**作業用スナップショット**です。現在の企画上の正本はGoogle Driveの以下の文書です（Codex側に自動同期されるとは限りません）。

- [02 プロダクト思想・ペルソナ・ペイン・提供価値](https://docs.google.com/document/d/10Y8SPOHxwiuzpshEDXjvS82YgjWKgRDUdIyMK1e0_84/edit)
- [03 開発プロセス・検証計画](https://docs.google.com/document/d/1e9UqeQNF6NVRDXKBC_e0lllibz8gzAh8VO-qJt0E6BQ/edit)
- [01 ヒアリング・意思決定ログ](https://docs.google.com/document/d/1YhV3OS6gZ1rLCbLg5BIegW2X9JkypnEtO3fp6-MU-vY/edit)

Gitなどでこの環境を管理し、新しい人間の判断は人間がDriveの正本にも反映させます。Codexは許可なくDriveを編集しません。













