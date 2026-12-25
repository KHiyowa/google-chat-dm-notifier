const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { DEFAULTS, isDirectMessage } = require("./classify.js");

// DM classification tests
assert.equal(isDirectMessage("Alice", "hello", DEFAULTS), true);
for (const title of ["Alice (Room)", "Alice [Room]", "Alice 「Room」", "Alice 【Room】\u200e"]) {
  assert.equal(isDirectMessage(title, "hello", DEFAULTS), false, title);
}
assert.equal(isDirectMessage("Alice ()", "hello", DEFAULTS), true);
assert.equal(isDirectMessage("Alice", "Reacted to this", { ...DEFAULTS, ignored: "反応、REACTED" }), false);
assert.equal(isDirectMessage("Alice", "hello", { ...DEFAULTS, special: false }), false);
assert.equal(isDirectMessage("Alice (Room)", "", { ...DEFAULTS, opening: "", closing: "" }), false);

// Locale consistency and CWS branding/length checks
const en = require("./_locales/en/messages.json");
const ja = require("./_locales/ja/messages.json");
assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
for (const [key, value] of Object.entries(ja)) {
  assert.ok(value.message && en[key].message, `Missing translation: ${key}`);
}
for (const [lang, messages] of [["en", en], ["ja", ja]]) {
  const name = messages.extensionName.message;
  const desc = messages.extensionDescription.message;
  assert.ok(name.length <= 45, `${lang} extensionName exceeds 45 chars: ${name.length}`);
  assert.ok(desc.length <= 132, `${lang} extensionDescription exceeds 132 chars: ${desc.length}`);
  assert.ok(!/^Google\b/i.test(name), `${lang} extensionName must not start with "Google": ${name}`);
  assert.ok(name.includes("for Google Chat™"), `${lang} extensionName must include "for Google Chat™": ${name}`);
}

// Manifest checks for CWS compliance
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8"));
assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.host_permissions, undefined, "host_permissions should be omitted when content_scripts.matches suffices");
assert.ok(manifest.minimum_chrome_version, "minimum_chrome_version must be specified");
assert.ok(manifest.action, "action must be defined");
assert.ok(manifest.options_ui?.page, "options_ui.page must be defined");
assert.equal(fs.existsSync(path.join(__dirname, manifest.background.service_worker)), true);
assert.equal(fs.existsSync(path.join(__dirname, manifest.options_ui.page)), true);
for (const cs of manifest.content_scripts) {
  for (const scriptPath of cs.js) {
    assert.equal(fs.existsSync(path.join(__dirname, scriptPath)), true, `Missing content script: ${scriptPath}`);
  }
}

// Legacy Google Chat icon must not exist
assert.equal(fs.existsSync(path.join(__dirname, "icon.png")), false, "Legacy icon.png must be removed");

