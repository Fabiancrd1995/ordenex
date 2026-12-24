import type { Metadata } from "next";
import Link from "next/link";
import { FileText, MapPin, Phone } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { hoyLocal, inicioDia, sumarDias } from "@/lib/periodos";
import { ESTADOS_ORDEN, codigoOrden, fecha } from "@/lib/formato";
import { leerPagina } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Encabezado, Etiqueta, Vacio, cx } from "@/components/ui";
import { PanelLogistica } from "./panel";

const POR_PAGINA = 20;

export const metadata: Metadata = { title: "Logística" };

type Orden = {
  id: string;
  numero: number;
  estado: string;
  requiere_envio: boolean;
  notas: string | null;
  direccion_envio: string | null;
  ciudad_envio: string | null;
  transportadora: string | null;
  guia: string | null;
  recibido_por: string | null;
  confirmada_en: string | null;
  preparacion_en: string | null;
  despachada_en: string | null;
  entregada_en: string | null;
  clientes: { nombre: string; telefono: string | null } | null;
  vendedor: { nombre_completo: string } | null;
  orden_items: { id: number; descripcion: string; tipo: string; cantidad: number; productos: { sku: string } | null }[];
};

const COLAS = [
  { k: "confirmada", t: "Por alistar", ayuda: "Órdenes confirmadas que esperan alistamiento." },
  { k: "en_preparacion", t: "En alistamiento", ayuda: "Se están empacando; despáchalas con transportadora y guía." },
  { k: "despachada", t: "En camino", ayuda: "Despachadas; marca si el cliente la recibió o no." },
  { k: "entregada", t: "Entregadas", ayuda: "Entregas de los últimos 30 días." },
] as const;

