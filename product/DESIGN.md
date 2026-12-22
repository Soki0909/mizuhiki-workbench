---
version: beta
name: 水引工房
description: A quiet precision workspace for arranging, inspecting, and making mizuhiki.
colors:
  ink: "#1E211E"
  ink-muted: "#4F564F"
  ink-faint: "#5F665F"
  surface: "#FBFAF7"
  background: "#F7F6F2"
  stage: "#ECEBE5"
  raised: "#FFFFFF"
  rule: "#D6D2C6"
  field-border: "#888377"
  accent: "#1F5FBF"
  accent-soft: "#E3ECF9"
  primary: "#1E211E"
  on-primary: "#FFFFFF"
  ok: "#33644A"
  warn: "#7D5A16"
  danger: "#9B3A2A"
  focus: "#1F5FBF"
typography:
  title:
    fontFamily: Yu Gothic UI
    fontSize: 16px
    fontWeight: 700
    lineHeight: 1.4
  label:
    fontFamily: Yu Gothic UI
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: Yu Gothic UI
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.55
rounded:
  small: 4px
  control: 6px
  float: 10px
  sheet: 14px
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

## Overview

Japanese Minimalism × Utilitarian Design × Swiss Style。主役は作品で、道具は作品の周りに静かに置く。画面で彩度を持つのは制作者が選んだ水引の色だけにする。PCは Blender × Figma（左に構成、中央に作業面、右に選択連動のインスペクター、下中央に道具）、スマホは Shapr3D × Canva（作業面を全面に、親指の届く下端に道具、選択に連動する非モーダルのボトムシート）を参照する。判断の経緯は [ADR UX-2](docs/adr-ux2.md)。

## Colors

トークンは三層（原色 → 意味 → 部品）で `style.css` の `:root` にある。原色は墨・和紙・藍・弁柄・松葉・金茶の名前で持つ。意味の層は「本文」「補助」「淡色」「作業面」「浮遊面」「境界」「アクセント」「条件内」「要確認」「危険」「焦点」。

- 藍（accent）は選択と焦点だけに使う。選択した水引は色を変えずに藍と白の二重の輪郭で示す（inverted hull）。選ばれていない水引も暗くしない。
- 検査の状態は色と文字と記号を併用する（✓ 条件内、⚠ 要確認、— 未確認）。
- 本文・補助・淡色は全背景で4.5:1以上、入力欄の枠は3:1以上（実測値は [アクセシビリティ台帳](docs/a11y-ledger.md)）。強制配色モードでは CanvasText と Highlight に置き換える。

## Typography

端末の日本語サンセリフを使い、外部フォントを配信しない。`palt` で字間を詰め、数値は等幅数字、単位を隣に置く。見出しは16px、本文14px、ラベル12px。タッチ端末では本文と小さい文字を一段上げる。作品名は固定高さで切らず、省略記号と名前変更ダイアログで全体を確認できる。

## Layout

4pxグリッド。PC（1000px以上）は3列（構成248px・作業面・インスペクター304px）。1000px未満は作業面を全面にし、構成とプロパティはボトムシート（閉・半・全の3段）に入れる。短い横向きは右のドロワー。シートを開くと作業面の選択対象をシートの上へ寄せ、道具バーも持ち上げる。

作業面の上は情報、下は操作に分ける。上：トースト（左上）、軸ギズモと全体表示・完成表示（右上）。下：選択チップと道具バー（中央）。ボタンは原則44 CSS px（PCの精密な場所は32px、ポインターが粗い端末では44px）。

## Components

- **選択チップ**：選んだ水引の色見本・名前・部品名。重なった候補は ‹ › で切り替え、「束ごと」で全部を選ぶ。＋で追加選択を切り替え、×で解除する。
- **道具バー**：何も選んでいないときは「輪・描く・引く」、選ぶと「引く・回す・拡縮・色・交差」。スマホでは「追加・一覧」と「詳細」が入れ替わる。区切り線は見えているグループの間にだけ出す。
- **インスペクター**：設計（色・配置・形・材料・2本の関係・固定とグループと抽出）、検査（五つの観点・構造・交差と通過の登録）、制作（尺度・経路長と余長・購入量）。頻度の低い節は折りたたみ、開閉を記憶する。
- **本数の増減**：− 数 ＋ のボタン組（`role=group`、値は `output` で読み上げ）。1回押すと物理水引1本ぶん変わるため、スライダーではなくボタンにする。2束の型は「各束 n 本・計 2n 本」を添える。
- **数値欄**：軸ラベルを左右にドラッグして増減（Shiftで10倍）でき、入力とEnterで確定、Escapeで戻す。ドラッグは補助で、キー入力だけでも全て操作できる。
- **メニュー**：作品メニュー（新規・開く・作例・書き出す・名前・インストール・更新）と案メニュー（保存・比較・外す）。ポップオーバーで開き、矢印キーで移動し、Escapeで閉じる。更新があるとメニューボタンに印を付ける。
- **キャンバス上の印**：白い丸＝その点の形を引く、四角＝部品の大きさ、中央の十字＝移動、ひし形＝交差の候補（中央に点があれば登録済み）、鍵＝拘束の近く。印が重なるときは指に最も近いものを使う。

## Motion

押下90ms、UI 160ms、シート240ms。ポップオーバーとダイアログは `@starting-style` と `transition-behavior: allow-discrete` で開閉する。視点操作は入力と同期させて慣性を付けない。reduced motion ではシート・ポップオーバー・トーストの移動を止め、表示の切り替えだけにする。

## Do's and Don'ts

- 作品の見え方、選択範囲、現在案、未確認を実画面で判別できるようにする。
- 選択を色の変更で示さない。作品の色は制作者の判断の対象である。
- 色以外の手がかり、見えるフォーカス、ドラッグの代替（数値・キー・ボタン）を必ず付ける。
- ヒーロー、装飾的なバッジ、カードの反復、グラデーション、根拠のない訴求、固定待ちの演出、外部フォントを追加しない。
- 同じ操作を二か所以上に常設しない。選択に応じて一か所に出す。
