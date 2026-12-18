alter table public.orders add column pix_payload text, add column receipt_claimed_at timestamptz;
-- Only a server-side integration can write payment payloads.
create function megusta_private.guard_receipt() returns trigger language plpgsql set search_path='' as $$
begin
 if current_user='authenticated' and (new.pix_payload is distinct from old.pix_payload or new.receipt_claimed_at is distinct from old.receipt_claimed_at) then
   raise exception 'Via reservada ao servidor';
 end if;
 if old.receipt_claimed_at is not null and (old.total<>new.total or old.items<>new.items or new.status='Novo') then
   raise exception 'Comanda já emitida';
 end if;
 return new;
end $$;
create trigger guard_receipt before update on public.orders for each row execute function megusta_private.guard_receipt();
grant select,update on public.orders to service_role;

create function public.customer_orders(ids bigint[], device text) returns setof jsonb
language sql stable security definer set search_path='' as $$
 select to_jsonb(o)-array['client_device_token','operator','entregador_id','delivery_token','receipt_claimed_at']
 from public.orders o where o.id=any(ids[1:30]) and length(device)=36 and o.client_device_token=device
 order by o.id desc
$$;
create function public.cancel_pending(order_number bigint, device text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update public.orders set status='Cancelado',updated_at=now() where id=order_number and status='Novo'
 and length(device)=36 and client_device_token=device;
 return found;
end $$;
create function public.submit_menu_order(p_order jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 item jsonb; extra jsonb; product public.products%rowtype; price_extra numeric; subtotal numeric:=0;
 fee numeric:=0; qty int; n int; details jsonb:=p_order->'deliveryDetails'; origin_name text:=p_order->>'origin';
 zones jsonb:='{"Sol Nascente": 2.0, "Novo Horizonte": 3.0, "Santa Rita": 3.0, "Betel": 3.0, "Centro": 3.0, "Bariri": 3.0, "Castanheira": 3.0, "Vila Nova": 3.0, "Pantanal": 3.0, "Arapiranga": 3.0, "Siqueira": 5.0, "Bela Vista I": 4.0, "Bela Vista II": 4.0, "Bela Vista III": 4.0, "Bela Vista IV": 4.0, "Bela Vista V": 4.0, "Tujal": 4.0, "Vale dos Girassóis": 7.0, "Vale": 7.0, "Vigilenga": 10.0, "São Cristóvão": 10.0}'; device text:=p_order->>'clientDeviceToken'; result jsonb;
begin
 if not exists(select from public.settings where key='store_status' and value->'isOpen'='true'::jsonb)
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
 'clientName',p_order->>'clientName','items',p_order->'items','paymentMethod',p_order->>'paymentMethod',
 'total',subtotal+fee,'origin',origin_name,'status','Novo','paid',false,
 'dateTime',to_char(now() at time zone 'America/Belem','DD/MM/YYYY HH24:MI'),
 'clientDeviceToken',device,'clientPhone',p_order->>'clientPhone','protocol','MGH-'||upper(substr(gen_random_uuid()::text,1,8)),
 'amountReceived',p_order->'amountReceived','changeGiven',p_order->'changeGiven',
 'deliveryDetails',details||jsonb_build_object('deliveryFee',fee,'phone',p_order->>'clientPhone')));
 return result;
end $$;
revoke all on function public.submit_menu_order(jsonb),public.customer_orders(bigint[],text),public.cancel_pending(bigint,text) from public;
grant execute on function public.submit_menu_order(jsonb),public.customer_orders(bigint[],text),public.cancel_pending(bigint,text) to anon;
