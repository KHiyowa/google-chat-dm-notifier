const DEFAULTS = { opening: "([「【（［", closing: ")]」】）］", ignored: "", special: true };

function isDirectMessage(title, body, settings) {
  if (!settings.special) return false;
  const opening = Array.from(settings.opening);
  const closing = Array.from(settings.closing);
  const end = title.replace(/[\u200e\u200f]*$/, "");
  let room = false;
  for (let i = 0; i < Math.min(opening.length, closing.length); i++) {
    if (!end.endsWith(closing[i])) continue;
    const start = end.lastIndexOf(opening[i], end.length - closing[i].length - 1);
    if (start >= 0 && end.slice(start + opening[i].length, -closing[i].length).length > 0 &&
        !end.slice(start + opening[i].length, -closing[i].length).includes(closing[i])) {
      room = true;
      break;
    }
  }
  if (!opening.length || !closing.length) room = /\([^)]+\)[\u200e\u200f]*$/.test(title);
  const text = `${title}\n${body}`.toLowerCase();
  return !room && !settings.ignored.split(/[,、\r\n]+/).map(s => s.trim()).filter(Boolean)
    .some(word => text.includes(word.toLowerCase()));
}

if (typeof module !== "undefined") module.exports = { DEFAULTS, isDirectMessage };