// PNG IHDR size check helper
function readPngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.deepEqual(buf.subarray(0, 8), sig, `${filePath} is not a valid PNG`);
  assert.equal(buf.toString("ascii", 12, 16), "IHDR", `${filePath} missing IHDR chunk`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

for (const size of ["16", "32", "48", "128"]) {
  const iconRel = manifest.icons?.[size];
  assert.ok(iconRel, `Missing manifest.icons["${size}"]`);
  const iconAbs = path.join(__dirname, iconRel);
  assert.equal(fs.existsSync(iconAbs), true, `Missing icon file: ${iconRel}`);
  const actual = readPngSize(iconAbs);
  assert.equal(actual.width, Number(size), `${iconRel} width mismatch`);
  assert.equal(actual.height, Number(size), `${iconRel} height mismatch`);
}

for (const size of ["16", "32"]) {
  const iconRel = manifest.action.default_icon?.[size];
  assert.ok(iconRel, `Missing manifest.action.default_icon["${size}"]`);
  const actual = readPngSize(path.join(__dirname, iconRel));
  assert.equal(actual.width, Number(size), `${iconRel} action icon width mismatch`);
  assert.equal(actual.height, Number(size), `${iconRel} action icon height mismatch`);
}

// Runtime files for avatar notifications
assert.equal(fs.existsSync(path.join(__dirname, "avatar.js")), true, "Missing avatar.js");
assert.ok(
  fs.readFileSync(path.join(__dirname, "background.js"), "utf8").includes('importScripts("classify.js", "avatar.js")'),
  "background.js must load avatar.js"
);
assert.ok(
  fs.readFileSync(path.join(__dirname, "scripts/pack.mjs"), "utf8").includes('"avatar.js"'),
  "pack.mjs must include avatar.js"
);

// Avatar icon data URL validation (background trust boundary)
const { MAX_ICON_DATA_URL_LENGTH, isValidIconDataUrl } = require("./avatar.js");

function makePng(width, height, totalBytes = 64) {
  const buf = Buffer.alloc(totalBytes);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  if (totalBytes >= 24) {
    buf.writeUInt32BE(13, 8);
    buf.write("IHDR", 12, "ascii");
    buf.writeUInt32BE(width, 16);
    buf.writeUInt32BE(height, 20);
  }
  return buf;
}
function pngDataUrl(width, height, totalBytes = 64) {
  return `data:image/png;base64,${makePng(width, height, totalBytes).toString("base64")}`;
}

const validPngDataUrl = pngDataUrl(128, 128);
assert.equal(isValidIconDataUrl(validPngDataUrl), true, "valid 128x128 PNG data URL should be accepted");
assert.equal(isValidIconDataUrl(pngDataUrl(1, 1)), true, "valid 1x1 PNG data URL should be accepted");
assert.equal(isValidIconDataUrl(pngDataUrl(256, 256)), true, "256px PNG data URL should be accepted");
assert.equal(isValidIconDataUrl(pngDataUrl(257, 128)), false, "PNG wider than 256px must be rejected");
assert.equal(isValidIconDataUrl(pngDataUrl(128, 257)), false, "PNG taller than 256px must be rejected");
assert.equal(isValidIconDataUrl(pngDataUrl(0, 128)), false, "zero-width PNG must be rejected");
assert.equal(isValidIconDataUrl(`data:image/jpeg;base64,${makePng(128, 128).toString("base64")}`), false, "non-PNG MIME type must be rejected");
assert.equal(isValidIconDataUrl(`data:image/png;base64,${Buffer.alloc(64, 0x41).toString("base64")}`), false, "PNG with invalid signature must be rejected");
assert.equal(isValidIconDataUrl("data:image/svg+xml;base64,PHN2Zz4="), false, "SVG data URL must be rejected");
assert.equal(isValidIconDataUrl("data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4="), false, "HTML data URL must be rejected");
assert.equal(isValidIconDataUrl(`${validPngDataUrl}A`), false, "base64 with length % 4 == 1 must be rejected");
assert.equal(isValidIconDataUrl(`${validPngDataUrl}\n`), false, "data URL with trailing newline must be rejected");
assert.equal(isValidIconDataUrl(`${validPngDataUrl.slice(0, -1)}!`), false, "data URL with invalid base64 characters must be rejected");
assert.equal(isValidIconDataUrl(pngDataUrl(128, 128, 129 * 1024)), false, "PNG larger than 128 KiB decoded must be rejected");
assert.equal(isValidIconDataUrl(`data:image/png;base64,${"A".repeat(MAX_ICON_DATA_URL_LENGTH)}`), false, "data URL longer than limit must be rejected");
assert.equal(isValidIconDataUrl(""), false, "empty string must be rejected");
assert.equal(isValidIconDataUrl(null), false, "null must be rejected");
assert.equal(isValidIconDataUrl(undefined), false, "undefined must be rejected");
assert.equal(isValidIconDataUrl({ icon: validPngDataUrl }), false, "object must be rejected");

// inject.js / bridge.js / background.js behavior tests with mocked browser APIs
const vm = require("node:vm");

async function waitFor(predicate, message, timeout = 1500) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeout) throw new Error(`Timed out: ${message}`);
    await new Promise(resolve => setTimeout(resolve, 5));
  }
}

function okAvatarResponse(options = {}) {
  const url = options.url || "https://lh3.googleusercontent.com/a/avatar=s128-c";
  const contentType = options.contentType === undefined ? "image/png" : options.contentType;
  return {
    ok: options.ok === undefined ? true : options.ok,
    url,
    headers: { get: name => name.toLowerCase() === "content-type" ? contentType : null },
    blob: async () => ({ size: options.size || 100, type: options.blobType === undefined ? contentType : options.blobType })
  };
}

