# 作業画面とPWAの設計・検証

起点は追加指示18とコミット35d971c。保持する契約は REQUIREMENTS.md の R01〜R11、独立した物理水引ID、束・部品・固定・編集グループの境界、作品・比較案・履歴の区別。描画と編集可能性の検査は、既存研究モデルを使う。

## UX-01 作業画面

基準版を Chrome の1440・390・320 CSS pxで再実行。代表課題はマウス20操作、タッチ相当23操作。基準版の3Dではタップで選択し、移動・局所変形はパネルで数値と方向を指定する。スマホではフォームを開くたびに作業面が上へ外れやすい。

- PCは常設操作と対象選択を組み合わせる。フレーム内にキャンバス、文脈アクション、精密操作を収める。Blenderの直接移動と軸の意味、Figmaの選択と設定・構成の境界を参照する。
- 狭い縦画面は常設の作業面と短いツール列。操作欄を明示的に開くと割り当てられた高さの中でスクロールする。横向き小画面は右欄。Shapr3Dから選択依存操作、Canvaから素材を追加する入口の発見性を参照する。
- タップを選択、通常ドラッグを回転、二本指を拡縮に割り当てる。移動・回転・曲げは明示したツールで開始する。移動は表示面に平行、回転は正面からZ軸周り、曲げは選択した共有区間を対象とする。拘束付きの別部品へ続く水引は単独移動を拒否する。
- 移動と回転は描画だけを追従させ、指を離した後にWorkerで全体の整合を再確認する。曲げのドラッグは入力位置を表示し、検査後に3Dを更新する。プレビューでは作品・履歴・保存を変えない。失敗は以前の版へ戻る。2本指へ遷移、Escape、ポインターの取消でも未確定操作を破棄する。

## PWA-01 提供形態

現行ES modules、Node、WebGLを維持。Reactとheadless UIのセットは複雑なコンポーネントが必要な場合の代案。今回の選択、アプリ枠、ファイル操作、ダイアログは少数のブラウザ標準要素と分離したイベントで検証できる。実行時依存を増やさず、作業データの既存移行を維持する。作品は現行ストレージと書き出しを使用し、サービスワーカーのキャッシュは配布資産だけとする。容量不足は既存の書き出しで回復する。

初回はオンラインの安全なコンテキストが必要。マニフェストは /product/ 配下の安定ID、standalone、192px・512px・マスカブル、Apple用アイコンを提供する。配布資産の内容からバージョンを算出する。更新版が全資産の取得に成功すると適用操作を出す。アクティブな編集・未保存・別ウィンドウの存在を確認してから更新する。インストール済みでは案内を隠す。外部参照はオフラインで利用できない。

ローカルホストでサービスワーカーを検証する。スマホ実機のインストール確認には、実機で信頼される非公開HTTPSが必要。既存LANプレビューのHTTP IPでは同じ条件を満たさない。OSのインストール確認、保存領域の共有、バックグラウンド復帰は実機で照合する。

## 参照と導入

- Blender 5.3の操作原典。描画面の変形と独立した軸を採用し、操作部品と造形は独自に設計した。 https://docs.blender.org/manual/en/latest/editors/3dview/display/gizmo.html
- Shapr3D の選択依存UI（基礎資料）とジェスチャー更新。ツールを起動してからドラッグする手順に反映。 https://support.shapr3d.com/hc/en-us/articles/7873882619548-Adaptive-user-interface https://support.shapr3d.com/hc/en-us/articles/7873906073884-Keyboard-shortcuts-gestures-and-hotkeys
- Figmaのファイル構成の参照とCanvaの現在の編集画面。独立した構成一覧・コンテキスト操作・折りたたみの設計に反映した。 https://help.figma.com/hc/en-us/articles/15297425105303-Explore-design-files https://www.canva.com/help/glow-up/
- Google Chrome Modern Web Guidance の2026年12月参照。アンカーとフォールバック、キーボード、タッチを評価。現段階では標準dialogと固定のコンテキスト列を使用。 https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/user-experience/natural-interactions.md
- Emilの設計エンジニアリングSkillと既存 workbench-critique を、押下応答・ドラッグと追従・reduced motion の監査に活用。外部コードの導入なし。 https://github.com/emilkowalski/skills/blob/main/skills/emil-design-eng/SKILL.md
- MDNのインストール要件、Chrome DevToolsのオフライン検証指針。 https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable https://developer.chrome.com/docs/devtools/progressive-web-apps/
- iPhoneの実機手順と、2026年12月の View Transition 対応原典。作業面を指で移動する間は描画を維持し、表示切替には短いCSS反応を使う。キャンバスを含む全画面スナップショット遷移は採用しなかった。 https://support.apple.com/en-ie/guide/iphone/iphea86e5236/27/ios/27 https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/%40view-transition

## 検証状態

同じ輪を5設計単位だけ移動する課題で、精密操作欄は既に開いている状態から1入力、直接操作はキャンバスの選択・ツール開始・ドラッグの3入力。390 CSS pxの試験で、前者のフォーム内スクロールは約628px。キャンバス高は操作欄を開くと253px、直接操作は515px。移動量は直接操作も5設計単位と一致した。代表課題全体の従来経路は基準版20／23／23操作、再設計版20／24／24操作で、従来経路自体は短縮していない。

独立レビューとブラウザの回帰で、制作参照中の誤編集、空状態の無効操作、検査欄に重なる閉じる操作、ドラッグ途中のUndoで古い確定が残る問題、別タブで保存された下書きの上書き、オフラインキャッシュの消去後の復旧を評価した。OSによるホーム画面への追加・独立ウィンドウ起動、実機の入力体感、物理制作は未確認。操作と表示の計測は product/evidence/ のブラウザレポートと画像を参照する。

## スマホの初回移動とアイコン

利用者が旧版で「動かせない」と報告。旧テストは「移動」の事前操作を含み、線から始めるドラッグを対象にしていなかった。実用上の受入条件は、初期作品を開き、説明やツールの事前選択なしに線または四方向矢印を最初にドラッグして部品が移動すること。視点は維持し、Undoで元の座標に戻る。空いた場所のドラッグは視点を回す。既存関係を壊す移動は拒否する。

頻出のファイル・履歴ボタンには名称付きのアイコンを使い、配色や曲げのように解釈に差が出る機能には短い表示ラベルを残す。状態表示は選択・保存・不成立理由を優先する。検証は画面の文言を読んでボタンを順に押すだけで終えず、ネイティブのタッチイベントで最初の動き、Undo、再読込を観測する。同じWi-Fiの配信URLでも確認する。実機で誰が何を直感的に理解したかは別途観察する。 [Apple HIG Icons](https://developer.apple.com/design/human-interface-guidelines/icons) [NN/G Icon Evaluation](https://www.nngroup.com/articles/how-to-test-digital-icons/)

交差に触れたときは、線分の端の高さではなく、指に近い位置での奥行きを使う。同じ位置に複数の水引が重なるときは、ユーザーが選択済みの水引をドラッグの対象として優先する。複数部品に続く水引をつかんだ場合は、意図せず視点が回ったり、別の部品が動いたりしないよう、単独では移動できない理由を表示する。

2本指では、指の間隔を倍率に、指の中点の変化を表示位置に反映する。拡縮しても指の間にあった箇所が追従し、倍率の上限でも表示位置を動かせる。作品と下書きは変更しない。倍率ボタンで表示位置と倍率を戻す。
