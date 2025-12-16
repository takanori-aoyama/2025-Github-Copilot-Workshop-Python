**概要**
- **目的:** Flask + HTML/CSS/JavaScript で実装するポモドーロタイマーWebアプリ。MVPはシングルユーザ前提、精度と使い勝手を最優先。将来的なマルチデバイス同期/PWA化を見据えた疎結合設計。
- **基本方針:** クライアント権威のタイマー（高精度）＋Flaskはテンプレート配信と設定/統計APIに専念。副作用（通知/音/保存/通信）はアダプタ層で抽象化し、ユニットテスト容易性を最大化。

**全体アーキテクチャ**
- **UI/ロジック:** HTML + CSS + Vanilla JS。タイマー状態管理は`FSM`（有限状態機械）。
- **計時:** Web Worker でtick生成＋`performance.now()`補正。メインスレッドは「開始時刻＋所要時間−現在時刻」で残り時間を再計算。
- **バックエンド:** Flask（テンプレート配信 + REST API）。設定とセッション統計の保存にSQLiteを利用。
- **拡張余地:** 同期が必要になれば`Flask-SocketIO`でサーバ権威モードを追加可能（プラガブル構成）。

**ディレクトリ構成（案）**
- **アプリ/設定**
  - [app.py](app.py): `create_app()`でアプリ生成、Blueprint登録、DI（依存注入）ハブ。
  - [config.py](config.py): 環境別設定（`SECRET_KEY`/`DB_URI`/`DEBUG`）。
- **テンプレート/静的資産**
  - [templates/base.html](templates/base.html): 共通レイアウト、CSRFメタ、CSP設定、テーマ切替。
  - [templates/index.html](templates/index.html): UIモックに沿ったメイン画面。
  - [static/css/base.css](static/css/base.css), [static/css/theme.css](static/css/theme.css)
  - [static/js/main.js](static/js/main.js): 初期化、イベント配線、依存の組み立て。
  - [static/js/timer_fsm.js](static/js/timer_fsm.js): タイマーの状態機械（純粋ロジック）。
  - [static/js/worker_timer.js](static/js/worker_timer.js): Web Worker。tickメッセージ送信のみ。
  - [static/js/pubsub.js](static/js/pubsub.js): シンプルなイベントバス。
  - [static/js/api.js](static/js/api.js): Fetchラッパ（依存差し替え可能）。
  - [static/js/notifications.js](static/js/notifications.js): 通知APIアダプタ。
  - [static/js/audio.js](static/js/audio.js): 音再生アダプタ。
  - [static/js/storage.js](static/js/storage.js): `localStorage`/`indexedDB`アダプタ。
  - [static/sounds/ding.mp3](static/sounds/ding.mp3), [static/manifest.json](static/manifest.json), [static/service-worker.js](static/service-worker.js)
- **API/モデル**
  - [routes/views.py](routes/views.py): `GET /` → `index.html`。
  - [routes/api.py](routes/api.py): `/api/settings`, `/api/sessions`, `/api/stats`。
  - [models.py](models.py): SQLAlchemyモデル（`User`/`Setting`/`Session`）。
  - [repos.py](repos.py): Repositoryインタフェースと`SQLiteRepo`/`InMemoryRepo`。
- **テスト**
  - [tests/backend/](tests/backend/)・[tests/frontend/](tests/frontend/)・[tests/e2e/](tests/e2e/)

**バックエンド設計（Flask）**
- **アプリ構成:**
  - `create_app(repos=None, clock=None, uuid_factory=None)`で依存を注入可能に。
  - Blueprint: `views`（HTML配信）/`api`（JSON API）。
- **APIエンドポイント:**
  - `GET /` → [templates/index.html](templates/index.html)
  - `GET /api/settings` → ユーザ設定の取得（匿名は`session_id`で紐付け）。
  - `PUT /api/settings` → 設定更新（作業/休憩/長休憩の分数、長休憩間隔、音/通知など）。
  - `POST /api/sessions` → セッション記録（`type`/`startedAt`/`endedAt`/`durationMs`/`completed`/`skipped`）。
  - `GET /api/stats?range=weekly|monthly` → 統計（合計分/サイクル/日別）取得。
- **データモデル（例）:**
  - `Setting(user_id, focus_min, short_break_min, long_break_min, long_every, sound, notify)`
  - `Session(user_id, type, started_at, ended_at, duration_ms, completed, skipped)`
- **バリデーション:**
  - Pydantic/Marshmallowで入出力スキーマ検証（異常系レスポンスを統一）。
- **セキュリティ:**
  - CSRF（テンプレートから`meta`注入→`fetch`時ヘッダ送信）。
  - CSP（`script-src 'self'`、必要に応じて`'unsafe-inline'`を最小化）。
  - Rate Limit（`POST /api/sessions`への連打抑止）。
- **ロギング:**
  - 構造化ログ（JSON）。アプリイベント（遷移/エラー）をINFO/ERRORで記録。
- **テスト容易性:**
  - Repositoryパターン・Clock/UUIDの抽象化で決定性を担保。
  - `sqlite:///:memory:`で高速テスト。`app.test_client()`で契約テスト。

