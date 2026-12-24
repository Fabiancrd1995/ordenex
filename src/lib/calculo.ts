/**
 * Cuánto se le reconoce al cliente por lo que devuelve de una línea. Es la misma cuenta de `_calcular_devolucion`
 * (supabase/008): aquí se usa para mostrarla antes de enviar; el valor que queda guardado es siempre el de la base de datos.
 */
export type Calculo = {
  vendidas: number;
  precio: number;
  descuento: number;
  desde: number; // mínimo de unidades que exigía el descuento (1 = descuento normal)
  pagado: number;
  antes_unidades: number;
  antes_valor: number;
  devuelve: number;
  protegidas: number; // KO o repuestas: no hacen perder el descuento
  conserva: number;
  pierde: boolean;
  valor_conserva: number;
  valor: number;
};

export type BaseCalculo = Pick<Calculo, "vendidas" | "precio" | "descuento" | "desde" | "pagado" | "antes_unidades" | "antes_valor"> & { antes_protegidas: number };

const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function calcularDevolucion({ antes_protegidas, ...b }: BaseCalculo, devuelve: number, protegidas = 0): Calculo {
  const conserva = b.vendidas - b.antes_unidades - devuelve;
  const pierde = b.desde > 1 && b.descuento > 0 && conserva > 0 && conserva + antes_protegidas + protegidas < b.desde;
  const valor_conserva = pierde ? conserva * b.precio : redondear((b.pagado * conserva) / b.vendidas);
  const valor = devuelve === 0 ? 0 : Math.max(redondear(b.pagado - b.antes_valor - valor_conserva), redondear((b.pagado * protegidas) / b.vendidas), 0);
  return { ...b, devuelve, protegidas, conserva, pierde, valor_conserva, valor };
}

/** Unidades que no pierden descuento en un resultado de la revisión. */
export const protegidasDe = (ko: number, repuestas: number, aceptadas: number) => Math.max(ko, Math.min(repuestas, aceptadas));
