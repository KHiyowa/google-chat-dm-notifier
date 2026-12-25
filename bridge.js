const MAX_ICON_DATA_URL_LENGTH = 200 * 1024;

window.addEventListener("message", event => {
  if (event.source !== window || event.origin !== location.origin ||
      event.data?.source !== "chat-dm-notifier-page") return;
  const { type, id, title, body, icon } = event.data;
  if (typeof id !== "string") return;
  if (type === "notification") {
    const message = { type, id, title, body };
    if (typeof icon === "string" && icon.length <= MAX_ICON_DATA_URL_LENGTH) message.icon = icon;
    chrome.runtime.sendMessage(message).catch(() => {});
  } else if (type === "close") {
    chrome.runtime.sendMessage({ type, id }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener(message => {
  if (message?.type === "click" || message?.type === "dismiss") {
    window.postMessage({ source: "chat-dm-notifier-extension", type: message.type, id: message.id }, location.origin);
  }
});
