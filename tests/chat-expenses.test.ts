import { describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/db', () => ({ db: {} }));
import { sniffImage } from '@/lib/chat';
import { expenseWhere, expensesCsv, sniffDocument, STAFF_TRANSITIONS, verifyReceiptSignature, signedReceiptUrl, type ExpenseRow } from '@/lib/expenses';

const pad = (b: number[]) => Buffer.concat([Buffer.from(b), Buffer.alloc(16)]);

describe('détection du type réel d’un fichier (on ne se fie pas au type déclaré)', () => {
  it('images', () => {
    expect(sniffImage(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImage(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffImage(Buffer.from('GIF89a......'))).toBe('image/gif');
    expect(sniffImage(Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]))).toBe('image/webp');
  });
  it('refuse le reste : HTML, SVG (scripts), PDF, fichiers trop courts', () => {
    expect(sniffImage(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'))).toBeNull();
    expect(sniffImage(Buffer.from('%PDF-1.7 ........'))).toBeNull();
    expect(sniffImage(Buffer.alloc(4))).toBeNull();
  });
  it('justificatifs et RIB : PDF ou image seulement', () => {
    expect(sniffDocument(Buffer.from('%PDF-1.7 ........'))).toEqual({ mime: 'application/pdf', ext: 'pdf' });
    expect(sniffDocument(pad([0xff, 0xd8, 0xff]))?.ext).toBe('jpg');
    expect(sniffDocument(Buffer.from('MZ executable .........'))).toBeNull();
    expect(sniffDocument(Buffer.from('<html>...........'))).toBeNull();
  });
});

describe('notes de frais', () => {
  it('les brouillons ne sont visibles du staff que sur demande explicite', () => {
    expect(expenseWhere('e1', {}).status).toEqual({ not: 'BROUILLON' });
    expect(expenseWhere('e1', { status: 'BROUILLON' }).status).toBe('BROUILLON');
    expect(expenseWhere('e1', { status: 'SOUMISE' }).status).toBe('SOUMISE');
    expect(expenseWhere('e1', { status: 'N_IMPORTE_QUOI' }).status).toEqual({ not: 'BROUILLON' });
  });
  it('toujours cloisonné par ensemble, filtres de période et de personne', () => {
    const w = expenseWhere('e1', { personId: 'p1', from: '2027-01-01', to: '2027-01-31' });
    expect(w.ensembleId).toBe('e1');
    expect(w.personId).toBe('p1');
    expect(w.expenseDate).toMatchObject({ gte: expect.any(Date), lte: expect.any(Date) });
  });
  it('transitions autorisées pour l’équipe administrative', () => {
    expect(STAFF_TRANSITIONS.SOUMISE).toEqual(['VALIDEE', 'REFUSEE']);
    expect(STAFF_TRANSITIONS.VALIDEE).toContain('REMBOURSEE');
    expect(STAFF_TRANSITIONS.BROUILLON).toBeUndefined(); // le staff ne touche pas aux brouillons
    expect(STAFF_TRANSITIONS.REMBOURSEE).not.toContain('REFUSEE');
  });
  it('export CSV : montant en euros, neutralisation des formules', () => {
    const row = {
      id: 'x', expenseDate: new Date('2027-03-12T12:00:00Z'), ownerName: 'Anne Dupont', projectName: 'Printemps', category: 'TRANSPORT',
      description: '=cmd|calc', amountCents: 2450, status: 'VALIDEE', receiptKey: 'receipts/abc', decidedAt: null, reimbursedAt: null, refusalReason: null,
    } as unknown as ExpenseRow;
    const csv = expensesCsv([row]);
    expect(csv).toContain("'=cmd|calc");
    expect(csv).toContain('24,50');
    expect(csv).toContain('2027-03-12');
  });
  it('URL signée de justificatif : propre à la dépense et à la personne', () => {
    const u = new URL(signedReceiptUrl('exp1', 'pers1'), 'http://localhost');
    const [p, e, s] = ['p', 'e', 's'].map((k) => u.searchParams.get(k)!);
    expect(verifyReceiptSignature('exp1', p, e, s)).toBe(true);
    expect(verifyReceiptSignature('exp2', p, e, s)).toBe(false);
    expect(verifyReceiptSignature('exp1', 'autre', e, s)).toBe(false);
  });
});
