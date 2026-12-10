import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { exigirPermiso, tiene } from "@/lib/auth";
import { crearClienteServidor } from "@/lib/supabase/server";
import { vendedoresAsignables } from "@/lib/comercial";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormularioNuevoProspecto } from "../formularios";

export const metadata: Metadata = { title: "Nuevo prospecto" };

export default async function NuevoProspecto() {
  const sesion = await exigirPermiso("prospectos.crear");
  const puedeAsignar = tiene(sesion, "prospectos.asignar");
  const supabase = await crearClienteServidor();
  const [{ data: productos }, vendedores] = await Promise.all([
    supabase.from("productos").select("id, nombre").eq("activo", true).order("nombre"),
    puedeAsignar ? vendedoresAsignables(sesion) : Promise.resolve([]),
  ]);
  return (
    <>
      <Link href="/prospectos" className="mb-4 inline-flex items-center gap-1 text-sm text-texto-suave hover:text-texto">
        <ArrowLeft className="h-4 w-4" /> Prospectos
      </Link>
      <Encabezado
        titulo="Nuevo prospecto"
        descripcion="Registra a la persona interesada con la información básica; luego completas sus datos al venderle."
      />
      <Tarjeta className="max-w-3xl">
        <FormularioNuevoProspecto productos={productos ?? []} vendedores={vendedores} puedeAsignar={puedeAsignar} yo={sesion.id} />
      </Tarjeta>
    </>
  );
}
