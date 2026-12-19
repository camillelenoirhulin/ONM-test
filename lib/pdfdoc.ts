// Génération de PDF texte (feuilles de route, exports comptables) et filigrane nominatif des partitions.
import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from 'pdf-lib';

/** Les polices standard n'encodent que WinAnsi : on remplace le reste pour ne jamais planter. */
export function pdfSafe(s: string): string {
  return s
    .replace(/[\u00A0\u202F\u2009]/g, ' ')
    .replace(/[\u2011\u2010]/g, '-')
    .replace(/[^\u0020-\u007E\u00A1-\u00FF\u20AC\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u0152\u0153\u2022]/g, '?');
}

const INK = rgb(0.11, 0.1, 0.13);
const MUTED = rgb(0.38, 0.37, 0.42);
const ACCENT = rgb(0.48, 0.12, 0.24);

export class TextPdf {
  private doc!: PDFDocument;
  private font!: PDFFont;
  private bold!: PDFFont;
  private page!: PDFPage;
  private y = 0;
  readonly margin = 48;
  readonly width: number;
  readonly height: number;
  private footer: string;

  private constructor(opts: { landscape?: boolean; footer?: string }) {
    this.width = opts.landscape ? 841.89 : 595.28;
    this.height = opts.landscape ? 595.28 : 841.89;
    this.footer = opts.footer ?? '';
  }

  static async create(opts: { landscape?: boolean; footer?: string } = {}): Promise<TextPdf> {
    const t = new TextPdf(opts);
    t.doc = await PDFDocument.create();
    t.font = await t.doc.embedFont(StandardFonts.Helvetica);
    t.bold = await t.doc.embedFont(StandardFonts.HelveticaBold);
    t.newPage();
    return t;
  }

  private newPage() {
    this.page = this.doc.addPage([this.width, this.height]);
    this.y = this.height - this.margin;
    if (this.footer) {
      this.page.drawText(pdfSafe(this.footer), { x: this.margin, y: 24, size: 8, font: this.font, color: MUTED });
    }
  }

  private ensure(h: number) {
    if (this.y - h < this.margin) this.newPage();
  }

  get contentWidth(): number {
    return this.width - 2 * this.margin;
  }

  private wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const para of pdfSafe(text).split(/\r?\n/)) {
      let line = '';
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const test = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(test, size) <= maxWidth) line = test;
        else {
          if (line) lines.push(line);
          // mot plus long que la ligne : coupe brutale
          let w = word;
          while (font.widthOfTextAtSize(w, size) > maxWidth && w.length > 1) {
            let n = w.length - 1;
            while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > maxWidth) n--;
            lines.push(w.slice(0, n));
            w = w.slice(n);
          }
          line = w;
        }
      }
      lines.push(line);
    }
    return lines;
  }

  title(text: string, sub?: string) {
    this.ensure(50);
    this.page.drawText(pdfSafe(text), { x: this.margin, y: this.y - 20, size: 20, font: this.bold, color: ACCENT });
    this.y -= 28;
    if (sub) {
      this.page.drawText(pdfSafe(sub), { x: this.margin, y: this.y - 10, size: 10, font: this.font, color: MUTED });
      this.y -= 16;
    }
    this.y -= 6;
  }

  h2(text: string) {
    this.ensure(34);
    this.y -= 10;
    this.page.drawText(pdfSafe(text), { x: this.margin, y: this.y - 12, size: 12.5, font: this.bold, color: ACCENT });
    this.y -= 16;
    this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.width - this.margin, y: this.y }, thickness: 0.6, color: rgb(0.8, 0.78, 0.74) });
    this.y -= 6;
  }

  p(text: string, o: { size?: number; bold?: boolean; indent?: number; color?: ReturnType<typeof rgb> } = {}) {
    const size = o.size ?? 10;
    const font = o.bold ? this.bold : this.font;
    const x = this.margin + (o.indent ?? 0);
    for (const line of this.wrap(text, font, size, this.width - this.margin - x)) {
      this.ensure(size + 4);
      this.page.drawText(line, { x, y: this.y - size, size, font, color: o.color ?? INK });
      this.y -= size + 4;
    }
  }

  kv(label: string, value: string | null | undefined) {
    if (!value) return;
    const size = 10;
    const labelW = 120;
    const lines = this.wrap(value, this.font, size, this.width - this.margin - labelW - this.margin);
    this.ensure((size + 4) * Math.max(1, lines.length));
    this.page.drawText(pdfSafe(label), { x: this.margin, y: this.y - size, size, font: this.bold, color: MUTED });
    for (const line of lines) {
      this.page.drawText(line, { x: this.margin + labelW, y: this.y - size, size, font: this.font, color: INK });
      this.y -= size + 4;
    }
  }

  /** Ligne de tableau : colonnes à largeurs relatives. */
  row(cols: string[], weights: number[], o: { bold?: boolean; highlight?: boolean; size?: number } = {}) {
    const size = o.size ?? 9;
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / total) * this.contentWidth);
    const font = o.bold ? this.bold : this.font;
    const wrapped = cols.map((c, i) => this.wrap(c ?? '', font, size, widths[i] - 6));
    const lines = Math.max(...wrapped.map((w) => w.length), 1);
    const h = lines * (size + 3) + 4;
    this.ensure(h);
    if (o.highlight) this.page.drawRectangle({ x: this.margin - 2, y: this.y - h + 2, width: this.contentWidth + 4, height: h, color: rgb(0.99, 0.94, 0.8) });
    let x = this.margin;
    wrapped.forEach((ls, i) => {
      ls.forEach((l, j) => this.page.drawText(l, { x: x + 2, y: this.y - size - 1 - j * (size + 3), size, font, color: INK }));
      x += widths[i];
    });
    this.y -= h;
  }

  space(n = 8) {
    this.y -= n;
  }

  async bytes(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

/**
 * Filigrane nominatif (F-PAR-06) : texte diagonal discret au centre de chaque page + pied de page.
 * Lève une erreur si le PDF ne peut pas être lu : on ne distribue jamais un fichier sans filigrane.
 */
export async function watermarkPdf(data: Uint8Array | Buffer, label: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(data, { ignoreEncryption: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const text = pdfSafe(label);
  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const size = Math.max(14, Math.min(36, (width * 0.9) / Math.max(10, text.length) / 0.6));
    const tw = font.widthOfTextAtSize(text, size);
    // rotation de 35° autour du centre de la page
    const angle = (35 * Math.PI) / 180;
    page.drawText(text, {
      x: width / 2 - (tw / 2) * Math.cos(angle),
      y: height / 2 - (tw / 2) * Math.sin(angle),
      size,
      font,
      color: rgb(0.45, 0.45, 0.5),
      opacity: 0.16,
      rotate: degrees(35),
    });
    page.drawText(text, { x: 18, y: 10, size: 7, font, color: rgb(0.4, 0.4, 0.45), opacity: 0.7 });
  }
  return doc.save();
}
