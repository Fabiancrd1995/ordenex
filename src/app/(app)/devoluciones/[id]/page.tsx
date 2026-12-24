import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { LO_VEN, estadoDevolucion, referencia, type Devolucion } from "@/lib/devoluciones";
import { codigoOrden, fecha, pesos } from "@/lib/formato";
import { LineaTiempo, type Evento } from "@/components/linea-tiempo";
import { Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th } from "@/components/ui";
import { PanelAnular, PanelRecibir, PanelRegreso, PanelResolver, PanelRevision } from "./paneles";

export const metadata: Metadata = { title: "Devolución" };

type Persona = { nombre_completo: string } | null;
type Detalle = Devolucion & {
  id: string;
  motivo: string;
  detalle: string | null;
  motivo_estado: string | null;
  nota_revision: string | null;
  valor: number;
  valor_aceptado: number;
  comision_descontada: number;
  regreso_transportadora: string | null;
  regreso_guia: string | null;
  solicitada_por: string | null;
  creado_en: string;
  resuelta_en: string | null;
  recibida_en: string | null;
  cerrada_en: string | null;
  regreso_en: string | null;
  ordenes: { id: string; numero: number; clientes: { nombre: string; telefono: string | null } | null; vendedor: Persona };
  solicitante: Persona;
  aprobador: Persona;
  revisor: Persona;
  devolucion_items: {
    id: number;
    descripcion: string;
    cantidad: number;
    valor: number;
    buenas: number;
    ko_fabrica: number;
    ko_transporte: number;
    no_aceptadas: number;
    productos: { sku: string } | null;
  }[];
};

