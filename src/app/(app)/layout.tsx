import Link from "next/link";
import { LogOut } from "lucide-react";
import { exigirSesion, tiene } from "@/lib/auth";
import { PERMISOS_BUSCADOR } from "@/lib/buscador";
import { obtenerEmpresa } from "@/lib/empresa";
import { menuPara } from "@/lib/navegacion";
import { Avisos } from "@/components/avisos";
import { BotonBuscar, Buscador } from "@/components/buscador";
import { Campana } from "@/components/campana";
import { LogoEmpresa, PorOrdenex } from "@/components/marca";
import { MenuLateral } from "@/components/menu-lateral";
import { Etiqueta, TonoRol } from "@/components/ui";
import { cerrarSesion } from "@/app/login/acciones";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const [sesion, empresa] = await Promise.all([exigirSesion(), obtenerEmpresa()]);
  const busca = tiene(sesion, ...PERMISOS_BUSCADOR);
  const iniciales = sesion.nombre
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen">
      <MenuLateral
        secciones={menuPara(sesion.permisos)}
        buscador={busca && <BotonBuscar />}
        cabecera={
          <Link href="/inicio" className="flex items-center gap-3 pr-8 lg:pr-11">
            <LogoEmpresa empresa={empresa} className="h-9 w-9 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{empresa.nombre}</p>
              {empresa.eslogan && <p className="truncate text-xs text-texto-tenue">{empresa.eslogan}</p>}
            </div>
          </Link>
        }
        pie={
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Link
                href="/perfil"
                className="degradado-marca flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-sobre-marca"
                title="Mi perfil"
              >
                {iniciales}
              </Link>
              <div className="min-w-0 flex-1">
                <Link href="/perfil" className="block truncate text-sm font-medium hover:underline">
                  {sesion.nombre}
                </Link>
                <Etiqueta tono={TonoRol(sesion.rol.codigo)}>{sesion.rol.nombre}</Etiqueta>
              </div>
              <form action={cerrarSesion}>
                <button className="rounded-lg p-2 text-texto-tenue hover:bg-superficie-3 hover:text-texto" title="Cerrar sesión">
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
            <PorOrdenex />
          </div>
        }
      />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 pb-12 pt-16 sm:px-6 lg:px-8 lg:pt-8">{children}</div>
      </main>
      <Campana conLupa={busca} />
      {busca && <Buscador />}
      <Avisos />
    </div>
  );
}
