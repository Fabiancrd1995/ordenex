import type { Metadata } from "next";
import Link from "next/link";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { LO_VEN, RESPONSABLES, TIPOS_KO, referencia } from "@/lib/devoluciones";
import { fecha } from "@/lib/formato";
import { Encabezado, Etiqueta, Tabla, Tarjeta, Td, Th, Vacio } from "@/components/ui";
import { Pestanas } from "../pestanas";
import { CerrarKo } from "./cerrar";

export const metadata: Metadata = { title: "Productos KO" };

type Ko = {
  id: number;
  descripcion: string;
  tipo: string;
  responsable: string;
  cantidad: number;
  estado: string;
  nota: string | null;
  creado_en: string;
  cerrado_en: string | null;
  productos: { sku: string } | null;
  devoluciones: { id: string; numero: number | null; nota_revision: string | null } | null;
  ordenes: { numero: number } | null;
};

export default async function ProductosKo() {
  const sesion = await exigirPermiso(...LO_VEN);
  const puedeCerrar = tiene(sesion, "devoluciones.revisar");
  const supabase = await crearClienteServidor();
  const columnas =
    "id, descripcion, tipo, responsable, cantidad, estado, nota, creado_en, cerrado_en, productos(sku), devoluciones(id, numero, nota_revision), ordenes(numero)";
  const [abiertos, cerrados] = await Promise.all([
    supabase.from("productos_ko").select(columnas).eq("estado", "pendiente").order("creado_en").limit(200),
    supabase.from("productos_ko").select(columnas).neq("estado", "pendiente").order("cerrado_en", { ascending: false }).limit(25),
  ]);
  if (abiertos.error) throw abiertos.error;
  const pendientes = (abiertos.data ?? []) as unknown as Ko[];
  const historial = (cerrados.data ?? []) as unknown as Ko[];

  const origen = (k: Ko) =>
    k.devoluciones && (
      <Link href={`/devoluciones/${k.devoluciones.id}`} className="font-mono text-primario-claro hover:underline">
        {referencia(k.devoluciones, k.ordenes?.numero ?? 0)}
      </Link>
    );

  return (
    <>
      <Encabezado titulo="Devoluciones" descripcion="Unidades dañadas de fábrica o en el transporte. No cuentan en el stock hasta que se repongan." />
      <Pestanas actual="ko" />
      {pendientes.length === 0 ? (
        <Vacio>No hay productos KO por resolver.</Vacio>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {pendientes.map((k) => (
            <article key={k.id} className="rounded-xl border border-borde bg-superficie p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-semibold">{k.descripcion}</h2>
                  <p className="text-xs text-texto-tenue">
                    <span className="font-mono">{k.productos?.sku}</span> · desde {fecha(k.creado_en, false)} · {origen(k)}
                  </p>
                </div>
                <Etiqueta tono={k.tipo === "fabrica" ? "peligro" : "alerta"}>{TIPOS_KO[k.tipo]}</Etiqueta>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-texto-tenue">Unidades</dt>
                  <dd className="text-lg font-semibold tabular-nums">{k.cantidad}</dd>
                </div>
                <div>
                  <dt className="text-texto-tenue">Responde</dt>
                  <dd>{RESPONSABLES[k.responsable]}</dd>
                </div>
              </dl>
              {k.devoluciones?.nota_revision && <p className="mt-3 text-sm text-texto-suave">{k.devoluciones.nota_revision}</p>}
              {puedeCerrar && <CerrarKo id={k.id} cantidad={k.cantidad} />}
            </article>
          ))}
        </div>
      )}
      {historial.length > 0 && (
        <Tarjeta titulo="Últimos resueltos" className="mt-6">
          <Tabla>
            <thead>
              <tr>
                <Th>Producto</Th>
                <Th>Origen</Th>
                <Th className="text-right">Unid.</Th>
                <Th>Resuelto</Th>
                <Th>Resultado</Th>
              </tr>
            </thead>
            <tbody>
              {historial.map((k) => (
                <tr key={k.id}>
                  <Td>
                    {k.descripcion}
                    <span className="block text-xs text-texto-tenue">{TIPOS_KO[k.tipo]}</span>
                  </Td>
                  <Td>{origen(k)}</Td>
                  <Td className="text-right tabular-nums">{k.cantidad}</Td>
                  <Td className="whitespace-nowrap text-texto-suave">{fecha(k.cerrado_en, false)}</Td>
                  <Td>
                    <Etiqueta tono={k.estado === "repuesto" ? "exito" : "peligro"}>{k.estado === "repuesto" ? "Repuesto" : "Pérdida"}</Etiqueta>
                    {k.nota && <span className="mt-1 block text-xs text-texto-suave">{k.nota}</span>}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Tabla>
        </Tarjeta>
      )}
    </>
  );
}
