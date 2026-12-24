import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { buscarEn } from "@/lib/busqueda";
import { crearClienteServidor } from "@/lib/supabase/server";
import { puedeVerEquipo } from "@/lib/comercial";
import { fecha, pesos, terminoBusqueda } from "@/lib/formato";
import { leerPagina, tramo } from "@/lib/paginas";
import { Paginacion } from "@/components/paginacion";
import { Boton, Encabezado, Entrada, Tabla, Td, Th, Vacio } from "@/components/ui";

export const metadata: Metadata = { title: "Clientes" };

type Fila = {
  id: string;
  tipo_documento: string;
  documento: string | null;
  nombre: string;
  telefono: string | null;
  ciudad: string | null;
  perfiles: { nombre_completo: string } | null;
  ordenes: { total: number; estado: string; creado_en: string; devoluciones: { valor_aceptado: number }[] }[];
};

const devuelto = (xs: { valor_aceptado: number }[]) => xs.reduce((s, d) => s + Number(d.valor_aceptado), 0);
const VALIDAS = ["confirmada", "en_preparacion", "despachada", "entregada"];

export default async function Clientes({ searchParams }: PageProps<"/clientes">) {
  const sesion = await exigirPermiso("clientes.ver");
  const equipo = puedeVerEquipo(sesion, "ordenes");
  const sp = await searchParams;
  const q = terminoBusqueda(typeof sp.q === "string" ? sp.q : "");

  const pagina = leerPagina(sp.pagina);
  const enlace = (n: number) => `/clientes?${new URLSearchParams({ ...(q ? { q } : {}), pagina: String(n) })}`;

  const supabase = await crearClienteServidor();
  const columnas = "id, tipo_documento, documento, nombre, telefono, ciudad, perfiles(nombre_completo), ordenes(total, estado, creado_en, devoluciones(valor_aceptado))";
  const { data, count } = await buscarEn(supabase, "clientes", q, columnas)
    .order("nombre")
    .order("id")
    .range(...tramo(pagina));
  if (pagina > 1 && !data?.length) redirect(enlace(1));
  const filas = (data ?? []) as unknown as Fila[];

  return (
    <>
      <Encabezado
        titulo="Clientes"
        descripcion="Personas y empresas que ya compraron o están por comprar."
        acciones={
          tiene(sesion, "clientes.gestionar") && (
            <Link href="/clientes/nuevo">
              <Boton>
                <Plus className="h-4 w-4" /> Nuevo cliente
              </Boton>
            </Link>
          )
        }
      />
      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-texto-tenue" />
          <Entrada name="q" defaultValue={q} placeholder="Buscar por nombre, documento o teléfono" className="pl-9" />
        </div>
        <Boton variante="secundario" type="submit">
          Buscar
        </Boton>
      </form>
      <Tabla>
        <thead>
          <tr>
            <Th>Cliente</Th>
            <Th>Documento</Th>
            <Th>Ciudad</Th>
            {equipo && <Th>Vendedor</Th>}
            <Th className="text-right">Órdenes</Th>
            <Th className="text-right">Total comprado</Th>
            <Th>Última compra</Th>
          </tr>
        </thead>
        <tbody>
          {filas.map((c) => {
            const validas = c.ordenes.filter((o) => VALIDAS.includes(o.estado));
            const total = validas.reduce((s, o) => s + Number(o.total) - devuelto(o.devoluciones), 0);
            const ultima = validas.map((o) => o.creado_en).sort().at(-1);
            return (
              <tr key={c.id} className="hover:bg-superficie-2/60">
                <Td>
                  <Link href={`/clientes/${c.id}`} className="font-medium hover:text-primario-claro">
                    {c.nombre}
                  </Link>
                  {c.telefono && <span className="block text-xs text-texto-tenue">{c.telefono}</span>}
                </Td>
                <Td className="text-texto-suave">
                  {c.documento ? `${c.tipo_documento} ${c.documento}` : "—"}
                </Td>
                <Td className="text-texto-suave">{c.ciudad ?? "—"}</Td>
                {equipo && <Td className="text-texto-suave">{c.perfiles?.nombre_completo ?? "—"}</Td>}
                <Td className="text-right tabular-nums">{validas.length}</Td>
                <Td className="text-right tabular-nums">{pesos(total)}</Td>
                <Td className="text-texto-suave">{ultima ? fecha(ultima, false) : "—"}</Td>
              </tr>
            );
          })}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>{q ? "Ningún cliente coincide con la búsqueda." : "No hay clientes todavía."}</Vacio>}
      <Paginacion pagina={pagina} total={count ?? 0} enlace={enlace} />
    </>
  );
}
