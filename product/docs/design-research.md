# デザイン技術の調査と採否

調査日 2026-12-20 JST。対象期間 2026-06-20〜2026-12-20 JST。運用モデルはCodexのスレッド情報で確認して07に記録する。固定版の日付は作者のGitHub commit日時（UTC）。本製品は画面を読み、編集し、比較して制作へ進む専門ツールである。SaaS向けベンチの効果値を本製品へ移さない。

## 比較記事と運用参考

- daily.dev 2026-12-17 比較。1,100ページ、18スキル、複数モデル、SaaS向け5ページ、同条件の反復。SolでGoogle DESIGN.mdが有力、Astraの推奨は異なる。Design Slop Copに多く依存するため、誤選択・固定の意味・操作効率は別に測る。https://daily.dev/blog/how-to-make-website-not-look-ai-generated/
- Onei AI 2026-11-27 と Provimedia 2026-11-23 は二次記事。製品の方向を先に決め、監査を編集ツール向けに選ぶ。後者の更新状況・ツール機能は確認日時依存。https://onei.ai/blog/frontend-design-skills-for-coding-agents ／ https://www.provimedia.de/en/blog/ai-web-design-skills
- Kondasamy 2026-07-04 はTaste Skillの事例紹介。一般サイト向けの表現ガイドと、専門ワークスペースに役立つ操作レビューを分ける。https://www.kondasamy.com/blog/2026/taste-skill-anti-slop-frontend-framework/
- OpenAI 2026-09-11のGPT-6 Astra運用では短い具体的指示を検討し、2026-08-03のCodexワークフローでは、反復を実行証拠と改善へつなぐ。https://developers.openai.com/blog/rethinking-skills-and-prompts-for-gpt-6-astra ／ https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex

## 一次資料と選択

| 原典・更新 | 固定版・ライセンス | ツール・採否 |
| --- | --- | --- |
| Google Labs DESIGN.md 2026-12-09。初期公開は期間外の基礎仕様 | 326ec860e51fce0241ce4d750df0fe880a374759 Apache-2.0 | 仕様とCLIのpackageを読んだ。専用DESIGN.md、公式CLI @google/design.md@0.5.0。開発時のみ固定版をローカルに実行し、インストールスクリプトは無効。 |
| Paul Bakaus Impeccable 2026-12-19 | 46fe6de8d5e75961bf8c950f2b6126ca9044c7a6 Apache-2.0 | SKILLとOperate・Craft Floor・Critiqueを参照。Windowsランチャーがグローバルキャッシュを参照し得る構成を確認。ダウンロード・フック導入を行わず製品限定の監査手順に反映。 |
| Damir Sokolovsky unslop 2026-12-18 | 7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd CC BY 4.0 | 日本語・実画面からの監査順を製品ルールに採用。外部の取得・スナップショットスクリプトは使わない。原著者・改変の帰属を保持。 |
| Leonxlnx Taste Skill 2026-12-17 | bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb MIT | ワークスペース用手順の選択・編集範囲、比較時の基準保持、失敗時のフォーカスと下書きを参照。全体アートディレクションと外部参照取得は採用しない。 |
| Adrian Krebs Design Slop Cop 2026-07-07 | e2fab6ce71ac5aef06663205d245a5b7ed96da75 MIT | ランディングページの型の検出。比較表示の左右対称・標準的なフォームはこの編集道具に必要。スコアは合格ゲートにしない。非公開アプリへの外部スキャナー実行を避け、DOM・画面・操作のローカル検査を選んだ。 |
| Emil Kowalski Skills 2026-12-17 | 82d613b20ae1ef6e8c1951232d8f8edabf784f95 MIT | 入力に即応する状態、明示的フォーカス、不要なアニメーション除去、ドラッグの反応と操作代替を採用。モーション用ライブラリ・グローバル導入なし。 |

