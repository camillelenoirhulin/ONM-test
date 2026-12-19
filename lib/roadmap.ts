// Feuille de route d'une date (§4.10) : contenu structuré (JSON), pré-remplissage, PDF.
import type { Project, ProjectDate } from '@prisma/client';
import { TextPdf } from './pdfdoc';
import { dateTypeLabel } from './catalog';
import { fmtDayLong, parseJson, splitCsv } from './utils';

export interface RoadmapContent {
  general?: { artist?: string; nature?: string; logoUrl?: string };
  contacts?: { role: string; name: string; phone?: string; email?: string }[];
  travel?: {
    personId?: string; // vide = trajet collectif
    name: string;
    direction: 'ALLER' | 'RETOUR';
    mode: string; // TRAIN | VOITURE | AVION | AUTRE
    trainNo?: string;
    from?: string;
    to?: string;
    departure?: string;
    arrival?: string;
    seat?: string;
    ticketUrl?: string;
  }[];
  planning?: { time: string; event: string; type?: string; key?: boolean }[];
  venue?: { name?: string; address?: string; capacity?: string; ticketsSold?: string };
  hotel?: { kind?: string; name?: string; address?: string; phone?: string; checkin?: string; checkout?: string; mapUrl?: string; breakfast?: string };
  partitions?: { note?: string; externalUrl?: string };
  notes?: { public?: string; staff?: string };
}

export { ROADMAP_SECTIONS, PLANNING_TYPES, planningTypeLabel, TRAVEL_MODES, travelModeLabel } from './roadmap-meta';
import { planningTypeLabel, travelModeLabel } from './roadmap-meta';

/** F-FDR-01 : pré-remplissage à partir de la date (projet, ville, lieu, type). */
export function prefillRoadmap(date: ProjectDate, project: Project): { sections: string[]; content: RoadmapContent } {
  return {
    sections: ['general', 'planning', 'venue'],
    content: {
      general: { artist: project.name, nature: dateTypeLabel(date.type) },
      planning: date.startTime ? [{ time: date.startTime, event: dateTypeLabel(date.type), type: 'SPECTACLE', key: true }] : [],
      venue: { name: [date.venue, date.city].filter(Boolean).join(' — ') },
    },
  };
}

export function parseRoadmap(r: { sections: string; contentJson: string } | null): { sections: string[]; content: RoadmapContent } {
  if (!r) return { sections: [], content: {} };
  return { sections: splitCsv(r.sections), content: parseJson<RoadmapContent>(r.contentJson, {}) };
}

/** Ce que voit une personne : les trajets des autres et les notes du staff sont retirés. */
export function forMusician(content: RoadmapContent, personId: string): RoadmapContent {
  return {
    ...content,
    travel: (content.travel ?? []).filter((t) => !t.personId || t.personId === personId),
    notes: content.notes ? { public: content.notes.public } : undefined,
  };
}

export async function roadmapPdf(args: {
  date: ProjectDate;
  project: Project;
  sections: string[];
  content: RoadmapContent;
  version: number;
  audience: 'musician' | 'staff';
}): Promise<Uint8Array> {
  const { date, project, sections, content } = args;
  const has = (k: string) => sections.includes(k);
  const pdf = await TextPdf.create({ footer: `${project.name} — feuille de route v${args.version}` });
  const g = content.general ?? {};
  pdf.title(g.artist || project.name, `${dateTypeLabel(date.type)} · ${fmtDayLong(date.date)}${date.startTime ? ` · ${date.startTime}` : ''}${date.city ? ` · ${date.city}` : ''}`);

  if (has('general')) {
    pdf.h2('Informations générales');
    pdf.kv('Projet', g.artist || project.name);
    pdf.kv('Date', fmtDayLong(date.date));
    pdf.kv('Ville', date.city);
    pdf.kv('Salle', date.venue);
    pdf.kv('Nature', g.nature || dateTypeLabel(date.type));
  }
  if (has('contacts') && content.contacts?.length) {
    pdf.h2('Contacts de production');
    for (const c of content.contacts) pdf.row([c.role, c.name, c.phone ?? '', c.email ?? ''], [2, 3, 2.5, 4]);
  }
  if (has('travel') && content.travel?.length) {
    pdf.h2('Voyage');
    pdf.row(['Voyageur·euse', 'Trajet', 'Mode', 'Départ → arrivée', 'Place'], [3, 2, 2, 4, 2], { bold: true });
    for (const t of content.travel) {
      pdf.row(
        [t.name || 'Tous', t.direction === 'ALLER' ? 'Aller' : 'Retour', `${travelModeLabel[t.mode] ?? t.mode}${t.trainNo ? ` ${t.trainNo}` : ''}`, `${t.from ?? ''} ${t.departure ?? ''} → ${t.to ?? ''} ${t.arrival ?? ''}`.trim(), t.seat ?? ''],
        [3, 2, 2, 4, 2],
      );
    }
  }
  if (has('planning') && content.planning?.length) {
    pdf.h2('Planning du jour');
    for (const l of [...content.planning].sort((a, b) => a.time.localeCompare(b.time))) {
      pdf.row([l.time, l.event, planningTypeLabel[l.type ?? ''] ?? ''], [1.5, 7, 2.5], { highlight: !!l.key, bold: !!l.key });
    }
  }
  if (has('venue') && content.venue) {
    const v = content.venue;
    pdf.h2('Lieu');
    pdf.kv('Nom', v.name);
    pdf.kv('Adresse', v.address);
    pdf.kv('Jauge', v.capacity);
    pdf.kv('Billets vendus', v.ticketsSold);
  }
  if (has('hotel') && content.hotel) {
    const h = content.hotel;
    pdf.h2('Hébergement');
    pdf.kv('Type', h.kind);
    pdf.kv('Nom', h.name);
    pdf.kv('Adresse', h.address);
    pdf.kv('Réception', h.phone);
    pdf.kv('Arrivée', h.checkin);
    pdf.kv('Départ', h.checkout);
    pdf.kv('Petit-déjeuner', h.breakfast);
    pdf.kv('Plan', h.mapUrl);
  }
  if (has('partitions') && content.partitions) {
    pdf.h2('Partitions');
    pdf.p('Tes partitions sont disponibles dans l’application, rubrique « Partitions ».');
    if (content.partitions.note) pdf.p(content.partitions.note);
    if (content.partitions.externalUrl) pdf.kv('Lien', content.partitions.externalUrl);
  }
  if (has('notes') && content.notes) {
    if (content.notes.public) {
      pdf.h2('Notes');
      pdf.p(content.notes.public);
    }
    if (args.audience === 'staff' && content.notes.staff) {
      pdf.h2('Notes du staff (non diffusées)');
      pdf.p(content.notes.staff);
    }
  }
  return pdf.bytes();
}
