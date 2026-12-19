// Constantes des feuilles de route, séparées de lib/roadmap.ts pour que l'éditeur (côté navigateur)
// n'embarque pas la génération de PDF.

export const ROADMAP_SECTIONS = [
  { key: 'general', label: 'Informations générales' },
  { key: 'contacts', label: 'Contacts de production' },
  { key: 'travel', label: 'Voyage' },
  { key: 'planning', label: 'Planning du jour' },
  { key: 'venue', label: 'Lieu' },
  { key: 'hotel', label: 'Hôtel' },
  { key: 'partitions', label: 'Partitions' },
  { key: 'notes', label: 'Notes' },
] as const;

export const PLANNING_TYPES = ['ARRIVEE', 'REPETITION', 'BALANCE', 'REPAS', 'SPECTACLE', 'DEPART', 'AUTRE'] as const;
export const planningTypeLabel: Record<string, string> = {
  ARRIVEE: 'Arrivée',
  REPETITION: 'Répétition',
  BALANCE: 'Balance',
  REPAS: 'Repas',
  SPECTACLE: 'Spectacle',
  DEPART: 'Départ',
  AUTRE: 'Autre',
};
export const TRAVEL_MODES = ['TRAIN', 'VOITURE', 'AVION', 'AUTRE'] as const;
export const travelModeLabel: Record<string, string> = { TRAIN: 'Train', VOITURE: 'Voiture', AVION: 'Avion', AUTRE: 'Autre' };
