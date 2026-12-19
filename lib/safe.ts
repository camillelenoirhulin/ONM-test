// Aides de sécurité pour les redirections de formulaires.

/** N'accepte que des chemins internes (pas d'URL absolue ni « //hôte »), sinon retourne le repli. */
export function safeBack(value: FormDataEntryValue | null | undefined, fallback: string, allowedPrefixes: string[] = ['/staff']): string {
  if (typeof value !== 'string') return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return fallback;
  if (!allowedPrefixes.some((p) => value === p || value.startsWith(p + '/') || value.startsWith(p + '?'))) return fallback;
  return value;
}
