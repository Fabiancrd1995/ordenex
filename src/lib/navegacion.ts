export type ItemMenu = {
  href: string;
  etiqueta: string;
  icono: string;
  permisos: string[]; // basta con uno
  pronto?: boolean; // módulo planeado en fases siguientes
};

export type SeccionMenu = { titulo: string; items: ItemMenu[] };

export const MENU: SeccionMenu[] = [
  {
    titulo: "General",
    items: [{ href: "/inicio", etiqueta: "Inicio", icono: "inicio", permisos: ["dashboard.ver"] }],
  },
  {
    titulo: "Comercial",
    items: [
      {
        href: "/prospectos",
        etiqueta: "Prospectos",
        icono: "prospectos",
        permisos: ["prospectos.ver_propios", "prospectos.ver_grupo", "prospectos.ver_todos"],
      },
      { href: "/clientes", etiqueta: "Clientes", icono: "clientes", permisos: ["clientes.ver"] },
      {
        href: "/ordenes",
        etiqueta: "Órdenes de venta",
        icono: "ordenes",
        permisos: ["ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas"],
      },
      {
        href: "/comisiones",
        etiqueta: "Comisiones",
        icono: "comisiones",
        permisos: ["comisiones.ver_propias", "comisiones.ver_grupo", "comisiones.ver_todas"],
      },
      {
        href: "/descuentos",
        etiqueta: "Descuentos",
        icono: "descuentos",
        permisos: ["descuentos.configurar_topes", "descuentos.gestionar_campanas"],
      },
    ],
  },
  {
    titulo: "Operación",
    items: [
      { href: "/logistica", etiqueta: "Logística", icono: "logistica", permisos: ["logistica.ver"] },
      {
        href: "/devoluciones",
        etiqueta: "Devoluciones y cambios",
        icono: "devoluciones",
        permisos: ["ordenes.ver_propias", "ordenes.ver_grupo", "ordenes.ver_todas", "logistica.ver"],
      },
      { href: "/productos", etiqueta: "Productos e inventario", icono: "productos", permisos: ["productos.ver"] },
    ],
  },
  {
    titulo: "Análisis",
    items: [
      {
        href: "/reportes",
        etiqueta: "Reportes y KPIs",
        icono: "reportes",
        permisos: ["reportes.propios", "reportes.grupo", "reportes.global"],
      },
    ],
  },
  {
    titulo: "Administración",
    items: [
      { href: "/admin/usuarios", etiqueta: "Usuarios", icono: "usuarios", permisos: ["usuarios.ver", "usuarios.gestionar"] },
      { href: "/admin/roles", etiqueta: "Roles y permisos", icono: "roles", permisos: ["roles.gestionar"] },
      { href: "/admin/grupos", etiqueta: "Grupos", icono: "grupos", permisos: ["grupos.gestionar"] },
      { href: "/admin/empresa", etiqueta: "Empresa", icono: "empresa", permisos: ["empresa.configurar"] },
      { href: "/admin/auditoria", etiqueta: "Auditoría", icono: "auditoria", permisos: ["auditoria.ver"] },
    ],
  },
];

export function menuPara(permisos: Set<string>): SeccionMenu[] {
  return MENU.map((s) => ({ ...s, items: s.items.filter((i) => i.permisos.some((p) => permisos.has(p))) })).filter(
    (s) => s.items.length > 0,
  );
}