export default async function DetalleDevolucion({ params }: PageProps<"/devoluciones/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso(...LO_VEN);
  const supabase = await crearClienteServidor();
  const { data } = await supabase
    .from("devoluciones")
    .select(
      `id, numero, tipo, estado, regreso, motivo, detalle, motivo_estado, nota_revision, valor, valor_aceptado, comision_descontada,
       regreso_transportadora, regreso_guia, solicitada_por, creado_en, resuelta_en, recibida_en, cerrada_en, regreso_en,
       ordenes(id, numero, clientes(nombre, telefono), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo)),
       solicitante:perfiles!devoluciones_solicitada_por_fkey(nombre_completo),
       aprobador:perfiles!devoluciones_resuelta_por_fkey(nombre_completo),
       revisor:perfiles!devoluciones_revisada_por_fkey(nombre_completo),
       devolucion_items(id, descripcion, cantidad, valor, buenas, ko_fabrica, ko_transporte, no_aceptadas, productos(sku))`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const d = data as unknown as Detalle;
  const rechazo = d.tipo === "rechazo";
  const items = [...d.devolucion_items].sort((a, b) => a.id - b.id);
  const estado = estadoDevolucion(d);
  const revisada = d.estado === "aceptada" || d.estado === "no_aceptada";
  const suma = (k: "buenas" | "ko_fabrica" | "ko_transporte" | "no_aceptadas") => items.reduce((s, i) => s + i[k], 0);
  const ko = suma("ko_fabrica") + suma("ko_transporte");

  const revisa = tiene(sesion, "devoluciones.revisar");
  const aprueba = tiene(sesion, "devoluciones.aprobar");
  const propia = d.solicitada_por === sesion.id;
  const puedeResolver = d.estado === "solicitada" && aprueba && (!propia || sesion.rol.codigo === "admin");
  const puedeAnular = !rechazo && ["solicitada", "aprobada"].includes(d.estado) && (aprueba || (propia && tiene(sesion, "devoluciones.solicitar")));
  const veComision = tiene(sesion, "comisiones.ver_propias", "comisiones.ver_grupo", "comisiones.ver_todas");

  const por = (p: Persona) => (p ? `Por ${p.nombre_completo}` : null);
  const juntar = (...xs: (string | null | undefined | false)[]) => xs.filter(Boolean).join(" · ") || null;
  const eventos = (
    [
      { id: "s", titulo: rechazo ? "El cliente no recibió el pedido" : "Devolución solicitada", texto: juntar(d.motivo, por(d.solicitante)), fecha: d.creado_en, tono: "alerta" },
      d.resuelta_en && { id: "a", titulo: d.estado === "negada" ? "Devolución negada" : "Devolución aprobada", texto: juntar(d.estado !== "anulada" && d.motivo_estado, por(d.aprobador)), fecha: d.resuelta_en, tono: d.estado === "negada" ? "peligro" : "primario" },
      d.recibida_en && { id: "r", titulo: "En reacondicionamiento", texto: "Logística recibió los productos", fecha: d.recibida_en, tono: "violeta" },
      d.cerrada_en && { id: "c", titulo: estado.texto, texto: d.estado === "anulada" ? d.motivo_estado : juntar(d.nota_revision, por(d.revisor)), fecha: d.cerrada_en, tono: estado.tono },
      d.regreso_en && { id: "g", titulo: "Regresado al cliente", texto: juntar(d.regreso_transportadora, d.regreso_guia), fecha: d.regreso_en, tono: "info" },
    ] as (Evento | null | "")[]
  )
    .filter((e): e is Evento => Boolean(e))
    .reverse();

  return (
    <>
      <Link href="/devoluciones" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Devoluciones
      </Link>
      <Encabezado
        titulo={rechazo ? `Pedido no recibido ${codigoOrden(d.ordenes.numero)}` : `Devolución ${referencia(d, d.ordenes.numero)}`}
        descripcion={juntar(d.ordenes.clientes?.nombre, d.ordenes.vendedor && `Vendedor: ${d.ordenes.vendedor.nombre_completo}`) ?? undefined}
        acciones={<Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          {d.estado === "en_revision" && revisa && (
            <Tarjeta titulo="Reacondicionamiento" descripcion="Reparte las unidades según cómo llegaron. Solo lo que está en buen estado sube al inventario.">
              <PanelRevision id={d.id} rechazo={rechazo} items={items.map((i) => ({ id: i.id, descripcion: i.descripcion, sku: i.productos?.sku ?? null, cantidad: i.cantidad, valor: Number(i.valor) }))} />
            </Tarjeta>
          )}
          {revisada && (
            <Tarjeta titulo="Resultado">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  ["Volvieron al inventario", String(suma("buenas"))],
                  ["En KO, fuera del stock", String(ko)],
                  ...(rechazo ? [] : [["Vuelven al cliente", String(suma("no_aceptadas"))], ["Por devolver al cliente", pesos(d.valor_aceptado)]]),
                ].map(([t, v]) => (
                  <div key={t}>
                    <dt className="text-sm text-texto-suave">{t}</dt>
                    <dd className="mt-1 text-xl font-semibold tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              {d.nota_revision && <p className="mt-4 rounded-lg bg-superficie-2 px-3 py-2 text-sm text-texto-suave">{d.nota_revision}</p>}
              {veComision && Number(d.comision_descontada) > 0 && (
                <p className="mt-3 text-sm text-texto-suave">Comisión descontada al vendedor: {pesos(d.comision_descontada)}</p>
              )}
              {ko > 0 && (
                <Link href="/devoluciones/ko" className="mt-3 inline-block text-sm text-primario-claro hover:underline">
                  Ver los productos KO →
                </Link>
              )}
            </Tarjeta>
          )}
          <Tarjeta titulo={rechazo ? "Productos del pedido" : "Productos que devuelve"}>
            <Tabla>
              <thead>
                <tr>
                  <Th>Producto</Th>
                  <Th className="text-right">Cant.</Th>
                  <Th className="text-right">{rechazo ? "Valor" : "Valor pagado"}</Th>
                  {revisada && <Th>Revisión</Th>}
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <Td>
                      {i.descripcion}
                      <span className="block font-mono text-xs text-texto-tenue">{i.productos?.sku}</span>
                    </Td>
                    <Td className="text-right tabular-nums">{i.cantidad}</Td>
                    <Td className="text-right tabular-nums">{pesos(i.valor)}</Td>
                    {revisada && (
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {i.buenas > 0 && <Etiqueta tono="exito">{i.buenas} en buen estado</Etiqueta>}
                          {i.ko_fabrica > 0 && <Etiqueta tono="peligro">{i.ko_fabrica} KO fábrica</Etiqueta>}
                          {i.ko_transporte > 0 && <Etiqueta tono="alerta">{i.ko_transporte} KO transporte</Etiqueta>}
                          {i.no_aceptadas > 0 && <Etiqueta>{i.no_aceptadas} no aceptadas</Etiqueta>}
                        </div>
                      </Td>
                    )}
                  </tr>
                ))}
              </tbody>
            </Tabla>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-texto-tenue">Orden de venta</dt>
                <dd>
                  <Link href={`/ordenes/${d.ordenes.id}`} className="font-mono text-primario-claro hover:underline">
                    {codigoOrden(d.ordenes.numero)}
                  </Link>
                </dd>
              </div>
              <div>
                <dt className="text-texto-tenue">Motivo</dt>
                <dd>
                  {d.motivo}
                  {d.detalle && <span className="block text-texto-suave">{d.detalle}</span>}
                </dd>
              </div>
            </dl>
          </Tarjeta>
        </div>

        <div className="min-w-0 space-y-6">
          {puedeResolver && (
            <Tarjeta titulo="Aprobar la devolución" descripcion={`El cliente devolvería ${pesos(d.valor)} en productos.`}>
              <PanelResolver id={d.id} />
            </Tarjeta>
          )}
          {d.estado === "aprobada" && revisa && (
            <Tarjeta titulo="Recibir los productos" descripcion="Cuando lleguen a bodega pasan a reacondicionamiento. Todavía no suben al inventario.">
              <PanelRecibir id={d.id} />
            </Tarjeta>
          )}
          {d.regreso === "pendiente" && (
            <Tarjeta titulo="Regresar al cliente" descripcion={`${suma("no_aceptadas")} unidad(es) no aceptadas. El cobro sigue.`}>
              {revisa ? <PanelRegreso id={d.id} /> : <p className="text-sm text-texto-suave">Logística está pendiente de enviarlas.</p>}
            </Tarjeta>
          )}
          <Tarjeta titulo="Seguimiento">
            <LineaTiempo eventos={eventos} />
          </Tarjeta>
          {puedeAnular && <PanelAnular id={d.id} />}
        </div>
      </div>
      <p className="mt-6 text-xs text-texto-tenue">Creada el {fecha(d.creado_en)}</p>
    </>
  );
}
