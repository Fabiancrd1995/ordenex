"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { useAccion } from "@/components/avisos";
import { Aviso, Boton, Campo, Entrada } from "@/components/ui";
import type { Empresa } from "@/lib/empresa";
import { guardarEmpresa } from "./acciones";

export function FormularioEmpresa({ empresa }: { empresa: Empresa }) {
  const [estado, accion, pendiente] = useAccion(guardarEmpresa);
  const [vista, setVista] = useState<string | null>(empresa.logo_url);
  const [nombre, setNombre] = useState(empresa.nombre);
  const [eslogan, setEslogan] = useState(empresa.eslogan ?? "");

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <form action={accion} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre de la empresa" className="sm:col-span-2">
            <Entrada name="nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} required />
          </Campo>
          <Campo etiqueta="Eslogan" className="sm:col-span-2" ayuda="Se muestra en el ingreso y en el menú.">
            <Entrada name="eslogan" value={eslogan} onChange={(e) => setEslogan(e.target.value)} maxLength={120} />
          </Campo>
          <Campo etiqueta="NIT">
            <Entrada name="nit" defaultValue={empresa.nit ?? ""} />
          </Campo>
          <Campo etiqueta="Teléfono">
            <Entrada name="telefono" defaultValue={empresa.telefono ?? ""} />
          </Campo>
          <Campo etiqueta="Dirección" className="sm:col-span-2" ayuda="Aparecerá en los comprobantes de las órdenes.">
            <Entrada name="direccion" defaultValue={empresa.direccion ?? ""} />
          </Campo>
          <Campo etiqueta="Plazo para devolver (días)" ayuda="Desde la entrega. Después no se pueden solicitar devoluciones ni cambios.">
            <Entrada name="dias_devolucion" type="number" min={1} max={365} defaultValue={empresa.dias_devolucion} required />
          </Campo>
          <Campo etiqueta="Reserva en un cambio (días)" ayuda="Desde que se aprueba. Tiempo que se guarda el producto nuevo.">
            <Entrada name="dias_reserva" type="number" min={1} max={60} defaultValue={empresa.dias_reserva} required />
          </Campo>
          <Campo etiqueta="Logo" ayuda="PNG, JPG, WEBP o SVG. Máximo 2 MB. Ideal cuadrado." className="sm:col-span-2">
            <Entrada
              name="logo"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="file:mr-3 file:rounded-md file:border-0 file:bg-superficie-3 file:px-3 file:py-1 file:text-texto"
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                if (archivo) setVista(URL.createObjectURL(archivo));
              }}
            />
          </Campo>
          {empresa.logo_url && (
            <label className="flex items-center gap-2 text-sm text-texto-suave sm:col-span-2">
              <input type="checkbox" name="quitar_logo" className="accent-primario" onChange={(e) => setVista(e.target.checked ? null : empresa.logo_url)} />
              Quitar el logo actual (se usará el de Ordenex)
            </label>
          )}
        </div>
        {estado?.error && <Aviso>{estado.error}</Aviso>}
        <Boton type="submit" disabled={pendiente}>
          <Save className="h-4 w-4" /> {pendiente ? "Guardando…" : "Guardar"}
        </Boton>
      </form>

      <div>
        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-texto-suave">Vista previa</p>
        <div className="fondo-ingreso rounded-xl border border-borde p-6 text-center">
          {vista ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={vista} alt="Logo" className="mx-auto h-16 w-16 rounded-2xl object-contain" />
          ) : (
            <div className="degradado-marca mx-auto h-16 w-16 rounded-2xl" />
          )}
          <p className="mt-3 text-lg font-semibold">{nombre || "Nombre de la empresa"}</p>
          {eslogan && <p className="text-sm text-texto-suave">{eslogan}</p>}
        </div>
      </div>
    </div>
  );
}
