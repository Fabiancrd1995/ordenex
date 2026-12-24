import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { leerPagina, tramo } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Encabezado, Etiqueta, Tabla, Td, Th, Vacio } from "@/components/ui";

export const metadata: Metadata = { title: "Auditoría" };

const POR_PAGINA = 50;

const ACCIONES: Record<string, { texto: string; tono: "neutro" | "primario" | "exito" | "alerta" | "peligro" | "violeta" }> = {
  ingreso: { texto: "Ingreso", tono: "neutro" },
  cambio_clave: { texto: "Cambio de clave", tono: "neutro" },
  crear_usuario: { texto: "Crear usuario", tono: "exito" },
  editar_usuario: { texto: "Editar usuario", tono: "primario" },
  activar_usuario: { texto: "Activar usuario", tono: "exito" },
  desactivar_usuario: { texto: "Desactivar usuario", tono: "peligro" },
  restablecer_clave: { texto: "Restablecer clave", tono: "alerta" },
  permisos_individuales: { texto: "Permisos individuales", tono: "violeta" },
  crear_rol: { texto: "Crear rol", tono: "exito" },
  permisos_rol: { texto: "Permisos de rol", tono: "violeta" },
  eliminar_rol: { texto: "Eliminar rol", tono: "peligro" },
  crear_grupo: { texto: "Crear grupo", tono: "exito" },
  editar_grupo: { texto: "Editar grupo", tono: "primario" },
  configurar_empresa: { texto: "Configurar empresa", tono: "primario" },
  crear_producto: { texto: "Crear producto", tono: "exito" },
  editar_producto: { texto: "Editar producto", tono: "primario" },
  crear_orden: { texto: "Crear orden", tono: "exito" },
  aprobar_descuento: { texto: "Aprobar descuento", tono: "violeta" },
  rechazar_descuento: { texto: "Rechazar descuento", tono: "peligro" },
  cancelar_orden: { texto: "Cancelar orden", tono: "peligro" },
  no_recibida: { texto: "Pedido no recibido", tono: "alerta" },
  solicitar_devolucion: { texto: "Solicitar devolución", tono: "alerta" },
  aprobar_devolucion: { texto: "Aprobar devolución", tono: "violeta" },
  negar_devolucion: { texto: "Negar devolución", tono: "peligro" },
  anular_devolucion: { texto: "Anular devolución", tono: "neutro" },
  recibir_devolucion: { texto: "Recibir devolución", tono: "primario" },
  revisar_devolucion: { texto: "Revisar devolución", tono: "primario" },
  regresar_devolucion: { texto: "Regresar al cliente", tono: "primario" },
  solicitar_cambio: { texto: "Solicitar cambio", tono: "alerta" },
  aprobar_cambio: { texto: "Aprobar cambio", tono: "violeta" },
  negar_cambio: { texto: "Negar cambio", tono: "peligro" },
  anular_cambio: { texto: "Anular cambio", tono: "neutro" },
  decidir_cambio: { texto: "Decisión del cliente", tono: "primario" },
  registrar_pago_cambio: { texto: "Registrar pago de cambio", tono: "primario" },
  confirmar_pago_cambio: { texto: "Confirmar pago de cambio", tono: "exito" },
  rechazar_pago_cambio: { texto: "Rechazar pago de cambio", tono: "peligro" },
  enviar_saldo_cambio: { texto: "Enviar dinero al cliente", tono: "exito" },
  cerrar_ko: { texto: "Cerrar KO", tono: "primario" },
};

export default async function Auditoria({ searchParams }: PageProps<"/admin/auditoria">) {
  await exigirPermiso("auditoria.ver");
  const sp = await searchParams;
  const pagina = leerPagina(sp.pagina);
  const supabase = await crearClienteServidor();

  const { data, count } = await supabase
    .from("auditoria")
    .select("id, accion, entidad, entidad_id, detalle, creado_en, perfiles(nombre_completo, usuario)", { count: "exact" })
    .order("creado_en", { ascending: false })
    .range(...tramo(pagina, POR_PAGINA));

  if (pagina > 1 && !data?.length) redirect("/admin/auditoria");
  const total = count ?? 0;
  const fmt = new Intl.DateTimeFormat("es-CO", { dateStyle: "short", timeStyle: "medium", timeZone: "America/Bogota" });

  return (
    <>
      <Encabezado titulo="Auditoría" descripcion={`Registro de acciones sensibles · ${total} eventos`} />
      <Tabla>
        <thead>
          <tr>
            <Th>Fecha</Th>
            <Th>Usuario</Th>
            <Th>Acción</Th>
            <Th>Detalle</Th>
          </tr>
        </thead>
        <tbody>
          {(data ?? []).map((e) => {
            const actor = e.perfiles as unknown as { nombre_completo: string; usuario: string } | null;
            const a = ACCIONES[e.accion] ?? { texto: e.accion, tono: "neutro" as const };
            return (
              <tr key={e.id}>
                <Td className="whitespace-nowrap text-texto-suave">{fmt.format(new Date(e.creado_en))}</Td>
                <Td>{actor ? `${actor.nombre_completo} (${actor.usuario})` : "—"}</Td>
                <Td>
                  <Etiqueta tono={a.tono}>{a.texto}</Etiqueta>
                </Td>
                <Td className="max-w-md truncate font-mono text-xs text-texto-tenue" >
                  {e.detalle ? JSON.stringify(e.detalle) : ""}
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      {(data ?? []).length === 0 && <Vacio>Sin eventos registrados.</Vacio>}
      <Paginacion pagina={pagina} total={total} porPagina={POR_PAGINA} enlace={(n) => `/admin/auditoria?pagina=${n}`} />
    </>
  );
}
