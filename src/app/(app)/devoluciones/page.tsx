import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { codigoCambio } from "@/lib/cambios";
import { LO_VEN, estadoDevolucion, referencia, type Devolucion } from "@/lib/devoluciones";
import { codigoOrden, fecha, pesos } from "@/lib/formato";
import { leerPagina, tramo } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Encabezado, Etiqueta, Tabla, Td, Th, Vacio } from "@/components/ui";
import { Pestanas, VISTAS, devolucionesDe } from "./pestanas";

export const metadata: Metadata = { title: "Devoluciones" };

type Fila = Devolucion & {
  id: string;
  motivo: string;
  valor: number;
  creado_en: string;
  ordenes: { id: string; numero: number; clientes: { nombre: string } | null } | null;
  cambios: { numero: number } | null;
  devolucion_items: { cantidad: number }[];
};

export default async function Devoluciones({ searchParams }: PageProps<"/devoluciones">) {
  await exigirPermiso(...LO_VEN);
  const sp = await searchParams;
  const vista = VISTAS.find((v) => v.k === sp.ver)?.k ?? "abiertas";
  const pagina = leerPagina(sp.pagina);
  const enlace = (n: number) => `/devoluciones?ver=${vista}&pagina=${n}`;

  const supabase = await crearClienteServidor();
  const { data, count, error } = await devolucionesDe(
    supabase,
    vista,
    "id, numero, tipo, estado, regreso, motivo, valor, creado_en, ordenes(id, numero, clientes(nombre)), cambios!devoluciones_cambio_fk(numero), devolucion_items(cantidad)",
  )
    .order("creado_en", { ascending: false })
    .order("id")
    .range(...tramo(pagina));
  if (pagina > 1 && !data?.length) redirect(enlace(1));
  if (error) throw error;
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado titulo="Devoluciones" descripcion="Pedidos que el cliente no recibió y productos que devuelve después de la entrega." />
      <Pestanas actual={vista} />
      <Tabla>
        <thead>
          <tr>
            <Th>Referencia</Th>
            <Th>Cliente</Th>
            <Th>Motivo</Th>
            <Th>Fecha</Th>
            <Th className="text-right">Unid.</Th>
            <Th className="text-right">Valor</Th>
            <Th>Estado</Th>
          </tr>
        </thead>
        <tbody>
          {filas.map((d) => {
            const estado = estadoDevolucion(d);
            return (
              <tr key={d.id} className="hover:bg-superficie-2/60">
                <Td className="whitespace-nowrap">
                  <Link href={`/devoluciones/${d.id}`} className="font-mono text-primario-claro hover:underline">
                    {referencia(d, d.ordenes?.numero ?? 0)}
                  </Link>
                  <span className="block text-xs text-texto-tenue">{d.tipo === "rechazo" ? "No recibida" : `de ${codigoOrden(d.ordenes?.numero ?? 0)}`}{d.cambios && ` · ${codigoCambio(d.cambios.numero)}`}</span>
                </Td>
                <Td>{d.ordenes?.clientes?.nombre ?? "—"}</Td>
                <Td className="text-texto-suave">{d.motivo}</Td>
                <Td className="whitespace-nowrap text-texto-suave">{fecha(d.creado_en, false)}</Td>
                <Td className="text-right tabular-nums">{d.devolucion_items.reduce((s, i) => s + i.cantidad, 0)}</Td>
                <Td className="text-right font-medium tabular-nums">{pesos(d.valor)}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    <Etiqueta tono={estado.tono}>{estado.texto}</Etiqueta>
                    {d.regreso === "pendiente" && <Etiqueta tono="alerta">Por regresar</Etiqueta>}
                  </div>
                </Td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>{vista === "abiertas" ? "No hay devoluciones abiertas." : "No hay devoluciones en esta vista."}</Vacio>}
      <Paginacion pagina={pagina} total={count ?? 0} enlace={enlace} />
    </>
  );
}
