create table megusta_private.arrival_prints (
  order_id bigint primary key references public.orders(id) on delete cascade,
  claimed_at timestamptz not null default now()
);
revoke all on megusta_private.arrival_prints from public, anon, authenticated;
alter table megusta_private.arrival_prints enable row level security;

create function public.claim_arrival_print(p_id bigint) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if megusta_private.staff_role() is distinct from 'balcao' then
    raise exception 'Acesso restrito ao balcão' using errcode='42501';
  end if;
  insert into megusta_private.arrival_prints(order_id)
    select id from public.orders where id=p_id and status='Novo' and not coalesce(is_refunded,false)
    on conflict do nothing;
  return found;
end $$;
revoke all on function public.claim_arrival_print(bigint) from public,anon;
grant execute on function public.claim_arrival_print(bigint) to authenticated;
