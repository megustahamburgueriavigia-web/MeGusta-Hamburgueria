CREATE TABLE IF NOT EXISTS public.categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  subcategories JSONB NOT NULL DEFAULT '[]'::jsonb,
  addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Products
CREATE TABLE IF NOT EXISTS public.products (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  image TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Disponível',
  highlight TEXT NOT NULL DEFAULT 'Não',
  subcategory TEXT,
  addons JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_combo BOOLEAN NOT NULL DEFAULT FALSE,
  combo_includes_fries BOOLEAN NOT NULL DEFAULT FALSE,
  combo_drink_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tables (Mesas)
CREATE TABLE IF NOT EXISTS public.tables (
  id INTEGER PRIMARY KEY,
  number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'free',
  client_name TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  sub_comandas JSONB NOT NULL DEFAULT '[]'::jsonb,
  opened_at TEXT,
  bill_requested BOOLEAN NOT NULL DEFAULT FALSE,
  bill_requested_at TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Orders (Pedidos)
CREATE TABLE IF NOT EXISTS public.orders (
  id BIGINT PRIMARY KEY,
  date_time TEXT NOT NULL,
  origin TEXT NOT NULL,
  client_name TEXT NOT NULL,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Novo',
  payment_method TEXT NOT NULL DEFAULT 'PIX',
  delivery_details JSONB,
  operator TEXT,
  amount_received NUMERIC(10, 2),
  change_given NUMERIC(10, 2),
  sub_comanda_code TEXT,
  obs TEXT,
  is_refunded BOOLEAN NOT NULL DEFAULT FALSE,
  entregador_id TEXT,
  delivery_token TEXT,
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  protocol TEXT,
  delivered_at TEXT,
  out_for_delivery_at TEXT,
  client_device_token TEXT,
  client_phone TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders (status);
CREATE INDEX IF NOT EXISTS idx_orders_protocol ON public.orders (protocol);
CREATE INDEX IF NOT EXISTS idx_orders_client_device ON public.orders (client_device_token);

-- 5. System Users & Delivery Staff
CREATE TABLE IF NOT EXISTS public.app_users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  
  role TEXT NOT NULL,
  phone TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Settings (store_status, pix_config, printer_config, caixa_status)
CREATE TABLE IF NOT EXISTS public.settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Daily Order Counter
CREATE TABLE IF NOT EXISTS public.order_counters (
  id TEXT PRIMARY KEY,
  last_id INTEGER NOT NULL DEFAULT 0,
  counter_date TEXT NOT NULL
);

-- 8. Atomic Daily Order Creation Function (YYYYMMDDNNNN)
CREATE FUNCTION public.create_order_atomic(p_order JSONB)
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
BEGIN
  v_today := TO_CHAR(NOW() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD');

  INSERT INTO public.order_counters (id, last_id, counter_date)
  VALUES ('daily', 0, v_today)
  ON CONFLICT (id) DO NOTHING;

  SELECT last_id, counter_date
  INTO v_last_id, v_counter_date
  FROM public.order_counters
  WHERE id = 'daily'
  FOR UPDATE;

  IF v_counter_date = v_today THEN
    v_next_id := COALESCE(v_last_id, 0) + 1;
  ELSE
    v_next_id := 1;
  END IF;

  UPDATE public.order_counters
  SET last_id = v_next_id, counter_date = v_today
  WHERE id = 'daily';

  v_global_id := (REPLACE(v_today, '-', '')::BIGINT * 10000) + v_next_id;

  INSERT INTO public.orders (
    id, date_time, origin, client_name, items, total, status, payment_method,
    delivery_details, operator, amount_received, change_given, sub_comanda_code,
    obs, is_refunded, entregador_id, delivery_token, paid, protocol,
    delivered_at, out_for_delivery_at, client_device_token, client_phone
  )
  VALUES (
    v_global_id,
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

-- 9. Enable Row Level Security (RLS)
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_counters ENABLE ROW LEVEL SECURITY;
revoke all on public.products from public, anon, authenticated;
grant select, insert, update, delete on public.products to authenticated;
create policy master_access on public.products for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');
grant select on public.products to anon;
create policy menu_read on public.products for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.products;

revoke all on public.categories from public, anon, authenticated;
grant select, insert, update, delete on public.categories to authenticated;
create policy master_access on public.categories for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');
grant select on public.categories to anon;
create policy menu_read on public.categories for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.categories;

revoke all on public.settings from public, anon, authenticated;
grant select, insert, update, delete on public.settings to authenticated;
create policy master_access on public.settings for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');
grant select on public.settings to anon;
create policy menu_read on public.settings for select to anon, authenticated using (key = 'store_status');
alter publication supabase_realtime add table public.settings;

revoke all on public.app_users from public, anon, authenticated;
grant select, insert, update, delete on public.app_users to authenticated;
create policy master_access on public.app_users for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');
alter publication supabase_realtime add table public.app_users;

revoke all on public.tables from public, anon, authenticated;
grant select, insert, update, delete on public.tables to authenticated;
create policy master_access on public.tables for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');
alter publication supabase_realtime add table public.tables;

revoke all on public.orders from public, anon, authenticated;
grant select, insert, update, delete on public.orders to authenticated;
create policy master_access on public.orders for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');
alter publication supabase_realtime add table public.orders;

revoke all on public.order_counters from public, anon, authenticated;
grant select, insert, update, delete on public.order_counters to authenticated;
create policy master_access on public.order_counters for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master')
 with check ((select auth.jwt())->'app_metadata'->>'megusta_role' = 'master');

revoke execute on function public.create_order_atomic(jsonb) from public, anon;
grant execute on function public.create_order_atomic(jsonb) to authenticated;
insert into public.settings(key,value) values ('store_status','{"isOpen":false}');
