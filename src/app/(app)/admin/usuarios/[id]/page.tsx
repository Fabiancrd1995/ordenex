import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado, Etiqueta, Tarjeta, TonoRol } from "@/components/ui";
import { AccionesCuenta, FormularioEditarUsuario, FormularioPermisosExtra } from "../formularios";

export const metadata: Metadata = { title: "Gestionar usuario" };

export default async function DetalleUsuario({ params }: PageProps<"/admin/usuarios/[id]">) {
  const { id } = await params;
  const sesion = await exigirPermiso("usuarios.ver", "usuarios.gestionar");
  const supabase = await crearClienteServidor();

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id, usuario, nombre_completo, documento, telefono, rol_id, grupo_id, activo, debe_cambiar_clave, roles(codigo, nombre)")
    .eq("id", id)
    .maybeSingle();
  if (!perfil) notFound();

  const rol = perfil.roles as unknown as { codigo: string; nombre: string };
  const esAdminObjetivo = rol.codigo === "admin";
  const puedeGestionar = tiene(sesion, "usuarios.gestionar") && (!esAdminObjetivo || sesion.rol.codigo === "admin");

  const [{ data: roles }, { data: grupos }, { data: catalogo }, { data: delRol }, { data: extra }] = await Promise.all([
    supabase.from("roles").select("id, nombre, codigo").order("nombre"),
    supabase.from("grupos").select("id, nombre").order("nombre"),
    supabase.from("permisos").select("codigo, modulo, descripcion").order("orden"),
    supabase.from("rol_permisos").select("permiso").eq("rol_id", perfil.rol_id),
    supabase.from("usuario_permisos").select("permiso").eq("perfil_id", id),
  ]);
  const rolesPermitidos = (roles ?? []).filter((r) => r.codigo !== "admin" || sesion.rol.codigo === "admin");

  return (
    <>
      <Link href="/admin/usuarios" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Usuarios
      </Link>
      <Encabezado
        titulo={perfil.nombre_completo}
        descripcion={`Usuario: ${perfil.usuario}`}
        acciones={
          <div className="flex items-center gap-2">
            <Etiqueta tono={TonoRol(rol.codigo)}>{rol.nombre}</Etiqueta>
            {perfil.activo ? <Etiqueta tono="exito">Activo</Etiqueta> : <Etiqueta tono="peligro">Inactivo</Etiqueta>}
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Tarjeta titulo="Datos y rol" className="lg:col-span-2">
          <FormularioEditarUsuario
            perfil={perfil}
            roles={rolesPermitidos.length ? rolesPermitidos : (roles ?? [])}
            grupos={grupos ?? []}
            bloqueado={!puedeGestionar}
          />
        </Tarjeta>
        <Tarjeta titulo="Acceso" descripcion={perfil.debe_cambiar_clave ? "Tiene una clave temporal pendiente de cambio." : undefined}>
          {puedeGestionar ? (
            <AccionesCuenta perfil={perfil} esUnoMismo={perfil.id === sesion.id} />
          ) : (
            <p className="text-sm text-texto-suave">No tienes permiso para gestionar esta cuenta.</p>
          )}
        </Tarjeta>
        <Tarjeta
          titulo="Permisos"
          descripcion={
            esAdminObjetivo
              ? "El administrador tiene todos los permisos por definición."
              : "Los permisos del rol vienen marcados. Puedes otorgar permisos adicionales solo a esta persona."
          }
          className="lg:col-span-3"
        >
          {!esAdminObjetivo && (
            <FormularioPermisosExtra
              perfilId={perfil.id}
              catalogo={catalogo ?? []}
              delRol={(delRol ?? []).map((p) => p.permiso)}
              extra={(extra ?? []).map((p) => p.permiso)}
              bloqueado={!puedeGestionar}
            />
          )}
        </Tarjeta>
      </div>
    </>
  );
}
