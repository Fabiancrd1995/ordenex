import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormularioNuevoUsuario } from "../formularios";

export const metadata: Metadata = { title: "Nuevo usuario" };

export default async function NuevoUsuario() {
  const sesion = await exigirPermiso("usuarios.gestionar");
  const supabase = await crearClienteServidor();
  const [{ data: roles }, { data: grupos }] = await Promise.all([
    supabase.from("roles").select("id, nombre, codigo").order("nombre"),
    supabase.from("grupos").select("id, nombre").eq("activo", true).order("nombre"),
  ]);
  // Solo un administrador puede crear otros administradores.
  const rolesPermitidos = (roles ?? []).filter((r) => r.codigo !== "admin" || sesion.rol.codigo === "admin");

  return (
    <>
      <Link href="/admin/usuarios" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Usuarios
      </Link>
      <Encabezado titulo="Nuevo usuario" descripcion="Crea la cuenta y asigna su rol y grupo." />
      <Tarjeta className="max-w-2xl">
        <FormularioNuevoUsuario roles={rolesPermitidos} grupos={grupos ?? []} />
      </Tarjeta>
    </>
  );
}
