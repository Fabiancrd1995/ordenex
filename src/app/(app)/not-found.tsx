import Link from "next/link";
import { SearchX } from "lucide-react";
import { PantallaMensaje } from "@/components/pantalla-mensaje";
import { Boton } from "@/components/ui";

export default function NoEncontrado() {
  return (
    <PantallaMensaje
      icono={<SearchX className="h-8 w-8" />}
      titulo="No encontramos lo que buscas"
      acciones={
        <Link href="/inicio">
          <Boton>Volver al inicio</Boton>
        </Link>
      }
    >
      Es posible que el registro ya no exista, que el enlace esté incompleto o que no esté dentro de lo que tu rol puede ver.
    </PantallaMensaje>
  );
}
