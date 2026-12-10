import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado, Etiqueta, Tarjeta, TonoRol, cx } from "@/components/ui";
import { BotonEliminarRol, FormularioNuevoRol, MatrizPermisos } from "./formularios";

export const metadata: Metadata = { title: "Roles y permisos" };

export default async function Roles({ searchParams }: PageProps<"/admin/roles">) {
  await exigirPermiso("roles.gestionar");
  const sp = await searchParams;
  const supabase = await crearClienteServidor();

  const [{ data: roles }, { data: catalogo }, { data: asignaciones }, { data: perfiles }] = await Promise.all([
    supabase.from("roles").select("id, codigo, nombre, descripcion, es_sistema").order("es_sistema", { ascending: false }).order("nombre"),
    supabase.from("permisos").select("codigo, modulo, descripcion").order("orden"),
    supabase.from("rol_permisos").select("rol_id, permiso"),
    supabase.from("perfiles").select("rol_id"),
  ]);

  const lista = roles ?? [];
  const seleccionado = lista.find((r) => r.id === sp.rol) ?? lista.find((r) => r.codigo === "coordinador") ?? lista[0];
  const totalPermisos = (catalogo ?? []).length;
  const permisosDe = (id: string) => (asignaciones ?? []).filter((a) => a.rol_id === id).map((a) => a.permiso);
  const usuariosDe = (id: string) => (perfiles ?? []).filter((p) => p.rol_id === id).length;

  return (
    <>
      <Encabezado
        titulo="Roles y permisos"
        descripcion="Un rol es un paquete de permisos. Asigna los permisos a cada rol y luego el rol a cada usuario."
      />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <div className="space-y-4">
          <nav className="space-y-1.5">
            {lista.map((r) => {
              const activo = r.id === seleccionado?.id;
              const n = r.codigo === "admin" ? totalPermisos : permisosDe(r.id).length;
              return (
                <Link
                  key={r.id}
                  href={`/admin/roles?rol=${r.id}`}
                  className={cx(
                    "block rounded-xl border px-4 py-3 transition",
                    activo ? "border-primario/50 bg-primario/10" : "border-borde bg-superficie hover:border-borde-fuerte",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <Etiqueta tono={TonoRol(r.codigo)}>{r.nombre}</Etiqueta>
                    {r.es_sistema && <Lock className="h-3.5 w-3.5 text-texto-tenue" aria-label="Rol del sistema" />}
                  </div>
                  <p className="mt-2 text-xs text-texto-tenue">
                    {n} permisos · {usuariosDe(r.id)} usuario(s)
                  </p>
                </Link>
              );
            })}
          </nav>
          <Tarjeta titulo="Nuevo rol" descripcion="Ej. Supervisor, Almacenista.">
            <FormularioNuevoRol />
          </Tarjeta>
        </div>

        {seleccionado && (
          <Tarjeta
            titulo={seleccionado.nombre}
            descripcion={seleccionado.descripcion ?? undefined}
            acciones={!seleccionado.es_sistema && <BotonEliminarRol rolId={seleccionado.id} nombre={seleccionado.nombre} />}
          >
            {seleccionado.codigo === "admin" && (
              <p className="mb-4 rounded-lg border border-violeta/30 bg-violeta/10 px-3 py-2 text-sm text-violeta-claro">
                El administrador tiene todos los permisos por definición y no se pueden retirar, para evitar quedar sin acceso al sistema.
              </p>
            )}
            <MatrizPermisos
              rolId={seleccionado.id}
              esAdmin={seleccionado.codigo === "admin"}
              catalogo={catalogo ?? []}
              asignados={permisosDe(seleccionado.id)}
            />
          </Tarjeta>
        )}
      </div>
    </>
  );
}
