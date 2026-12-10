import type { Metadata } from "next";
import { exigirPermiso } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormularioEmpresa } from "./formulario";

export const metadata: Metadata = { title: "Empresa" };

export default async function Empresa() {
  await exigirPermiso("empresa.configurar");
  const empresa = await obtenerEmpresa();
  return (
    <>
      <Encabezado
        titulo="Configuración de la empresa"
        descripcion="Personaliza Ordenex con el nombre, logo y eslogan de tu empresa para que el equipo se familiarice con la herramienta."
      />
      <Tarjeta>
        <FormularioEmpresa empresa={empresa} />
      </Tarjeta>
    </>
  );
}
