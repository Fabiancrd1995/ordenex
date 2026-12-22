import type { Metadata } from "next";
import { exigirPermiso } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { Encabezado, Tarjeta } from "@/components/ui";
import { FormularioApariencia } from "./apariencia";
import { FormularioEmpresa } from "./formulario";

export const metadata: Metadata = { title: "Empresa" };

export default async function Empresa() {
  await exigirPermiso("empresa.configurar");
  const empresa = await obtenerEmpresa();
  return (
    <>
      <Encabezado
        titulo="Configuración de la empresa"
        descripcion="Personaliza Ordenex con el nombre, logo, eslogan y colores de tu empresa para que el equipo se familiarice con la herramienta."
      />
      <Tarjeta>
        <FormularioEmpresa empresa={empresa} />
      </Tarjeta>
      <Tarjeta
        className="mt-6"
        titulo="Apariencia"
        descripcion="Elige la gama de colores de la herramienta. Se aplica a todo el equipo y a la pantalla de ingreso; el comprobante sigue en blanco para imprimir."
      >
        <FormularioApariencia temaGuardado={empresa.tema} colorGuardado={empresa.color_marca} />
      </Tarjeta>
    </>
  );
}
