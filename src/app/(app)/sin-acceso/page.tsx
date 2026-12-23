import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { PantallaMensaje } from "@/components/pantalla-mensaje";
import { Boton } from "@/components/ui";

export default function SinAcceso() {
  return (
    <PantallaMensaje
      icono={<ShieldAlert className="h-8 w-8 text-peligro" />}
      titulo="No tienes acceso a esta sección"
      acciones={
        <Link href="/inicio">
          <Boton>Volver al inicio</Boton>
        </Link>
      }
    >
      Tu rol no incluye el permiso necesario. Si crees que es un error, solicítalo al administrador.
    </PantallaMensaje>
  );
}
