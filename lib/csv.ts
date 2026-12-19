// Lecture et écriture de CSV (séparateur détecté ; BOM géré ; guillemets ; sauts de ligne dans les champs).

export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim()) ?? '';
  let best = ';';
  let bestN = -1;
  for (const d of [';', ',', '\t', '|']) {
    let n = 0;
    let inQ = false;
    for (const ch of firstLine) {
      if (ch === '"') inQ = !inQ;
      else if (ch === d && !inQ) n++;
    }
    if (n > bestN) {
      best = d;
      bestN = n;
    }
  }
  return best;
}

export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQ = false;
      } else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row.map((c) => c.trim()));
  return rows;
}

export type Cell = string | number | boolean | Date | null | undefined;

/** Protection contre l'injection de formules (OWASP « CSV injection ») : =, +, -, @ en tête de texte. */
function safe(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function toCsv(rows: Cell[][], delimiter = ';'): string {
  const esc = (c: Cell): string => {
    let s: string;
    if (c === null || c === undefined) s = '';
    else if (c instanceof Date) s = c.toISOString().slice(0, 10);
    else if (typeof c === 'number') s = String(c).replace('.', ',');
    else if (typeof c === 'boolean') s = c ? 'oui' : 'non';
    else s = safe(c);
    return /["\n\r]/.test(s) || s.includes(delimiter) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM + CRLF : s'ouvre correctement dans Excel en français
  return '\uFEFF' + rows.map((r) => r.map(esc).join(delimiter)).join('\r\n') + '\r\n';
}
