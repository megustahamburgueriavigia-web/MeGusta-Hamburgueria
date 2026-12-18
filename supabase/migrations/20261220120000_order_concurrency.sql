alter table public.orders add column request_id uuid, add column request_owner text;
create unique index orders_retry_key on public.orders(request_owner,request_id) where request_id is not null;

CREATE OR REPLACE FUNCTION public.create_order_atomic(p_order JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER SET search_path = public, pg_temp
AS $$
DECLARE
  v_today TEXT;
  v_last_id INTEGER;
  v_counter_date TEXT;
  v_next_id INTEGER;
  v_global_id BIGINT;
  v_inserted JSONB;
  request_uuid uuid := (p_order->>'requestId')::uuid;
  request_scope text := coalesce(auth.uid()::text, p_order->>'clientDeviceToken');
  prior public.orders%rowtype;
BEGIN
  if request_uuid is not null then
    if request_scope is null then raise exception 'Identificação obrigatória'; end if;
    perform pg_advisory_xact_lock(hashtextextended(request_scope || request_uuid::text, 0));
    select * into prior from public.orders
      where request_owner=request_scope and request_id=request_uuid;
    if found then
      if prior.items is distinct from p_order->'items' or prior.total is distinct from (p_order->>'total')::numeric
        or prior.origin is distinct from p_order->>'origin' or prior.payment_method is distinct from p_order->>'paymentMethod'
        or prior.client_name is distinct from p_order->>'clientName' or prior.delivery_details is distinct from p_order->'deliveryDetails'
        then raise exception 'Pedido alterado durante o reenvio'; end if;
      return jsonb_build_object('id',prior.id,'dateTime',prior.date_time,'origin',prior.origin,
        'clientName',prior.client_name,'items',prior.items,'total',prior.total,'status',prior.status,
        'paymentMethod',prior.payment_method,'deliveryDetails',prior.delivery_details,'protocol',prior.protocol,
        'paid',prior.paid,'replayed',true);
    end if;
  end if;
  v_today := to_char(clock_timestamp() at time zone 'America/Belem','YYYY-MM-DD');

  INSERT INTO public.order_counters (id, last_id, counter_date)
  VALUES ('daily', 0, v_today)
  ON CONFLICT (id) DO NOTHING;

  SELECT last_id, counter_date
  INTO v_last_id, v_counter_date
  FROM public.order_counters
  WHERE id = 'daily'
  FOR UPDATE;

  v_today := greatest(v_today,v_counter_date);
  IF v_counter_date = v_today THEN
    v_next_id := COALESCE(v_last_id, 0) + 1;
  ELSE
    v_next_id := 1;
  END IF;

  UPDATE public.order_counters
  SET last_id = v_next_id, counter_date = v_today
  WHERE id = 'daily';

  if v_next_id > 999999 then raise exception 'Limite diário de pedidos'; end if;
  v_global_id := (REPLACE(v_today, '-', '')::BIGINT * 1000000) + v_next_id;

  INSERT INTO public.orders (request_id, request_owner,
    id, date_time, origin, client_name, items, total, status, payment_method,
    delivery_details, operator, amount_received, change_given, sub_comanda_code,
    obs, is_refunded, entregador_id, delivery_token, paid, protocol,
    delivered_at, out_for_delivery_at, client_device_token, client_phone
  )
  VALUES (
    request_uuid, case when request_uuid is not null then request_scope end, v_global_id,
    COALESCE(p_order->>'dateTime', ''),
    COALESCE(p_order->>'origin', 'Delivery'),
    COALESCE(p_order->>'clientName', 'Cliente'),
    COALESCE(p_order->'items', '[]'::jsonb),
    COALESCE((p_order->>'total')::NUMERIC, 0),
    COALESCE(p_order->>'status', 'Novo'),
    COALESCE(p_order->>'paymentMethod', 'PIX'),
    p_order->'deliveryDetails',
    p_order->>'operator',
    (p_order->>'amountReceived')::NUMERIC,
    (p_order->>'changeGiven')::NUMERIC,
    p_order->>'subComandaCode',
    p_order->>'obs',
    COALESCE((p_order->>'isRefunded')::BOOLEAN, FALSE),
    p_order->>'entregadorId',
    p_order->>'deliveryToken',
    COALESCE((p_order->>'paid')::BOOLEAN, FALSE),
    p_order->>'protocol',
    p_order->>'deliveredAt',
    p_order->>'outForDeliveryAt',
    p_order->>'clientDeviceToken',
    p_order->>'clientPhone'
  )
  RETURNING jsonb_build_object(
    'id', id,
    'dateTime', date_time,
    'origin', origin,
    'clientName', client_name,
    'items', items,
    'total', total,
    'status', status,
    'paymentMethod', payment_method,
    'deliveryDetails', delivery_details,
    'operator', operator,
    'amountReceived', amount_received,
    'changeGiven', change_given,
    'subComandaCode', sub_comanda_code,
    'obs', obs,
    'isRefunded', is_refunded,
    'entregadorId', entregador_id,
    'deliveryToken', delivery_token,
    'paid', paid,
    'protocol', protocol,
    'deliveredAt', delivered_at,
    'outForDeliveryAt', out_for_delivery_at,
    'clientDeviceToken', client_device_token,
    'clientPhone', client_phone
  ) INTO v_inserted;

  RETURN v_inserted;
END;
$$;

create or replace function public.submit_menu_order(p_order jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 item jsonb; extra jsonb; product public.products%rowtype; price_extra numeric; subtotal numeric:=0;
 fee numeric:=0; qty int; n int; details jsonb:=p_order->'deliveryDetails'; origin_name text:=p_order->>'origin';
 zones jsonb:='{"Sol Nascente": 2.0, "Novo Horizonte": 3.0, "Santa Rita": 3.0, "Betel": 3.0, "Centro": 3.0, "Bariri": 3.0, "Castanheira": 3.0, "Vila Nova": 3.0, "Pantanal": 3.0, "Arapiranga": 3.0, "Siqueira": 5.0, "Bela Vista I": 4.0, "Bela Vista II": 4.0, "Bela Vista III": 4.0, "Bela Vista IV": 4.0, "Bela Vista V": 4.0, "Tujal": 4.0, "Vale dos Girassóis": 7.0, "Vale": 7.0, "Vigilenga": 10.0, "São Cristóvão": 10.0}'; device text:=p_order->>'clientDeviceToken'; result jsonb;
begin
 perform 1 from public.settings where key='store_status' and value->'isOpen'='true'::jsonb for share;
 if not found
 then raise exception 'Loja fechada'; end if;
 if length(p_order::text)>32000 or coalesce(jsonb_array_length(p_order->'items'),0) not between 1 and 60
 or coalesce(device,'') !~ '^[a-f0-9-]{36}$' or coalesce(p_order->>'clientPhone','') !~ '^[0-9]{10,13}$'
 or coalesce(p_order->>'paymentMethod','') not in ('PIX','Dinheiro','Cartão de Crédito','Cartão de Débito')
 or coalesce(origin_name,'') !~ '^(Mesa [0-9]{1,4}|Delivery|Retirada no Balcão)$'
 or jsonb_typeof(details) is distinct from 'object' or coalesce(length(trim(p_order->>'clientName')),0) not between 1 and 100
 then raise exception 'Pedido inválido'; end if;
 if origin_name='Delivery' then
   fee:=(zones->>(details->>'neighborhood'))::numeric;
   if fee is null then raise exception 'Bairro inválido'; end if;
 end if;
 for item in select jsonb_array_elements(p_order->'items') loop
   select * into strict product from public.products where id=(item->>'id')::int and status='Disponível';
   qty:=(item->>'quantity')::int;
   if qty is null or qty not between 1 and 99 or item->>'name' is distinct from product.name
    or (item->>'price')::numeric is distinct from product.price then raise exception 'Confira o cardápio'; end if;
   subtotal:=subtotal+qty*product.price;
   for extra in select jsonb_array_elements(item->'addons') loop
     select (x->>'price')::numeric into strict price_extra from jsonb_array_elements(product.addons) x where x->>'name'=extra->>'name';
     n:=(extra->>'quantity')::int;
     if n is null or n not between 1 and 99 or price_extra is distinct from (extra->>'price')::numeric then raise exception 'Adicional inválido'; end if;
     subtotal:=subtotal+qty*n*price_extra;
   end loop;
 end loop;
 if subtotal<=0 or subtotal+fee is distinct from (p_order->>'total')::numeric then raise exception 'Total divergente'; end if;
 result:=public.create_order_atomic(jsonb_build_object(
 'requestId',p_order->>'requestId','clientName',p_order->>'clientName','items',p_order->'items','paymentMethod',p_order->>'paymentMethod',
 'total',subtotal+fee,'origin',origin_name,'status','Novo','paid',false,
 'dateTime',to_char(now() at time zone 'America/Belem','DD/MM/YYYY HH24:MI'),
 'clientDeviceToken',device,'clientPhone',p_order->>'clientPhone','protocol','MGH-'||upper(substr(gen_random_uuid()::text,1,8)),
 'amountReceived',p_order->'amountReceived','changeGiven',p_order->'changeGiven',
 'deliveryDetails',details||jsonb_build_object('deliveryFee',fee,'phone',p_order->>'clientPhone')));
 return result;
end $$;

-- Public catalog only. Invoker permissions and RLS still apply.
create function public.menu_snapshot() returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'products', coalesce((select jsonb_agg(p order by p.id) from public.products p),'[]'::jsonb),
 'categories', coalesce((select jsonb_agg(c order by c.id) from public.categories c),'[]'::jsonb),
 'open', coalesce((select value->'isOpen' from public.settings where key='store_status'),'false'::jsonb))
$$;
revoke execute on function public.menu_snapshot() from public;
grant execute on function public.menu_snapshot() to anon;
