(() => {
  if (window.__chatDmNotifierInstalled) return;
  window.__chatDmNotifierInstalled = true;
  const MAX_PENDING = 100;
  const pending = new Map();
  const nativeFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;
  let serial = 0;

  // 通知アイコンに使うアバター画像の制限。
  // ページ（chat.google.com）のコンテキストで取得し、128x128 PNG の data URL に変換して送る。
  // MV3 のサービスワーカーには DOM / Canvas がなく、ホスト権限も追加したくないため。
  const AVATAR_SIZE = 128;
  const AVATAR_FETCH_TIMEOUT_MS = 1500;
  const MAX_AVATAR_DOWNLOAD_BYTES = 2 * 1024 * 1024;
  const MAX_AVATAR_DATA_URL_LENGTH = 200 * 1024;
  const MAX_AVATAR_CACHE = 16;
  const AVATAR_HOSTS = ["googleusercontent.com", "gstatic.com", "ggpht.com"];
  const AVATAR_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
  const avatarCache = new Map();

  function isAllowedAvatarUrl(value) {
    if (typeof value !== "string" || !value || value.length > 2048) return false;
    let url;
    try {
      url = new URL(value, location.href);
    } catch (_) {
      return false;
    }
    if (url.protocol !== "https:") return false;
    if (url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    return host === "chat.google.com" ||
      AVATAR_HOSTS.some(domain => host === domain || host.endsWith("." + domain));
  }

  function extractIconUrl(options) {
    if (!options || typeof options !== "object") return null;
    const candidates = [options.icon, options.image, options.badge];
    const data = options.data && typeof options.data === "object" ? options.data : null;
    if (data) candidates.push(data.icon, data.avatarUrl);
    for (const candidate of candidates) {
      if (typeof candidate === "string" && isAllowedAvatarUrl(candidate)) return candidate;
    }
    return null;
  }

  function allowedMimeType(value) {
    const type = String(value || "").split(";")[0].trim().toLowerCase();
    return AVATAR_MIME_TYPES.includes(type) ? type : "";
  }

  async function toAvatarDataUrl(blob, mime) {
    if (!blob || blob.size <= 0 || blob.size > MAX_AVATAR_DOWNLOAD_BYTES) return null;
    if (!allowedMimeType(mime)) return null;
    if (typeof createImageBitmap !== "function" || typeof document === "undefined") return null;
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } catch (_) {
      return null;
    }
    try {
      const width = Number(bitmap.width) || 0;
      const height = Number(bitmap.height) || 0;
      if (width <= 0 || height <= 0) return null;
      const canvas = document.createElement("canvas");
      canvas.width = AVATAR_SIZE;
      canvas.height = AVATAR_SIZE;
      const context = canvas.getContext && canvas.getContext("2d");
      if (!context) return null;
      const side = Math.min(width, height);
      context.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
      const dataUrl = canvas.toDataURL("image/png");
      if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/png;base64,") ||
          dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) return null;
      return dataUrl;
    } catch (_) {
      return null;
    } finally {
      if (typeof bitmap.close === "function") bitmap.close();
    }
  }

  async function fetchAvatarDataUrl(iconUrl) {
    if (!nativeFetch || !isAllowedAvatarUrl(iconUrl)) return null;
    let url;
    try {
      url = new URL(iconUrl, location.href);
    } catch (_) {
      return null;
    }
    url.hash = "";
    const href = url.href;
    if (avatarCache.has(href)) return avatarCache.get(href);

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), AVATAR_FETCH_TIMEOUT_MS) : null;
    try {
      // 認証情報・リファラーを送らず、許可した Google ホストの画像だけを取得する。
      const response = await nativeFetch(href, {
        mode: "cors",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        ...(controller ? { signal: controller.signal } : {})
      });
      if (!response || !response.ok) return null;
      if (response.url && !isAllowedAvatarUrl(response.url)) return null;
      const headerType = response.headers && typeof response.headers.get === "function"
        ? response.headers.get("content-type") : "";
      const headerMime = allowedMimeType(headerType);
      if (headerType && !headerMime) return null;
      const blob = await response.blob();
      if (!blob || blob.size <= 0 || blob.size > MAX_AVATAR_DOWNLOAD_BYTES) return null;
      const blobMime = allowedMimeType(blob.type) || headerMime;
      if (!blobMime) return null;
      const dataUrl = await toAvatarDataUrl(blob, blobMime);
      if (!dataUrl) return null;
      avatarCache.set(href, dataUrl);
      if (avatarCache.size > MAX_AVATAR_CACHE) {
        const oldest = avatarCache.keys().next().value;
        if (oldest !== undefined) avatarCache.delete(oldest);
      }
      return dataUrl;
    } catch (_) {
      return null;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  function sendNotificationMessage(payload) {
    window.postMessage({
      source: "chat-dm-notifier-page",
      ...payload
    }, location.origin);
  }

  function forward(title, options, instance) {
    const opts = options && typeof options === "object" ? options : {};
    const id = `${Date.now()}-${++serial}`;
    pending.set(id, { data: opts.data === undefined ? opts : opts.data, instance });
    if (pending.size > MAX_PENDING) {
      const oldest = pending.keys().next().value;
      if (oldest !== undefined) pending.delete(oldest);
    }
    const base = {
      type: "notification",
      id,
      title: String(title || "Google Chat"),
      body: String(opts.body || "")
    };
    const iconUrl = extractIconUrl(opts);
    if (!iconUrl) {
      sendNotificationMessage(base);
      return;
    }
    // 取得に失敗・タイムアウトした場合は icon を付けずに送り、拡張機能同梱アイコンへフォールバックさせる。
    fetchAvatarDataUrl(iconUrl).then(icon => {
      if (!pending.has(id)) return;
      sendNotificationMessage(icon ? { ...base, icon } : base);
    }).catch(() => {
      if (!pending.has(id)) return;
      sendNotificationMessage(base);
    });
  }

  if (typeof ServiceWorkerRegistration !== "undefined") {
    ServiceWorkerRegistration.prototype.showNotification = function (title, options = {}) {
      forward(title, options, null);
      return Promise.resolve();
    };
  }

  const Original = window.Notification;
  if (Original) {
    class InterceptedNotification extends EventTarget {
      constructor(title, options = {}) {
        super();
        const opts = options && typeof options === "object" ? options : {};
        this.title = String(title);
        this.body = opts.body || "";
        this.tag = opts.tag || "";
        this.data = opts.data;
        this.onclick = null;
        this.onclose = null;
        forward(title, opts, this);
      }
      close() {
        for (const [id, item] of pending) {
          if (item.instance === this) {
            pending.delete(id);
            window.postMessage({ source: "chat-dm-notifier-page", type: "close", id }, location.origin);
            break;
          }
        }
      }
      static get permission() { return Original.permission; }
      static requestPermission(...args) { return Original.requestPermission(...args); }
    }
    window.Notification = InterceptedNotification;
  }

  window.addEventListener("message", event => {
    if (event.source !== window || event.origin !== location.origin ||
        event.data?.source !== "chat-dm-notifier-extension") return;
    const { id, type } = event.data;
    const item = pending.get(id);
    if (!item || !["click", "dismiss"].includes(type)) return;
    pending.delete(id);
    if (item.instance) {
      const ev = new Event(type === "click" ? "click" : "close");
      item.instance.dispatchEvent(ev);
      const handler = type === "click" ? item.instance.onclick : item.instance.onclose;
      if (typeof handler === "function") handler.call(item.instance, ev);
    } else if (navigator.serviceWorker) {
      const message = { type: type === "click" ? "notificationClick" : "notificationClose", notification: item.data };
      navigator.serviceWorker.dispatchEvent(new MessageEvent("message", { data: message, origin: location.origin }));
      if (type === "click") {
        window.postMessage(message, location.origin);
        const target = item.data?.clickAction || item.data?.url;
        if (typeof target === "string" && target) {
          try {
            const url = new URL(target, location.href);
            if (url.origin === location.origin) location.href = url.href;
          } catch (_) {}
        }
      }
    }
  });
})();