export default async function Logistica({ searchParams }: PageProps<"/logistica">) {
  const sesion = await exigirPermiso("logistica.ver");
  const puedeMover = tiene(sesion, "logistica.despachar");
  const sp = await searchParams;
  const cola = COLAS.find((c) => c.k === sp.cola) ?? COLAS[0];

  const supabase = await crearClienteServidor();
  const hace30 = inicioDia(sumarDias(hoyLocal(), -30));
  const [{ data }, devoluciones] = await Promise.all([
    supabase
      .from("ordenes")
      .select(
        `id, numero, estado, requiere_envio, notas, direccion_envio, ciudad_envio, transportadora, guia, recibido_por,
         confirmada_en, preparacion_en, despachada_en, entregada_en,
         clientes(nombre, telefono), vendedor:perfiles!ordenes_vendedor_id_fkey(nombre_completo),
         orden_items(id, descripcion, tipo, cantidad, productos(sku))`,
      )
      .in("estado", ["confirmada", "en_preparacion", "despachada", "entregada"])
      .or(`estado.neq.entregada,entregada_en.gte.${hace30}`)
      .order("confirmada_en", { ascending: true })
      .limit(400),
    // Lo que le toca a logística: recibir, revisar o regresar al cliente
    supabase.from("devoluciones").select("id", { count: "exact", head: true }).or("estado.in.(aprobada,en_revision),regreso.eq.pendiente"),
  ]);
  const todas = (data ?? []) as unknown as Orden[];
  const conteo = (k: string) => todas.filter((o) => o.estado === k).length;
  let filas = todas.filter((o) => o.estado === cola.k);
  if (cola.k === "entregada") filas = filas.sort((a, b) => (b.entregada_en ?? "").localeCompare(a.entregada_en ?? ""));

  const pagina = Math.min(leerPagina(sp.pagina), Math.max(1, Math.ceil(filas.length / POR_PAGINA)));

  return (
    <>
      <Encabezado titulo="Logística" descripcion="Recibe, alista, despacha y entrega las órdenes confirmadas." />

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {COLAS.map((c) => (
          <Link
            key={c.k}
            href={`/logistica?cola=${c.k}`}
            className={cx(
              "rounded-xl border px-4 py-3 transition",
              cola.k === c.k ? "border-primario/50 bg-primario/10" : "border-borde bg-superficie hover:border-borde-fuerte",
            )}
          >
            <div className="text-xs uppercase tracking-wide text-texto-suave">{c.t}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums text-texto">{conteo(c.k)}</div>
          </Link>
        ))}
        <Link href="/devoluciones" className="rounded-xl border border-borde bg-superficie px-4 py-3 transition hover:border-borde-fuerte">
          <div className="text-xs uppercase tracking-wide text-texto-suave">Devoluciones</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-texto">{devoluciones.count ?? 0}</div>
        </Link>
      </div>
      <p className="mb-4 text-sm text-texto-suave">{cola.ayuda}</p>

      {filas.length === 0 ? (
        <Vacio>No hay órdenes en esta cola.</Vacio>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {filas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA).map((o) => {
            const items = [...o.orden_items].sort((a, b) => a.id - b.id);
            const desde = o.despachada_en ?? o.preparacion_en ?? o.confirmada_en;
            return (
              <article key={o.id} className="flex flex-col rounded-xl border border-borde bg-superficie">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-borde px-4 py-3">
                  <div>
                    <Link href={`/ordenes/${o.id}`} className="font-mono font-semibold text-texto hover:text-primario-claro">
                      {codigoOrden(o.numero)}
                    </Link>
                    <span className="ml-2 text-xs text-texto-tenue">desde {fecha(desde)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!o.requiere_envio && <Etiqueta tono="info">Solo servicios</Etiqueta>}
                    <Etiqueta tono={ESTADOS_ORDEN[o.estado].tono}>{ESTADOS_ORDEN[o.estado].texto}</Etiqueta>
                  </div>
                </header>
                <div className="grid flex-1 gap-4 p-4 sm:grid-cols-[1fr_220px]">
                  <div className="space-y-3 text-sm">
                    <div>
                      <div className="font-medium text-texto">{o.clientes?.nombre}</div>
                      <div className="mt-1 flex items-start gap-1.5 text-texto-suave">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        {[o.direccion_envio, o.ciudad_envio].filter(Boolean).join(", ") || "Sin dirección"}
                      </div>
                      {o.clientes?.telefono && (
                        <div className="mt-1 flex items-center gap-1.5 text-texto-suave">
                          <Phone className="h-3.5 w-3.5" /> {o.clientes.telefono}
                        </div>
                      )}
                    </div>
                    <ul className="divide-y divide-borde rounded-lg border border-borde">
                      {items.map((i) => (
                        <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                          <span className="text-texto">
                            {i.descripcion}
                            {i.productos?.sku && <span className="ml-1.5 font-mono text-xs text-texto-tenue">{i.productos.sku}</span>}
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums text-texto">× {i.cantidad}</span>
                        </li>
                      ))}
                    </ul>
                    {o.notas && <p className="rounded-lg bg-alerta/10 px-3 py-2 text-alerta">Nota: {o.notas}</p>}
                    {o.guia && (
                      <p className="text-texto-suave">
                        {o.transportadora} · guía <span className="font-mono text-texto">{o.guia}</span>
                      </p>
                    )}
                    {o.estado === "entregada" && (
                      <p className="text-texto-suave">
                        Entregada {fecha(o.entregada_en)}
                        {o.recibido_por && ` · recibió ${o.recibido_por}`}
                      </p>
                    )}
                    {o.vendedor && <p className="text-xs text-texto-tenue">Vendedor: {o.vendedor.nombre_completo}</p>}
                  </div>
                  <div className="space-y-2">
                    {puedeMover && <PanelLogistica key={o.estado} id={o.id} estado={o.estado} requiereEnvio={o.requiere_envio} />}
                    <Link
                      href={`/comprobante/${o.id}`}
                      target="_blank"
                      className="flex items-center justify-center gap-1.5 rounded-lg border border-borde px-3 py-2 text-sm text-texto-suave hover:border-borde-fuerte hover:text-texto"
                    >
                      <FileText className="h-4 w-4" /> Comprobante
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <Paginacion pagina={pagina} total={filas.length} porPagina={POR_PAGINA} enlace={(n) => `/logistica?cola=${cola.k}&pagina=${n}`} />
    </>
  );
}
