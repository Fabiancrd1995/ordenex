import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardPlus } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { ESTADOS_ORDEN, ESTADOS_PROSPECTO, TIPOS_ACTIVIDAD, codigoOrden, fecha, pesos } from "@/lib/formato";
import { Boton, Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";
import { LineaTiempo } from "@/components/linea-tiempo";
import { FormularioCliente } from "../formulario";

export const metadata: Metadata = { title: "Cliente" };

const VALIDAS = ["confirmada", "en_preparacion", "despachada", "entregada"];

export default async function DetalleCliente({ params }: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso("clientes.ver");
  const supabase = await crearClienteServidor();

  const { data: c } = await supabase
    .from("clientes")
    .select("id, tipo_documento, documento, nombre, telefono, correo, ciudad, direccion, notas, vendedor_id, creado_en, perfiles(nombre_completo)")
    .eq("id", id)
    .maybeSingle();
  if (!c) notFound();

  const [{ data: ordenes }, { data: prospectos }] = await Promise.all([
    supabase
      .from("ordenes")
      .select("id, numero, estado, total, creado_en, entregada_en, transportadora, guia, orden_items(cantidad), devoluciones(valor_aceptado)")
      .eq("cliente_id", id)
      .order("creado_en", { ascending: false }),
    supabase
      .from("prospectos")
      .select("id, estado, origen, creado_en, productos(nombre), prospecto_actividades(id, tipo, descripcion, creado_en, perfiles(nombre_completo))")
      .eq("cliente_id", id),
  ]);

  const validas = (ordenes ?? []).filter((o) => VALIDAS.includes(o.estado));
  const devuelto = validas.flatMap((o) => o.devoluciones).reduce((s, d) => s + Number(d.valor_aceptado), 0);
  const total = validas.reduce((s, o) => s + Number(o.total), 0) - devuelto;
  const actividades = (prospectos ?? [])
    .flatMap((p) => (p.prospecto_actividades as unknown as { id: number; tipo: string; descripcion: string; creado_en: string; perfiles: { nombre_completo: string } | null }[]) ?? [])
    .sort((a, b) => b.creado_en.localeCompare(a.creado_en));
  const vendedor = (c.perfiles as unknown as { nombre_completo: string } | null)?.nombre_completo;

  return (
    <>
      <Link href="/clientes" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Link>
      <Encabezado
        titulo={c.nombre}
        descripcion={`${c.documento ? `${c.tipo_documento} ${c.documento} · ` : ""}Cliente desde ${fecha(c.creado_en, false)}${vendedor ? ` · ${vendedor}` : ""}`}
        acciones={
          tiene(sesion, "ordenes.crear") && (
            <Link href={`/ordenes/nueva?cliente=${c.id}`}>
              <Boton>
                <ClipboardPlus className="h-4 w-4" /> Nueva orden
              </Boton>
            </Link>
          )
        }
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          [devuelto > 0 ? `Total comprado, menos ${pesos(devuelto)} devueltos` : "Total comprado", pesos(total)],
          ["Órdenes válidas", String(validas.length)],
          ["Ticket promedio", pesos(validas.length ? total / validas.length : 0)],
        ].map(([t, v]) => (
          <div key={t} className="rounded-xl border border-borde bg-superficie p-5">
            <p className="text-sm text-texto-suave">{t}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Tarjeta titulo="Historial de órdenes">
            {(ordenes ?? []).length === 0 ? (
              <Vacio>Este cliente aún no tiene órdenes.</Vacio>
            ) : (
              <Tabla>
                <thead>
                  <tr>
                    <Th>Orden</Th>
                    <Th>Fecha</Th>
                    <Th className="text-right">Total</Th>
                    <Th>Estado</Th>
                    <Th>Envío</Th>
                  </tr>
                </thead>
                <tbody>
                  {(ordenes ?? []).map((o) => (
                    <tr key={o.id} className="hover:bg-superficie-2/60">
                      <Td>
                        <Link href={`/ordenes/${o.id}`} className="font-mono text-primario-claro hover:underline">
                          {codigoOrden(o.numero)}
                        </Link>
                      </Td>
                      <Td className="text-texto-suave">{fecha(o.creado_en, false)}</Td>
                      <Td className="text-right tabular-nums">{pesos(o.total)}</Td>
                      <Td>
                        <Etiqueta tono={ESTADOS_ORDEN[o.estado]?.tono}>{ESTADOS_ORDEN[o.estado]?.texto}</Etiqueta>
                      </Td>
                      <Td className="text-xs text-texto-suave">
                        {o.entregada_en
                          ? `Entregada ${fecha(o.entregada_en, false)}`
                          : o.guia
                            ? `${o.transportadora ?? ""} · ${o.guia}`
                            : "—"}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Tabla>
            )}
          </Tarjeta>

          <Tarjeta titulo="Datos del cliente">
            <FormularioCliente cliente={c} bloqueado={!tiene(sesion, "clientes.gestionar")} />
          </Tarjeta>
        </div>

        <div className="min-w-0 space-y-6">
          <Tarjeta titulo="Como prospecto">
            {(prospectos ?? []).length === 0 ? (
              <p className="text-sm text-texto-tenue">Se registró directamente como cliente.</p>
            ) : (
              <>
                <ul className="mb-5 space-y-2 text-sm">
                  {(prospectos ?? []).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <Link href={`/prospectos/${p.id}`} className="text-primario-claro hover:underline">
                        {(p.productos as unknown as { nombre: string } | null)?.nombre ?? "Interés general"}
                      </Link>
                      <Etiqueta tono={ESTADOS_PROSPECTO[p.estado]?.tono}>{ESTADOS_PROSPECTO[p.estado]?.texto}</Etiqueta>
                    </li>
                  ))}
                </ul>
                <LineaTiempo
                  eventos={actividades.map((a) => ({
                    id: String(a.id),
                    titulo: TIPOS_ACTIVIDAD[a.tipo] ?? a.tipo,
                    texto: a.descripcion,
                    fecha: a.creado_en,
                    autor: a.perfiles?.nombre_completo,
                    tono: a.tipo === "orden" ? "exito" : "primario",
                  }))}
                />
              </>
            )}
          </Tarjeta>
        </div>
      </div>
    </>
  );
}
