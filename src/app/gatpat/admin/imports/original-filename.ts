const thaiUtf8AsLatin1 = /\u00e0[\u00b8\u00b9][\u0080-\u00bf]/u;
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function importHistoryFilename(originalName: string) {
  // The legacy uploader stored UTF-8 Thai filenames as Latin-1 text.
  if (!thaiUtf8AsLatin1.test(originalName)) return originalName;
  const bytes = Array.from(originalName, (character) => character.charCodeAt(0));
  if (bytes.some((byte) => byte > 0xff)) return originalName;

  try {
    return utf8.decode(Uint8Array.from(bytes));
  } catch {
    return originalName;
  }
}
