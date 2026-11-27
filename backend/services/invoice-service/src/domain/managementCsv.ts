export function csvText(value: string) {
  const text = value.replace(/[\u0000-\u001f\u007f]/g, ' ');
  const safe = /^[\s\u200b]*[=+\-@＝＋－＠]/u.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function csvDocument(columns: readonly string[], lines: string[]) {
  return '\uFEFF' + [columns.join(';'), ...lines].join('\r\n') + '\r\n';
}
