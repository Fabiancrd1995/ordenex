import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { vendedoresAsignables, puedeVerEquipo } from "@/lib/comercial";
import { ESTADOS_PROSPECTO, ORIGENES, fecha, terminoBusqueda } from "@/lib/formato";
import { Boton, Encabezado, Entrada, Etiqueta, Selector, Tabla, Td, Th, Vacio, cx } from "@/components/ui";

export const metadata: Metadata = { title: "Prospectos" };

type Fila = {
  id: string;
  nombre: string;
  telefono: string | null;
  ciudad: string | null;
  origen: string;
  estado: string;
  creado_en: string;
  vendedor_id: string | null;
  productos: { nombre: string } | null;
  perfiles: { nombre_completo: string } | null;
};

export default async function Prospectos({ searchParams }: PageProps<"/prospectos">) {
  const sesion = await exigirPermiso("prospectos.ver_propios", "prospectos.ver_grupo", "prospectos.ver_todos");
  const equipo = puedeVerEquipo(sesion, "prospectos");
  const sp = await searchParams;
  const q = terminoBusqueda(typeof sp.q === "string" ? sp.q : "");
  const estado = typeof sp.estado === "string" ? sp.estado : "abiertos";
  const vendedor = typeof sp.vendedor === "string" ? sp.vendedor : "";

  const supabase = await crearClienteServidor();
  let consulta = supabase
    .from("prospectos")
    .select("id, nombre, telefono, ciudad, origen, estado, creado_en, vendedor_id, productos(nombre), perfiles!prospectos_vendedor_id_fkey(nombre_completo)")
    .order("creado_en", { ascending: false })
    .limit(300);
  if (q) consulta = consulta.or(`nombre.ilike.%${q}%,telefono.ilike.%${q}%,correo.ilike.%${q}%`);
  if (vendedor === "sin") consulta = consulta.is("vendedor_id", null);
  else if (vendedor) consulta = consulta.eq("vendedor_id", vendedor);

  const [{ data }, vendedores] = await Promise.all([consulta, equipo ? vendedoresAsignables(sesion) : Promise.resolve([])]);
  const todas = (data ?? []) as unknown as Fila[];
  const conteo = (e: string) => todas.filter((p) => p.estado === e).length;
  const abiertos = todas.filter((p) => ["nuevo", "contactado", "en_negociacion"].includes(p.estado));
  const filas = estado === "abiertos" ? abiertos : estado === "todos" ? todas : todas.filter((p) => p.estado === estado);

  const pestanas = [
    { k: "abiertos", t: "Abiertos", n: abiertos.length },
    ...Object.entries(ESTADOS_PROSPECTO).map(([k, v]) => ({ k, t: v.texto, n: conteo(k) })),
    { k: "todos", t: "Todos", n: todas.length },
  ];
  const enlace = (cambios: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(vendedor ? { vendedor } : {}), estado, ...cambios });
    return `/prospectos?${p}`;
  };

  return (
    <>
      <Encabezado
        titulo="Prospectos"
        descripcion={equipo ? "Interesados de tu equipo y su seguimiento." : "Tus interesados y su seguimiento."}
        acciones={
          tiene(sesion, "prospectos.crear") && (
            <Link href="/prospectos/nuevo">
              <Boton>
                <Plus className="h-4 w-4" /> Nuevo prospecto
              </Boton>
            </Link>
          )
        }
      />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {pestanas.map((p) => (
          <Link
            key={p.k}
            href={enlace({ estado: p.k })}
            className={cx(
              "rounded-lg border px-3 py-1.5 text-sm transition",
              estado === p.k ? "border-primario/50 bg-primario/15 text-texto" : "border-borde text-texto-suave hover:border-borde-fuerte",
            )}
          >
            {p.t} <span className="ml-1 tabular-nums text-texto-tenue">{p.n}</span>
          </Link>
        ))}
      </div>

      <form className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px_auto]">
        <input type="hidden" name="estado" value={estado} />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-texto-tenue" />
          <Entrada name="q" defaultValue={q} placeholder="Buscar por nombre, teléfono o correo" className="pl-9" />
        </div>
        {equipo ? (
          <Selector name="vendedor" defaultValue={vendedor}>
            <option value="">Todos los vendedores</option>
            <option value="sin">Sin asignar</option>
            {vendedores.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </Selector>
        ) : (
          <span />
        )}
        <Boton variante="secundario" type="submit">
          Buscar
        </Boton>
      </form>

      <Tabla>
        <thead>
          <tr>
            <Th>Prospecto</Th>
            <Th>Interés</Th>
            <Th>Origen</Th>
            <Th>Estado</Th>
            {equipo && <Th>Vendedor</Th>}
            <Th>Registrado</Th>
          </tr>
        </thead>
        <tbody>
          {filas.map((p) => (
            <tr key={p.id} className="hover:bg-superficie-2/60">
              <Td>
                <Link href={`/prospectos/${p.id}`} className="font-medium hover:text-primario-claro">
                  {p.nombre}
                </Link>
                <span className="block text-xs text-texto-tenue">
                  {[p.telefono, p.ciudad].filter(Boolean).join(" · ") || "—"}
                </span>
              </Td>
              <Td className="text-texto-suave">{p.productos?.nombre ?? "—"}</Td>
              <Td className="text-texto-suave">{ORIGENES[p.origen] ?? p.origen}</Td>
              <Td>
                <Etiqueta tono={ESTADOS_PROSPECTO[p.estado]?.tono}>{ESTADOS_PROSPECTO[p.estado]?.texto ?? p.estado}</Etiqueta>
              </Td>
              {equipo && (
                <Td className="text-texto-suave">{p.perfiles?.nombre_completo ?? <Etiqueta tono="alerta">Sin asignar</Etiqueta>}</Td>
              )}
              <Td className="whitespace-nowrap text-texto-suave">{fecha(p.creado_en, false)}</Td>
            </tr>
          ))}
        </tbody>
      </Tabla>
      {filas.length === 0 && <Vacio>No hay prospectos en esta vista.</Vacio>}
    </>
  );
}
