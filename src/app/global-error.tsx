"use client";

/** Último recurso: falla incluso el armazón de la app, así que no depende de estilos ni de datos. */
export default function ErrorGeneral({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#090d18", color: "#e3e7f2", fontFamily: "system-ui, sans-serif" }}>
        <main style={{ padding: 24, maxWidth: 420, textAlign: "center" }}>
          <title>Ordenex no está disponible</title>
          <h1 style={{ fontSize: 22 }}>Ordenex no está disponible en este momento</h1>
          <p style={{ color: "#a0a9c4", lineHeight: 1.5 }}>
            Espera unos segundos e inténtalo de nuevo.{error.digest ? ` Código: ${error.digest}` : ""}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{ marginTop: 12, padding: "10px 18px", border: 0, borderRadius: 8, background: "#4f5bd5", color: "#fff", fontSize: 15, cursor: "pointer" }}
          >
            Intentar de nuevo
          </button>
        </main>
      </body>
    </html>
  );
}
