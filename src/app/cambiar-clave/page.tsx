import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { obtenerSesion } from "@/lib/auth";
import { obtenerEmpresa } from "@/lib/empresa";
import { LogoEmpresa } from "@/components/marca";
import { FormularioClave } from "./formulario";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default async function PaginaCambiarClave() {
  const [sesion, empresa] = await Promise.all([obtenerSesion(), obtenerEmpresa()]);
  if (!sesion) redirect("/salir");
  if (!sesion.debeCambiarClave) redirect("/perfil");

  return (
    <main className="fondo-ingreso flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <LogoEmpresa empresa={empresa} className="h-12 w-12 rounded-xl" />
        </div>
        <div className="rounded-2xl border border-borde bg-superficie/90 p-6 shadow-2xl shadow-black/40">
          <h1 className="text-base font-semibold">Hola, {sesion.nombre.split(" ")[0]}</h1>
          <p className="mb-5 mt-1 text-sm text-texto-suave">
            Por seguridad debes cambiar la contraseña temporal antes de continuar.
          </p>
          <FormularioClave origen="primer-ingreso" />
        </div>
        <p className="mt-6 text-center text-xs">
          <a href="/salir" className="text-texto-tenue hover:text-texto">Salir</a>
        </p>
      </div>
    </main>
  );
}
