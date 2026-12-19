# 水引製品候補の開発規則

- 日本語の作業台。合意の正本は Drive 01・04・05・12、進捗は07。REQUIREMENTS.md と DESIGN.md を変更前後に照合する。
- 製品コードは product/。既存研究は製品の依存として読む。研究mainへのマージ、公開、課金、外部送信、人間の承認代行は行わない。
- SOLID・KISS・YAGNI・DRY。ドメイン・操作履歴・保存・検査・描画・UIを分け、実際に必要な契約だけを作る。
- 制作者が決める。物理水引ID、範囲、材料割当、交差と固定、案と履歴を守る。検査した条件と未確認を区別する。
- 変更後は node --test product/tests/domain.test.mjs と node product/tests/browser.mjs。端末幅・入力・実画面を確認し、検査範囲を記録する。
