---
version: alpha
name: 水引工房
description: A quiet precision workspace for arranging, inspecting, and making mizuhiki.
colors:
  primary: "#252925"
  on-primary: "#FFFFFF"
  secondary: "#35594C"
  on-secondary: "#FFFFFF"
  surface: "#F8F8F4"
  on-surface: "#252925"
  stage: "#EBECE6"
  muted-text: "#50574F"
  rule: "#C6C9C0"
  focus: "#215B82"
  attention: "#824339"
typography:
  title:
    fontFamily: Yu Gothic UI
    fontSize: 25px
    fontWeight: 700
    lineHeight: 1.3
  label:
    fontFamily: Yu Gothic UI
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.5
  body:
    fontFamily: Yu Gothic UI
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.6
rounded:
  control: 3px
spacing:
  small: 8px
  medium: 16px
  large: 24px
  touch: 44px
motion:
  press:
    duration: 90ms
    timingFunction: ease-out
components:
  primary-button:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
  view:
    backgroundColor: "{colors.stage}"
    textColor: "{colors.muted-text}"
  inspector:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.on-surface}"
  divider:
    backgroundColor: "{colors.rule}"
  input-focus:
    textColor: "{colors.focus}"
  inspection-alert:
    textColor: "{colors.attention}"
---
# 水引工房

## Overview

Japanese Minimalism × Utilitarian Design × Swiss Style。作品を中央の大きな作業面に置く。PCでは横のインスペクター、スマホは上部の視点と下部の変形ツール、開いたときだけスクロールする操作欄を使う。

## Colors

作業面は低彩度。水引の色は作品上と材料欄のみに現れる。濃緑は選択と行動、青はキーボード焦点、赤褐色は要調整。選択・検査の意味は文字や選択状態でも伝える。確認モードでは選択線と補助グリッドを隠す。

## Typography

見出しと本文は標準の日本語サンセリフ。端末のフォントを利用し外部配信しない。数値は等幅数字にし、単位を隣接させる。作品名や日本語の折り返しに固定高さを強制しない。

## Layout

8・16・24pxの配置を基調にする。大きな作業面と一列の機能見出しで非対称に組む。狭幅は最初に作業面と文脈アクションを見せ、操作欄はキャンバスと同時に見ながらスクロールできる。短い横向きは二列。ボタンのポインター操作域は原則44 CSS px。通常のドラッグは視点、ツール選択後のドラッグは作品に適用する。比較する両案で視点と倍率を共有する。

幅320pxの標準文字サイズでは、視点操作と造形パレットをそれぞれ一列に収める。ボタンの触れる面積を保ち、余白とラベルの長さで調整する。文字を拡大したときは必要に応じて折り返す。

狭いスマホの通常編集では、作品名と取り消し・やり直しを一列に置く。開く・書き出す・名前変更・案の保存は同じ作品メニューで扱う。インストールと更新は利用できるときにメニューで選べる。更新が見つかったときはメニューに印を付け、作業面の位置を保つ。

## Components

行と境界線で情報をまとめる。選択は背景と押下状態、無効理由は近くのテキストで確認できる。読み込み・失敗は同じ画面内に出し、不正ファイルで直前の作品状態を失わない。入力を取り消せる明確な動線を備える。

造形パレットは生成と選択中の編集を分ける。選択した水引の白い丸はその点の形、緑の四角は部品全体の大きさ、中央の十字は位置を変える。輪を小さく表示したときは中央や四角に近い丸を省き、操作点の重なりを抑える。形はドラッグ中に表示へ反映し、離したときに履歴へ確定する。輪を拡縮したり縁を引いたりしたあと、輪が収まる範囲で画面を必要な分だけ平行移動し、次の操作点までの余白を確保する。

作品に水引があるときは、選択前から「引く」を表示する。ツールを押して水引をつかむと、最初のドラッグで対象を選び、形を調整できる。すでに水引を選んでいる場合は、その選択に「引く」を適用する。

移動・拡縮・縁や端の操作域が重なるときは、指に最も近い印を使う。輪を縮小表示しても、中央をつかむ操作と縁をつかむ操作を分ける。

水引を2本選ぶと、その2本の交差を正面から探せる。白いひし形で未登録の候補を示し、中央に点のあるひし形で作品に登録済みの交差を示す。選んだ箇所は上側の水引を表示し、登録または上下反転を明示して確定する。別の方向から調べる場合は検査欄の投影方向を使う。

交差の操作域が重なる箇所は件数を表示し、個別の交差を一覧から選べる。選択後は実際の位置を強調し、登録や反転を明示する。画面を拡大して操作域が離れると個別の印に戻る。

## Do's and Don'ts

- 作品の見え方、選択範囲、現在案、未確認を実画面で判別できるようにする。
- 色以外の情報、フォーカス、代替操作を付ける。
- UIの装飾を作品と競合させない。ヒーロー、バッジ、カードの反復、根拠のない訴求、固定待ちの演出、外部フォントを追加しない。
- reduced motionで装飾的な移動を停止する。視点操作は使用者の入力と同期させる。
