import type { Metadata } from "next";
import { obtenerEmpresa } from "@/lib/empresa";
import { LogoEmpresa, PorOrdenex } from "@/components/marca";
import { FormularioIngreso } from "./formulario";

export const metadata: Metadata = { title: "Ingresar" };

export default async function PaginaLogin() {
  const empresa = await obtenerEmpresa();

  return (
    <main className="fondo-ingreso flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <LogoEmpresa empresa={empresa} className="h-16 w-16 rounded-2xl" />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{empresa.nombre}</h1>
          {empresa.eslogan && <p className="mt-1 text-sm text-texto-suave">{empresa.eslogan}</p>}
        </div>

        <div className="rounded-2xl border border-borde bg-superficie/90 p-6 shadow-2xl shadow-black/40 backdrop-blur">
          <h2 className="text-base font-semibold">Ingresa a tu cuenta</h2>
          <p className="mb-5 mt-1 text-sm text-texto-suave">Usa el usuario que te asignó el administrador.</p>
          <FormularioIngreso />
        </div>

        <p className="mt-6 text-center text-xs text-texto-tenue">
          ¿Olvidaste tu contraseña? Solicita al administrador que la restablezca.
        </p>
        <PorOrdenex className="mt-8 text-center" />
      </div>
    </main>
  );
}
