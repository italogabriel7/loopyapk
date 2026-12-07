/** Remove acentos e caixa para busca. */
export const normalize = (s: string) =>
  s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();

/** Todas as palavras da busca aparecem no texto (sem acento). */
export const matches = (text: string, query: string) => {
  const t = normalize(text);
  return normalize(query).split(/\s+/).filter(Boolean).every((w) => t.includes(w));
};
