## Qué cambia

<!-- Describe el cambio y la historia o fase a la que pertenece. -->

## Tipo de cambio

- [ ] Funcionalidad nueva
- [ ] Corrección
- [ ] Migración de base de datos (`supabase/NNN_*.sql`)
- [ ] Documentación o configuración

## Lista de control antes de aprobar

- [ ] El pipeline de CI está en verde (construcción, validación, secretos y empaquetado).
- [ ] Probé el cambio en la vista previa de Vercel (ambiente de pruebas) con las cuentas demo de los roles afectados.
- [ ] Si hay migración SQL: tiene respaldo previo y se puede volver a ejecutar sin romper datos.
- [ ] No incluye datos reales ni claves; los datos de prueba son ficticios.
- [ ] Actualicé `CHANGELOG.md` y, si es una versión, `package.json`.
