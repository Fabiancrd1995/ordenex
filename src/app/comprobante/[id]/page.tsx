import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { renderSVG } from "uqr";
import { exigirSesion } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { crearClienteServidor } from "@/lib/supabase/server";
import { ESTADOS_ORDEN, ZONA, codigoOrden, pesos } from "@/lib/formato";
import { pesosEnLetras } from "@/lib/letras";
import { enlacePedido, estiloDocumento } from "@/lib/pedido-publico";
import { LogoEmpresa } from "@/components/marca";
import { BotonImprimir } from "@/app/(app)/ordenes/[id]/acciones-orden";

export const metadata: Metadata = { title: "Comprobante" };

type Item = {
  id: number;
  descripcion: string;
  tipo: string;
  cantidad: number;
  precio_unitario: number;
  descuento_pct: number;
  total: number;
  productos: { sku: string } | null;
};

// Una orden que no está en firme no debe pasar por un comprobante válido.
const SELLOS: Record<string, string> = { cancelada: "CANCELADA", rechazada: "RECHAZADA", pendiente_aprobacion: "PENDIENTE", no_recibida: "NO RECIBIDA", devuelta: "DEVUELTA" };

const IMPRESION = `
@page {
  size: letter;
  margin: 12mm 0 16mm;
  @bottom-center { content: "Página " counter(page) " de " counter(pages); font: 8pt sans-serif; color: #64748b; }
}
@media print { html, body { background: #fff !important; } }
`;

function Rotulo({ children }: { children: React.ReactNode }) {
  return <p className="text-[10px] font-semibold uppercase tracking-wider text-texto-tenue">{children}</p>;
}

