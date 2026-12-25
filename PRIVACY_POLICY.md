# Privacy Policy — DM Notifier for Google Chat™

Last updated: 2026-12-25

## English

DM Notifier for Google Chat™ does not collect, transmit, sell, or share any personal data or message content with external servers or third parties.

### Data Processed Locally

- **Notification title and body (`https://chat.google.com/*`)**: Read only in memory inside your browser to determine whether a notification is a direct message (based on your bracket and excluded-word settings) and to display the notification via the browser's `notifications` API. Notification text is never saved persistently or transmitted outside your browser.
- **Notification avatars (`https://chat.google.com/*`)**: When a Google Chat™ notification includes an avatar or image URL hosted by Google (`chat.google.com`, `*.googleusercontent.com`, `*.gstatic.com`, `*.ggpht.com`), the extension requests that image directly from Google in your browser without cookies (`credentials: "omit"`) or a referrer. The image is resized to a 128×128 PNG in memory and used only as the browser notification icon. It is not stored persistently or sent to the developer or any third party. If the request fails, the bundled icon is used instead.
- **Tab and window identifiers (`chrome.storage.session`)**: Temporarily stored in session memory only while a notification is active so clicking the notification can return focus to the originating Google Chat™ tab and forward the click/dismiss event. Entries are removed when the notification is clicked, closed, or when the browser session ends.
- **User preferences (`chrome.storage.sync`)**: Stores only your extension settings (special DM alert toggle, opening brackets, closing brackets, and excluded words). If Chrome Sync is enabled in your browser profile, Chrome syncs these preferences across your own signed-in devices.

### External Connections & Analytics

- No external servers, analytics, telemetry, ads, or remote code are used. The only network request the extension makes is the in-browser fetch of the Google-hosted avatar image described above; notification text and settings are never transmitted.
- The notification sound (`dm.mp3`) and fallback icons are bundled locally inside the extension package.

### Contact

For questions or bug reports, please open an issue on the extension's repository.

---

## 日本語

「DM Notifier for Google Chat™」は、個人データやメッセージ内容を外部サーバーや第三者へ収集・送信・販売・共有しません。

### ブラウザー内でローカル処理されるデータ

- **通知のタイトルと本文（`https://chat.google.com/*`）**：設定した括弧・除外語フィルターに基づいて DM かどうかを判別し、ブラウザーの `notifications` API で通知を表示するためだけにメモリ上で処理します。通知内容の永続保存や外部送信は一切行いません。
- **通知のアバター画像（`https://chat.google.com/*`）**：Google Chat™ の通知に Google がホストするアバター画像 URL（`chat.google.com`、`*.googleusercontent.com`、`*.gstatic.com`、`*.ggpht.com`）が含まれる場合、Cookie（`credentials: "omit"`）とリファラーを付けずにブラウザー内から Google へ直接リクエストします。画像はメモリ上で 128×128 の PNG に縮小し、ブラウザー通知のアイコンとしてのみ使用します。永続保存や開発者・第三者への送信は行いません。取得に失敗した場合は同梱アイコンを使用します。
- **タブ・ウィンドウ識別子（`chrome.storage.session`）**：通知をクリックした際に元の Google Chat™ タブへフォーカスを戻し、クリック／閉じるイベントを返すために、通知が表示されている間だけ一時的にセッション領域へ保持します。通知の操作時またはブラウザー終了時に削除されます。
- **ユーザー設定（`chrome.storage.sync`）**：DM 特別扱い設定、開始括弧、終了括弧、除外語のみを保存します。Chrome の同期機能が有効な場合、ご自身のログイン端末間でのみ同期されます。

### 外部通信・解析

- 外部サーバー通信、アクセス解析、テレメトリー、広告、リモートコードは一切使用していません。拡張機能が行う通信は、上記の Google ホストのアバター画像をブラウザー内から取得するものだけです。通知内容や設定を送信することはありません。
- 通知音（`dm.mp3`）およびフォールバック用アイコンはすべて拡張機能パッケージ内に同梱されています。

### お問い合わせ

ご質問や不具合の報告は、本拡張機能のリポジトリの Issue からお願いします。
