create or replace function public.confirm_delivery(p_id bigint,p_token text,p_time text) returns text
language plpgsql security definer set search_path='' as $$
declare courier text:=auth.uid()::text; ticket public.orders%rowtype;
 staff boolean:=coalesce(auth.jwt()->'app_metadata'->>'megusta_role'='master' or megusta_private.staff_role()='balcao',false);
begin
 if courier is null or (not staff and megusta_private.staff_role() is distinct from 'entregador')
 then raise exception 'Acesso negado' using errcode='42501'; end if;
 if coalesce(p_token,'') !~ '^[0-9]{4}$' or coalesce(p_time,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
 then return 'conflict'; end if;
 select * into ticket from public.orders where id=p_id and (staff or entregador_id=courier)
   and origin='Delivery' and delivery_token=p_token for update;
 if not found or ticket.is_refunded then return 'conflict'; end if;
 if ticket.status='Finalizado' then return 'confirmed'; end if;
 if ticket.status<>'Saiu para Entrega' then return 'conflict'; end if;
 update public.orders set status='Finalizado',paid=true,delivered_at=p_time,updated_at=now() where id=p_id;
 return 'confirmed';
end $$;

-- Apply after delivery_confirmation. Only the owning device, before dispatch.
create or replace function public.cancel_pending(order_number bigint, device text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.orders set status='Cancelado',updated_at=now()
 where id=order_number and status in ('Novo','Em Preparação','Pronto')
 and length(device)=36 and client_device_token=device and not coalesce(is_refunded,false);
 return found;
end $$;
revoke all on function public.cancel_pending(bigint,text) from public;
grant execute on function public.cancel_pending(bigint,text) to anon,authenticated;

create policy courier_pix on public.settings for select to authenticated
 using (key='pix_config' and (select megusta_private.staff_role())='entregador');
