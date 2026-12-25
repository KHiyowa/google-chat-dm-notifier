// 通知アイコンとして受け付けるアバター画像（inject.js が生成する 128x128 PNG の data URL）の検証。
// ページ内スクリプトから偽装されたメッセージを想定し、形式・サイズ・寸法を厳密に制限する。
const MAX_ICON_DATA_URL_LENGTH = 200 * 1024;
const MAX_ICON_PNG_BYTES = 128 * 1024;
const MAX_ICON_DIMENSION = 256;
const ICON_DATA_URL_PATTERN = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function isValidIconDataUrl(value) {
  if (typeof value !== "string" || !value || value.length > MAX_ICON_DATA_URL_LENGTH) return false;
  const match = ICON_DATA_URL_PATTERN.exec(value);
  if (!match) return false;

  const base64 = match[1];
  if (base64.length % 4 === 1) return false;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  if (padding && base64.length % 4 !== 0) return false;
  const decodedLength = Math.floor(base64.length * 3 / 4) - padding;
  if (decodedLength < 33 || decodedLength > MAX_ICON_PNG_BYTES) return false;

  let binary;
  try {
    binary = atob(base64);
  } catch (_) {
    return false;
  }
  if (binary.length !== decodedLength) return false;

  const bytes = new Uint8Array(24);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  // IHDR チャンクの先頭に幅・高さ（ビッグエンディアン）がある。
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return false;
  const width = ((bytes[16] << 24) | (bytes[17] << 16) | (bytes[18] << 8) | bytes[19]) >>> 0;
  const height = ((bytes[20] << 24) | (bytes[21] << 16) | (bytes[22] << 8) | bytes[23]) >>> 0;
  return width > 0 && height > 0 && width <= MAX_ICON_DIMENSION && height <= MAX_ICON_DIMENSION;
}

if (typeof module !== "undefined") {
  module.exports = { MAX_ICON_DATA_URL_LENGTH, MAX_ICON_PNG_BYTES, MAX_ICON_DIMENSION, isValidIconDataUrl };
}
