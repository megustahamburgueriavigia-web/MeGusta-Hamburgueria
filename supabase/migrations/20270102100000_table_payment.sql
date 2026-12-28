alter table public.tables add column bill_payment jsonb;
create function megusta_private.clear_payment() returns trigger language plpgsql set search_path='' as $$
begin
 if not new.bill_requested or new.status='free' then new.bill_payment:=null; end if;
 return new;
end $$;
create trigger clear_payment before update on public.tables for each row execute function megusta_private.clear_payment();
CREATE OR REPLACE FUNCTION megusta_private.table_arrival()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 if new.client_device_token is not null and exists(select from public.orders
 where origin=new.origin and client_device_token<>new.client_device_token
 and status not in ('Finalizado','Cancelado','Arquivado')) then raise exception 'Mesa ocupada por outro dispositivo'; end if;
 new.sub_comanda_code:='#'||t.number||'-'||new.id;
 update public.tables set status='occupied',
 client_name=case when t.status='free' or t.client_name='' then new.client_name else t.client_name end,
 opened_at=case when t.status='free' then to_char(now() at time zone 'America/Belem','HH24:MI') else t.opened_at end,
 updated_at=now() where id=t.id;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION megusta_private.table_cancelled()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t public.tables%rowtype;
begin
 select * into t from public.tables where number=substr(new.origin,6) and status='occupied' for update;
 if not found then return new; end if;
 if not exists(select 1 from public.orders where origin=new.origin and status not in ('Finalizado','Cancelado','Arquivado')) then
   update public.tables set status='free',client_name='',opened_at=null,items='[]',sub_comandas='[]',
    bill_ticket=null,bill_requested=false,bill_requested_at=null,updated_at=now() where id=t.id;
 elsif t.bill_requested then
   update public.tables set bill_ticket=null,bill_requested=false,bill_requested_at=null,updated_at=now() where id=t.id;
 end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.submit_menu_order(p_order jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 item jsonb; extra jsonb; product public.products%rowtype; price_extra numeric; subtotal numeric:=0;
 fee numeric:=0; qty int; n int; details jsonb:=p_order->'deliveryDetails'; origin_name text:=p_order->>'origin';
 zones jsonb:='{"Sol Nascente": 2.0, "Novo Horizonte": 3.0, "Santa Rita": 3.0, "Betel": 3.0, "Centro": 3.0, "Bariri": 3.0, "Castanheira": 3.0, "Vila Nova": 3.0, "Pantanal": 3.0, "Arapiranga": 3.0, "Siqueira": 5.0, "Bela Vista I": 4.0, "Bela Vista II": 4.0, "Bela Vista III": 4.0, "Bela Vista IV": 4.0, "Bela Vista V": 4.0, "Tujal": 4.0, "Vale dos Girassóis": 7.0, "Vale": 7.0, "Vigilenga": 10.0, "São Cristóvão": 10.0}'; device text:=p_order->>'clientDeviceToken'; result jsonb;
begin
 perform 1 from public.settings where key='store_status' and value->'isOpen'='true'::jsonb for share;
 if not found
 then raise exception 'Loja fechada'; end if;
 if origin_name ~ '^Mesa [0-9]{1,4}$' then
   p_order:=p_order||jsonb_build_object('clientName',origin_name,'clientPhone',case when p_order->>'clientPhone' ~ '^[0-9]{10,13}$' then p_order->>'clientPhone' end);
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
end $function$
;
CREATE OR REPLACE FUNCTION public.table_service(p_number text, p_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select case when bool_or(o.client_device_token is not null and o.client_device_token is distinct from p_token)
 then jsonb_build_object('locked',true,'orders','[]'::jsonb,'bill',false)
 when bool_or(o.client_device_token=p_token) then jsonb_build_object('payment',t.bill_payment,
 'pix',case when t.bill_requested and t.bill_payment->>'method'='PIX' then
 (select jsonb_build_object('chave',value->>'chave','nome',value->>'nome') from public.settings where key='pix_config') end,
 'bill',t.bill_requested,'canUndo',coalesce(bool_or(o.id=t.bill_ticket),false),
  'orders',jsonb_agg(jsonb_build_object('id',o.id,'items',o.items,'total',o.total,'status',o.status) order by o.id)) end
 from public.tables t join public.orders o on o.origin='Mesa '||t.number
 where t.status='occupied' and ltrim(t.number,'0')=ltrim(p_number,'0')
 and length(p_token)=36
 and o.status not in ('Cancelado','Finalizado','Arquivado')
 group by t.id
$function$
;

create function public.request_table_payment(p_number text,p_token text,p_method text,p_cents bigint,p_total bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare t public.tables%rowtype; due bigint;
begin
 select * into t from public.tables where ltrim(number,'0')=ltrim(p_number,'0') and status='occupied' for update;
 if not found or t.bill_requested or coalesce(p_method,'') not in ('PIX','Dinheiro','Cartão de Crédito','Cartão de Débito','Balcão') then return false; end if;
 select sum(round(total*100)) into due from public.orders where origin='Mesa '||t.number and status not in ('Finalizado','Cancelado','Arquivado');
 if due is null or due<=0 or due is distinct from p_total or (p_method='Dinheiro' and (p_cents is null or p_cents not between due and 9999999999)) then return false; end if;
 if p_method='PIX' and not exists(select from public.settings where key='pix_config' and trim(value->>'chave')<>'' and trim(value->>'nome')<>'') then return false; end if;
 if not public.request_table_bill(p_number,p_token) then return false; end if;
 update public.tables set bill_payment=jsonb_build_object('method',p_method,'total',due,'received',case when p_method='Dinheiro' then p_cents end) where id=t.id;
 return true;
end $$;
revoke all on function public.request_table_payment(text,text,text,bigint,bigint) from public;
grant execute on function public.request_table_payment(text,text,text,bigint,bigint) to anon,authenticated;