**フロントエンド設計（JS）**
- **タイマーFSM:**
  - 状態: `Idle`/`Focus`/`ShortBreak`/`LongBreak`/`Paused`。
  - イベント: `START`/`PAUSE`/`RESUME`/`TICK`/`COMPLETE`/`RESET`/`SKIP`/`MODE_CHANGE`。
  - 実装: [static/js/timer_fsm.js](static/js/timer_fsm.js) に`reducer(state, event, now)`を定義（純粋関数）。
- **計時と精度:**
  - [static/js/worker_timer.js](static/js/worker_timer.js)で`setInterval(250ms)`相当のtick生成。
  - メイン側は`performance.now()`基準でドリフト補正し、残り時間を算出。
- **副作用の抽象化:**
  - `ApiClient`([static/js/api.js](static/js/api.js))、`Notifier`([static/js/notifications.js](static/js/notifications.js))、`AudioPlayer`([static/js/audio.js](static/js/audio.js))、`Storage`([static/js/storage.js](static/js/storage.js))をファクトリ化し、依存を注入可能に。
  - `PubSub`([static/js/pubsub.js](static/js/pubsub.js))でUIコンポーネントとFSMを疎結合化。
- **永続化:**
  - 進行中状態（開始時刻/モード/残り/サイクル）と設定は`localStorage`に保存。
  - オフライン時のセッション記録は`indexedDB`にキューイング→オンライン復帰で同期。
- **通知/音/UX:**
  - 初回に通知権限を案内。モード切替/完了時に通知と音再生。
  - キーボード操作（Space=開始/停止、S=スキップ、R=リセット）。`aria-live`で残り時間の読み上げ。

**ユニットテスト容易性の工夫**
- **依存の分離:** 時刻取得、乱数、ネットワーク、通知、音、ストレージをインタフェース化し、テストでモックを注入。
- **純粋ロジック化:** `FSM`の`reducer`・オフラインキュー・設定適用は純関数で実装。
- **決定性:** 乱数はシード固定`rng`を注入。クロックはフェイク実装に差し替え可能（`now()`/`setTimeout`）。
- **スキーマ共有:** APIのJSON Schemaを`static/js/schemas/*.json`として管理、クライアント/サーバ双方のテストで検証。

**テスト戦略**
- **バックエンド（pytest）:**
  - ユニット: Repository, Service, バリデータ。`freezegun`で時間固定。
  - 統合: `test_client`でAPI契約（正常/異常/境界）。
- **フロント（ユニット）:**
  - FSM遷移（開始/一時停止/復帰/完了/スキップ/長休憩）をフェイククロックで検証。
  - Notifier/Audio/Storage/Api はモックで副作用検証。
- **E2E（Playwright）:**
  - シナリオ: 設定→開始→完了→通知→統計反映、オフライン→オンライン同期。
  - テスト用短縮モード（1秒=1分）で高速実行。

**非機能要件**
- **パフォーマンス:** バンドル最小化（当初はVanilla）。描画頻度を最小に、Workerでスロットリング耐性。
- **アクセシビリティ:** コントラスト/フォーカス、スクリーンリーダ対応、キーボード操作。
- **i18n:** 文言は辞書化し、将来多言語化しやすく。
- **PWA:** `manifest.json`と`service-worker.js`でオフライン/インストール対応（フェーズ2以降）。

**セキュリティ/運用**
- **CSRF:** `PUT/POST`はCSRFトークン必須。テンプレートで`meta`埋込→`fetch`ヘッダ送信。
- **CSP:** `script-src 'self'`; インラインは極力回避。必要時は`nonce`採用。
- **Rate Limit:** セッション記録や設定更新に軽量レート制限。
- **ログ/監視:** 構造化ログ、アクセスログ集約。重要イベント（完了/失敗）をINFOで記録。

**ロードマップ**
- **フェーズ1（MVP）:** FSM・Worker・通知/音・設定UI（`localStorage`）・`/api/sessions`保存・週次統計の表示。
- **フェーズ2（UX/PWA）:** 詳細統計、ショートカット、テーマ、PWA（オフライン/インストール）。
- **フェーズ3（同期/共有）:** SocketIOでマルチ端末同期、共有ルーム（ペア作業）。
- **フェーズ4（アカウント）:** 認証、クラウド同期、デバイス横断の履歴集約。

**開発運用（CI/CD）**
- **タスク:** `make test-back` / `make test-front` / `make test-e2e` / `make lint` / `make format`（将来追加）。
- **CI:** GitHub Actionsでバック/フロント/E2Eを分離実行、pip/npmキャッシュ、失敗時にスクショ/ログ収集。

**備考**
- 本設計は「まずMVPを素早く形にする」ことを優先し、将来的な拡張（同期/PWA/アカウント）に柔軟に対応できる疎結合性・テスト容易性を重視しています。実装の第一歩としては、`FSM`の純粋関数と`worker_timer`の雛形、`/api/sessions`の最小実装から着手するのが効率的です。