function createInjectEnv(options = {}) {
  const posted = [];
  const fetchCalls = [];
  const canvasDataUrl = options.canvasDataUrl || validPngDataUrl;
  class OriginalNotification {
    static get permission() { return "granted"; }
    static requestPermission() { return Promise.resolve("granted"); }
  }
  const sandbox = {
    URL, Map, Promise, String, Number, Math, Date,
    setTimeout, clearTimeout, AbortController, EventTarget, Event,
    location: { href: "https://chat.google.com/u/0/chat", origin: "https://chat.google.com" },
    navigator: {},
    Notification: OriginalNotification,
    fetch: async (url, init) => {
      fetchCalls.push({ url, init });
      return options.fetchImpl ? options.fetchImpl(url, init) : okAvatarResponse({ url });
    },
    createImageBitmap: options.createImageBitmapImpl || (async () => ({ width: 256, height: 256, close() {} })),
    document: {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage() {} }),
        toDataURL: () => canvasDataUrl
      })
    }
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.postMessage = (message, origin) => posted.push({ message, origin });
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "inject.js"), "utf8"), sandbox, { filename: "inject.js" });
  return { sandbox, posted, fetchCalls };
}

async function testInject() {
  const avatarUrl = "https://lh3.googleusercontent.com/a/avatar=s128-c";

  // options.icon を取得し、許可済みホストから credentials/referrer なしで取得して data URL を送る
  {
    const env = createInjectEnv();
    const item = new env.sandbox.Notification("Alice", { body: "hello", icon: avatarUrl });
    await waitFor(() => env.posted.length === 1, "notification with icon");
    const { message, origin } = env.posted[0];
    assert.equal(origin, "https://chat.google.com");
    assert.equal(message.source, "chat-dm-notifier-page");
    assert.equal(message.type, "notification");
    assert.equal(message.title, "Alice");
    assert.equal(message.body, "hello");
    assert.equal(message.icon, validPngDataUrl);
    assert.equal(env.fetchCalls.length, 1);
    assert.equal(env.fetchCalls[0].url, avatarUrl);
    assert.equal(env.fetchCalls[0].init.mode, "cors");
    assert.equal(env.fetchCalls[0].init.credentials, "omit");
    assert.equal(env.fetchCalls[0].init.referrerPolicy, "no-referrer");
    assert.ok(env.fetchCalls[0].init.signal, "fetch should have an abort signal");
    item.close();
  }

  // 参考アプリと同じ抽出順（icon > image > badge > data.icon > data.avatarUrl）
  const candidates = [
    ["icon", { icon: avatarUrl }, avatarUrl],
    ["image", { image: avatarUrl }, avatarUrl],
    ["badge", { badge: avatarUrl }, avatarUrl],
    ["data.icon", { data: { icon: avatarUrl } }, avatarUrl],
    ["data.avatarUrl", { data: { avatarUrl } }, avatarUrl],
    ["icon priority", { icon: avatarUrl, image: "https://lh3.googleusercontent.com/a/other", data: { avatarUrl: "https://lh3.googleusercontent.com/a/third" } }, avatarUrl],
    ["skip disallowed candidate", { icon: "data:image/png;base64,AAAA", data: { avatarUrl } }, avatarUrl]
  ];
  for (const [label, opts, expectedUrl] of candidates) {
    const env = createInjectEnv();
    new env.sandbox.Notification("Alice", { body: "hello", ...opts });
    await waitFor(() => env.posted.length === 1, `notification for ${label}`);
    assert.equal(env.fetchCalls.length, 1, `${label} should trigger one fetch`);
    assert.equal(env.fetchCalls[0].url, expectedUrl, `${label} extraction order`);
    assert.equal(env.posted[0].message.icon, validPngDataUrl, `${label} icon data URL`);
  }

  // 取得失敗・非 2xx・不適切な Content-Type・リダイレクト先の不許可ホストはアイコンなし（同梱アイコンへフォールバック）
  const failureCases = [
    ["network error", { fetchImpl: async () => { throw new Error("network"); } }],
    ["HTTP 404", { fetchImpl: async url => okAvatarResponse({ url, ok: false }) }],
    ["HTML content", { fetchImpl: async url => okAvatarResponse({ url, contentType: "text/html", blobType: "text/html" }) }],
    ["redirect to disallowed host", { fetchImpl: async () => okAvatarResponse({ url: "https://evil.example/avatar.png" }) }],
    ["oversized download", { fetchImpl: async url => okAvatarResponse({ url, size: 3 * 1024 * 1024 }) }],
    ["createImageBitmap failure", { createImageBitmapImpl: async () => { throw new Error("decode"); } }],
    ["canvas returns non-PNG", { canvasDataUrl: "data:image/jpeg;base64,AAAA" }],
    ["canvas returns oversized data URL", { canvasDataUrl: `data:image/png;base64,${"A".repeat(MAX_ICON_DATA_URL_LENGTH + 10)}` }]
  ];
  for (const [label, opts] of failureCases) {
    const env = createInjectEnv(opts);
    new env.sandbox.Notification("Alice", { body: "hello", icon: avatarUrl });
    await waitFor(() => env.posted.length === 1, `fallback notification for ${label}`);
    assert.equal(env.fetchCalls.length, 1, `${label} should attempt fetch`);
    assert.equal(Object.prototype.hasOwnProperty.call(env.posted[0].message, "icon"), false, `${label} must omit icon`);
    assert.equal(env.posted[0].message.title, "Alice");
    assert.equal(env.posted[0].message.body, "hello");
  }

  // 許可した Google ホスト以外の URL や非 HTTPS・data URL は取得しない
  const disallowedUrls = [
    "https://evil.example/avatar.png",
    "http://lh3.googleusercontent.com/a/avatar.png",
    "https://lh3.googleusercontent.com.evil.example/a/avatar.png",
    "https://user:pass@lh3.googleusercontent.com/a/avatar.png",
    "data:image/png;base64,AAAA",
    "javascript:alert(1)"
  ];
  for (const url of disallowedUrls) {
    const env = createInjectEnv();
    new env.sandbox.Notification("Alice", { body: "hello", icon: url });
    await waitFor(() => env.posted.length === 1, `disallowed icon ${url}`);
    assert.equal(env.fetchCalls.length, 0, `must not fetch ${url}`);
    assert.equal(Object.prototype.hasOwnProperty.call(env.posted[0].message, "icon"), false, `${url} must be dropped`);
  }

  // 相対 URL は chat.google.com オリジンとして解決される
  {
    const env = createInjectEnv({
      fetchImpl: async url => okAvatarResponse({ url })
    });
    new env.sandbox.Notification("Alice", { body: "hello", image: "/u/0/avatar?s=128" });
    await waitFor(() => env.posted.length === 1, "relative avatar URL");
    assert.equal(env.fetchCalls.length, 1);
    assert.equal(env.fetchCalls[0].url, "https://chat.google.com/u/0/avatar?s=128");
    assert.equal(env.posted[0].message.icon, validPngDataUrl);
  }

  // アバターなし通知は従来どおり同期的に送信され fetch しない
  {
    const env = createInjectEnv();
    new env.sandbox.Notification("Alice", { body: "hello" });
    assert.equal(env.posted.length, 1, "notification without icon should be posted synchronously");
    assert.equal(Object.prototype.hasOwnProperty.call(env.posted[0].message, "icon"), false);
    assert.equal(env.fetchCalls.length, 0);
  }

  // 同じアバター URL はキャッシュして再取得しない
  {
    const env = createInjectEnv();
    new env.sandbox.Notification("Alice", { body: "1", icon: avatarUrl });
    await waitFor(() => env.posted.length === 1, "first cached notification");
    new env.sandbox.Notification("Bob", { body: "2", icon: avatarUrl });
    await waitFor(() => env.posted.length === 2, "second cached notification");
    assert.equal(env.fetchCalls.length, 1, "avatar URL should be cached");
    assert.equal(env.posted[0].message.icon, validPngDataUrl);
    assert.equal(env.posted[1].message.icon, validPngDataUrl);
  }

  // 取得完了前に close() された通知は後から通知メッセージを送らない
  {
    let resolveFetch;
    const pendingFetch = new Promise(resolve => { resolveFetch = resolve; });
    const env = createInjectEnv({ fetchImpl: () => pendingFetch });
    const item = new env.sandbox.Notification("Alice", { body: "hello", icon: avatarUrl });
    item.close();
    assert.equal(env.posted.length, 1);
    assert.equal(env.posted[0].message.type, "close");
    resolveFetch(okAvatarResponse());
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(env.posted.length, 1, "closed-before-load notification must not be posted");
  }

  // document_start 後にページ側で window.fetch が上書きされても退避した nativeFetch を使う
  {
    const env = createInjectEnv();
    let overriddenCalled = false;
    env.sandbox.fetch = async () => {
      overriddenCalled = true;
      throw new Error("page fetch override should not be used");
    };
    env.sandbox.window.fetch = env.sandbox.fetch;
    new env.sandbox.Notification("Alice", { body: "hello", icon: avatarUrl });
    await waitFor(() => env.posted.length === 1, "notification using captured nativeFetch");
    assert.equal(overriddenCalled, false, "overridden window.fetch must not be called");
    assert.equal(env.fetchCalls.length, 1, "captured nativeFetch should be called once");
    assert.equal(env.posted[0].message.icon, validPngDataUrl);
  }
}

