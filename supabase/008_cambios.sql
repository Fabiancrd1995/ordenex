-- =====================================================================
-- Ordenex v1.11.0 · Cambios de producto y descuento por cantidad
-- Requiere 002 a 007. Ejecutar una vez en Supabase → SQL Editor. Se puede repetir sin riesgo.
-- No modifica las órdenes, devoluciones, comisiones ni existencias que ya hay.
--
--   Cambio (CAM-000001) = orden de devolución + orden de venta nueva, con un solo saldo.
--     · El producto nuevo se reserva al solicitarlo y sale solo si lo devuelto pasa la revisión de logística.
--     · El saldo a favor de la empresa se paga antes del envío; el del cliente se le envía cuando recibe lo nuevo.
--     · Lo aceptado queda apartado (no sube al inventario) mientras el cliente decide o paga.
--     · En un cambio nada lleva descuento. Excepción: reponer el mismo producto por una falla que no es del cliente
--       conserva el precio que pagó.
--   Descuento por cantidad: si después de devolver el cliente conserva menos unidades de las que pedía la campaña,
--     lo que conserva se cobra a precio normal. No lo pierde por unidades KO ni por las que se le reponen.
--
-- La versión publicada de la app sigue funcionando igual después de ejecutarlo.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- 1. Datos
-- ---------------------------------------------------------------------
alter table public.empresa add column if not exists dias_reserva int not null default 8;
alter table public.empresa drop constraint if exists empresa_dias_reserva_valido;
alter table public.empresa add constraint empresa_dias_reserva_valido check (dias_reserva between 1 and 60);

-- 1 = campaña normal; 2 o más = descuento por cantidad.
alter table public.campanas add column if not exists desde_unidades int not null default 1;
alter table public.campanas drop constraint if exists campanas_desde_unidades_valido;
alter table public.campanas add constraint campanas_desde_unidades_valido check (desde_unidades between 1 and 10000);

alter table public.orden_items add column if not exists descuento_desde int not null default 1; -- mínimo que exigía el descuento de esa venta
alter table public.orden_items add column if not exists repone bigint references public.orden_items(id) on delete set null; -- línea que repone en un cambio

alter table public.ordenes drop constraint if exists ordenes_estado_check;
alter table public.ordenes add constraint ordenes_estado_check check (estado in
  ('pendiente_aprobacion','rechazada','reservada','confirmada','en_preparacion','despachada','entregada','cancelada','no_recibida','devuelta'));

create table if not exists public.cambios (
  id                   uuid primary key default gen_random_uuid(),
  numero               bigint not null unique,
  orden_id             uuid not null references public.ordenes(id) on delete cascade,         -- la venta original
  orden_nueva_id       uuid not null unique references public.ordenes(id) on delete cascade,  -- lo que se lleva
  estado               text not null check (estado in (
                         'solicitado','negado','anulado','aprobado',   -- aprobado: por recibir o en revisión de logística
                         'por_confirmar','por_pagar','por_enviar','por_devolver','cerrado',
                         'no_aceptado','devolucion','cancelado')),
  motivo_estado        text,
  valor_nuevo          numeric(14,2) not null,
  reconocido           numeric(14,2) not null,   -- lo que vale para el cliente lo que devuelve
  saldo                numeric(14,2) not null,   -- positivo: a favor de la empresa; negativo: a favor del cliente
  saldo_inicial        numeric(14,2) not null,
  si_devolucion        numeric(14,2),            -- lo que recibiría si lo deja como devolución
  si_cancela           numeric(14,2),            -- lo que recibiría si cancela (solo unidades KO)
  por_devolver         numeric(14,2) not null default 0,  -- dinero que se le debe al cliente
  reserva_hasta        timestamptz not null,
  pago_metodo          text,
  pago_referencia      text,
  pago_registrado_por  uuid references public.perfiles(id) on delete set null,
  pago_registrado_en   timestamptz,
  pago_confirmado_por  uuid references public.perfiles(id) on delete set null,
  pago_confirmado_en   timestamptz,
  envio_metodo         text,                     -- dinero enviado al cliente
  envio_referencia     text,
  envio_por            uuid references public.perfiles(id) on delete set null,
  envio_en             timestamptz,
  solicitado_por       uuid references public.perfiles(id) on delete set null,
  resuelto_por         uuid references public.perfiles(id) on delete set null,
  decidido_por         uuid references public.perfiles(id) on delete set null,
  creado_en            timestamptz not null default now(),
  resuelto_en          timestamptz,
  decidido_en          timestamptz,
  cerrado_en           timestamptz
);
create index if not exists cambios_orden_idx on public.cambios (orden_id);
create index if not exists cambios_estado_idx on public.cambios (estado, creado_en desc);

alter table public.devoluciones add column if not exists cambio_id uuid;
alter table public.devoluciones drop constraint if exists devoluciones_cambio_fk;
alter table public.devoluciones add constraint devoluciones_cambio_fk foreign key (cambio_id) references public.cambios(id) on delete cascade deferrable initially deferred;
alter table public.devoluciones drop constraint if exists devoluciones_cambio_uq;
alter table public.devoluciones add constraint devoluciones_cambio_uq unique (cambio_id); -- restricción (no índice) para que la API lea la relación uno a uno
alter table public.devoluciones drop constraint if exists devoluciones_estado_check;
alter table public.devoluciones add constraint devoluciones_estado_check check (estado in
  ('solicitada','negada','anulada','aprobada','en_revision','en_decision','aceptada','no_aceptada','retirada'));

alter table public.devolucion_items add column if not exists repuestas int not null default 0;   -- el cambio las repone con el mismo producto
alter table public.devolucion_items add column if not exists retiradas int not null default 0;   -- en buen estado, pero el cliente canceló y se le regresan
alter table public.devolucion_items add column if not exists protegidas int;                     -- no hacen perder el descuento por cantidad
alter table public.devolucion_items add column if not exists valor_aceptado numeric(14,2);
alter table public.devolucion_items add column if not exists calculo jsonb;                      -- paso a paso que explica la app
do $$ declare c text; begin  -- la suma de resultados ahora incluye las retiradas
  for c in select conname from pg_constraint where conrelid = 'public.devolucion_items'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%no_aceptadas%' and pg_get_constraintdef(oid) like '%cantidad%' loop
    execute format('alter table public.devolucion_items drop constraint %I', c);
  end loop;
end $$;
alter table public.devolucion_items add constraint devolucion_items_reparto check (
  retiradas >= 0 and buenas + ko_fabrica + ko_transporte + no_aceptadas + retiradas in (0, cantidad));

create or replace function public.codigo_cambio(n bigint)
returns text language sql immutable as $$ select 'CAM-' || lpad(n::text, 6, '0') $$;

create or replace function public._pesos(v numeric)
returns text language sql immutable as $$ select '$ ' || replace(trim(to_char(round(v), '999,999,999,999,990')), ',', '.') $$;

alter table public.cambios enable row level security;
drop policy if exists cambios_leer on public.cambios;
create policy cambios_leer on public.cambios for select to authenticated using (public.orden_visible(orden_id));

-- ---------------------------------------------------------------------
-- 2. Campañas por cantidad
-- ---------------------------------------------------------------------
create or replace function public._campanas_de(p_producto uuid, p_vendedor uuid, p_cantidad int)
returns setof public.campanas language sql stable security definer set search_path = public as $$
  select c.*
    from campanas c join productos p on p.id = p_producto
   where c.activa
     and (now() at time zone 'America/Bogota')::date between c.inicia and c.termina
     and (c.grupo_id is null or c.grupo_id = (select grupo_id from perfiles where id = p_vendedor))
     and (c.producto_id is null or c.producto_id = p.id)
     and (c.categoria_id is null or c.categoria_id = p.categoria_id)
     and c.desde_unidades <= p_cantidad;
