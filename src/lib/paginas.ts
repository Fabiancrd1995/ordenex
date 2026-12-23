export const POR_PAGINA = 25;

/** Lee ?pagina= de la dirección; cualquier valor extraño cuenta como la primera. */
export function leerPagina(v: string | string[] | undefined) {
  const n = Math.trunc(Number(v));
  return n >= 1 && n <= 100_000 ? n : 1;
}

/** Extremos (incluidos) para .range() de Supabase. */
export function tramo(pagina: number, porPagina = POR_PAGINA): [number, number] {
  return [(pagina - 1) * porPagina, pagina * porPagina - 1];
}