function createBridgeEnv() {
  const listeners = [];
  const sent = [];
  let extensionListener = null;
  const sandbox = {
    location: { origin: "https://chat.google.com" },
    chrome: {
      runtime: {
        sendMessage: message => { sent.push(message); return Promise.resolve(); },
        onMessage: { addListener: fn => { extensionListener = fn; } }
      }
    }
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = (type, fn) => { if (type === "message") listeners.push(fn); };
  sandbox.window.postMessage = () => {};
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "bridge.js"), "utf8"), sandbox, { filename: "bridge.js" });
  const windowRef = vm.runInContext("window", sandbox);
  return { sandbox, windowRef, listeners, sent, getExtensionListener: () => extensionListener };
}

function testBridge() {
  const env = createBridgeEnv();
  const listener = env.listeners[0];
  assert.ok(listener, "bridge must register a message listener");

  listener({
    source: env.windowRef,
    origin: "https://chat.google.com",
    data: { source: "chat-dm-notifier-page", type: "notification", id: "1", title: "Alice", body: "hello", icon: validPngDataUrl }
  });
  assert.equal(env.sent.length, 1);
  assert.equal(env.sent[0].icon, validPngDataUrl);
  assert.equal(env.sent[0].title, "Alice");
  assert.equal(env.sent[0].body, "hello");

  const oversized = `data:image/png;base64,${"A".repeat(MAX_ICON_DATA_URL_LENGTH + 10)}`;
  listener({
    source: env.windowRef,
    origin: "https://chat.google.com",
    data: { source: "chat-dm-notifier-page", type: "notification", id: "2", title: "Bob", body: "hi", icon: oversized }
  });
  assert.equal(env.sent.length, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(env.sent[1], "icon"), false, "bridge must drop oversized icon");

  listener({
    source: env.windowRef,
    origin: "https://chat.google.com",
    data: { source: "chat-dm-notifier-page", type: "notification", id: "3", title: "Carol", body: "hi", icon: { forged: true } }
  });
  assert.equal(env.sent.length, 3);
  assert.equal(Object.prototype.hasOwnProperty.call(env.sent[2], "icon"), false, "bridge must drop non-string icon");

  // 別オリジン・別ソースは無視する
  listener({
    source: {},
    origin: "https://chat.google.com",
    data: { source: "chat-dm-notifier-page", type: "notification", id: "4", title: "Mallory", body: "hi", icon: validPngDataUrl }
  });
  listener({
    source: env.windowRef,
    origin: "https://evil.example",
    data: { source: "chat-dm-notifier-page", type: "notification", id: "5", title: "Mallory", body: "hi", icon: validPngDataUrl }
  });
  assert.equal(env.sent.length, 3, "bridge must ignore other sources/origins");
}

