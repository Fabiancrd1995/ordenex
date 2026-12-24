# Cambios de Ordenex

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y versionado semántico ([SemVer](https://semver.org/lang/es/)).

## [1.11.0] - 2026-12-24

### Agregado
- Cambios de producto (CAM-000001): el cliente devuelve un producto y se lleva otro en un solo trámite, con una devolución y una orden nueva unidas por un único saldo. El producto nuevo queda reservado y solo se envía si lo devuelto pasa el reacondicionamiento.
- Si la revisión cambia el saldo, el vendedor registra lo que decide el cliente: seguir con el cambio, dejarlo como devolución o cancelar y dejar todo como estaba.
- El saldo a favor de la empresa se paga y se confirma antes del envío; el saldo a favor del cliente se envía cuando recibe el producto nuevo. Avisos en la campana para cada paso.
- Descuento por cantidad: las campañas pueden pedir un mínimo de unidades. Si el cliente devuelve y conserva menos, lo que conserva se cobra a precio normal. Lo que llegó mal de fábrica o del transporte no le quita el descuento.
- Tarjeta desplegable «¿Cómo se calculó?» en devoluciones y cambios, con la cuenta paso a paso para explicarla al cliente.
- Empresa: días que dura la reserva del producto nuevo (8 al inicio).

### Cambiado
- En un cambio no se aplican descuentos ni campañas. Si se repone el mismo producto por una falla que no es del cliente, conserva el precio que pagó.
- Requiere ejecutar `supabase/008_cambios.sql` antes de publicar.

## [1.10.1] - 2026-12-24

### Agregado
- Inicio de logística: la tarjeta Devoluciones muestra «KO F» con el número de solicitudes de KO de fábrica por validar con el fabricante, y lleva a KO por resolver.

## [1.10.0] - 2026-12-23

### Agregado
- Pedidos no recibidos: si el cliente rechaza el pedido en la entrega, logística lo marca «No recibida» con el motivo. No cuenta como venta ni genera comisión.
- Órdenes de devolución (DEV-000001) después de la entrega, de todo el pedido o de una parte: las solicita el vendedor y las aprueba el coordinador o el administrador. El plazo se configura en Empresa (30 días al inicio).
- Reacondicionamiento: logística revisa cada unidad y solo lo que está en buen estado sube al inventario. Lo dañado por el cliente vuelve a él y el cobro sigue.
- Productos KO, dañados de fábrica o en el transporte: quedan fuera del stock hasta que se repongan o se registren como pérdida. Al cliente siempre se le responde.
- Reportes y Excel: devoluciones, ventas netas, motivos y una hoja «Devoluciones». Avisos en la campana para cada paso.

### Cambiado
- La comisión se descuenta por lo devuelto en el mes en que se cierra la devolución; si ya estaba pagada, se resta en la siguiente liquidación. La meta del mes usa ventas netas.
- Requiere ejecutar `supabase/007_devoluciones.sql` antes de publicar.

## [1.9.0] - 2026-12-23

### Agregado
- Botón «Excel» en Reportes: un solo archivo con las hojas Resumen, Órdenes, Vendedores y Productos, con filtros, encabezado fijo, totales y el color de la empresa. Respeta el periodo, los filtros y los permisos; un vendedor descarga solo lo suyo. Los CSV se mantienen.

### Corregido
- Los reportes y sus descargas quedaban incompletos si el periodo tenía más de 1.000 órdenes.

## [1.8.0] - 2026-12-23

### Agregado
- Campana de notificaciones con el número de avisos sin leer: descuentos por aprobar, aprobados o rechazados, órdenes por alistar, despachadas, entregadas o canceladas, poco stock y prospectos asignados. Cada persona recibe solo lo que corresponde a su rol, nunca lo que hizo ella misma.
- Cada aviso se puede marcar como leído o como no leído, y al abrirlo queda leído. Se conservan 60 días.

## [1.7.0] - 2026-12-23

### Cambiado
- La búsqueda de órdenes, clientes, prospectos y productos ya no exige escribir tildes, acepta las palabras en cualquier orden y perdona errores pequeños («valemtina» encuentra a Valentina). El buscador general muestra primero las coincidencias exactas y después las parecidas.
- Requiere ejecutar `supabase/006_busqueda_notificaciones.sql`.

## [1.6.0] - 2026-12-22

### Agregado
- Buscador general de órdenes, clientes, prospectos y productos desde cualquier pantalla: casilla en el menú, `Ctrl + K` o la lupa en celular. Cada persona encuentra solo lo que su rol le permite ver.

### Cambiado
- La lista de órdenes también busca por número de guía.
- Los teléfonos y documentos se encuentran aunque se escriban sin espacios ni puntos.

## [1.5.0] - 2026-12-22

### Agregado
- Comprobante renovado: colores de la empresa, SKU, total en letras, espacio para firmar y numeración de páginas. Las órdenes canceladas, rechazadas o pendientes llevan un sello visible.
- Código QR en el comprobante que abre una consulta pública del pedido, sin iniciar sesión: número, estado, fechas, transportadora y guía, unidades y total. No muestra datos del cliente ni los productos.

## [1.4.0] - 2026-12-22

### Agregado
- Ventana de confirmación propia, con los colores de la empresa, al cancelar una orden, liquidar comisiones, eliminar un rol, restablecer una contraseña o activar y desactivar una cuenta.
- Avisos cortos en la esquina al guardar, también cuando la acción lleva a otra pantalla.
- Silueta de carga entre pantallas y páginas propias de error y de «no encontrado».
- Listas divididas en páginas de 25 registros (logística, 20; auditoría, 50): órdenes, prospectos, clientes, productos, usuarios y detalle de comisiones.

### Cambiado
- La búsqueda de órdenes por cliente y los conteos de las pestañas consideran todos los registros, no solo los 300 más recientes.
- Si se pierde la conexión al guardar, el formulario lo avisa y conserva la pantalla.

### Corregido
- Productos, Descuentos, Reportes y las páginas de detalle se salían del ancho de la pantalla en celular.
- En el detalle de una orden, el panel de logística muestra el paso siguiente sin recargar.

## [1.3.0] - 2026-12-22

### Agregado
- Inicio renovado: ventas, órdenes y ticket del mes comparados con los mismos días del mes anterior, avance de la meta, gráfica de ventas acumuladas, pendientes por atender, últimas órdenes, productos con poco stock y botones rápidos. Cada rol ve solo lo que le permiten sus permisos.

### Cambiado
- Los temas de fondo quedan en tres: Original (azul noche), Grafito y Claro. Si la empresa tenía guardado uno de los retirados, se muestra el Original.

### Eliminado
- Temas Bosque, Vino y Amarillo; la hoja de ruta por fases y la tarjeta «Mi cuenta» del inicio (los datos siguen en Mi perfil).

## [1.2.0] - 2026-12-22

### Agregado
- Apariencia de la empresa en Administración → Empresa: seis temas de fondo (Azul noche, Grafito, Bosque, Vino, Amarillo y Claro) y color de marca, con vista previa antes de guardar y opción de restablecer. Se aplica a todo el equipo y a la pantalla de ingreso.
- Migración `supabase/005_apariencia.sql` (columnas `tema` y `color_marca` en `empresa`).

## [1.1.0] - 2026-12-22

Mejoras en el formulario de nueva orden a partir de sugerencias de uso.

### Agregado
- Buscador de productos por SKU o por nombre, sin distinguir tildes ni mayúsculas, con el SKU antes del nombre y los agotados marcados.
- Casilla «Stock» junto a la cantidad: se marca en rojo si la cantidad supera lo disponible y muestra «S» en los servicios.

### Cambiado
- El nombre del producto ya no incluye el stock, y la cantidad tiene como máximo las unidades disponibles.

## [1.0.0] - 2026-12-12

Primera versión estable, entregada con su pipeline de integración y despliegue.

### Agregado
- Pipeline de GitHub Actions (`.github/workflows/ci.yml`): obtención, construcción, validación (ESLint, TypeScript, auditoría de dependencias), búsqueda de secretos con Gitleaks y empaquetado versionado.
- Flujo de entrega (`.github/workflows/release.yml`): al etiquetar `vX.Y.Z` en `main` se valida de nuevo y se publica un Release con el paquete y su suma SHA-256.
- Dependabot para dependencias de npm y de GitHub Actions; plantilla de pull request con la lista de control de aprobación.
- Documentación de la propuesta de entrega y despliegue y diagrama del flujo en `docs/`.

## [0.3.0] - 2026-12-10

### Agregado
- Logística: cola de alistamiento, despacho con transportadora y guía, y entrega.
- Topes de descuento por rol y campañas de descuento por grupo.
- Comisiones causadas al entregar, con proyección y liquidación.
- Reportes y KPIs (ventas, ticket, conversión, metas, tiempos de entrega) con exportación a CSV.

## [0.2.0] - 2026-12-10

### Agregado
- Productos e inventario, prospectos con historial, clientes y órdenes de venta con varios productos.
- Aprobación de descuentos por encima del tope, cancelación con devolución de inventario y comprobante imprimible.

## [0.1.0] - 2026-12-09

### Agregado
- Autenticación por usuario, cambio obligatorio de clave temporal, usuarios, roles, permisos, grupos, marca de la empresa y auditoría.

[1.6.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.6.0
[1.5.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.5.0
[1.4.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.4.0
[1.3.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.3.0
[1.2.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.2.0
[1.1.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.1.0
[1.0.0]: https://github.com/Fabiancrd1995/ordenex/releases/tag/v1.0.0
