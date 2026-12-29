# ユイゾメの開発引き継ぎ

## 作業を始める

- 正式な開発先は公開リポジトリ [Soki0909/yuizome](https://github.com/Soki0909/yuizome) の `main`（2026-12-28に `mizuhiki-workbench` から改名。古いURLは転送される）。移行時の製品コードは `bbc24aa`。Driveの旧記録にある研究リポジトリと `product-ux-pwa` は移行前の参照先。研究側へのpushは行わない。
- 最初に `git status --short --branch`、`git remote -v`、`git log -1 --oneline` を確認し、進行中の作業と利用者の変更を保全する。改修は新リポジトリの作業ブランチかworktreeで行う。
- 下のDrive 21、07、19から現状と次の作業を復元し、01・04の明示合意と照合する。05の統合案は合意の出典までたどる。Driveに接続できない場合はアクセス状況を記録し、ローカルの資料で進められる範囲から着手する。
- 製品コードは `product/`。開発規則は [product/AGENTS.md](product/AGENTS.md)、仕様は [REQUIREMENTS.md](product/REQUIREMENTS.md) と [PRD.md](product/PRD.md)、見た目と操作は [DESIGN.md](product/DESIGN.md) と [UX設計記録](product/docs/workspace-ux.md)、技術判断は [アーキテクチャ](product/docs/architecture.md) を参照。ルートの `AGENTS.md` と `PLANS.md` は研究時代の資料で、開発範囲とpush先はこの引き継ぎとDrive 21に従う。ビルドが参照する `experiments/` の共通処理を変更する場合は研究側の回帰も確認する。

## 維持する合意

- 制作者が、既存の結びと自由造形を行き来しながら、実際に結ぶ前に完成形を精密な3Dで360°確認できるようにする。配色・構成・案の比較・制作参照を一つの流れにつなぎ、構造と形の最終判断は制作者に委ねる。
- 物理水引1本のIDと連続経路、全区間への材料割当、部品をまたぐ経路、独立した複数本、任意区間での束の分離と再合流を保つ。視覚上の部品、編集グループ、交差の上下、通過、物理固定はそれぞれの意味を持つ。明示された編集の作用範囲を守り、無関係な構造を自動で変えない。
- 試作中は形を自由に試せるようにする。物理IDや保存の整合を守り、制作に進むときは幾何・構造・材料・制作工程・完成後の保持の各観点で根拠、懸念、未確認を示す。経路長・制作余長・購入量を区別し、画面や数値で確認できた条件と実物での確認を分ける。
- PCは Blender × Figma の直接操作とツール配置、スマホは Shapr3D × Canva の選択連動と親指で届くパレットを参考にする。両方で白紙から制作できるようにし、キャンバス上で引いた結果をすぐ見せ、精密入力にも進めるようにする。輪の全体拡縮・縁や端の局所変形・移動・視点操作は、見た目と操作結果で区別できるようにする。
- 主な体験は規定の結びの配色（`product/index.html`、`product/src/studio/`）。形の編集は奥に置くベータ機能（`product/edit/`、`product/src/app.mjs`）。2026-12-26の利用者決定で、経緯は [ADR UX-3](product/docs/adr-ux3.md)。
- デザインは [DESIGN.md](product/DESIGN.md) に従う。色の画面は、選んだ水引の色で背景のグラデーションが染まり、道具は無彩色に保つ。形の編集も同じ方針に従い、書体・色・背景・紐の描画を共有する。作品と道具を優先し、分かる箇所はアイコンで示す。アクセシブルな名前、意味が曖昧な操作の短いラベル、検査で必要な説明は残す。Drive 21と共通開発基準を適用し、WCAG 2.2 AAを目標に、キーボード、フォーカス、ドラッグの代替、文字拡大、配色、reduced motion、実際に使える支援技術を確認する。
- SOLID・KISS・YAGNI・DRYを守る。既存は JavaScript ES modules・WebGL・Web Worker の構成で実行時の追加パッケージは不要。UIや技術を変える場合は比較試作とADRで根拠を残す。ドラッグのプレビューと確定、Undo/Redo、比較案、下書き、作品ファイルを区別し、旧版の読み込み、失敗時の保全、別タブの競合、オフライン復元を回帰させない。

## 公開

`main` の内容が正式版として https://yuizome.9me.dev に公開される（2026-12-27の利用者決定）。リポジトリは2026-12-28に公開し、アプリも検索に載せる。名前は2026-12-28に「水引工房」から「ユイゾメ」に変えた（結い＋染め。「水引工房」を名乗る店と作家が複数あり、アプリ分野に「Mizuhiki」の商標登録があるため）。リポジトリ名も同じ日に `yuizome` に変えた。アプリのURLも2026-12-28に `mizuhiki-koubou-3a4f4129.pages.dev` から `yuizome.pages.dev` に、2026-12-29に利用者のドメインの `yuizome.9me.dev` に変えた。最初のURLは今のURLへ転送する。作業ブランチの内容は公開しない。`main` へのマージは公開と同じなので、利用者の承認を得る。手順は [配布と復旧](product/RELEASE.md)。

## 起動と検証

リポジトリのルートで Node.js 22以上を使用。ChromeまたはChromiumとWebGLが必要。

```powershell
node product/build.mjs
node product/serve.mjs
```

Chromeで [http://127.0.0.1:4180/product/](http://127.0.0.1:4180/product/) を開く。サーバーはループバックで待機する。同じ無線LANのスマホで表示を確かめるときは `node product/serve.mjs --lan` で起動し、表示された `LAN:` のアドレス（Wi-Fiのもの）を開く。LANのHTTPではホーム画面への追加・オフラインは働かない。終わったら起動した端末で Ctrl+C。ポートや配信元が変わると下書きの保存領域も変わるため、作品を引き継ぐときは先に書き出す。

```powershell
node --test tests/*.test.mjs product/tests/*.test.mjs
$env:MIZUHIKI_EVIDENCE_DIR = Join-Path ([System.IO.Path]::GetTempPath()) ("mizuhiki-browser-" + [guid]::NewGuid())
node product/tests/browser.mjs
node product/tests/studio-browser.mjs
```

- ブラウザー検証でChromeが自動検出されない場合は `CHROME_PATH` を指定する。上の一時出力先を使うと、追跡済みの証拠画像を上書きせずに結果を確認できる。[評価と再現](product/README.md#評価と再現)
- 変更前にPCとスマホで、使い方を先に教えずに作品の目標から操作を探す。白紙→輪や曲線→局所変形→部品配置・配色→立体確認→比較→保存・再開→制作参照を通し、誤操作、回復、指への追従、対象の見え方を同じ条件で比較する。行き詰まりから改修を始め、テストはこの流れを守るために使う。実画面で試作を比較する。画一的なAIデザインを避けるため、直近半年のデザイン事例・Skills・実装技術を調べ、公開・更新日と採用箇所を残す。[デザイン調査記録](product/docs/design-research.md)
- PWAの実機回帰は、ホーム画面に追加→アイコンから独立起動→「構成」から白紙→「輪」→白い丸を引いて変形→アプリ履歴から閉じる→アイコンで開き直し変形を確認。Android実機ではUSB経由の端末localhostで一連の操作を確認し、USB配信を切った後も下書きが戻った。一般配布には端末が信頼するHTTPSを使用する。LANのHTTPはブラウザー表示の確認用。iOSの実機、支援技術、実物制作、制作者の使いやすさは実施した範囲を個別に報告する。[配布と復旧](product/RELEASE.md)
- 移行前の基準はNodeテスト118件とブラウザー回帰が通過。造形操作の使いづらさの指摘を受け、作業ブランチ `claude/ux-redesign` で画面を選択中心に作り直した（[ADR UX-2](product/docs/adr-ux2.md)、[アクセシビリティ台帳](product/docs/a11y-ledger.md)）。本数と結びの型を加え、束（既定3本）ごとの選択・引き・追加を既定にした。長押しメニュー（色・本数・角の丸み・くっつける）と「引く」の曲がりの選択、点と取っ手の編集、くっつけ方（接する・沿わせる）を加えた。2026-12-26に色の画面を主役にした（UX-3）。結びの型は64種（一覧は63種。立体20種を含む）に増やし、出典と確かめた範囲を[台帳](product/docs/knots.md)にまとめた。操作は共通のアイコンと透ける和紙の面（薄様）にそろえた。Android実機での指摘を受け、水引の材質・結ぶ動き・束ごとの着色・スマホの配置を直した。2026-12-27に相生結び（二束）、取り合わせの一覧、手持ちの水引の登録、締めた姿を加えた。2026-12-28に立体の型（玉結び、四つ畳み、叶、総角など14種）と華結び・花淡路結びを加えた。立体は紐1本ずつの通り道を持つ（[台帳](product/docs/knots.md)の「立体の型」）。2026-12-29に縦連続・ハート・石畳・叶 二つ輪・総角 人型・几帳・菊・つゆと、各結びの結び方のページ（外部サイト）へのリンクを加え、束の端の紐の通り方を確かめる検査（`product/knots/topology.mjs`）を足した。同じ日に、利用者の飾りの写真から相生結び 七つ輪と琵琶結び、配色3組（松の雪・若葉・若葉の露）を加えた。現在はNodeテスト185件、形の編集のブラウザー回帰45項目、色の画面のブラウザー回帰31項目が通過。Androidの受け入れ結果と、造形UXの利用者評価を別々に記録する（UX-2とUX-3の利用者評価は未実施）。

## Google Driveの参照先

- 現行の引き継ぎ、UI・UX・アクセシビリティの完了条件。[21 Claude Code引継ぎ・UX全面再設計・アクセシビリティ品質基準](https://docs.google.com/document/d/1DcJ5bZhxlT9MQVqtSJopfMVYeOJm_kHkiWB9whbNNNQ/edit) ／ [共通開発基準案（Tidyの知見を基に）](https://docs.google.com/document/d/1NKtLrHXl5R46jQ0X7bdiOrttx79NADrZh11ane9sJrM/edit)
- 進捗・次の操作・再開状態と、UX・PWAの実装・検証記録。[07 進捗復元台帳](https://docs.google.com/document/d/1FmQIJh8fSwEWg_Q_tLG3BcnGfoJqjP6rsfL8XJgCU7k/edit) ／ [19 UX再設計・PWA開発記録](https://docs.google.com/document/d/1LmS21pYABITSzXm3ASzldF2R_qoLFIB39WhSScl9OhI/edit)
- 明示合意の原文と要求の統合。[企画フォルダ（00〜05）](https://drive.google.com/drive/folders/1pIb2QbZD9Jb1x7282txYH8GxgNbZuKqp) ／ [01 ヒアリング・意思決定ログ](https://docs.google.com/document/d/1YhV3OS6gZ1rLCbLg5BIegW2X9JkypnEtO3fp6-MU-vY/edit) ／ [04 理想のユーザー体験・機能候補](https://docs.google.com/document/d/1esMw9gYcCQ24vT8-ShraK-pIDzSBfSkwcwoYStxM49o/edit) ／ [05 設計思想・要求の統合](https://docs.google.com/document/d/1XmWMQJqQhTChl8zdB07NqSe0R3JCsN4BGQYa4lOLtFw/edit)
- 作業運用と設計の経緯。[06 長時間自律作業・再開運用](https://docs.google.com/document/d/1DXVNsOsRmAUXRsZ8S1NY1pUSoAzOKB4l2ukh6XlggzY/edit) ／ [12 製品開発・設計保全・デザイン品質](https://docs.google.com/document/d/1CtkKwtuiXvc3rMdLG14lwL7XBgvPX8K_M8ssdnawVHw/edit) ／ [15 自律意思決定・正式開発フロー](https://docs.google.com/document/d/1pYd15-ZPmGTrFVajO0BrHPfdw-U2ZQNdQhAOVHxziZo/edit) ／ [18 UX再設計・モダンUI・PWA](https://docs.google.com/document/d/1LY_pLXB62ZwaBi33wsGk4PBletxnagv3qvV3ZXSkF2w/edit)

開発を再開したら07に担当・基準コミット・作業ブランチ・次の具体操作を記録し、設計判断・変更・検証結果を随時追記して読み戻す。前回のCodex Goal完了・定期実行停止は07末尾の記録を参照する。Claude Codeの再開手段は実環境で確認し、使える正規の機能がある場合に限って重複なく管理する。無断公開、課金、権限変更、秘密情報や非公開作品の外部送信を避ける。