/** Comprobante imprimible de la orden (fondo blanco, listo para "Guardar como PDF"). */
export default async function Comprobante({ params }: PageProps<"/comprobante/[id]">) {
  const { id } = await params;
  await exigirSesion();
  const supabase = await crearClienteServidor();
  const [empresa, { data: o }] = await Promise.all([
    obtenerEmpresa(),
    supabase
      .from("ordenes")
      .select(
        "id, numero, estado, subtotal, descuento_total, total, notas, direccion_envio, ciudad_envio, requiere_envio, transportadora, guia, creado_en, grupos(nombre), clientes(nombre, tipo_documento, documento, telefono), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo), orden_items(id, descripcion, tipo, cantidad, precio_unitario, descuento_pct, total, productos(sku))",
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!o) notFound();
  const cliente = o.clientes as unknown as { nombre: string; tipo_documento: string; documento: string | null; telefono: string | null } | null;
  const vendedor = (o.vendedor as unknown as { nombre_completo: string } | null)?.nombre_completo;
  const grupo = (o.grupos as unknown as { nombre: string } | null)?.nombre;
  const items = (o.orden_items as unknown as Item[]).sort((a, b) => a.id - b.id);
  const sello = SELLOS[o.estado];
  const enlace = await enlacePedido(o.id);
  const qr = renderSVG(enlace, { ecc: "M", border: 0 });
  const fechaLarga = new Intl.DateTimeFormat("es-CO", { dateStyle: "long", timeStyle: "short", timeZone: ZONA }).format(new Date(o.creado_en));

  return (
    <div className="min-h-screen bg-fondo py-8 text-texto print:bg-white print:py-0" style={estiloDocumento(empresa)}>
      <style>{IMPRESION}</style>
      <div className="mx-auto mb-4 flex max-w-[816px] justify-end px-4 print:hidden">
        <BotonImprimir />
      </div>
      <article className="relative mx-auto flex max-w-[816px] flex-col overflow-hidden bg-white text-[13px] leading-normal shadow-lg shadow-sombra [print-color-adjust:exact] sm:min-h-[1056px] print:min-h-[245mm] print:max-w-none print:overflow-visible print:shadow-none">
        <div className="degradado-marca h-2.5 shrink-0" />
        {sello && (
          <div aria-hidden className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <span className="-rotate-[28deg] whitespace-nowrap rounded-2xl border-[6px] border-peligro px-8 py-2 text-5xl font-black tracking-widest text-peligro opacity-20 sm:text-7xl">{sello}</span>
          </div>
        )}
        <div className="flex flex-1 flex-col px-5 py-8 sm:px-[52px] print:px-[14mm] print:py-7">
          <header className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex min-w-0 items-start gap-4">
              <LogoEmpresa empresa={empresa} className="h-[62px] w-[62px] shrink-0 rounded-xl" />
              <div className="min-w-0">
                <h1 className="text-xl font-bold">{empresa.nombre}</h1>
                {empresa.eslogan && <p className="text-texto-suave">{empresa.eslogan}</p>}
                <p className="mt-1.5 text-xs text-texto-suave">
                  {empresa.nit && <span className="block">NIT {empresa.nit}</span>}
                  {[empresa.direccion, empresa.telefono].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            <div className="sm:text-right">
              <Rotulo>Orden de venta</Rotulo>
              <p className="font-mono text-2xl font-bold text-primario-claro">{codigoOrden(o.numero)}</p>
              <p className="text-texto-suave">{fechaLarga}</p>
              <span className={`mt-1.5 inline-block rounded-full px-3 py-0.5 text-xs font-semibold ${sello ? "tinte-peligro text-peligro" : "tinte-primario text-primario-claro"}`}>
                {ESTADOS_ORDEN[o.estado]?.texto ?? o.estado}
              </span>
            </div>
          </header>

          <section className="my-6 grid gap-3 sm:grid-cols-3 print:grid-cols-3">
            <div className="rounded-lg border border-borde px-4 py-3">
              <Rotulo>Cliente</Rotulo>
              <p className="mt-1 text-sm font-semibold">{cliente?.nombre ?? "—"}</p>
              {cliente?.documento && <p className="text-texto-suave">{`${cliente.tipo_documento} ${cliente.documento}`}</p>}
              {cliente?.telefono && <p className="text-texto-suave">{cliente.telefono}</p>}
            </div>
            <div className="rounded-lg border border-borde px-4 py-3">
              <Rotulo>Entrega</Rotulo>
              {o.requiere_envio ? (
                <>
                  <p className="mt-1 text-sm font-semibold">{o.direccion_envio || "Sin dirección"}</p>
                  {o.ciudad_envio && <p className="text-texto-suave">{o.ciudad_envio}</p>}
                  {o.transportadora ? (
                    <p className="text-texto-suave">
                      {o.transportadora}
                      {o.guia && <> · <span className="whitespace-nowrap">guía {o.guia}</span></>}
                    </p>
                  ) : (
                    ["confirmada", "en_preparacion"].includes(o.estado) && <p className="text-texto-suave">Transportadora: por asignar</p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-sm font-semibold">No requiere envío</p>
              )}
            </div>
            <div className="rounded-lg border border-borde px-4 py-3">
              <Rotulo>Te atendió</Rotulo>
              <p className="mt-1 text-sm font-semibold">{vendedor ?? empresa.nombre}</p>
              {grupo && <p className="text-texto-suave">{grupo}</p>}
            </div>
          </section>

          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full min-w-[540px] print:min-w-0">
              <thead>
                <tr className="bg-primario text-left text-[10px] uppercase tracking-wider text-sobre-marca">
                  <th className="rounded-l-lg px-3 py-2.5">Producto</th>
                  <th className="px-3 py-2.5 text-right">Cant.</th>
                  <th className="px-3 py-2.5 text-right">Precio</th>
                  <th className="px-3 py-2.5 text-right">Desc.</th>
                  <th className="rounded-r-lg px-3 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id} className="break-inside-avoid border-b border-borde tabular-nums">
                    <td className="px-3 py-2.5">
                      {i.descripcion}
                      <span className="block font-mono text-[11px] text-texto-tenue">
                        {[i.productos?.sku, i.tipo === "servicio" && "servicio"].filter(Boolean).join(" · ")}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">{i.cantidad}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">{pesos(i.precio_unitario)}</td>
                    <td className="px-3 py-2.5 text-right">{Number(i.descuento_pct) > 0 ? `${Number(i.descuento_pct)}%` : "—"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">{pesos(i.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-5 grid break-inside-avoid gap-6 sm:grid-cols-[1fr_280px] print:grid-cols-[1fr_280px]">
            <div className="space-y-4">
              <div>
                <Rotulo>Son</Rotulo>
                <p className="mt-0.5">{pesosEnLetras(o.total)}</p>
              </div>
              {o.notas && (
                <div>
                  <Rotulo>Notas</Rotulo>
                  <p className="mt-0.5 whitespace-pre-line text-texto-suave">{o.notas}</p>
                </div>
              )}
            </div>
            <dl className="tabular-nums">
              <div className="flex justify-between px-3.5 py-1 text-texto-suave">
                <dt>Subtotal</dt>
                <dd>{pesos(o.subtotal)}</dd>
              </div>
              <div className="flex justify-between px-3.5 py-1 text-texto-suave">
                <dt>Descuentos</dt>
                <dd>− {pesos(o.descuento_total)}</dd>
              </div>
              <div className="tinte-primario mt-1.5 flex justify-between rounded-lg px-3.5 py-2.5 text-lg font-bold text-primario-claro">
                <dt>Total</dt>
                <dd>{pesos(o.total)}</dd>
              </div>
            </dl>
          </div>

          <footer className="mt-auto break-inside-avoid pt-10">
            <div className="grid items-end gap-5 border-t border-borde pt-5 sm:grid-cols-[122px_1fr_240px] print:grid-cols-[122px_1fr_240px]">
              <a href={enlace} aria-label="Consultar el estado del pedido" className="block h-[122px] w-[122px] [&>svg]:h-full [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: qr }} />
              <div>
                <p className="text-sm font-semibold">Consulta tu pedido</p>
                <p className="mt-0.5 text-texto-suave">
                  Escanea el código con la cámara de tu celular para ver en qué va tu pedido y confirmar que este comprobante es auténtico.
                </p>
              </div>
              <div className="mt-12 border-t border-texto-tenue pt-1.5 text-center sm:mt-0 print:mt-0">
                <p className="font-semibold">Recibí a satisfacción</p>
                <p className="text-texto-suave">Nombre, documento y fecha</p>
              </div>
            </div>
            <p className="mt-5 text-center text-[11px] text-texto-tenue">Este documento no es una factura electrónica · Generado con Ordenex</p>
          </footer>
        </div>
      </article>
    </div>
  );
}
