// E-mails transactionnels. Sans SMTP_URL, les messages sont journalisés (table OutboxMail,
// visible dans Administration > Courriels) : pratique en développement et en recette.
import { db } from './db';

export async function sendMail(opts: { ensembleId?: string | null; to: string; subject: string; text: string }): Promise<void> {
  let status: 'SENT' | 'LOGGED' | 'FAILED' = 'LOGGED';
  let error: string | undefined;
  const url = process.env.SMTP_URL;
  if (url) {
    try {
      const nodemailer = (await import('nodemailer')).default;
      await nodemailer.createTransport(url).sendMail({
        from: process.env.MAIL_FROM ?? 'Orchestre <no-reply@localhost>',
        to: opts.to,
        subject: opts.subject,
        text: opts.text,
      });
      status = 'SENT';
    } catch (e) {
      status = 'FAILED';
      error = e instanceof Error ? e.message : String(e);
      console.error('[mail] échec', error);
    }
  } else {
    console.log(`[mail] (non envoyé : SMTP_URL absent) à ${opts.to} — ${opts.subject}`);
  }
  await db.outboxMail.create({
    data: { ensembleId: opts.ensembleId ?? null, toEmail: opts.to, subject: opts.subject, body: opts.text, status, error },
  });
}
