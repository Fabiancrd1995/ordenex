import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus, Target, UserRound } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Boton, Encabezado, Etiqueta, Tarjeta, TonoRol, Vacio, cx } from "@/components/ui";
import { FormularioGrupo } from "./formulario";

export const metadata: Metadata = { title: "Grupos" };

const pesos = (v: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(v);

type Miembro = { id: string; nombre_completo: string; grupo_id: string | null; activo: boolean; roles: { codigo: string; nombre: string } };

export default async function Grupos({ searchParams }: PageProps<"/admin/grupos">) {
  await exigirPermiso("grupos.gestionar");
  const sp = await searchParams;
  const supabase = await crearClienteServidor();

  const [{ data: grupos }, { data: perfiles }] = await Promise.all([
    supabase.from("grupos").select("id, nombre, descripcion, coordinador_id, meta_mensual, activo").order("nombre"),
    supabase.from("perfiles").select("id, nombre_completo, grupo_id, activo, roles(codigo, nombre)").order("nombre_completo"),
  ]);
  const miembros = (perfiles ?? []) as unknown as Miembro[];
  const coordinadores = miembros
    .filter((p) => p.roles.codigo === "coordinador" && p.activo)
    .map((p) => ({ id: p.id, nombre: p.nombre_completo }));
  const nombreDe = (id: string | null) => miembros.find((m) => m.id === id)?.nombre_completo;
  const editando = (grupos ?? []).find((g) => g.id === sp.editar);
  const sinGrupo = miembros.filter((m) => !m.grupo_id && m.roles.codigo === "vendedor" && m.activo);

  return (
    <>
      <Encabezado
        titulo="Grupos de venta"
        descripcion="Cada grupo tiene un coordinador que ve los avances, métricas e informes de sus vendedores."
        acciones={
          editando && (
            <Link href="/admin/grupos">
              <Boton variante="secundario">
                <Plus className="h-4 w-4" /> Nuevo grupo
              </Boton>
            </Link>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          {(grupos ?? []).length === 0 && <Vacio>Aún no hay grupos. Crea el primero con el formulario.</Vacio>}
          {(grupos ?? []).map((g) => {
            const integrantes = miembros.filter((m) => m.grupo_id === g.id);
            return (
              <section
                key={g.id}
                className={cx(
                  "rounded-xl border bg-superficie p-5",
                  editando?.id === g.id ? "border-primario/50" : "border-borde",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-semibold">{g.nombre}</h2>
                      {!g.activo && <Etiqueta tono="peligro">Inactivo</Etiqueta>}
                    </div>
                    {g.descripcion && <p className="mt-0.5 text-sm text-texto-suave">{g.descripcion}</p>}
                  </div>
                  <Link href={`/admin/grupos?editar=${g.id}`} className="inline-flex items-center gap-1 text-sm text-primario-claro hover:underline">
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </Link>
                </div>
                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
                  <span className="inline-flex items-center gap-1.5 text-texto-suave">
                    <UserRound className="h-4 w-4" /> Coordinador:{" "}
                    <span className="text-texto">{nombreDe(g.coordinador_id) ?? "Sin asignar"}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-texto-suave">
                    <Target className="h-4 w-4" /> Meta mensual: <span className="text-texto">{pesos(Number(g.meta_mensual))}</span>
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {integrantes.length === 0 && <span className="text-sm text-texto-tenue">Sin integrantes. Asígnalos desde Usuarios.</span>}
                  {integrantes.map((m) => (
                    <Link key={m.id} href={`/admin/usuarios/${m.id}`} className="rounded-lg border border-borde bg-superficie-2 px-3 py-1.5 text-sm hover:border-borde-fuerte">
                      {m.nombre_completo} <Etiqueta tono={TonoRol(m.roles.codigo)}>{m.roles.nombre}</Etiqueta>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
          {sinGrupo.length > 0 && (
            <p className="text-sm text-alerta">
              {sinGrupo.length} vendedor(es) activo(s) sin grupo: {sinGrupo.map((m) => m.nombre_completo).join(", ")}.
            </p>
          )}
        </div>

        <Tarjeta titulo={editando ? `Editar «${editando.nombre}»` : "Nuevo grupo"}>
          <FormularioGrupo grupo={editando ? { ...editando, meta_mensual: Number(editando.meta_mensual) } : undefined} coordinadores={coordinadores} />
        </Tarjeta>
      </div>
    </>
  );
}
