import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { exigirSesion } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { crearClienteServidor } from "@/lib/supabase/server";
import { ESTADOS_ORDEN, codigoOrden, fecha, pesos } from "@/lib/formato";
import { LogoEmpresa } from "@/components/marca";
import { BotonImprimir } from "@/app/(app)/ordenes/[id]/acciones-orden";

export const metadata: Metadata = { title: "Comprobante" };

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
        "numero, estado, subtotal, descuento_total, total, notas, direccion_envio, ciudad_envio, creado_en, clientes(nombre, tipo_documento, documento, telefono), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo), orden_items(id, descripcion, cantidad, precio_unitario, descuento_pct, total)",
      )
      .eq("id", id)
      .maybeSingle(),
  ]);
  if (!o) notFound();
  const cliente = o.clientes as unknown as { nombre: string; tipo_documento: string; documento: string | null; telefono: string | null };
  const vendedor = (o.vendedor as unknown as { nombre_completo: string } | null)?.nombre_completo;
  const items = (o.orden_items as unknown as { id: number; descripcion: string; cantidad: number; precio_unitario: number; descuento_pct: number; total: number }[]).sort((a, b) => a.id - b.id);

  return (
    <div className="min-h-screen bg-slate-100 py-8 text-slate-900 print:bg-white print:py-0" style={{ colorScheme: "light" }}>
      <div className="mx-auto mb-4 flex max-w-3xl justify-end print:hidden">
        <BotonImprimir />
      </div>
      <article className="mx-auto max-w-3xl bg-white p-10 shadow-sm print:shadow-none">
        <header className="flex items-start justify-between gap-6 border-b border-slate-200 pb-6">
          <div className="flex items-center gap-4">
            <LogoEmpresa empresa={empresa} className="h-14 w-14 rounded-xl" />
            <div>
              <h1 className="text-xl font-bold">{empresa.nombre}</h1>
              {empresa.eslogan && <p className="text-sm text-slate-500">{empresa.eslogan}</p>}
              <p className="mt-1 text-xs text-slate-500">
                {[empresa.nit && `NIT ${empresa.nit}`, empresa.telefono, empresa.direccion].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wider text-slate-500">Orden de venta</p>
            <p className="font-mono text-lg font-bold">{codigoOrden(o.numero)}</p>
            <p className="text-sm text-slate-500">{fecha(o.creado_en)}</p>
            <p className="mt-1 text-xs font-medium text-slate-600">{ESTADOS_ORDEN[o.estado]?.texto}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-6 py-6 text-sm">
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">Cliente</p>
            <p className="font-medium">{cliente.nombre}</p>
            {cliente.documento && <p className="text-slate-600">{`${cliente.tipo_documento} ${cliente.documento}`}</p>}
            {cliente.telefono && <p className="text-slate-600">{cliente.telefono}</p>}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-slate-500">Envío</p>
            <p className="text-slate-600">{[o.direccion_envio, o.ciudad_envio].filter(Boolean).join(", ") || "—"}</p>
            {vendedor && <p className="mt-2 text-slate-600">Asesor: {vendedor}</p>}
          </div>
        </section>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-slate-200 text-left text-xs uppercase tracking-wider text-slate-500">
              <th className="py-2">Descripción</th>
              <th className="py-2 text-right">Cant.</th>
              <th className="py-2 text-right">Precio</th>
              <th className="py-2 text-right">Desc.</th>
              <th className="py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-b border-slate-100">
                <td className="py-2">{i.descripcion}</td>
                <td className="py-2 text-right tabular-nums">{i.cantidad}</td>
                <td className="py-2 text-right tabular-nums">{pesos(i.precio_unitario)}</td>
                <td className="py-2 text-right tabular-nums">{Number(i.descuento_pct) > 0 ? `${Number(i.descuento_pct)}%` : ""}</td>
                <td className="py-2 text-right tabular-nums">{pesos(i.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto mt-4 w-64 space-y-1 text-sm">
          <div className="flex justify-between text-slate-600">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{pesos(o.subtotal)}</dd>
          </div>
          <div className="flex justify-between text-slate-600">
            <dt>Descuentos</dt>
            <dd className="tabular-nums">− {pesos(o.descuento_total)}</dd>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums">{pesos(o.total)}</dd>
          </div>
        </dl>

        {o.notas && <p className="mt-6 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{o.notas}</p>}
        <footer className="mt-10 border-t border-slate-200 pt-4 text-center text-xs text-slate-400">
          Documento generado por Ordenex · No es una factura electrónica
        </footer>
      </article>
    </div>
  );
}