$$;

create or replace function public.descuento_campana(p_producto uuid, p_vendedor uuid, p_cantidad int)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(max(descuento_pct), 0) from _campanas_de(p_producto, p_vendedor, p_cantidad);
$$;
create or replace function public.descuento_campana(p_producto uuid, p_vendedor uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select public.descuento_campana(p_producto, p_vendedor, 1);
$$;

-- Igual que en 004; las campañas ahora dependen de la cantidad de la línea.
create or replace function public.resolver_aprobacion(p_orden uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_max numeric; v_exceso numeric;
begin
  if not public.tiene_permiso('ordenes.aprobar_descuento') then raise exception 'No tienes permiso para aprobar descuentos'; end if;
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if v_o.estado <> 'pendiente_aprobacion' then raise exception 'La orden no está pendiente de aprobación'; end if;
  if v_o.vendedor_id = auth.uid() and not public.es_admin() then raise exception 'No puedes aprobar tus propias órdenes'; end if;
  select max(descuento_pct),
         max(descuento_pct - greatest(public.mi_tope_descuento(), public.descuento_campana(producto_id, v_o.vendedor_id, cantidad)))
    into v_max, v_exceso from orden_items where orden_id = p_orden;
  if p_aprobar and v_exceso > 0 then
    raise exception 'El descuento (% %%) supera también tu tope; debe aprobarlo un administrador', v_max;
  end if;

  if p_aprobar then
    update ordenes set estado = 'confirmada', confirmada_en = now(), aprobada_por = auth.uid(), motivo_estado = nullif(trim(p_motivo), '')
     where id = p_orden;
    perform public._mover_inventario_orden(p_orden, -1);
  else
    if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo del rechazo'; end if;
    update ordenes set estado = 'rechazada', aprobada_por = auth.uid(), motivo_estado = trim(p_motivo) where id = p_orden;
  end if;
  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (auth.uid(), case when p_aprobar then 'aprobar_descuento' else 'rechazar_descuento' end, 'orden', p_orden,
          jsonb_build_object('numero', codigo_orden(v_o.numero), 'descuento_max', v_max, 'motivo', p_motivo));
end $$;

-- Igual que en 004; además guarda en cada línea desde cuántas unidades aplicaba su descuento.
create or replace function public.crear_orden(
  p_cliente uuid, p_items jsonb, p_prospecto uuid default null, p_notas text default null,
  p_direccion text default null, p_ciudad text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid(); v_orden uuid; v_num bigint; v_tope numeric := public.mi_tope_descuento();
  v_item jsonb; v_prod productos%rowtype; v_cant int; v_desc numeric; v_bruto numeric; v_linea numeric; v_desde int;
  v_sub numeric := 0; v_desc_total numeric := 0; v_excede boolean := false; v_envio boolean := false;
  v_cli clientes%rowtype;
begin
  if v_uid is null or not public.tiene_permiso('ordenes.crear') then
    raise exception 'No tienes permiso para crear órdenes';
  end if;
  select * into v_cli from clientes where id = p_cliente;
  if not found or not public.cliente_visible(p_cliente) then raise exception 'El cliente no existe o no está a tu cargo'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La orden debe tener al menos un producto';
  end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'Máximo 50 líneas por orden'; end if;

  insert into ordenes (cliente_id, prospecto_id, vendedor_id, grupo_id, notas, direccion_envio, ciudad_envio)
  values (p_cliente, p_prospecto, v_uid, (select grupo_id from perfiles where id = v_uid), nullif(trim(p_notas), ''),
          coalesce(nullif(trim(p_direccion), ''), v_cli.direccion), coalesce(nullif(trim(p_ciudad), ''), v_cli.ciudad))
  returning id, numero into v_orden, v_num;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_prod from productos where id = (v_item->>'producto_id')::uuid and activo;
    if not found then raise exception 'Uno de los productos no existe o está inactivo'; end if;
    v_cant := (v_item->>'cantidad')::int;
    if v_cant is null or v_cant < 1 or v_cant > 10000 then raise exception 'Cantidad no válida para «%»', v_prod.nombre; end if;
    v_desc := round(coalesce((v_item->>'descuento_pct')::numeric, 0), 2);
    if v_desc < 0 or v_desc > 100 then raise exception 'Descuento no válido para «%»', v_prod.nombre; end if;
    if v_desc > greatest(v_tope, public.descuento_campana(v_prod.id, v_uid, v_cant)) then v_excede := true; end if;
    -- Si varias campañas cubren el descuento, cuenta la que menos unidades exige (la que más le conviene al cliente).
    v_desde := 1;
    if v_desc > 0 then
      select coalesce(min(desde_unidades), 1) into v_desde from _campanas_de(v_prod.id, v_uid, v_cant) where descuento_pct >= v_desc;
    end if;
    if v_prod.tipo = 'bien' then v_envio := true; end if;
    v_bruto := v_prod.precio * v_cant;
    v_linea := round(v_bruto * (1 - v_desc / 100), 2);
    insert into orden_items (orden_id, producto_id, descripcion, tipo, cantidad, precio_unitario, descuento_pct, total, comision_pct, descuento_desde)
    values (v_orden, v_prod.id, v_prod.nombre, v_prod.tipo, v_cant, v_prod.precio, v_desc, v_linea, v_prod.comision_pct, v_desde);
    v_sub := v_sub + v_bruto;
    v_desc_total := v_desc_total + (v_bruto - v_linea);
  end loop;

  update ordenes set
    subtotal = v_sub, descuento_total = v_desc_total, total = v_sub - v_desc_total, requiere_envio = v_envio,
    estado = case when v_excede then 'pendiente_aprobacion' else 'confirmada' end,
    confirmada_en = case when v_excede then null else now() end
  where id = v_orden;

  if not v_excede then perform public._mover_inventario_orden(v_orden, -1); end if;

  if p_prospecto is not null and public.prospecto_visible(p_prospecto) then
    update prospectos set estado = 'ganado', cliente_id = p_cliente where id = p_prospecto;
    insert into prospecto_actividades (prospecto_id, tipo, descripcion, usuario_id)
    values (p_prospecto, 'orden', 'Se creó la orden ' || codigo_orden(v_num), v_uid);
  end if;

  insert into auditoria (actor_id, accion, entidad, entidad_id, detalle)
  values (v_uid, 'crear_orden', 'orden', v_orden,
          jsonb_build_object('numero', codigo_orden(v_num), 'total', v_sub - v_desc_total, 'requiere_aprobacion', v_excede));
  return v_orden;
end $$;

-- ---------------------------------------------------------------------
-- 3. Cuánto vale lo que se devuelve
-- ---------------------------------------------------------------------
-- Lo que pagó − lo ya devuelto − lo que vale lo que conserva. src/lib/calculo.ts hace la misma cuenta para mostrarla antes de enviar.
--   p_unidades    aceptadas en esta devolución
--   p_protegidas  de esas, las que no le hacen perder el descuento (KO o repuestas): valen siempre lo que pagó
create or replace function public._calcular_devolucion(p_item bigint, p_unidades int, p_protegidas int, p_devolucion uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_i orden_items%rowtype; v_au int; v_av numeric; v_ap int; v_cons int; v_pierde boolean; v_vcons numeric; v_valor numeric;
begin
  select * into v_i from orden_items where id = p_item;
  select coalesce(sum(di.buenas + di.ko_fabrica + di.ko_transporte), 0),
         coalesce(sum(coalesce(di.valor_aceptado, round(di.valor * (di.buenas + di.ko_fabrica + di.ko_transporte) / di.cantidad, 2))), 0),
         coalesce(sum(coalesce(di.protegidas, di.ko_fabrica + di.ko_transporte)), 0)
    into v_au, v_av, v_ap
    from devolucion_items di join devoluciones d on d.id = di.devolucion_id
   where di.orden_item_id = p_item and d.estado = 'aceptada' and d.id is distinct from p_devolucion;

  v_cons := v_i.cantidad - v_au - p_unidades;
  v_pierde := v_i.descuento_desde > 1 and v_i.descuento_pct > 0 and v_cons > 0 and v_cons + v_ap + p_protegidas < v_i.descuento_desde;
  v_vcons := case when v_pierde then v_cons * v_i.precio_unitario else round(v_i.total * v_cons / v_i.cantidad, 2) end;
  v_valor := case when p_unidades = 0 then 0
                  else greatest(v_i.total - v_av - v_vcons, round(v_i.total * p_protegidas / v_i.cantidad, 2), 0) end;
  return jsonb_build_object('vendidas', v_i.cantidad, 'precio', v_i.precio_unitario, 'descuento', v_i.descuento_pct, 'desde', v_i.descuento_desde,
    'pagado', v_i.total, 'antes_unidades', v_au, 'antes_valor', v_av, 'devuelve', p_unidades, 'protegidas', p_protegidas,
    'conserva', v_cons, 'pierde', v_pierde, 'valor_conserva', v_vcons, 'valor', v_valor);
end $$;

-- p_modo: normal (devolución) · cambio (cuenta las repuestas) · cancelar (el cliente deja todo como estaba: solo se le pagan las KO)
create or replace function public._valorar_devolucion(p_devolucion uuid, p_modo text, p_guardar boolean)
returns numeric language plpgsql security definer set search_path = public as $$
declare r devolucion_items%rowtype; v_ko int; v_u int; v_p int; v_c jsonb; v_total numeric := 0;
begin
  for r in select * from devolucion_items where devolucion_id = p_devolucion order by id loop
    v_ko := r.ko_fabrica + r.ko_transporte;
    v_u := v_ko + case when p_modo = 'cancelar' then 0 else r.buenas end;
    v_p := greatest(v_ko, case when p_modo = 'cambio' then least(r.repuestas, v_u) else 0 end);
    v_c := _calcular_devolucion(r.orden_item_id, v_u, v_p, p_devolucion);
    if p_guardar then
      update devolucion_items set valor_aceptado = (v_c->>'valor')::numeric, protegidas = v_p, calculo = v_c where id = r.id;
    end if;
    v_total := v_total + (v_c->>'valor')::numeric;
  end loop;
  return v_total;
end $$;

-- Cierra lo revisado: sube lo bueno al inventario, descuenta la comisión y deja listo lo que vuelve al cliente.
create or replace function public._cerrar_devolucion(p_devolucion uuid, p_modo text)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype; v_num bigint; v_ref text; r record; v_valor numeric; v_com numeric := 0; v_c comisiones%rowtype;
        v_ok int; v_vuelven int;
begin
  select * into v_d from devoluciones where id = p_devolucion for update;
  select numero into v_num from ordenes where id = v_d.orden_id;
  v_ref := case v_d.tipo when 'devolucion' then codigo_devolucion(v_d.numero) || ' · ' else 'No recibida · ' end || codigo_orden(v_num);

  if v_d.tipo = 'devolucion' then v_valor := _valorar_devolucion(p_devolucion, p_modo, true); else v_valor := 0; end if;
  if p_modo = 'cancelar' then
    update devolucion_items set retiradas = buenas, buenas = 0 where devolucion_id = p_devolucion;
  end if;
  for r in select producto_id, buenas from devolucion_items where devolucion_id = p_devolucion and buenas > 0 order by producto_id, id loop
    perform _subir_stock(r.producto_id, r.buenas, 'devolucion', v_ref, v_d.orden_id);
  end loop;
  select sum(buenas + ko_fabrica + ko_transporte), sum(no_aceptadas + retiradas) into v_ok, v_vuelven
    from devolucion_items where devolucion_id = p_devolucion;

  if v_d.tipo = 'rechazo' then
    update ordenes set estado = 'devuelta' where id = v_d.orden_id;  -- nunca se entregó: no hubo comisión que descontar
  else
    -- El descuento queda en el mes en que se cierra la devolución, aunque la comisión original ya esté pagada.
    select round(coalesce(sum(valor_aceptado * comision_pct / 100), 0), 2) into v_com from devolucion_items where devolucion_id = p_devolucion;
    select * into v_c from comisiones where orden_id = v_d.orden_id and devolucion_id is null;
    if found and v_com > 0 then
      insert into comisiones (orden_id, devolucion_id, vendedor_id, grupo_id, base, valor, periodo)
      values (v_d.orden_id, p_devolucion, v_c.vendedor_id, v_c.grupo_id, -v_valor, -v_com,
              date_trunc('month', now() at time zone 'America/Bogota')::date);
    else v_com := 0;
    end if;
  end if;

  update devoluciones set estado = case when v_ok > 0 then 'aceptada' when p_modo = 'cancelar' then 'retirada' else 'no_aceptada' end,
         valor_aceptado = v_valor, comision_descontada = v_com, regreso = case when v_vuelven > 0 then 'pendiente' end, cerrada_en = now()
   where id = p_devolucion;
  return v_valor;
end $$;

-- Validaciones y registro comunes a una devolución y a un cambio.
create or replace function public._crear_devolucion(p_orden uuid, p_items jsonb, p_motivo text, p_detalle text, p_cambio uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_i orden_items%rowtype; r record; v_dev uuid; v_num bigint; v_dias int; v_usadas int; v_calc jsonb;
begin
  if not public.tiene_permiso('devoluciones.solicitar') then raise exception 'No tienes permiso para solicitar devoluciones'; end if;
  select * into v_o from ordenes where id = p_orden for update;
  if not found or not public.orden_visible(p_orden) then raise exception 'La orden no existe o no está en tu alcance'; end if;
  if v_o.estado <> 'entregada' then raise exception 'Solo se puede devolver una orden entregada'; end if;
  select dias_devolucion into v_dias from empresa where id = 1;
  if (now() at time zone 'America/Bogota')::date - (v_o.entregada_en at time zone 'America/Bogota')::date > coalesce(v_dias, 30) then
    raise exception 'El plazo para devolver esta orden (% días) ya venció', coalesce(v_dias, 30);
  end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica el motivo de la devolución'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Elige al menos un producto para devolver';
  end if;

  -- Consecutivo sin huecos: se piden de a uno.
  perform pg_advisory_xact_lock(hashtext('ordenex.devoluciones'));
  select coalesce(max(numero), 0) + 1 into v_num from devoluciones;
  insert into devoluciones (numero, tipo, orden_id, estado, motivo, detalle, solicitada_por, cambio_id)
  values (v_num, 'devolucion', p_orden, 'solicitada', left(trim(p_motivo), 80), nullif(left(trim(p_detalle), 300), ''), auth.uid(), p_cambio)
  returning id into v_dev;

  for r in select (x->>'item')::bigint as item, (x->>'cantidad')::int as cantidad from jsonb_array_elements(p_items) x loop
    select * into v_i from orden_items where id = r.item and orden_id = p_orden;
    if not found then raise exception 'Un producto no pertenece a esta orden'; end if;
    if v_i.tipo <> 'bien' then raise exception 'Los servicios no se pueden devolver: «%»', v_i.descripcion; end if;
    if r.cantidad is null or r.cantidad < 1 then raise exception 'La cantidad de «%» no es válida', v_i.descripcion; end if;
    select coalesce(sum(di.cantidad - di.retiradas), 0) into v_usadas
      from devolucion_items di join devoluciones d on d.id = di.devolucion_id
     where di.orden_item_id = v_i.id and d.id <> v_dev and d.estado not in ('negada','anulada');
    if r.cantidad > v_i.cantidad - v_usadas then
      raise exception 'De «%» solo se pueden devolver % unidad(es)', v_i.descripcion, v_i.cantidad - v_usadas;
    end if;
    -- Con descuento por cantidad el valor depende de lo que ya se devolvió: una a la vez.
    if v_i.descuento_desde > 1 and exists (
      select 1 from devolucion_items di join devoluciones d on d.id = di.devolucion_id
       where di.orden_item_id = v_i.id and d.id <> v_dev and d.estado in ('solicitada','aprobada','en_revision','en_decision')) then
      raise exception '«%» tiene descuento por cantidad y ya está en otra devolución abierta: espera a que se cierre', v_i.descripcion;
    end if;
    v_calc := _calcular_devolucion(v_i.id, r.cantidad, 0, v_dev);
    insert into devolucion_items (devolucion_id, orden_item_id, producto_id, descripcion, cantidad, valor, comision_pct, calculo)
    values (v_dev, v_i.id, v_i.producto_id, v_i.descripcion, r.cantidad, (v_calc->>'valor')::numeric, v_i.comision_pct, v_calc);
  end loop;
  update devoluciones set valor = (select sum(valor) from devolucion_items where devolucion_id = v_dev) where id = v_dev;
  return v_dev;
end $$;

create or replace function public.solicitar_devolucion(p_orden uuid, p_items jsonb, p_motivo text, p_detalle text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_dev uuid; v_d devoluciones%rowtype;
begin
  v_dev := _crear_devolucion(p_orden, p_items, p_motivo, p_detalle, null);
  select * into v_d from devoluciones where id = v_dev;
  perform _auditar('solicitar_devolucion', 'devolucion', v_dev, jsonb_build_object('numero', codigo_devolucion(v_d.numero),
    'orden', (select codigo_orden(numero) from ordenes where id = p_orden), 'valor', v_d.valor, 'motivo', p_motivo));
  return v_dev;
end $$;

-- La devolución de un cambio se aprueba y se anula desde el cambio.
create or replace function public.resolver_devolucion(p_devolucion uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype;
begin
  if not public.tiene_permiso('devoluciones.aprobar') then raise exception 'No tienes permiso para aprobar devoluciones'; end if;
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if v_d.cambio_id is not null then raise exception 'Esta devolución es parte de un cambio: resuélvela desde el cambio'; end if;
  if v_d.estado <> 'solicitada' then raise exception 'Esta devolución ya fue resuelta'; end if;
  if v_d.solicitada_por = auth.uid() and not public.es_admin() then raise exception 'No puedes aprobar una devolución que solicitaste tú'; end if;
  if not p_aprobar and coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué se niega la devolución'; end if;
  update devoluciones set estado = case when p_aprobar then 'aprobada' else 'negada' end, motivo_estado = nullif(left(trim(p_motivo), 300), ''),
         resuelta_por = auth.uid(), resuelta_en = now()
   where id = p_devolucion;
  perform _auditar(case when p_aprobar then 'aprobar_devolucion' else 'negar_devolucion' end, 'devolucion', p_devolucion,
    jsonb_build_object('numero', codigo_devolucion(v_d.numero), 'motivo', p_motivo));
end $$;

create or replace function public.anular_devolucion(p_devolucion uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype;
begin
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if not (public.tiene_permiso('devoluciones.aprobar')
          or (public.tiene_permiso('devoluciones.solicitar') and v_d.solicitada_por = auth.uid())) then
    raise exception 'No tienes permiso para anular esta devolución';
  end if;
  if v_d.cambio_id is not null then raise exception 'Esta devolución es parte de un cambio: anúlalo desde el cambio'; end if;
  if v_d.tipo <> 'devolucion' or v_d.estado not in ('solicitada','aprobada') then raise exception 'Esta devolución ya no se puede anular'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué se anula'; end if;
  update devoluciones set estado = 'anulada', motivo_estado = left(trim(p_motivo), 300), cerrada_en = now() where id = p_devolucion;
  perform _auditar('anular_devolucion', 'devolucion', p_devolucion, jsonb_build_object('numero', codigo_devolucion(v_d.numero), 'motivo', p_motivo));
end $$;

-- ---------------------------------------------------------------------
-- 4. Cambios
-- ---------------------------------------------------------------------
create or replace function public._totalizar_orden(p_orden uuid)
returns numeric language sql security definer set search_path = public as $$
  update ordenes o set subtotal = t.s, descuento_total = 0, total = t.s
    from (select coalesce(sum(total), 0) as s from orden_items where orden_id = p_orden) t
   where o.id = p_orden returning o.total;
$$;

create or replace function public._cancelar_nueva(p_orden uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _mover_inventario_orden(p_orden, 1);
  update ordenes set estado = 'cancelada', cancelada_en = now(), motivo_estado = left(p_motivo, 300) where id = p_orden and estado = 'reservada';
  if not found then raise exception 'La orden nueva ya no está reservada'; end if;
end $$;

-- p_items = [{"item": línea de la orden original, "cantidad": n}] · p_nuevos = [{"producto_id": uuid, "cantidad": n}]
create or replace function public.solicitar_cambio(p_orden uuid, p_items jsonb, p_nuevos jsonb, p_motivo text, p_detalle text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid := gen_random_uuid(); v_dev uuid; v_o ordenes%rowtype; v_nueva uuid; v_num bigint; v_p productos%rowtype; r record; l record;
        v_falta int; v_rep int; v_total numeric; v_rec numeric; v_dias int; v_falla boolean;
begin
  v_dev := _crear_devolucion(p_orden, p_items, p_motivo, p_detalle, v_id);
  if p_nuevos is null or jsonb_typeof(p_nuevos) <> 'array' or jsonb_array_length(p_nuevos) = 0 then raise exception 'Elige al menos un producto nuevo'; end if;
  if jsonb_array_length(p_nuevos) > 50 then raise exception 'Máximo 50 productos por cambio'; end if;
  if (select count(*) <> count(distinct x->>'producto_id') from jsonb_array_elements(p_nuevos) x) then raise exception 'Hay un producto nuevo repetido'; end if;

  select * into v_o from ordenes where id = p_orden;
  insert into ordenes (cliente_id, vendedor_id, grupo_id, estado, direccion_envio, ciudad_envio, requiere_envio)
  values (v_o.cliente_id, v_o.vendedor_id, v_o.grupo_id, 'reservada', v_o.direccion_envio, v_o.ciudad_envio, true)
  returning id into v_nueva;

  -- La falla no es del cliente: el mismo producto se repone al precio que pagó.
  v_falla := trim(p_motivo) in ('Llegó dañado', 'Producto defectuoso', 'Producto equivocado');
  for r in select (x->>'producto_id')::uuid as producto, (x->>'cantidad')::int as cantidad from jsonb_array_elements(p_nuevos) x loop
    select * into v_p from productos where id = r.producto and activo;
    if not found then raise exception 'Uno de los productos nuevos no existe o está inactivo'; end if;
    if v_p.tipo <> 'bien' then raise exception 'Un servicio no se puede llevar en un cambio: «%»', v_p.nombre; end if;
    if r.cantidad is null or r.cantidad < 1 or r.cantidad > 10000 then raise exception 'Cantidad no válida para «%»', v_p.nombre; end if;
    v_falta := r.cantidad;
    if v_falla then
      for l in select di.id, di.cantidad, i.id as linea, i.total, i.cantidad as vendidas from devolucion_items di join orden_items i on i.id = di.orden_item_id
                where di.devolucion_id = v_dev and di.producto_id = v_p.id order by di.id loop
        v_rep := least(v_falta, l.cantidad);
        exit when v_rep = 0;
        insert into orden_items (orden_id, producto_id, descripcion, tipo, cantidad, precio_unitario, total, comision_pct, repone)
        values (v_nueva, v_p.id, v_p.nombre, v_p.tipo, v_rep, round(l.total / l.vendidas, 2), round(l.total * v_rep / l.vendidas, 2), v_p.comision_pct, l.linea);
        update devolucion_items di set repuestas = v_rep, calculo = c.j, valor = (c.j->>'valor')::numeric
          from (select _calcular_devolucion(l.linea, l.cantidad, v_rep, v_dev) as j) c where di.id = l.id;
        v_falta := v_falta - v_rep;
      end loop;
    end if;
    if v_falta > 0 then
      insert into orden_items (orden_id, producto_id, descripcion, tipo, cantidad, precio_unitario, total, comision_pct)
      values (v_nueva, v_p.id, v_p.nombre, v_p.tipo, v_falta, v_p.precio, v_p.precio * v_falta, v_p.comision_pct);
    end if;
  end loop;
  v_total := _totalizar_orden(v_nueva);
  perform _mover_inventario_orden(v_nueva, -1);

  update devoluciones set valor = (select sum(valor) from devolucion_items where devolucion_id = v_dev) where id = v_dev returning valor into v_rec;
  select dias_reserva into v_dias from empresa where id = 1;
  perform pg_advisory_xact_lock(hashtext('ordenex.cambios'));
  select coalesce(max(numero), 0) + 1 into v_num from cambios;
  insert into cambios (id, numero, orden_id, orden_nueva_id, estado, valor_nuevo, reconocido, saldo, saldo_inicial, reserva_hasta, solicitado_por)
  values (v_id, v_num, p_orden, v_nueva, 'solicitado', v_total, v_rec, v_total - v_rec, v_total - v_rec, now() + make_interval(days => coalesce(v_dias, 8)), auth.uid());
  perform _auditar('solicitar_cambio', 'cambio', v_id, jsonb_build_object('numero', codigo_cambio(v_num), 'orden', codigo_orden(v_o.numero),
    'se_lleva', v_total, 'se_reconoce', v_rec, 'saldo', v_total - v_rec, 'motivo', p_motivo));
  return v_id;
end $$;

create or replace function public._bloquear_cambio(p_cambio uuid)
returns public.cambios language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype;
begin
  select * into v_c from cambios where id = p_cambio for update;
  if not found or not public.orden_visible(v_c.orden_id) then raise exception 'El cambio no existe o no está en tu alcance'; end if;
  return v_c;
end $$;

create or replace function public.resolver_cambio(p_cambio uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype; v_dias int;
begin
  if not public.tiene_permiso('devoluciones.aprobar') then raise exception 'No tienes permiso para aprobar cambios'; end if;
  v_c := _bloquear_cambio(p_cambio);
  if v_c.estado <> 'solicitado' then raise exception 'Este cambio ya fue resuelto'; end if;
  if v_c.solicitado_por = auth.uid() and not public.es_admin() then raise exception 'No puedes aprobar un cambio que solicitaste tú'; end if;
  if not p_aprobar and coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué se niega el cambio'; end if;
  select dias_reserva into v_dias from empresa where id = 1;
  if not p_aprobar then perform _cancelar_nueva(v_c.orden_nueva_id, 'Cambio negado: ' || trim(p_motivo)); end if;
  update devoluciones set estado = case when p_aprobar then 'aprobada' else 'negada' end, motivo_estado = nullif(left(trim(p_motivo), 300), ''),
         resuelta_por = auth.uid(), resuelta_en = now()
   where cambio_id = p_cambio;
  update cambios set estado = case when p_aprobar then 'aprobado' else 'negado' end, motivo_estado = nullif(left(trim(p_motivo), 300), ''),
         resuelto_por = auth.uid(), resuelto_en = now(), cerrado_en = case when p_aprobar then null else now() end,
         reserva_hasta = case when p_aprobar then now() + make_interval(days => coalesce(v_dias, 8)) else reserva_hasta end
   where id = p_cambio;
  perform _auditar(case when p_aprobar then 'aprobar_cambio' else 'negar_cambio' end, 'cambio', p_cambio,
    jsonb_build_object('numero', codigo_cambio(v_c.numero), 'motivo', p_motivo));
end $$;

-- Antes de que logística reciba los productos. Sirve también cuando venció la reserva.
create or replace function public.anular_cambio(p_cambio uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype;
begin
  v_c := _bloquear_cambio(p_cambio);
  if not (public.tiene_permiso('devoluciones.aprobar')
          or (public.tiene_permiso('devoluciones.solicitar') and v_c.solicitado_por = auth.uid())) then
    raise exception 'No tienes permiso para anular este cambio';
  end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indica por qué se anula'; end if;
  update devoluciones set estado = 'anulada', motivo_estado = left(trim(p_motivo), 300), cerrada_en = now()
   where cambio_id = p_cambio and estado in ('solicitada','aprobada');
  if not found or v_c.estado not in ('solicitado','aprobado') then raise exception 'Este cambio ya no se puede anular'; end if;
  perform _cancelar_nueva(v_c.orden_nueva_id, 'Cambio anulado: ' || trim(p_motivo));
  update cambios set estado = 'anulado', motivo_estado = left(trim(p_motivo), 300), cerrado_en = now() where id = p_cambio;
  perform _auditar('anular_cambio', 'cambio', p_cambio, jsonb_build_object('numero', codigo_cambio(v_c.numero), 'motivo', p_motivo));
end $$;

-- Se cierra la devolución y la orden nueva entra a la cola de logística.
create or replace function public._liberar_cambio(p_cambio uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_nueva uuid;
begin
  perform _cerrar_devolucion((select id from devoluciones where cambio_id = p_cambio), 'cambio');
  update cambios set estado = 'por_enviar' where id = p_cambio returning orden_nueva_id into v_nueva;
  update ordenes set estado = 'confirmada', confirmada_en = now() where id = v_nueva and estado = 'reservada';
  if not found then raise exception 'La orden nueva ya no está reservada'; end if;
end $$;

-- Reacondicionamiento: p_items = [{"item": id de la línea devuelta, "buenas": n, "ko_fabrica": n, "ko_transporte": n, "no_aceptadas": n}]
-- Igual que en 007; en un cambio lo aceptado queda apartado hasta que el cliente decida o pague.
create or replace function public.revisar_devolucion(p_devolucion uuid, p_items jsonb, p_nota text, p_responsable text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_d devoluciones%rowtype; v_num bigint; v_ref text; r record; v_no int := 0; v_ok int := 0; v_ko int := 0; v_valor numeric := 0;
        v_c cambios%rowtype; v_total numeric; v_falta int; v_p productos%rowtype; l record;
begin
  if not public.tiene_permiso('devoluciones.revisar') then raise exception 'No tienes permiso para revisar devoluciones'; end if;
  select * into v_d from devoluciones where id = p_devolucion for update;
  if not found or not public.orden_visible(v_d.orden_id) then raise exception 'La devolución no existe o no está en tu alcance'; end if;
  if v_d.estado <> 'en_revision' then raise exception 'Esta devolución no está en reacondicionamiento'; end if;
  if coalesce(trim(p_nota), '') = '' then raise exception 'Escribe qué encontraste en la revisión'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'Falta el resultado de la revisión'; end if;
  if (select count(*) <> count(distinct e->>'item') from jsonb_array_elements(p_items) e) then raise exception 'Hay un producto repetido en la revisión'; end if;
  select numero into v_num from ordenes where id = v_d.orden_id;
  v_ref := case v_d.tipo when 'devolucion' then codigo_devolucion(v_d.numero) || ' · ' else 'No recibida · ' end || codigo_orden(v_num);

  for r in
    select i.id, i.producto_id, i.descripcion, i.cantidad, x.*
      from devolucion_items i
      left join (select (e->>'item')::bigint as item, coalesce((e->>'buenas')::int, 0) as buenas, coalesce((e->>'ko_fabrica')::int, 0) as fab,
                        coalesce((e->>'ko_transporte')::int, 0) as tra, coalesce((e->>'no_aceptadas')::int, 0) as noa
                   from jsonb_array_elements(p_items) e) x on x.item = i.id
     where i.devolucion_id = p_devolucion order by i.producto_id, i.id
  loop
    if r.item is null or least(r.buenas, r.fab, r.tra, r.noa) < 0 or r.buenas + r.fab + r.tra + r.noa <> r.cantidad then
      raise exception 'Reparte las % unidad(es) de «%» entre los resultados', r.cantidad, r.descripcion;
    end if;
    if v_d.tipo = 'rechazo' and r.noa > 0 then raise exception 'El cliente no recibió el pedido: el daño no puede ser suyo'; end if;
    if r.tra > 0 and coalesce(p_responsable, '') not in ('mensajeria','empresa') then
      raise exception 'Indica quién responde por el daño en el transporte';
    end if;
    update devolucion_items set buenas = r.buenas, ko_fabrica = r.fab, ko_transporte = r.tra, no_aceptadas = r.noa where id = r.id;
    if r.fab > 0 then
      insert into productos_ko (devolucion_id, orden_id, producto_id, descripcion, tipo, responsable, cantidad)
      values (p_devolucion, v_d.orden_id, r.producto_id, r.descripcion, 'fabrica', 'fabricante', r.fab);
    end if;
    if r.tra > 0 then
      insert into productos_ko (devolucion_id, orden_id, producto_id, descripcion, tipo, responsable, cantidad)
      values (p_devolucion, v_d.orden_id, r.producto_id, r.descripcion, 'transporte', p_responsable, r.tra);
    end if;
    v_ok := v_ok + r.cantidad - r.noa; v_no := v_no + r.noa; v_ko := v_ko + r.fab + r.tra;
  end loop;
  update devoluciones set nota_revision = left(trim(p_nota), 300), revisada_por = auth.uid() where id = p_devolucion;

  if v_d.cambio_id is null then
    v_valor := _cerrar_devolucion(p_devolucion, 'normal');
  else
    select * into v_c from cambios where id = v_d.cambio_id for update;
    if v_ok = 0 then
      perform _cerrar_devolucion(p_devolucion, 'normal');
      perform _cancelar_nueva(v_c.orden_nueva_id, 'El cambio no se aceptó en la revisión');
      update cambios set estado = 'no_aceptado', reconocido = 0, saldo = 0, motivo_estado = left(trim(p_nota), 300), cerrado_en = now() where id = v_c.id;
    else
      -- Solo se repone al precio pagado lo que se aceptó; el resto pasa a precio normal.
      for l in select di.repuestas, di.buenas + di.ko_fabrica + di.ko_transporte as aceptadas, di.id, oi.id as linea, oi.producto_id, i.total, i.cantidad as vendidas
                 from devolucion_items di join orden_items i on i.id = di.orden_item_id
                 join orden_items oi on oi.orden_id = v_c.orden_nueva_id and oi.repone = di.orden_item_id
                where di.devolucion_id = p_devolucion loop
        v_falta := l.repuestas - l.aceptadas;
        continue when v_falta <= 0;
        select * into v_p from productos where id = l.producto_id;
        if l.aceptadas = 0 then delete from orden_items where id = l.linea;
        else update orden_items set cantidad = l.aceptadas, total = round(l.total * l.aceptadas / l.vendidas, 2) where id = l.linea;
        end if;
        update devolucion_items set repuestas = l.aceptadas where id = l.id;
        insert into orden_items (orden_id, producto_id, descripcion, tipo, cantidad, precio_unitario, total, comision_pct)
        values (v_c.orden_nueva_id, v_p.id, v_p.nombre, v_p.tipo, v_falta, v_p.precio, v_p.precio * v_falta, v_p.comision_pct);
      end loop;
      v_total := _totalizar_orden(v_c.orden_nueva_id);
      v_valor := _valorar_devolucion(p_devolucion, 'cambio', true);
      update devoluciones set estado = 'en_decision' where id = p_devolucion;
      update cambios set valor_nuevo = v_total, reconocido = v_valor, saldo = v_total - v_valor,
             si_devolucion = _valorar_devolucion(p_devolucion, 'normal', false), si_cancela = _valorar_devolucion(p_devolucion, 'cancelar', false),
             estado = case when v_no > 0 then 'por_confirmar' when v_total > v_valor then 'por_pagar' else estado end
       where id = v_c.id;
      if v_no = 0 and v_total <= v_valor then perform _liberar_cambio(v_c.id); end if;
    end if;
  end if;

  perform _auditar('revisar_devolucion', 'devolucion', p_devolucion,
    jsonb_build_object('referencia', v_ref, 'aceptadas', v_ok, 'no_aceptadas', v_no, 'ko', v_ko, 'por_devolver', v_valor));
end $$;

-- Lo que decidió el cliente: seguir · devolucion (se le devuelve el dinero) · cancelar (todo queda como estaba)
create or replace function public.decidir_cambio(p_cambio uuid, p_decision text)
returns void language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype; v_dev uuid; v_valor numeric;
begin
  if not public.tiene_permiso('devoluciones.solicitar') and not public.tiene_permiso('devoluciones.aprobar') then
    raise exception 'No tienes permiso para registrar la decisión del cliente';
  end if;
  v_c := _bloquear_cambio(p_cambio);
  if coalesce(p_decision, '') not in ('seguir','devolucion','cancelar') then raise exception 'Elige qué decidió el cliente'; end if;
  if v_c.estado <> 'por_confirmar' and not (v_c.estado = 'por_pagar' and p_decision <> 'seguir') then
    raise exception 'Este cambio no está esperando al cliente';
  end if;
  if v_c.pago_registrado_en is not null then raise exception 'Hay un pago registrado: primero se confirma o se rechaza'; end if;
  select id into v_dev from devoluciones where cambio_id = p_cambio;
  update cambios set decidido_por = auth.uid(), decidido_en = now() where id = p_cambio;

  if p_decision = 'seguir' then
    if v_c.saldo > 0 then update cambios set estado = 'por_pagar' where id = p_cambio;
    else perform _liberar_cambio(p_cambio);
    end if;
  else
    perform _cancelar_nueva(v_c.orden_nueva_id, case p_decision when 'devolucion' then 'El cliente lo dejó como devolución' else 'El cliente canceló el cambio' end);
    v_valor := _cerrar_devolucion(v_dev, case p_decision when 'devolucion' then 'normal' else 'cancelar' end);
    update cambios set estado = case p_decision when 'devolucion' then 'devolucion' else 'cancelado' end, reconocido = v_valor, saldo = -v_valor, cerrado_en = now()
     where id = p_cambio;
  end if;
  perform _auditar('decidir_cambio', 'cambio', p_cambio, jsonb_build_object('numero', codigo_cambio(v_c.numero), 'decision', p_decision));
end $$;

create or replace function public._validar_medio(p_metodo text, p_referencia text)
returns void language plpgsql immutable as $$
begin
  if coalesce(trim(p_metodo), '') = '' then raise exception 'Elige el medio de pago'; end if;
  if trim(p_metodo) <> 'Efectivo' and coalesce(trim(p_referencia), '') = '' then raise exception 'Escribe la referencia del pago'; end if;
end $$;

-- Saldo a favor de la empresa: el vendedor lo registra y el coordinador o el administrador lo confirma.
create or replace function public.registrar_pago_cambio(p_cambio uuid, p_metodo text, p_referencia text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype;
begin
  if not public.tiene_permiso('devoluciones.solicitar') and not public.tiene_permiso('devoluciones.aprobar') then
    raise exception 'No tienes permiso para registrar el pago';
  end if;
  v_c := _bloquear_cambio(p_cambio);
  if v_c.estado <> 'por_pagar' then raise exception 'Este cambio no está esperando un pago'; end if;
  if v_c.pago_registrado_en is not null then raise exception 'El pago ya está registrado: falta confirmarlo'; end if;
  perform _validar_medio(p_metodo, p_referencia);
  update cambios set pago_metodo = left(trim(p_metodo), 40), pago_referencia = nullif(left(trim(p_referencia), 60), ''),
         pago_registrado_por = auth.uid(), pago_registrado_en = now()
   where id = p_cambio;
  perform _auditar('registrar_pago_cambio', 'cambio', p_cambio, jsonb_build_object('numero', codigo_cambio(v_c.numero), 'valor', v_c.saldo, 'metodo', p_metodo));
end $$;

create or replace function public.confirmar_pago_cambio(p_cambio uuid, p_llego boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype;
begin
  if not public.tiene_permiso('devoluciones.aprobar') then raise exception 'No tienes permiso para confirmar pagos'; end if;
  v_c := _bloquear_cambio(p_cambio);
  if v_c.estado <> 'por_pagar' or v_c.pago_registrado_en is null then raise exception 'No hay un pago por confirmar'; end if;
  if v_c.pago_registrado_por = auth.uid() and not public.es_admin() then raise exception 'No puedes confirmar un pago que registraste tú'; end if;
  if p_llego then
    update cambios set pago_confirmado_por = auth.uid(), pago_confirmado_en = now() where id = p_cambio;
    perform _liberar_cambio(p_cambio);
  else
    update cambios set pago_metodo = null, pago_referencia = null, pago_registrado_por = null, pago_registrado_en = null where id = p_cambio;
  end if;
  perform _auditar(case when p_llego then 'confirmar_pago_cambio' else 'rechazar_pago_cambio' end, 'cambio', p_cambio,
    jsonb_build_object('numero', codigo_cambio(v_c.numero), 'valor', v_c.saldo, 'metodo', v_c.pago_metodo, 'referencia', v_c.pago_referencia));
end $$;

-- Dinero que se le debe al cliente: lo registra quien aprueba.
create or replace function public.enviar_saldo_cambio(p_cambio uuid, p_metodo text, p_referencia text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_c cambios%rowtype;
begin
  if not public.tiene_permiso('devoluciones.aprobar') then raise exception 'No tienes permiso para registrar el dinero enviado'; end if;
  v_c := _bloquear_cambio(p_cambio);
  if v_c.estado <> 'por_devolver' then raise exception 'No hay dinero por enviar al cliente'; end if;
  perform _validar_medio(p_metodo, p_referencia);
  update cambios set estado = 'cerrado', cerrado_en = now(), envio_metodo = left(trim(p_metodo), 40), envio_referencia = nullif(left(trim(p_referencia), 60), ''),
         envio_por = auth.uid(), envio_en = now()
   where id = p_cambio;
  perform _auditar('enviar_saldo_cambio', 'cambio', p_cambio, jsonb_build_object('numero', codigo_cambio(v_c.numero), 'valor', v_c.por_devolver, 'metodo', p_metodo));
end $$;

-- El cambio sigue a su orden nueva: al entregarse se cierra; si no se entregó, se le debe el dinero al cliente.
create or replace function public._seguir_orden_cambio()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'entregada' then
    update cambios set estado = case when saldo < 0 then 'por_devolver' else 'cerrado' end, por_devolver = greatest(-saldo, 0),
           cerrado_en = case when saldo < 0 then null else now() end
     where orden_nueva_id = new.id and estado = 'por_enviar';
  elsif new.estado in ('devuelta','cancelada') then
    update cambios set estado = 'por_devolver', por_devolver = greatest(valor_nuevo, reconocido), motivo_estado = 'El producto nuevo no se entregó'
     where orden_nueva_id = new.id and estado = 'por_enviar';
  end if;
  return null;
end $$;
drop trigger if exists ordenes_cambio on public.ordenes;
create trigger ordenes_cambio after update of estado on public.ordenes
  for each row when (old.estado is distinct from new.estado and new.estado in ('entregada','devuelta','cancelada'))
  execute function public._seguir_orden_cambio();

-- ---------------------------------------------------------------------
-- 5. Avisos de la campana
-- ---------------------------------------------------------------------
alter table public.notificaciones drop constraint if exists notificaciones_tipo_check;
alter table public.notificaciones add constraint notificaciones_tipo_check check (tipo in (
  'descuento_pendiente','descuento_aprobado','descuento_rechazado','orden_por_alistar','orden_despachada','orden_entregada',
  'orden_cancelada','poco_stock','prospecto_asignado',
  'orden_no_recibida','devolucion_solicitada','devolucion_aprobada','devolucion_negada','devolucion_por_recibir','devolucion_revisada',
  'cambio_solicitado','cambio_aprobado','cambio_negado','cambio_por_confirmar','cambio_pago','cambio_en_marcha','cambio_por_devolver','cambio_cerrado'));

-- La orden de un cambio que no siguió no necesita aviso propio: lo da el cambio.
drop trigger if exists ordenes_notificar on public.ordenes;
create trigger ordenes_notificar after update on public.ordenes
  for each row when (not (old.estado = 'reservada' and new.estado = 'cancelada')) execute function public._notificar_orden();

create or replace function public._notificar_cambio()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_ref text; v_url text := '/devoluciones/cambios/' || new.id; v_saldo text; v_ventas uuid[]; v_aprueban uuid[];
begin
  select * into v_o from ordenes where id = new.orden_id;
  v_ref := codigo_cambio(new.numero) || ' · ' || codigo_orden(v_o.numero);
  v_saldo := case when new.saldo > 0 then 'Saldo a favor de la empresa: ' || _pesos(new.saldo)
                  when new.saldo < 0 then 'Saldo a favor del cliente: ' || _pesos(-new.saldo) else 'Sin saldo por pagar' end;
  v_ventas := array[v_o.vendedor_id, new.solicitado_por];
  v_aprueban := array(select _aprobadores_devolucion(v_o.vendedor_id));

  if tg_op = 'INSERT' then
    perform _notificar(v_aprueban, 'cambio_solicitado', 'Cambio por aprobar', concat_ws(' · ', v_ref, v_saldo), v_url);
  elsif new.estado is distinct from old.estado then
    case new.estado
      when 'aprobado' then perform _notificar(v_ventas, 'cambio_aprobado', 'Cambio aprobado', concat_ws(' · ', v_ref, v_saldo), v_url);
      when 'negado' then perform _notificar(v_ventas, 'cambio_negado', 'Cambio negado', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
      when 'no_aceptado' then perform _notificar(v_ventas || v_aprueban, 'cambio_negado', 'Cambio no aceptado en la revisión', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
      when 'por_confirmar' then perform _notificar(v_ventas, 'cambio_por_confirmar', 'El saldo cambió: confirma con el cliente', concat_ws(' · ', v_ref, v_saldo), v_url);
      when 'por_pagar' then perform _notificar(v_ventas || v_aprueban, 'cambio_pago', 'Saldo por cobrar antes del envío', concat_ws(' · ', v_ref, v_saldo), v_url);
      when 'por_enviar' then perform _notificar(v_ventas, 'cambio_en_marcha', 'El producto nuevo se puede enviar', concat_ws(' · ', v_ref, v_saldo), v_url);
      when 'por_devolver' then perform _notificar(v_ventas || v_aprueban, 'cambio_por_devolver', 'Hay dinero por enviar al cliente', concat_ws(' · ', v_ref, _pesos(new.por_devolver)), v_url);
      when 'cerrado' then perform _notificar(v_ventas, 'cambio_cerrado', 'Cambio terminado', v_ref, v_url);
      when 'devolucion' then perform _notificar(v_ventas || v_aprueban, 'cambio_cerrado', 'El cambio quedó como devolución',
        concat_ws(' · ', v_ref, _pesos(new.reconocido) || ' por devolver al cliente'), v_url);
      when 'cancelado' then perform _notificar(v_ventas || v_aprueban, 'cambio_cerrado', 'El cliente canceló el cambio',
        concat_ws(' · ', v_ref, case when new.reconocido > 0 then _pesos(new.reconocido) || ' por devolver al cliente' end), v_url);
      else null;
    end case;
  elsif new.pago_registrado_en is distinct from old.pago_registrado_en then
    if new.pago_registrado_en is not null then
      perform _notificar(v_aprueban, 'cambio_pago', 'Pago por confirmar', concat_ws(' · ', v_ref, _pesos(new.saldo), new.pago_metodo), v_url);
    else
      perform _notificar(v_ventas || old.pago_registrado_por, 'cambio_pago', 'El pago no se confirmó', concat_ws(' · ', v_ref, _pesos(new.saldo)), v_url);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'No se pudo notificar el cambio %: %', new.id, sqlerrm;
  return null;
end $$;
drop trigger if exists cambios_notificar on public.cambios;
create trigger cambios_notificar after insert or update of estado, pago_registrado_en on public.cambios
  for each row execute function public._notificar_cambio();

-- Igual que en 007; si es parte de un cambio, a logística solo le llega lo que le toca y el resto lo avisa el cambio.
create or replace function public._notificar_devolucion()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_o ordenes%rowtype; v_cod text; v_url text := '/devoluciones/' || new.id; v_ref text;
begin
  select * into v_o from ordenes where id = new.orden_id;
  v_cod := codigo_orden(v_o.numero);
  v_ref := concat_ws(' · ', codigo_devolucion(new.numero), v_cod);

  if new.cambio_id is not null then
    if tg_op = 'INSERT' or new.estado is not distinct from old.estado then return null; end if;
    if new.estado = 'aprobada' then
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_por_recibir', 'Cambio: productos por recibir', v_ref, v_url);
    elsif new.estado = 'anulada' and old.estado = 'aprobada' then
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_negada', 'Cambio anulado: no esperes los productos', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
    elsif new.regreso = 'pendiente' and old.regreso is null then
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_revisada', 'Productos por regresar al cliente', v_ref, v_url);
    end if;
    return null;
  end if;

  if tg_op = 'INSERT' then
    if new.tipo = 'rechazo' then
      perform _notificar(array(select v_o.vendedor_id union select _aprobadores_devolucion(v_o.vendedor_id)), 'orden_no_recibida',
        'El cliente no recibió el pedido', concat_ws(' · ', v_cod, new.motivo), v_url);
    else
      perform _notificar(array(select _aprobadores_devolucion(v_o.vendedor_id)), 'devolucion_solicitada',
        'Devolución por aprobar', concat_ws(' · ', v_ref, new.motivo), v_url);
    end if;
  elsif new.estado is distinct from old.estado then
    if new.estado = 'aprobada' then
      perform _notificar(array[v_o.vendedor_id, new.solicitada_por], 'devolucion_aprobada', 'Devolución aprobada', v_ref, v_url);
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_por_recibir', 'Devolución por recibir', v_ref, v_url);
    elsif new.estado = 'negada' then
      perform _notificar(array[v_o.vendedor_id, new.solicitada_por], 'devolucion_negada', 'Devolución negada', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
    elsif new.estado = 'anulada' and old.estado = 'aprobada' then
      perform _notificar(array(select _con_permiso('devoluciones.revisar')), 'devolucion_negada', 'Devolución anulada: no la esperes', concat_ws(' · ', v_ref, new.motivo_estado), v_url);
    elsif new.estado in ('aceptada','no_aceptada') then
      perform _notificar(array(select v_o.vendedor_id union select new.solicitada_por union select _aprobadores_devolucion(v_o.vendedor_id)), 'devolucion_revisada',
        case when new.tipo = 'rechazo' then 'Pedido devuelto y revisado' when new.estado = 'no_aceptada' then 'Devolución no aceptada'
             when new.regreso is not null then 'Devolución aceptada en parte' else 'Devolución aceptada' end,
        concat_ws(' · ', v_ref, new.nota_revision), v_url);
    end if;
  end if;
  return null;
exception when others then
  raise warning 'No se pudo notificar la devolución %: %', new.id, sqlerrm;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 6. Permisos explícitos
-- ---------------------------------------------------------------------
update public.permisos set descripcion = 'Solicitar devoluciones y cambios de una orden entregada' where codigo = 'devoluciones.solicitar';
update public.permisos set descripcion = 'Aprobar o negar devoluciones y cambios, y confirmar sus pagos' where codigo = 'devoluciones.aprobar';

revoke all on public.cambios from public, anon, authenticated;
grant select on public.cambios to authenticated;
grant all on public.cambios to service_role;

revoke execute on function public._campanas_de(uuid, uuid, int), public._pesos(numeric), public._calcular_devolucion(bigint, int, int, uuid),
  public._valorar_devolucion(uuid, text, boolean), public._cerrar_devolucion(uuid, text), public._crear_devolucion(uuid, jsonb, text, text, uuid),
  public._totalizar_orden(uuid), public._cancelar_nueva(uuid, text), public._bloquear_cambio(uuid), public._liberar_cambio(uuid),
  public._validar_medio(text, text), public._seguir_orden_cambio(), public._notificar_cambio() from public, anon, authenticated;
revoke execute on function public.descuento_campana(uuid, uuid, int), public.solicitar_cambio(uuid, jsonb, jsonb, text, text), public.resolver_cambio(uuid, boolean, text),
  public.anular_cambio(uuid, text), public.decidir_cambio(uuid, text), public.registrar_pago_cambio(uuid, text, text),
  public.confirmar_pago_cambio(uuid, boolean), public.enviar_saldo_cambio(uuid, text, text) from public, anon;
grant execute on function public.descuento_campana(uuid, uuid, int), public.solicitar_cambio(uuid, jsonb, jsonb, text, text), public.resolver_cambio(uuid, boolean, text),
  public.anular_cambio(uuid, text), public.decidir_cambio(uuid, text), public.registrar_pago_cambio(uuid, text, text),
  public.confirmar_pago_cambio(uuid, boolean), public.enviar_saldo_cambio(uuid, text, text) to authenticated, service_role;

commit;

notify pgrst, 'reload schema';
