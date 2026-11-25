export function webbCsvCell(value: string | number) {
  const text = String(value);
  // Spreadsheet applications interpret these prefixes as formulas, even inside quoted CSV fields.
  const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}
