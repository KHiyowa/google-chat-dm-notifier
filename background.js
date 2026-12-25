importScripts("classify.js", "avatar.js");

const PREFIX = "chat-dm:";
const NOTIFICATION_ICON = "icons/icon128.png";
const OFFSCREEN_URL = "sound.html";
const OFFSCREEN_JUSTIFICATION =
  "Play a local notification sound via HTMLAudioElement when a direct message arrives, because MV3 service workers do not have DOM audio APIs.";

let creatingOffscreen;

async function hasOffscreenDocument() {
  if (typeof chrome.runtime.getContexts === "function") {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
    });
    return contexts.length > 0;
  }
  return chrome.offscreen.hasDocument();
}

async function ensureOffscreenDocument() {
  if (await hasOffscreenDocument()) return;
  creatingOffscreen ||= chrome.offscreen.createDocument({
    url: OFFSCREEN_URL,
    reasons: ["AUDIO_PLAYBACK"],
    justification: OFFSCREEN_JUSTIFICATION
  }).finally(() => { creatingOffscreen = null; });
  await creatingOffscreen;
}

async function playSound() {
  await ensureOffscreenDocument();
  try {
    await chrome.runtime.sendMessage({ target: "offscreen", type: "play-dm-sound" });
  } catch (_) {
    // オフスクリーンドキュメントが送信直前に閉じられた場合は 1 回だけ再作成して再送する。
    await ensureOffscreenDocument();
    await chrome.runtime.sendMessage({ target: "offscreen", type: "play-dm-sound" });
  }
}

function isFromGoogleChat(sender) {
  if (sender.origin) return sender.origin === "https://chat.google.com";
  return Boolean(sender.url?.startsWith("https://chat.google.com/"));
}

chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) return;

  if (!sender.tab) {
    if (message?.target === "background" && message?.type === "close-offscreen") {
      if (!creatingOffscreen) {
        chrome.offscreen.closeDocument().catch(() => {});
      }
      return;
    }
    if (
      message?.target === "background" &&
      message?.type === "test-notification" &&
      sender.url === chrome.runtime.getURL("options.html")
    ) {
      handleTestNotification()
        .then(() => sendResponse({ ok: true }))
        .catch(error => {
          console.error(error);
          sendResponse({ ok: false, error: String(error) });
        });
      return true;
    }
    return;
  }

  if (!isFromGoogleChat(sender)) return;
  if (message?.type === "notification") {
    handleNotification(message, sender).catch(console.error);
  } else if (message?.type === "close" && typeof message.id === "string") {
    const key = PREFIX + sender.tab.id + ":" + message.id;
    chrome.notifications.clear(key);
    chrome.storage.session.remove(key);
  }
});

async function handleTestNotification() {
  const key = `${PREFIX}test:${Date.now()}`;
  await chrome.notifications.create(key, {
    type: "basic",
    iconUrl: NOTIFICATION_ICON,
    title: chrome.i18n.getMessage("testNotificationTitle"),
    message: chrome.i18n.getMessage("testNotificationBody"),
    silent: true,
    requireInteraction: true,
    buttons: [{ title: chrome.i18n.getMessage("notificationOk") }]
  });
  await playSound();
}

async function createNotification(key, options, icon) {
  // inject.js がページ内で取得・PNG 化した data URL だけを採用する（リモート URL は通知 API に渡さない）。
  if (isValidIconDataUrl(icon)) {
    try {
      return await chrome.notifications.create(key, { ...options, iconUrl: icon });
    } catch (_) {
      // 通知 API がデータ URL のアイコンを受け付けられない場合は同梱アイコンへフォールバックする。
    }
  }
  return chrome.notifications.create(key, { ...options, iconUrl: NOTIFICATION_ICON });
}

async function handleNotification(message, sender) {
  if (typeof message.id !== "string" || typeof message.title !== "string" ||
      typeof message.body !== "string") return;
  const settings = await chrome.storage.sync.get(DEFAULTS);
  const dm = isDirectMessage(message.title, message.body, settings);
  const key = PREFIX + sender.tab.id + ":" + message.id;
  await chrome.storage.session.set({
    [key]: { tabId: sender.tab.id, windowId: sender.tab.windowId, id: message.id }
  });
  try {
    await createNotification(key, {
      type: "basic",
      title: message.title,
      message: message.body || " ",
      silent: true,
      requireInteraction: dm,
      ...(dm ? { buttons: [{ title: chrome.i18n.getMessage("notificationOk") }] } : {})
    }, message.icon);
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
  if (dm) {
    chrome.windows.update(sender.tab.windowId, { drawAttention: true }).catch(() => {});
    playSound().catch(console.error);
  }
}

async function finish(key, type, focus) {
  if (!key.startsWith(PREFIX)) return;
  const item = (await chrome.storage.session.get(key))[key];
  await chrome.storage.session.remove(key);
  if (!item) return;
  if (focus) {
    await chrome.windows.update(item.windowId, { focused: true, drawAttention: false }).catch(() => {});
    await chrome.tabs.update(item.tabId, { active: true }).catch(() => {});
  }
  await chrome.tabs.sendMessage(item.tabId, { type, id: item.id }).catch(() => {});
}

chrome.notifications.onClicked.addListener(key => {
  finish(key, "click", true).then(() => chrome.notifications.clear(key)).catch(console.error);
});
chrome.notifications.onButtonClicked.addListener(key => {
  finish(key, "dismiss", false).then(() => chrome.notifications.clear(key)).catch(console.error);
});
chrome.notifications.onClosed.addListener(key => {
  finish(key, "dismiss", false).catch(console.error);
});