function createBackgroundEnv(options = {}) {
  const attempts = [];
  const session = new Map();
  const windowUpdates = [];
  const soundMessages = [];
  const errors = [];
  let messageListener = null;
  const sandbox = {
    URL, Promise, Map, String, Number, Boolean, Date, Math,
    atob: globalThis.atob,
    console: { error: (...args) => errors.push(args), log: () => {} },
    chrome: {
      runtime: {
        id: "extension-id",
        getURL: resource => `chrome-extension://extension-id/${resource}`,
        getContexts: async () => [{ contextType: "OFFSCREEN_DOCUMENT" }],
        sendMessage: async message => { soundMessages.push(message); },
        onMessage: { addListener: fn => { messageListener = fn; } }
      },
      action: { onClicked: { addListener() {} } },
      notifications: {
        create: async (key, notificationOptions) => {
          attempts.push({ key, options: notificationOptions });
          if (options.createImpl) return options.createImpl(key, notificationOptions, attempts.length);
          return key;
        },
        clear: async () => true,
        onClicked: { addListener() {} },
        onButtonClicked: { addListener() {} },
        onClosed: { addListener() {} }
      },
      storage: {
        sync: { get: async defaults => defaults },
        session: {
          set: async object => { for (const [key, value] of Object.entries(object)) session.set(key, value); },
          remove: async key => { session.delete(key); },
          get: async key => ({ [key]: session.get(key) })
        }
      },
      offscreen: {
        createDocument: async () => {},
        closeDocument: async () => {},
        hasDocument: async () => true
      },
      windows: { update: async (windowId, updateInfo) => { windowUpdates.push({ windowId, updateInfo }); } },
      tabs: { sendMessage: async () => {} },
      i18n: { getMessage: key => key }
    }
  };
  sandbox.self = sandbox;
  sandbox.importScripts = (...files) => {
    for (const file of files) {
      vm.runInContext(fs.readFileSync(path.join(__dirname, file), "utf8"), sandbox, { filename: file });
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "background.js"), "utf8"), sandbox, { filename: "background.js" });
  return { attempts, session, windowUpdates, soundMessages, errors, sandbox, messageListener: () => messageListener };
}

