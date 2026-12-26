---
version: beta
name: 水引工房
description: Dye standard mizuhiki knots in your own colours; the page takes on the colour of the work.
colors:
  ink: "#14161C"
  ink-muted: "#41454F"
  ink-faint: "#41454F"
  surface: "#FBFCFD"
  background: "#EEF1F5"
  stage: "#EEF1F5"
  raised: "#FBFCFD"
  rule: "#CFD5DD"
  field-border: "#5C606A"
  accent: "#14161C"
  accent-soft: "#E6E8EB"
  primary: "#14161C"
  on-primary: "#FFFFFF"
  ok: "#14161C"
  warn: "#14161C"
  danger: "#842417"
  focus: "#14161C"
typography:
  title:
    fontFamily: Zen Kaku Gothic New
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.4
  label:
    fontFamily: Zen Kaku Gothic New
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: Zen Kaku Gothic New
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
rounded:
  small: 2px
  control: 2px
  float: 2px
  sheet: 4px
spacing:
  unit: 4px
  small: 8px
  medium: 16px
  large: 24px
  touch: 44px
motion:
  press:
    duration: 90ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
  ui:
    duration: 160ms
    timingFunction: cubic-bezier(.2,.8,.2,1)
  sheet:
    duration: 240ms
    timingFunction: cubic-bezier(.32,.72,0,1)
components:
  primary-button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
  canvas:
    backgroundColor: "{colors.stage}"
    textColor: "{colors.ink-muted}"
  inspector:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
  floating-tool:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.float}"
  selection:
    textColor: "{colors.accent}"
  field:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink}"
  divider:
    backgroundColor: "{colors.rule}"
  inspection-alert:
    textColor: "{colors.danger}"
---
# 水引工房

画面は二つある。**色の画面**（`index.html`、`studio.css`、`src/studio/`）がアプリの本体で、**形の編集**（`edit/index.html`、`style.css`、`src/app.mjs`）はその奥にあるベータ機能。判断の経緯は [ADR UX-3](docs/adr-ux3.md)。書体・色・地は `theme.css` を二つの画面で共有する。上の表は、そのうち明るい地での値と、形の編集の寸法。

## 色の画面

**選んだ水引の色が、画面の空気まで染める。** 道具は無彩色のままで、彩度を持つのは水引の色と、そこから染まった背景だけ。色を変えると、押した色見本の位置から背景へ染料がにじみ、作品では選んだ場所から水引に沿って色が走る。

- **和の作り方**：桜や市松などの柄は足さない。和紙、染め、漆、縦書きといった、水引の周りにある素材と所作から組み立てる。
- **背景**：`atmosphere.mjs` のWebGL。楮の繊維が見える和紙に、作品の色が墨流しの帯とぼかし染めで染みる。帯は片側の縁だけが濃く、反対側へ消える。長辺1600px・30fps・low-powerで描き、操作後およそ4秒で止める。地は「染め・白・漆」。白は色を正確に見るときに使う。漆には、文字のない作品の周りにだけ金砂子を散らす。
- **縦書き**：いまの結びの名前を大きく縦に置く。PCでは同じ系統の名前を右から左へ並べ、残りは「結び一覧」で絵から選ぶ。スマホではいまの名前と「結び一覧」だけを出す。PCでは色名もふりがな付きで大きく添える（飾りなので読み上げからは外す）。スマホでは色を試している間だけ出し、作品に重なる低い画面では出さない。
- **印と角**：角は裁った紙のように2pxを基本にする。「結」の印と控えの件数は、作品でいちばん鮮やかな色を文字が読める濃さにして使う。控えると件数の印が押される。
- **取り合わせ**：季節ごとに「襲の色目」を並べる。名前・順・季節は出典のとおりにし、確かめられない名前は使わない。このアプリで作った組は「水引」に分ける。
- **文字の読みやすさ**：背景の明るさは `color.mjs` の `grounds` で帯域を固定する。どの色を選んでも補助文字まで4.5:1以上になることをテストで確かめる。帯域や陰影の強さを変えたら `product/tests/studio.test.mjs` を通す。
- **作品**：`renderer.mjs`。光は中立の白で、正面を向いた面は選んだ色をほぼそのまま見せる。色見本の金銀だけを金属の照りで描く。隣の紐とは触れる太さで描く。
- **書体**：結びの名前と見出しは Shippori Antique B1、操作は Zen Kaku Gothic New（500と700）。使う字だけを同梱し、外部から配信しない。文字を足したら `fonts/subset.py` を実行する。
- **配置**：道具を枠やカードで囲まず、背景の上へじかに置く。主ボタンは画面に一つ（控える）。スマホは作品が上、色が親指の届く下。PCは左に結び、中央に作品、右に色。
- **操作**：マウスは色見本に重ねると試せ、押すと決まる。指はなぞって試し、離すと決まる。見本の外で離すと取りやめる。並べ替えと視点のドラッグには、必ずボタンとキーの手段を置く。
- **動き**：開くと、まっすぐな束が目の前で結ばれる。結びを替えると、いまの束がほどけて次の結びになる。水引を選ぶと、光が端から端まで走って一本の通り道を示す。`prefers-reduced-motion` ではどれも最後の状態だけを見せる。
- **言葉**：見れば分かる完了は文字で知らせない。取り消せる知らせだけボタンを付ける。慶弔や由来の断定をしない。

## 形の編集（ベータ）

色の画面と同じ世界に、精密な道具を置く。「色の画面」の規則はここでも守り、以下は編集に固有の規則。

