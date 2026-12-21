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
 if origin_name ~ '^Mesa [0-9]{1,4}$' then
   p_order:=p_order||jsonb_build_object('clientName',origin_name,'clientPhone',null);
   details:=jsonb_build_object('whatsappConsent',false);
 end if;
 if length(p_order::text)>32000 or coalesce(jsonb_array_length(p_order->'items'),0) not between 1 and 60
 or coalesce(device,'') !~ '^[a-f0-9-]{36}$' or (origin_name not like 'Mesa %' and coalesce(p_order->>'clientPhone','') !~ '^[0-9]{10,13}$')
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

-- A bill request belongs to a ticket, never to the reusable QR code.
alter table public.tables add column bill_ticket bigint;
create or replace function megusta_private.table_arrival() returns trigger
language plpgsql security definer set search_path='' as $$
declare t public.tables%rowtype;
begin
 if new.origin !~ '^Mesa [0-9]{1,4}$' then return new; end if;
 if tg_op='UPDATE' then
   if old.status in ('Finalizado','Cancelado','Arquivado') and (new.status not in ('Finalizado','Cancelado','Arquivado') or (old.paid and not new.paid))
   then raise exception 'Comanda encerrada'; end if;
   return new;
 end if;
 if new.status in ('Finalizado','Cancelado','Arquivado') then return new; end if;
 select * into strict t from public.tables where ltrim(number,'0')=ltrim(substr(new.origin,6),'0') for update;
 if t.bill_requested then raise exception 'Conta solicitada. Cancele a solicitação antes de adicionar produtos.'; end if;
 new.origin:='Mesa '||t.number;
 new.sub_comanda_code:='#'||t.number||'-'||new.id;
 update public.tables set status='occupied',
 client_name=case when t.status='free' or t.client_name='' then new.client_name else t.client_name end,
 opened_at=case when t.status='free' then to_char(now() at time zone 'America/Belem','HH24:MI') else t.opened_at end,
 updated_at=now() where id=t.id;
 return new;
end $$;
create or replace function public.request_table_bill(p_number text,p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
declare t public.tables%rowtype;
begin
 if p_token is null or p_token !~ '^[a-f0-9-]{36}$' then return false; end if;
 select * into t from public.tables where ltrim(number,'0')=ltrim(p_number,'0') and status='occupied' for update;
 if not found or not exists(select 1 from public.orders where origin='Mesa '||t.number
   and client_device_token=p_token and status not in ('Finalizado','Cancelado','Arquivado'))
 then return false; end if;
 update public.tables set bill_requested=true,
 bill_ticket=(select id from public.orders where origin='Mesa '||t.number and client_device_token=p_token
   and status not in ('Finalizado','Cancelado','Arquivado') order by id desc limit 1), bill_requested_at=to_char(now() at time zone 'America/Belem','HH24:MI'),
 updated_at=now() where id=t.id and not bill_requested;
 return true;
end $$;

create function public.undo_table_bill(p_number text,p_token text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 update public.tables t set bill_requested=false,bill_ticket=null,bill_requested_at=null,updated_at=now()
 where ltrim(t.number,'0')=ltrim(p_number,'0') and status='occupied' and bill_requested
 and length(p_token)=36 and exists(select 1 from public.orders o where o.id=t.bill_ticket
 and o.client_device_token=p_token and o.origin='Mesa '||t.number);
 return found;
end $$;

create function public.table_service(p_number text,p_token text) returns jsonb
language sql security definer stable set search_path='' as $$
 select jsonb_build_object('bill',t.bill_requested,'canUndo',coalesce(bool_or(o.id=t.bill_ticket),false),
  'orders',jsonb_agg(jsonb_build_object('id',o.id,'items',o.items,'total',o.total,'status',o.status) order by o.id))
 from public.tables t join public.orders o on o.origin='Mesa '||t.number
 where t.status='occupied' and ltrim(t.number,'0')=ltrim(p_number,'0')
 and length(p_token)=36 and o.client_device_token=p_token
 and o.status not in ('Cancelado','Finalizado','Arquivado')
 group by t.id
$$;
revoke all on function public.table_service(text,text),public.undo_table_bill(text,text) from public;
grant execute on function public.table_service(text,text),public.undo_table_bill(text,text) to anon,authenticated;

-- Preserve the ledger on a cancellation. Release only an empty table.
create function megusta_private.table_cancelled() returns trigger
language plpgsql security definer set search_path='' as $$
declare t public.tables%rowtype;
begin
 select * into t from public.tables where number=substr(new.origin,6) and status='occupied' for update;
 if not found then return new; end if;
 if not exists(select 1 from public.orders where origin=new.origin and status not in ('Finalizado','Cancelado','Arquivado')) then
   update public.tables set status='free',client_name='',opened_at=null,items='[]',sub_comandas='[]',
    bill_ticket=null,bill_requested=false,bill_requested_at=null,updated_at=now() where id=t.id;
 elsif t.bill_ticket=new.id then
   update public.tables set bill_ticket=null,bill_requested=false,bill_requested_at=null,updated_at=now() where id=t.id;
 end if;
 return new;
end $$;
revoke all on function megusta_private.table_cancelled() from public;
create trigger table_cancelled after update of status on public.orders
 for each row when (new.origin like 'Mesa %' and new.status='Cancelado' and old.status<>'Cancelado')
 execute function megusta_private.table_cancelled();

create or replace function public.cancel_pending(order_number bigint, device text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.orders set status='Cancelado',updated_at=now()
 where id=order_number and status in ('Novo','Em Preparação','Pronto')
 and (origin not like 'Mesa %' or (status<>'Pronto' and not paid))
 and length(device)=36 and client_device_token=device and not coalesce(is_refunded,false);
 return found;
end $$;
