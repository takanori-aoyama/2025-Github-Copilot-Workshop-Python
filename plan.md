# 段階的実装計画（ポモドーロタイマー）

## フェーズ0: 足場
- Flask 最小ルート（GET / → index）、CSP/CSRF メタ埋め込み。
- テンプレ/静的ディレクトリ雛形、Repo インタフェースと SQLite 接続のみ用意。

## フェーズ1: MVP コア（クライアント完結）
- FSM 純関数実装＋ユニットテスト。
- Worker tick + performance.now 補正で残り時間計算。
- メイン UI: 残り時間/モード表示、START/PAUSE/RESUME/RESET/SKIP、進捗リング。
- 通知・音アダプタ雛形（権限取得含む、動作はダミー可）。
- localStorage で設定・進行中状態の保存/復元。

## フェーズ2: API 最小接続
- /api/settings GET/PUT、/api/sessions POST（スキーマ検証・統一エラー）。
- Setting/Session モデル＋ SQLite Repo、create_app で DI。
- フロント ApiClient、タイムアウト/簡易リトライ、API 契約テスト（正常/異常）。

## フェーズ3: UX + 週次統計
- /api/stats(weekly) 実装と UI 表示。
- キーボードショートカット (Space/S/R)、シンプル表示モード。
- 通知・音の本番化（音量・ON/OFF）、a11y 強化（フォーカスリング、aria-live）。

## フェーズ4: PWA / オフライン強化
- indexedDB オフラインキュー → 復帰同期。
- manifest + service worker でオフライン/インストール対応。
- 詳細統計（日/週/月、タスク別、CSV/JSON エクスポート）。

## フェーズ5: 同期/共有
- Flask-SocketIO でサーバ権威モード、マルチデバイス同期と共有ルーム。
- 競合解決ポリシーとオフライン/オンライン統合。

## フェーズ6: アカウント/クラウド
- 認証導入、ユーザ別設定・履歴のクラウド保存。
- デバイス横断の履歴集約、バックアップ/リストア。

## スプリント例（1〜2 週）
1. フェーズ0+1: 「動くタイマー」を完成（FSM/Worker/UI/localStorage）。
2. フェーズ2: API・永続化の最小連携、契約テスト。
3. フェーズ3: UX/統計/通知・音の実用度向上、a11y。
4. フェーズ4: PWA・オフライン強化・詳細統計。
5. 以降: 同期/共有 → 認証を必要に応じて段階投入。
