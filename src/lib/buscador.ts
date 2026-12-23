import type { Tono } from "@/lib/formato";

export type FilaBusqueda = {
  href: string;
  titulo: string;
  detalle: string;
  valor?: string;
  nota?: string;
  estado?: { texto: string; tono: Tono };
};

export type GrupoBusqueda = {
  tipo: "ordenes" | "clientes" | "prospectos" | "productos";
  titulo: string;
  total: number;
  verTodos: string | null;
  filas: FilaBusqueda[];
};

/** Con cualquiera de estos permisos hay algo que buscar. */
export const PERMISOS_BUSCADOR = [
  "ordenes.ver_propias",
  "ordenes.ver_grupo",
  "ordenes.ver_todas",
  "logistica.ver",
  "clientes.ver",
  "prospectos.ver_propios",
  "prospectos.ver_grupo",
  "prospectos.ver_todos",
  "productos.ver",
];
