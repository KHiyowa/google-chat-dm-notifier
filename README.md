# DM Notifier for Google Chat™

[English](#english) | [日本語](#日本語)

---

## English

A Manifest V3 browser extension that detects direct message (DM) notifications on Google Chat™ locally in your browser and makes them stand out with a custom sound and persistent alerts. Inspired by `google-chat-desktop` (`main/load/load.js` and `MainWindow.xaml.cs`).

The extension UI and settings page follow your browser's language (Japanese or English; English for other languages).

### How It Works

- **Notification interception**: Hooks `ServiceWorkerRegistration.prototype.showNotification` and `window.Notification` on `https://chat.google.com/*` before page scripts run, routing them through the browser's `notifications` API.
- **DM detection**: Notifications whose titles do not end with a matching bracketed space name are treated as DMs, unless the title or body contains an excluded word. Bracket pairs and excluded words can be customized in Settings.
- **Highlighted DM alerts**: DMs play the bundled `dm.mp3` via an offscreen document (which closes automatically after playback finishes), stay on screen with an **OK** button, and draw attention to the browser window. Space notifications are shown silently without extra emphasis.
- **Click behavior**: Clicking a notification focuses the original Google Chat™ tab and window and forwards the click event back to the page. Clicking **OK** dismisses the notification without switching tabs.
- **Sender avatars**: Extracts the avatar URL in order from `icon`, `image`, `badge`, `data.icon`, and `data.avatarUrl`. Only HTTPS URLs hosted by Google (`chat.google.com`, `*.googleusercontent.com`, `*.gstatic.com`, `*.ggpht.com`) are fetched inside the page without cookies or a referrer, resized to a 128×128 PNG data URL, and sent to the background worker. The background worker validates the PNG signature, dimensions (up to 256×256), and size (up to 200 KiB as a data URL / 128 KiB decoded). On timeout (1.5 s), failure, unsupported format, or rejection by the notifications API, it falls back to the bundled `icons/icon128.png`.

### Installation (Developer Mode)

1. Open `chrome://extensions` in Chrome (or `edge://extensions` in Edge) and turn on **Developer mode**.
2. Click **Load unpacked** and select this folder.
3. Click the extension icon in the toolbar to open Settings. You can use **Send test DM notification** to check the notification and sound right away.
4. Reload any open Google Chat™ tab (`https://chat.google.com`) and make sure notifications are enabled in Google Chat™ and in your browser/OS.

### Privacy

Notification titles, bodies, and DM detection are handled entirely in memory inside your browser. No message content, settings, or personal data are collected or sent to any external server. The only network request the extension makes is fetching Google-hosted sender avatar images directly from Google (without cookies or a referrer). See [PRIVACY_POLICY.md](PRIVACY_POLICY.md) for details.

### Testing and Packaging

- Run `node test.js` to verify DM classification, localization, manifest settings, icon dimensions, branding rules, avatar URL extraction/fallbacks, data URL validation, and background retry handling.
- Run `node scripts/pack.mjs` to build a clean Chrome Web Store ZIP at `dist/dm-notifier-for-google-chat-v<version>.zip` (POSIX `/` entry paths, excluding development files such as `test.js` and `docs/`).
- See [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md) for Chrome Web Store submission notes.

### Limitations

- Only page-context JavaScript calls can be intercepted. Notifications triggered directly inside Google Chat's Service Worker, push notifications, or gRPC streams cannot be captured, so some notifications may still appear through the default browser path.
- Browser notification APIs vary by OS and configuration; sound playback, action buttons, persistence, and taskbar flashing cannot replicate every native desktop toast feature.
- Showing a sender avatar depends on the notification containing an allowed Google-hosted URL, CORS headers, a supported image format, a 1.5 s response window, page CSP / Canvas availability, and whether the OS/browser accepts data URL icons. Otherwise, the bundled icon is used.
- After reloading or closing the Google Chat™ tab, click metadata is lost and clicking cannot navigate to a specific conversation. Only same-origin navigation targets are allowed. Tag-based notification replacement and all properties of the `Notification` API are not replicated.
- Messages passed between the page and the content script are visible to scripts running on `chat.google.com`. No data is forwarded to external servers.

### Trademark Notice

Google Chat is a trademark of Google LLC. This extension is not affiliated with, endorsed by, or sponsored by Google LLC.

### License

MIT License — see [LICENSE](LICENSE). The bundled notification sound (`dm.mp3`) is an original track composed by the author.

---

## 日本語

Google Chat™ の Web 通知をブラウザー内で判定し、ダイレクトメッセージ（DM）だけ専用サウンドと強調表示で分かりやすく通知する Manifest V3 拡張機能です。`google-chat-desktop`（`main/load/load.js`・`MainWindow.xaml.cs`）を参考にしています。

表示言語はブラウザーの設定に合わせて日本語または英語に切り替わります（その他の言語では英語になります）。

### 主な機能・仕組み

- **通知のフック**: `https://chat.google.com/*` の読み込み直後に `ServiceWorkerRegistration.prototype.showNotification` と `window.Notification` を差し替え、ブラウザーの通知 API 経由で表示します。
- **DM 判定**: タイトル末尾に対応する括弧付きのスペース名がない通知を DM とみなします。タイトルか本文に除外語が含まれる場合は通常通知として扱います。括弧の組と除外語は設定画面で変更できます。
- **DM の強調通知**: DM が届くと、オフスクリーンドキュメントで同梱の `dm.mp3` を再生し（再生が終わると自動で閉じます）、消すまで残りやすい通知と **OK** ボタンを表示してウィンドウの注意を引きます。スペース通知は無音・通常表示になります。
- **クリック時の動作**: 通知をクリックすると元の Google Chat™ タブとウィンドウへ移動し、ページにクリックイベントを返します。**OK** ボタンを押すと、タブを切り替えずに通知だけを閉じます。
- **送信者アバターの表示**: 通知オプションの `icon`、`image`、`badge`、`data.icon`、`data.avatarUrl` の順にアバター URL を探します。取得対象は Google がホストする HTTPS URL（`chat.google.com`、`*.googleusercontent.com`、`*.gstatic.com`、`*.ggpht.com`）に限定し、Cookie やリファラーを送らずにページ内で取得して 128×128 の PNG（data URL）に変換します。バックグラウンド側でも PNG 署名・寸法（最大 256×256）・サイズ（data URL で 200 KiB 以下／デコード後 128 KiB 以下）を検証したうえで通知に渡し、タイムアウト（1.5 秒）・取得失敗・非対応形式・通知 API での拒否時には同梱の `icons/icon128.png` にフォールバックします。

### インストール（開発者モード）

1. Chrome では `chrome://extensions`（Edge では `edge://extensions`）を開き、**デベロッパー モード**（Edge は**開発者モード**）を有効にします。
2. **パッケージ化されていない拡張機能を読み込む**（Edge は**展開して読み込み**）からこのフォルダーを選択します。
3. ツールバーの拡張機能アイコンをクリックすると設定画面が開きます。**テスト DM 通知を送信**ボタンで、その場で通知とサウンドを確認できます。
4. すでに開いている Google Chat™ のタブ（`https://chat.google.com`）がある場合は再読み込みし、Google Chat™ 側とブラウザー／OS 側の通知許可を確認してください。

### プライバシー

通知のタイトルや本文、DM 判定の処理はすべてブラウザー内のメモリ上で完結します。メッセージ内容や設定、個人データを収集したり外部サーバーへ送信したりすることはありません。拡張機能が行う通信は、送信者のアバター画像を Google の画像ホストから直接取得するリクエスト（Cookie・リファラーなし）のみです。詳しくは [PRIVACY_POLICY.md](PRIVACY_POLICY.md) をご覧ください。

### テストとパッケージ作成

- `node test.js`: DM 判定、多言語リソース、manifest 設定、アイコン寸法、ブランド表記ルール、アバター URL の抽出とフォールバック、data URL 検証、通知再試行をまとめてテストします。
- `node scripts/pack.mjs`: Chrome Web Store 提出用の ZIP を `dist/dm-notifier-for-google-chat-v<version>.zip` に作成します（パス区切りは `/` に統一し、`test.js` や `docs/` などの開発用ファイルは除外します）。
- ストア申請時の記入ガイドは [docs/CHROME_WEB_STORE.md](docs/CHROME_WEB_STORE.md) にまとめています。

### 制約事項

- 差し替えできるのは**ページ側の JavaScript** から出る通知だけです。Google Chat の Service Worker 内から直接出される通知、プッシュ通知、gRPC 経由の通知は捕捉できないため、状況によっては通常の通知として表示されます。
- ブラウザーや OS の設定によって、音・ボタン・表示の維持・タスクバーの点滅といった挙動が異なります。ネイティブデスクトップアプリの通知を完全に再現するものではありません。
- 送信者アバターの表示は、許可対象の Google ホスト URL が通知に含まれること、CORS 応答、画像形式、応答時間（1.5 秒以内）、ページ側の CSP や Canvas の状態、さらに OS／ブラウザーが data URL アイコンに対応しているかに左右されます。条件を満たさない場合は同梱アイコンで表示します。
- 元の Google Chat™ タブを再読み込みしたり閉じたりすると、クリック時の遷移先情報が失われるため特定の会話には戻れません。遷移先は同一オリジンに限定されます。また、通知タグによる上書きや `Notification` API の全プロパティは再現していません。
- ページとコンテンツスクリプトの間でやり取りするメッセージは、Google Chat™ ページ上のスクリプトからも参照可能です。外部サーバーへの送信は行いません。

### 商標について

Google Chat は Google LLC の商標です。本拡張機能は Google LLC と提携・承認・後援されたものではありません。

### ライセンス

MIT License — 詳細は [LICENSE](LICENSE) を参照してください。同梱の通知音（`dm.mp3`）は作者自身が作曲したオリジナル音源です。
