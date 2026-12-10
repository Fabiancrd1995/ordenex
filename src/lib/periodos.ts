import { ZONA } from "@/lib/formato";

/** Fecha de hoy en Bogotá como "AAAA-MM-DD". */
export function hoyLocal() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

/** Inicio del día local (Bogotá, UTC−5 sin horario de verano) en ISO UTC. */
export function inicioDia(d: string) {
  return new Date(`${d}T00:00:00-05:00`).toISOString();
}

export function sumarDias(d: string, n: number) {
  const f = new Date(`${d}T12:00:00Z`);
  f.setUTCDate(f.getUTCDate() + n);
  return f.toISOString().slice(0, 10);
}

export function nombreMes(m: string) {
  const t = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T12:00:00Z`));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Últimos n meses ("AAAA-MM"), del más reciente al más antiguo. */
export function ultimosMeses(n = 12) {
  const [a, m] = hoyLocal().split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const f = new Date(Date.UTC(a, m - 1 - i, 1));
    return f.toISOString().slice(0, 7);
  });
}

export function finDeMes(m: string) {
  const [a, mes] = m.split("-").map(Number);
  return new Date(Date.UTC(a, mes, 0)).toISOString().slice(0, 10);
}

export type Rango = { clave: string; etiqueta: string; desde: string; hasta: string };

/** Rangos predefinidos para reportes (fechas locales, ambos extremos incluidos). */
export function rangos(): Rango[] {
  const hoy = hoyLocal();
  const mes = hoy.slice(0, 7);
  const mesAnterior = ultimosMeses(2)[1];
  return [
    { clave: "mes", etiqueta: "Este mes", desde: `${mes}-01`, hasta: hoy },
    { clave: "mes_anterior", etiqueta: "Mes anterior", desde: `${mesAnterior}-01`, hasta: finDeMes(mesAnterior) },
    { clave: "30d", etiqueta: "Últimos 30 días", desde: sumarDias(hoy, -29), hasta: hoy },
    { clave: "90d", etiqueta: "Últimos 90 días", desde: sumarDias(hoy, -89), hasta: hoy },
    { clave: "anio", etiqueta: "Este año", desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy },
  ];
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Interpreta los parámetros ?rango= o ?desde=&hasta= (máximo un año). */
export function rangoDesdeParametros(sp: Record<string, string | string[] | undefined>): Rango {
  const lista = rangos();
  const desde = typeof sp.desde === "string" && FECHA.test(sp.desde) ? sp.desde : null;
  const hasta = typeof sp.hasta === "string" && FECHA.test(sp.hasta) ? sp.hasta : null;
  if (desde && hasta && desde <= hasta && hasta <= sumarDias(desde, 366)) {
    return { clave: "personalizado", etiqueta: "Personalizado", desde, hasta };
  }
  return lista.find((r) => r.clave === sp.rango) ?? lista[0];
}