作者原典は https://github.com/google-labs-code/design.md 、https://github.com/pbakaus/impeccable 、https://github.com/heydamir/unslop 、https://github.com/Leonxlnx/taste-skill 、https://github.com/AdrianKrebs/design-slop-cop 、https://github.com/emilkowalski/skills 。実際に導入した手順は product/.agents/skills/workbench-critique/SKILL.md（独自の短いプロジェクト限定規則）。グローバル設定は変更していない。

## 実画面比較

同じ代表課題で11の旧試作（あわじの配色、2本だけの局所、葉、観察、比較、制作）を起動。旧案2方式×3幅は到達した。新候補では同じ作業を実際の経路・固定の識別、検査、作品の保存へつないだ。旧試作の手数と新候補の手数は含む操作が異なる。見た目だけの条件を変えた対照実験、複数生成モデルによる統計比較、実機の人間評価は未実施。

独立した画面レビューをPC比較・スマホ制作の初稿で実施。選択中タブに残るタッチhoverの低コントラストを修正し、240px前後の狭幅を見る時も44pxの視点ボタンを維持。比較の編集タブを隠し、案選択を右欄へ移動。狭幅では同じ尺度・角度を保った単独表示の切替を追加。作例の切替時に局所の奥行きが伝わる角度へ戻す。検査欄は区間名＋束の本数を表示し、工程・保持の未確認を区別。前後画像と負例のテスト結果は evidence/。

## 2026-12-22 UX-2 の調査（Claude Code）

調査日 2026-12-22 JST。rc.2 の実画面監査（PC 1440、スマホ 390／320、横向き 844×390）で見つけた詰まりから問いを立て、一次資料と現行の製品を確認した。採否は [ADR UX-2](adr-ux2.md)。

| 資料（確認した版・日付） | 採用した箇所 | 採用しない点 |
| --- | --- | --- |
| web.dev「New to the web platform in January 2026」 https://web.dev/blog/web-platform-01-2026 ／ caniuse「CSS Anchor Positioning」 https://caniuse.com/css-anchor-positioning （Baseline 新規 2026-01、Safari 26・Firefox 147 は一部） | メニュー配置の考え方。現行では JS で位置を計算し、画面端で反転する。 | 一部対応の環境が残るため、アンカー配置への全面依存はしない。 |
| Figma Help「UI3」 https://help.figma.com/hc/articles/23954856027159 （2026 年の左ナビ変更を含む） | 下中央の道具バー、左の構成、右の選択連動プロパティ、メニューへの集約。 | プラグイン・開発モードなど本製品にない層。 |
| Shapr3D Changelog https://support.shapr3d.com/hc/en-us/articles/7536511116188-Changelog （2026 年の選択表示の改善） | 選択は対象の上に重ねて示し、作品の色は変えない。選択に応じて出る操作。 | 端末固有のジェスチャー（Apple Pencil 前提の操作）。 |
| Material 3 Expressive「Bottom sheet」 https://matraic.github.io/m3e/components/bottom-sheet.html ／ pure-web-bottom-sheet README ／ eBay Playbook「Bottom sheet」 https://playbook.ebay.com/design-system/components/bottom-sheet | 段（閉・半・全）、取っ手を操作可能なボタンにする、非モーダルで背後の作業を続けられる。 | 一般的なモーダルの dialog 型（作業面を見ながら調整できないため）。 |
| Blender Manual「Navigation Gizmo」 https://docs.blender.org/manual/en/latest/editors/3dview/display/gizmo.html | 軸ギズモのクリックで軸方向、ドラッグで回転。テンキー 1・3・7 の視点。 | Ctrl＋数字（ブラウザーのタブ切替と衝突するため、同じキーの再押しで反対側にした）。 |

比較試作：同じ代表課題で rc.2 と UX-2 を CDP で操作し、操作の場所の数（4→2）、スマホの上部の高さ（約140px→52px）、シートを開いたときの作業面（約310px→選択対象をシートの上へ寄せる）を確認した。人の被験者による比較、統計的な比較は未実施。

## 2026-12-26 色の画面（UX-3）

