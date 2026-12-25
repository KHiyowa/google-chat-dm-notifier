# Chrome Web Store Submission Guide

Chrome Web Store Developer Dashboard への申請時に使う入力内容のチートシートです。

## 1. ストア掲載情報（Listing）

- **拡張機能名**: `DM Notifier for Google Chat™`（`_locales` から自動反映。45文字以内、`Google` で始めず `for Google Chat™` 形式）
- **概要**: `_locales/en/messages.json` / `_locales/ja/messages.json` の `extensionDescription` を使用（132文字以内）
- **カテゴリ**: Productivity / Communication
- **免責事項（詳細説明の末尾に推奨）**:
  > Google Chat is a trademark of Google LLC. This extension is not affiliated with, endorsed by, or sponsored by Google LLC.
  >
  > Google Chat は Google LLC の商標です。本拡張機能は Google LLC と提携・承認・後援されたものではありません。

## 2. 単一用途の説明（Single Purpose）

> Intercept Google Chat™ web notifications locally to distinguish direct messages from space notifications and highlight direct messages with a custom bundled sound and persistent browser notifications.

（日本語参考）
> Google Chat™ の Web 通知をブラウザー内でローカルに判定し、ダイレクトメッセージ通知を専用サウンドと強調表示で分かりやすく通知します。

## 3. 権限の正当化（Permission Justifications）

### `notifications`
> Required to replace standard Google Chat™ web notifications with browser notifications that support persistent alerts (`requireInteraction`), an OK button for direct messages, and click-to-focus handling back to the originating Google Chat™ tab.

### `storage`
> Required to save user preferences (DM toggle, opening/closing brackets, and excluded words) in `chrome.storage.sync` and to temporarily map active notification IDs to their originating tab/window IDs in `chrome.storage.session` so clicks return focus to the right tab.

### `offscreen`
> Required to play the bundled local audio file (`dm.mp3`) via `HTMLAudioElement` when a direct message notification arrives, since Manifest V3 service workers cannot access DOM audio APIs. The offscreen document is created only when needed and automatically closed after playback becomes idle.

### Content Script (`https://chat.google.com/*`) & `world: "MAIN"`
> Note: `host_permissions` is intentionally omitted because content script matching is sufficient. `world: "MAIN"` is strictly required so `inject.js` can wrap `window.Notification` and `ServiceWorkerRegistration.prototype.showNotification` inside the Google Chat™ page context at `document_start`. Messages are forwarded to the isolated `bridge.js` content script via origin-checked `window.postMessage` with only `{ id, title, body }` or `{ id, title, body, icon }` (and `{ id }` for close events). `icon` is a 128×128 PNG data URL generated in the page from a Google-hosted avatar URL; `background.js` validates its PNG signature, dimensions (max 256×256), and size (max 200 KiB data URL / 128 KiB decoded) before using it as the notification icon, and falls back to the bundled icon on any failure. No remote code is loaded or executed.

### Avatar images (no additional permission)
> Google Chat™ notification options may include an avatar URL hosted by Google (`chat.google.com`, `*.googleusercontent.com`, `*.gstatic.com`, `*.ggpht.com`). `inject.js` optionally fetches that image in the page context with `credentials: "omit"` and `referrerPolicy: "no-referrer"` (same as the page displaying the avatar), resizes it to a 128×128 PNG on a canvas, and forwards the data URL. Non-HTTPS URLs, other hosts, non-image responses, and failed or timed-out requests are ignored so the bundled `icons/icon128.png` is used. No `host_permissions` are requested and no third-party hosts are contacted.

## 4. プライバシー慣行（Privacy Practices）

- **データ収集**: ユーザーデータを収集・送信しない（すべてのチェックをオフ）
- **リモートコードの使用**: いいえ（すべてローカル同梱）
- **プライバシーポリシー URL**: `PRIVACY_POLICY.md` を GitHub 等で公開した URL を設定（または専用ページ）
- **データ利用の開示チェックボックス**: 収集を行わない旨の 3 項目に同意

## 5. 審査官向けテスト手順（Notes for Reviewer）

> 1. Install the extension.
> 2. Click the extension toolbar icon (or open its Options page) to open Settings.
> 3. Click **"Send test DM notification"** to immediately trigger a sample persistent DM notification with the bundled notification sound (no Google Chat™ login required to verify notifications, `offscreen` audio playback, and OK button behavior).
> 4. Optional live test: Open `https://chat.google.com/` and send a direct message from another account to observe DM vs. space classification. Space notifications are muted and non-persistent; DM notifications play the bundled sound, remain visible until dismissed, and focus the Google Chat™ tab when clicked. If the notification options include a Google-hosted avatar URL, that avatar is shown; otherwise the bundled icon is used.
> 5. Note on `offscreen`: The offscreen document (`sound.html`) is created on demand solely with reason `AUDIO_PLAYBACK` and closes automatically 3 seconds after playback finishes.

## 6. ストア提出前チェックリスト

- [ ] `node test.js` が成功していること
- [ ] `node scripts/pack.mjs` で `dist/dm-notifier-for-google-chat-v<version>.zip` を生成し、その ZIP をアップロードすること
- [ ] ストアアイコン: `icons/icon128.png`（128x128）— オリジナルデザイン、Google Chat 公式ロゴ不使用
- [ ] スクリーンショット: 1280x800 または 640x400 を 1〜5 枚用意（設定画面・通知表示例）
- [ ] 小プロモーションタイル（任意推奨）: 440x280 PNG/JPEG
- [x] `dm.mp3` の権利確認: 作者自身のオリジナル作曲音源のため問題なし
- [ ] プライバシーポリシー URL を公開してダッシュボードに設定すること
