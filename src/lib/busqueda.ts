// Filtros de búsqueda compartidos por el buscador general y las listas:
// así "Ver todos" muestra exactamente lo mismo que encontró el buscador.

/** Teléfonos y documentos: 3000000002 también encuentra "300 000 0002" y 900000003 a "900.000.003". */
function patronNumero(q: string) {
  const digitos = q.replace(/[\s.-]/g, "");
  return /^\d{7,20}$/.test(digitos) ? `%${[...digitos].join("%")}%` : `%${q}%`;
}

export const filtroClientes = (q: string) =>
  `nombre.ilike.%${q}%,documento.ilike.${patronNumero(q)},telefono.ilike.${patronNumero(q)}`;

export const filtroProspectos = (q: string) =>
  `nombre.ilike.%${q}%,telefono.ilike.${patronNumero(q)},correo.ilike.%${q}%`;

export const filtroProductos = (q: string) => `nombre.ilike.%${q}%,sku.ilike.%${q}%`;

/** Columna extra que necesita `filtroOrdenes` para comparar el nombre del cliente. */
export const CLIENTE_BUSCADO = "buscado:clientes(nombre)";

/** Órdenes: "ORD-000012", "orden 12" y "12" buscan el número; lo demás, el cliente o la guía. */
export function filtroOrdenes(q: string): { cliente: string | null; o: string } {
  const numero = /^(?:orden|ord)?[\s#-]*0*(\d{1,15})$/i.exec(q)?.[1];
  if (numero) return { cliente: null, o: `numero.eq.${numero}${/^\d{4,}$/.test(q) ? `,guia.ilike.%${q}%` : ""}` };
  return { cliente: `%${q}%`, o: `guia.ilike.%${q}%,buscado.not.is.null` };
}