Web検索で読んだ概説記事。流行の確認に使い、画面の形は写していない（公開日は未確認、アクセス日は同日）。

- [Figma: Web design trends](https://www.figma.com/resource-library/web-design-trends/)：大きな面でのグラデーションの復権 → 背景を主役の一つにした。
- [Bubble: Web design trends](https://bubble.io/blog/web-design-trends/)：粒状感と触感 → 背景の粒と、絹巻きの筋の表現。
- [Digidop: Web design trends](https://www.digidop.com/blog/5-web-design-trends-2025)：光彩からシェーダーへ → 背景をWebGLで描く。
- [Fireart: The best web design trends](https://fireart.studio/blog/the-best-web-design-trends/)：重いWebGLへの注意 → 低解像度・30fps・静止で止める。
- [karaokebu/tidy](https://github.com/karaokebu/tidy)：利用者が共有したプロダクト。設計思想だけを参照（[ADR UX-3](adr-ux3.md)）。
- [Tidyの記事](https://topaz.dev/projects/hfrb9cnbbybapssq)（2026-12-26閲覧）：操作説明は図で伝え、文は一行 → 形の編集の案内を動く図と一文にした。値を決めた刻みに絞り、機械で守る → 文字の大きさと色をテストで検査。背景の上の文字は常に4.5:1 → 透ける面でも検査。記事にアイコン・書体・半透明の記述はなく、そこは水引の素材から決めた。画面切り替えの View Transitions も試したが、切り替え中に押した操作が効かないため採らなかった。
- 書体：[Shippori Mincho B1](https://fonts.google.com/specimen/Shippori+Mincho+B1)、[Zen Kaku Gothic New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New)（SIL OFL 1.1、`product/fonts/` に同梱）。
- [ウィキペディア「襲の色目」](https://ja.wikipedia.org/wiki/襲の色目)（2024-11-13版、出典不足の注意書きあり）と [服飾の色の一覧](https://costume.iz2.or.jp/color/)：重ねる順と季節 → 四季の取り合わせ。二つの資料で季節が違うもの（藤など）があり、画面はウィキペディアの季節に従う。
- [水引そうきちの解説記事の素材写真](https://www.rakuten.co.jp/mizuhiki1/contents/contents/kaisetu1/)（2026-12-26閲覧）：糸の巻き目、幅の広い艶、束の細い境目 → 水引の描き方の見直しに参照。写真は転載していない。

## 2026-12-28 アプリアイコンの色

- [コトバンク「水引」](https://kotobank.jp/word/水引-138668)（2026-12-28閲覧）：祝い事は紅白・金銀・金赤、弔事は黒白・藍白・白 → 紅・白・金の案を作ったが、縁起物に寄りすぎるという利用者の意見で見送った。紅の地と金の紐をやめ、黒い地に替えた。
- [Color Hunt](https://colorhunt.co/) の人気順の配色と、和田三造『配色辞典』の[データ](https://github.com/mattdesl/dictionary-of-colour-combinations)（2026-12-28閲覧）：308組を結びに当てて比べた → 色相を散らすより、色数を絞るほうが小さくても整って見える。色の値は採用していない。
- 利用者の希望で、色の画面の「漆」と同じ黒と金砂子を地にした。紐は金以外の8通りを比べたうえで、いちばん水引らしい紅白を、紅・白・紅の順で使うと利用者が決めた。比較：[icon-options.png](icon-options.png)
- 名前を「ユイゾメ」に変えたのに合わせ、紅・白・紅の束から、白い水引に紅が染みていく絵に替えた（2026-12-28、利用者の決定）。1本を半分ずつ紅白に染め分けるのが通常という[コトバンク「水引」](https://kotobank.jp/word/水引-138668)の説明と、濃い色を向かって右に置く作法（[高島屋](https://www.takashimaya.co.jp/giftnavi/shinmotu_02.html)）に沿う。4色のぼかし染めはアプリで作れない配色なので外し、結んでから浸す絵は実際の作り方と違うので外した
