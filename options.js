document.documentElement.lang = chrome.i18n.getUILanguage();
document.title = chrome.i18n.getMessage("optionsTitle");
for (const element of document.querySelectorAll("[data-i18n]")) {
  element.textContent = chrome.i18n.getMessage(element.dataset.i18n);
}

const fields = ["special", "opening", "closing", "ignored"];
const elements = Object.fromEntries(fields.map(id => [id, document.getElementById(id)]));
const statusElement = document.getElementById("status");

function applySettings(settings) {
  for (const id of fields) {
    if (id === "special") elements[id].checked = Boolean(settings[id]);
    else elements[id].value = settings[id];
  }
}

chrome.storage.sync.get(DEFAULTS).then(applySettings);

document.getElementById("settings").addEventListener("submit", async event => {
  event.preventDefault();
  const settings = Object.fromEntries(
    fields.map(id => [id, id === "special" ? elements[id].checked : elements[id].value])
  );
  await chrome.storage.sync.set(settings);
  statusElement.textContent = chrome.i18n.getMessage("saved");
});

document.getElementById("reset").addEventListener("click", async () => {
  applySettings(DEFAULTS);
  await chrome.storage.sync.set(DEFAULTS);
  statusElement.textContent = chrome.i18n.getMessage("resetDone");
});

document.getElementById("test").addEventListener("click", async () => {
  try {
    const response = await chrome.runtime.sendMessage({
      target: "background",
      type: "test-notification"
    });
    if (response?.ok) {
      statusElement.textContent = chrome.i18n.getMessage("testNotificationSent");
    } else {
      statusElement.textContent = response?.error || "Error";
    }
  } catch (error) {
    statusElement.textContent = String(error);
  }
});
