-- =====================================================================
-- ORDENEX · Migración 003 · Ajuste de políticas de lectura
-- Las políticas de SELECT evalúan las columnas de la propia fila (en vez de
-- volver a consultarla por id), para que INSERT ... RETURNING funcione.
-- =====================================================================

drop policy if exists prospectos_leer on public.prospectos;
create policy prospectos_leer on public.prospectos for select to authenticated using (
  public.en_alcance(vendedor_id, 'prospectos.ver_propios', 'prospectos.ver_grupo', 'prospectos.ver_todos')
  or (vendedor_id is null and public.tiene_permiso('prospectos.asignar'))
  or creado_por = auth.uid()
);

drop policy if exists clientes_leer on public.clientes;
create policy clientes_leer on public.clientes for select to authenticated using (
  (public.tiene_permiso('clientes.ver') and (
      public.en_alcance(vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
      or public.tiene_permiso('prospectos.ver_todos')))
  or public.cliente_visible(id)
);

drop policy if exists ordenes_leer on public.ordenes;
create policy ordenes_leer on public.ordenes for select to authenticated using (
  public.en_alcance(vendedor_id, 'ordenes.ver_propias', 'ordenes.ver_grupo', 'ordenes.ver_todas')
  or (public.tiene_permiso('logistica.ver') and estado in ('confirmada','en_preparacion','despachada','entregada'))
);

notify pgrst, 'reload schema';