const chatSender = { id: "extension-id", tab: { id: 7, windowId: 3 }, origin: "https://chat.google.com" };

async function sendBackgroundNotification(env, message) {
  const listener = env.messageListener();
  assert.ok(listener, "background must register onMessage listener");
  listener({ type: "notification", id: "n1", title: "Alice", body: "hello", ...message }, chatSender, () => {});
}

async function testBackground() {
  // 有効なアイコン data URL はそのまま通知に使われ、DM の強調設定も維持される
  {
    const env = createBackgroundEnv();
    await sendBackgroundNotification(env, { icon: validPngDataUrl });
    await waitFor(() => env.attempts.length === 1, "notification create");
    assert.equal(env.attempts[0].key, "chat-dm:7:n1");
    assert.equal(env.attempts[0].options.iconUrl, validPngDataUrl);
    assert.equal(env.attempts[0].options.requireInteraction, true);
    assert.equal(env.attempts[0].options.buttons.length, 1);
    assert.equal(env.attempts[0].options.buttons[0].title, "notificationOk");
    assert.equal(env.session.has("chat-dm:7:n1"), true);
    await waitFor(() => env.soundMessages.length === 1, "DM sound");
    assert.equal(env.soundMessages[0].target, "offscreen");
    assert.equal(env.soundMessages[0].type, "play-dm-sound");
  }

  // 通知 API が data URL を拒否したら同梱アイコンで 1 回だけ再試行する
  {
    const env = createBackgroundEnv({
      createImpl: async (key, notificationOptions) => {
        if (notificationOptions.iconUrl.startsWith("data:")) throw new Error("icon rejected");
        return key;
      }
    });
    await sendBackgroundNotification(env, { icon: validPngDataUrl });
    await waitFor(() => env.attempts.length === 2, "fallback create");
    assert.equal(env.attempts[0].options.iconUrl, validPngDataUrl);
    assert.equal(env.attempts[1].options.iconUrl, "icons/icon128.png");
    assert.equal(env.session.has("chat-dm:7:n1"), true, "session entry must remain after fallback success");
  }

  // 不正な icon（ページから偽装された data URL など）は最初から同梱アイコンだけを使う
  for (const icon of ["data:image/png;base64,AAAA", "https://lh3.googleusercontent.com/a/avatar", "data:image/svg+xml;base64,PHN2Zz4="]) {
    const env = createBackgroundEnv();
    await sendBackgroundNotification(env, { icon });
    await waitFor(() => env.attempts.length === 1, "bundled icon create");
    assert.equal(env.attempts[0].options.iconUrl, "icons/icon128.png", `invalid icon must be ignored: ${icon}`);
  }

  // 再試行も失敗した場合はセッションエントリを残さない（既存のエラー処理を維持）
  {
    const env = createBackgroundEnv({
      createImpl: async () => { throw new Error("notifications unavailable"); }
    });
    await sendBackgroundNotification(env, { icon: validPngDataUrl });
    await waitFor(() => env.attempts.length === 2 && env.session.size === 0, "failure cleanup");
    assert.equal(env.errors.length > 0, true, "failure should be logged");
  }

  // 通常通知（スペース）でもアバターを使い、DM 用のボタン・強調・サウンドは付けない
  {
    const env = createBackgroundEnv();
    await sendBackgroundNotification(env, { title: "Alice (Room)", icon: validPngDataUrl });
    await waitFor(() => env.attempts.length === 1, "space notification create");
    assert.equal(env.attempts[0].options.iconUrl, validPngDataUrl);
    assert.equal(env.attempts[0].options.requireInteraction, false);
    assert.equal(Object.prototype.hasOwnProperty.call(env.attempts[0].options, "buttons"), false);
    assert.equal(env.soundMessages.length, 0);
  }
}

(async () => {
  await testInject();
  testBridge();
  await testBackground();
  console.log("DM classification, avatar notification, and Chrome Web Store compliance tests passed");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