### Overview

主役は作品で、道具は作品の周りに静かに置く。背景は作品の色に染まり、白紙のときは染めない紙になる。PCは Blender × Figma（左に構成、中央に作業面、右に選択連動のインスペクター、下中央に道具）、スマホは Shapr3D × Canva（作業面を全面に、親指の届く下端に道具、選択に連動する非モーダルのボトムシート）を参照する。判断の経緯は [ADR UX-2](docs/adr-ux2.md) と [ADR UX-3](docs/adr-ux3.md)。

### Colors

- 地（染め・白・漆）の選択は色の画面と共通で、どちらで変えても引き継ぐ。
- 道具は背景の上へじかに置く。作品に重なる道具バー・メニュー・シートだけを紙の面（`--sheet`）にする。
- 道具は無彩色。押している状態は墨の塗り、一覧の選択は左の墨線で示す。例外は失敗と削除の `--alert` だけ。
- 選択した水引は色を変えず、墨と白の二重の輪郭で示す。束の中の1本も、交差の下をくぐるまで輪郭で追える。
- 検査の状態は文字と記号で示す（✓ 条件内、⚠ 要確認、— 未確認）。軸はX・Y・Zの文字で見分ける。
- 水引は色の画面と同じ描画（`cord.mjs`）。規定の結びの束は触れる太さで描く。検査と寸法は元の太さで計算する。
- 色見本は色の画面と同じ60色。新しく置く水引もこの中の6色から始まる。
- 文字は4.5:1以上、入力欄の枠は3:1以上を、背景に出うるすべての色で自動テストする。強制配色モードでは CanvasText と Highlight に置き換える。

### Typography

色の画面と同じ Zen Kaku Gothic New を同梱して使い、外部から配信しない。`palt` で字間を詰め、数値は等幅数字、単位を隣に置く。作品名と見出しは Shippori Antique B1。作品名は縦に大きく書く。本文14px、ラベル12px。タッチ端末では本文と小さい文字を一段上げる。長い作品名は省略記号で切り、名前変更ダイアログで全体を確認できる。

### Layout

4pxグリッド。PC（1000px以上）は作品名72px・構成236px・作業面・インスペクター336px。1000px未満は作業面を全面にし、構成とプロパティはボトムシート（閉・半・全の3段）に入れる。短い横向きは右のドロワー。シートを開くと作業面の選択対象をシートの上へ寄せ、道具バーも持ち上げる。

作業面の上は情報、下は操作に分ける。上：作品名（1000px未満）とトースト（左上）、軸ギズモと全体表示・完成表示（右上）。下：選択チップと道具バー（中央）。ボタンは原則44 CSS px（PCの精密な場所は32px、ポインターが粗い端末では44px）。

### Components

- **選択チップ**：選んだ水引の色見本・名前・部品名。重なった候補は ‹ › で切り替え、「束ごと」で全部を選ぶ。＋で追加選択を切り替え、×で解除する。
- **道具バー**：何も選んでいないときは「輪・描く・引く」、選ぶと「引く・回す・拡縮・色・交差」。スマホでは「追加・一覧」と「詳細」が入れ替わる。区切り線は見えているグループの間にだけ出す。
- **インスペクター**：設計（色・配置・形・材料・2本の関係・固定とグループと抽出）、検査（五つの観点・構造・交差と通過の登録）、制作（尺度・経路長と余長・購入量）。頻度の低い節は折りたたみ、開閉を記憶する。
- **本数の増減**：− 数 ＋ のボタン組（`role=group`、値は `output` で読み上げ）。1回押すと物理水引1本ぶん変わるため、スライダーではなくボタンにする。2束の型は「各束 n 本・計 2n 本」を添える。
- **白紙**：始め方を縦書きの短冊に並べ、右から読む。
- **数値欄**：軸ラベルを左右にドラッグして増減（Shiftで10倍）でき、入力とEnterで確定、Escapeで戻す。ドラッグは補助で、キー入力だけでも全て操作できる。
- **メニュー**：作品メニュー（新規・開く・作例・書き出す・名前・背景・インストール・更新。右上の⋯）と案メニュー（保存・比較・外す）。ポップオーバーで開き、矢印キーで移動し、Escapeで閉じる。更新があるとメニューボタンに印を付ける。
- **キャンバス上の印**：白い丸＝その点の形を引く、四角＝部品の大きさ、中央の十字＝移動、ひし形＝交差の候補（中央に点があれば登録済み）、鍵＝拘束の近く。印が重なるときは指に最も近いものを使う。

### Motion

押下90ms、UI 160ms、シート240ms。ポップオーバーとダイアログは `@starting-style` と `transition-behavior: allow-discrete` で開閉する。視点操作は入力と同期させて慣性を付けない。reduced motion ではシート・ポップオーバー・トーストの移動を止め、表示の切り替えだけにする。

### Do's and Don'ts

- 作品の見え方、選択範囲、現在案、未確認を実画面で判別できるようにする。
- 選択を色の変更で示さない。作品の色は制作者の判断の対象である。
- 色以外の手がかり、見えるフォーカス、ドラッグの代替（数値・キー・ボタン）を必ず付ける。
- ヒーロー、装飾的なバッジ、カードの反復、作品と関係のないグラデーション、根拠のない訴求、固定待ちの演出、外部配信のフォントを追加しない。
- 同じ操作を二か所以上に常設しない。選択に応じて一か所に出す。
