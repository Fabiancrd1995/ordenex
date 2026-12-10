import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export default function SinAcceso() {
  return (
    <div className="flex flex-col items-center py-24 text-center">
      <ShieldAlert className="h-12 w-12 text-peligro" />
      <h1 className="mt-4 text-xl font-semibold">No tienes acceso a esta sección</h1>
      <p className="mt-2 max-w-md text-sm text-texto-suave">
        Tu rol no incluye el permiso necesario. Si crees que es un error, solicítalo al administrador.
      </p>
      <Link href="/inicio" className="mt-6 text-sm text-primario-claro hover:underline">
        Volver al inicio
      </Link>
    </div>
  );
}
