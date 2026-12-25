const IDLE_CLOSE_MS = 3000;
let activeCount = 0;
let idleTimer = null;

function scheduleClose() {
  clearTimeout(idleTimer);
  if (activeCount > 0) return;
  idleTimer = setTimeout(() => {
    if (activeCount === 0) {
      chrome.runtime.sendMessage({ target: "background", type: "close-offscreen" }).catch(() => {});
    }
  }, IDLE_CLOSE_MS);
}

chrome.runtime.onMessage.addListener(message => {
  if (message?.target !== "offscreen" || message?.type !== "play-dm-sound") return;
  clearTimeout(idleTimer);
  activeCount += 1;

  const audio = new Audio(chrome.runtime.getURL("dm.mp3"));
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    activeCount = Math.max(0, activeCount - 1);
    scheduleClose();
  };

  audio.addEventListener("ended", done, { once: true });
  audio.addEventListener("error", done, { once: true });
  audio.play().catch(error => {
    console.error(error);
    done();
  });
});
