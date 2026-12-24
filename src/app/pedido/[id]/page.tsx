import type { Metadata } from "next";
import { BadgeCheck, Check, Clock, PackageX, SearchX, XCircle } from "lucide-react";
import { obtenerEmpresa } from "@/lib/empresa";
import { ZONA, codigoOrden, pesos } from "@/lib/formato";
import { consultarPedido, estiloDocumento, type PedidoPublico } from "@/lib/pedido-publico";
import { LogoEmpresa } from "@/components/marca";
import { cx } from "@/components/ui";

// Página pública (sin sesión): el enlace solo lo tiene quien recibió el comprobante.
export const metadata: Metadata = {
  title: "Consulta de pedido",
  description: "Estado del pedido",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const corta = (v: string | null, conHora = true) =>
  v
    ? new Intl.DateTimeFormat("es-CO", {
        day: "numeric",
        month: "short",
        ...(conHora ? { hour: "numeric", minute: "2-digit" } : { year: "numeric" }),
        timeZone: ZONA,
      }).format(new Date(v))
    : null;

function pasosDe(p: PedidoPublico) {
  const orden = ["confirmada", "en_preparacion", "despachada", "entregada"];
  const actual = orden.indexOf(p.estado);
  const envio = [p.transportadora, p.guia && `Guía ${p.guia}`].filter(Boolean).join(" · ");
  const pasos = [
    { k: "confirmada", titulo: "Confirmado", fecha: p.confirmada_en, extra: "" },
    { k: "en_preparacion", titulo: "En preparación", fecha: p.preparacion_en, extra: "" },
    { k: "despachada", titulo: "Despachado", fecha: p.despachada_en, extra: envio },
    { k: "entregada", titulo: "Entregado", fecha: p.entregada_en, extra: "" },
  ];
  return pasos
    .filter((x) => {
      if (!p.requiere_envio) return x.k === "confirmada" || x.k === "entregada";
      // Entregado en el punto: nunca hubo despacho.
      return !(x.k === "despachada" && p.estado === "entregada" && !p.despachada_en);
    })
    .map((x) => {
      const hecho = orden.indexOf(x.k) <= actual;
      return { ...x, hecho, detalle: hecho ? [corta(x.fecha), x.extra].filter(Boolean).join(" · ") : "Pendiente" };
    });
}

const AVISOS: Record<string, { texto: string; clase: string; icono: typeof Check }> = {
  cancelada: { texto: "Este pedido fue cancelado", clase: "tinte-peligro text-peligro border-peligro/30", icono: XCircle },
  rechazada: { texto: "Este pedido no fue aprobado", clase: "tinte-peligro text-peligro border-peligro/30", icono: XCircle },
  no_recibida: { texto: "No se pudo entregar este pedido", clase: "tinte-alerta text-alerta border-alerta/30", icono: PackageX },
  devuelta: { texto: "Este pedido fue devuelto", clase: "tinte-alerta text-alerta border-alerta/30", icono: PackageX },
  reservada: { texto: "Pedido reservado, pendiente de confirmación", clase: "tinte-alerta text-alerta border-alerta/30", icono: Clock },
  pendiente_aprobacion: { texto: "Pedido pendiente de confirmación", clase: "tinte-alerta text-alerta border-alerta/30", icono: Clock },
};
const AUTENTICO = { texto: "Comprobante auténtico", clase: "tinte-exito text-exito border-exito/30", icono: BadgeCheck };

export default async function ConsultaPedido({ params }: PageProps<"/pedido/[id]">) {
  const { id } = await params;
  const [empresa, pedido] = await Promise.all([obtenerEmpresa(), consultarPedido(id)]);
  const aviso = pedido ? (AVISOS[pedido.estado] ?? AUTENTICO) : null;

  return (
    <div className="min-h-screen bg-fondo text-texto" style={estiloDocumento(empresa)}>
      <main className="mx-auto max-w-md px-5 py-7 text-sm">
        <header className="flex items-center gap-3">
          <LogoEmpresa empresa={empresa} className="h-11 w-11 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <p className="truncate text-base font-semibold">{empresa.nombre}</p>
            <h1 className="text-texto-suave">Consulta de pedido</h1>
          </div>
        </header>

        {pedido && aviso ? (
          <>
            <p className={cx("mt-5 flex items-center gap-2 rounded-xl border px-4 py-3 font-semibold", aviso.clase)}>
              <aviso.icono className="h-5 w-5 shrink-0" /> {aviso.texto}
            </p>
            <section className="mt-4 rounded-xl border border-borde bg-superficie p-5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-texto-tenue">Pedido</p>
              <p className="font-mono text-xl font-bold">{codigoOrden(pedido.numero)}</p>
              {!AVISOS[pedido.estado] && (
                <ol className="mt-4">
                  {pasosDe(pedido).map((x, i, todos) => (
                    <li key={x.k} className="relative flex gap-3 pb-5 last:pb-0">
                      {i < todos.length - 1 && (
                        <span className={cx("absolute bottom-0 left-[11px] top-6 w-0.5", todos[i + 1].hecho ? "bg-primario" : "bg-borde")} />
                      )}
                      <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", x.hecho ? "border-primario bg-primario text-sobre-marca" : "border-borde-fuerte bg-superficie")}>
                        {x.hecho && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      </span>
                      <div>
                        <p className={x.hecho ? "font-semibold" : "text-texto-tenue"}>{x.titulo}</p>
                        <p className="text-xs text-texto-tenue">{x.detalle}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <dl className="mt-4 space-y-2.5 rounded-xl border border-borde bg-superficie p-5">
              {[
                ["Fecha", corta(pedido.creado_en, false)],
                ["Productos", `${pedido.unidades} ${pedido.unidades === 1 ? "unidad" : "unidades"}`],
                ["Total", pesos(pedido.total)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-texto-suave">{k}</dt>
                  <dd className="font-semibold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <section className="mt-5 rounded-xl border border-borde bg-superficie p-6 text-center">
            <SearchX className="mx-auto h-9 w-9 text-texto-tenue" />
            <p className="mt-3 text-base font-semibold">No encontramos este pedido</p>
            <p className="mt-1 text-texto-suave">Escanea de nuevo el código. Si el problema sigue, confirma con la empresa que el comprobante sea auténtico.</p>
          </section>
        )}

        {empresa.telefono && (
          <p className="mt-5 text-center text-xs text-texto-tenue">
            ¿Dudas? Llámanos:{" "}
            <a href={`tel:${empresa.telefono.replace(/[^\d+]/g, "")}`} className="font-medium text-primario-claro hover:underline">
              {empresa.telefono}
            </a>
          </p>
        )}
      </main>
    </div>
  );
}
