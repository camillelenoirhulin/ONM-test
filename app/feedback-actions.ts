'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { currentPerson } from '@/lib/auth';
import { memberFromToken } from '@/lib/member';
import { db } from '@/lib/db';
import { flash, str } from '@/lib/utils';

/** F-STA-06 : bouton « Un retour ? » — fonctionne avec une session staff ou un lien personnel. */
export async function sendFeedback(fd: FormData) {
  const message = str(fd, 'message').slice(0, 2000);
  const token = str(fd, 'token');
  const person = token ? await memberFromToken(token) : await currentPerson();
  if (!person || !message) redirect('/');
  const ref = (await headers()).get('referer');
  let page: string | null = null;
  if (ref) {
    try {
      // le jeton du lien personnel ne doit jamais être recopié dans le retour
      page = new URL(ref).pathname.replace(/^\/m\/[^/]+/, '/m/…');
    } catch {
      page = null;
    }
  }
  await db.feedback.create({ data: { ensembleId: person.ensembleId, personId: person.id, message, page } });
  const back = ref ? new URL(ref) : null;
  const target = back && back.pathname.startsWith('/') && !back.pathname.startsWith('//') ? back.pathname : '/';
  redirect(flash(target, 'ok', 'Merci pour ton retour !'));
}
