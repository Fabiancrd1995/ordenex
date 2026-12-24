import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPermiso } from "@/lib/auth";
import { CAMBIOS_ABIERTOS, codigoCambio, estadoCambio, reservaVencida, textoSaldo } from "@/lib/cambios";
import { LO_VEN } from "@/lib/devoluciones";
import { codigoOrden, fecha } from "@/lib/formato";
import { leerPagina, tramo } from "@/lib/paginas";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Paginacion } from "@/components/paginacion";
import { Encabezado, Etiqueta, Tabla, Td, Th, Vacio, cx } from "@/components/ui";
import { Pestanas } from "../pestanas";

export const metadata: Metadata = { title: "Cambios" };

type Fila = {
  id: string;
  numero: number;
  estado: string;
  saldo: number;
  reserva_hasta: string;
  pago_registrado_en: string | null;
  creado_en: string;
  original: { numero: number; clientes: { nombre: string } | null } | null;
  devoluciones: { estado: string; motivo: string } | null;
};

export default async function Cambios({ searchParams }: PageProps<"/devoluciones/cambios">) {
  await exigirPermiso(...LO_VEN);
  const sp = await searchParams;
  const ver = sp.ver === "cerrados" ? "cerrados" : "abiertos";
  const pagina = leerPagina(sp.pagina);
  const enlace = (n: number) => `/devoluciones/cambios?ver=${ver}&pagina=${n}`;

  const supabase = await crearClienteServidor();
  const consulta = supabase
    .from("cambios")
    .select(
      "id, numero, estado, saldo, reserva_hasta, pago_registrado_en, creado_en, original:ordenes!cambios_orden_id_fkey(numero, clientes(nombre)), devoluciones!devoluciones_cambio_fk(estado, motivo)",
      { count: "exact" },
    );
  const lista = `(${CAMBIOS_ABIERTOS.join(",")})`;
  const { data, count, error } = await (ver === "abiertos" ? consulta.in("estado", CAMBIOS_ABIERTOS) : consulta.not("estado", "in", lista))
    .order("creado_en", { ascending: false })
    .order("id")
    .range(...tramo(pagina));
  if (pagina > 1 && !data?.length) redirect(enlace(1));
  if (error) throw error;
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado titulo="Cambios" descripcion="El cliente devuelve un producto y se lleva otro. Todo se maneja con un solo saldo." />
      <Pestanas actual="cambios" />
      <nav className="mb-4 flex gap-4 text-sm" aria-label="Vistas de cambios">
        {(["abiertos", "cerrados"] as const).map((v) => (
          <Link key={v} href={`/devoluciones/cambios?ver=${v}`} aria-current={v === ver ? "page" : undefined} className={cx("border-b-2 pb-1", v === ver ? "border-primario-claro" : "border-transparent text-texto-suave hover:text-texto")}>
            {v === "abiertos" ? "Abiertos" : "Terminados"}
          </Link>
        ))}
      </nav>
      <Tabla>
        <thead>
          <tr>
            <Th>Referencia</Th>
            <Th>Cliente</Th>
            <Th>Motivo</Th>
            <Th>Fecha</Th>
            <Th className="text-right">Saldo</Th>
            <Th>Estado</Th>
          </tr>
        </thead>
        <tbody>
          {filas.map((c) => {
            const estado = estadoCambio(c, c.devoluciones?.estado);
            return (
              <tr key={c.id} className="hover:bg-superficie-2/60">
                <Td className="whitespace-nowrap">
                  <Link href={`/devoluciones/cambios/${c.id}`} className="font-mono text-primario-claro hover:underline">
                    {codigoCambio(c.numero)}
                  </Link>
                  <span className="block text-xs text-texto-tenue">de {codigoOrden(c.original?.numero ?? 0)}</span>
                </Td>
                <Td>{c.original?.clientes?.nombre ?? "—"}</Td>
                <Td className="text-texto-suave">{c.devoluciones?.motivo}</Td>
                <Td className="whitespace-nowrap text-texto-suave">{fecha(c.creado_en, false)}</Td>
                <Td className="text-right tabular-nums">{textoSaldo(Number(c.saldo))}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    <Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>
                    {reservaVencida(c) && <Etiqueta tono="peligro">Reserva vencida</Etiqueta>}
                  </div>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>{ver === "abiertos" ? "No hay cambios abiertos." : "Todavía no hay cambios terminados."}</Vacio>}
      <Paginacion pagina={pagina} total={count ?? 0} enlace={enlace} />
    </>
  );
}
