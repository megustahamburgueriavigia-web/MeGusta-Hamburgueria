import {deviceDeliveryToken} from './deliveryToken'
import { refreshVisible } from './refresh';
import { supabase } from './supabase';
import {
  CaixaRecord,
  Category,
  Entregador,
  Order,
  PixConfig,
  Product,
  SystemUser,
  Table,
} from '../types';
let channelSeq = 0;
function nextChannelName(prefix: string): string {
  channelSeq += 1;
  return `${prefix}_${Date.now()}_${channelSeq}`;
}

// --- MAPPERS ---

function toOrderRow(order: Order) {
  return {
    id: order.id,
    date_time: order.dateTime,
    origin: order.origin,
    client_name: order.clientName,
    items: order.items || [],
    total: Number(order.total || 0),
    status: order.status,
    payment_method: order.paymentMethod || 'PIX',
    delivery_details: order.deliveryDetails ?? null,
    operator: order.operator ?? null,
    amount_received: order.amountReceived ?? null,
    change_given: order.changeGiven ?? null,
    sub_comanda_code: order.subComandaCode ?? null,
    obs: order.obs ?? null,
    is_refunded: Boolean(order.isRefunded),
    entregador_id: order.entregadorId ?? null,
    delivery_token: order.deliveryToken ?? null,
    paid: Boolean(order.paid),
    protocol: order.protocol ?? null,
    delivered_at: order.deliveredAt ?? null,
    out_for_delivery_at: order.outForDeliveryAt ?? null,
    client_device_token: order.clientDeviceToken ?? null,
    client_phone: order.clientPhone ?? null,
  };
}

export function fromOrderRow(row: any): Order {
  return {
    id: Number(row.id),
    dateTime: row.date_time || '',
    origin: row.origin || '',
    clientName: row.client_name || '',
    items: Array.isArray(row.items) ? row.items : [],
    total: Number(row.total || 0),
    status: row.status,
    paymentMethod: row.payment_method || 'PIX',
    deliveryDetails: row.delivery_details ?? undefined,
    operator: row.operator ?? undefined,
    amountReceived: row.amount_received != null ? Number(row.amount_received) : undefined,
    changeGiven: row.change_given != null ? Number(row.change_given) : undefined,
    subComandaCode: row.sub_comanda_code ?? undefined,
    obs: row.obs ?? undefined,
    isRefunded: Boolean(row.is_refunded),
    entregadorId: row.entregador_id ?? undefined,
    deliveryToken: row.delivery_token ?? undefined,
    trackingKey: row.tracking_key,
    paid: Boolean(row.paid),
    pixPayload: row.pix_payload,
    protocol: row.protocol ?? undefined,
    acceptedAt: row.accepted_at ?? undefined,
    dispatchedAt: row.dispatched_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    finalizedAt: row.finalized_at,
    createdAt: row.created_at,
    paidAtDispatch: row.paid_at_dispatch,
    deliveredAt: row.delivered_at ?? undefined,
    outForDeliveryAt: row.out_for_delivery_at ?? undefined,
    clientDeviceToken: row.client_device_token ?? undefined,
    clientPhone: row.client_phone ?? undefined,
  };
}

function toTableRow(table: Table) {
  return {
    id: table.id,
    number: table.number,
    status: table.status,
    client_name: table.clientName || '',
    items: table.items || [],
    sub_comandas: table.subComandas || [],
    opened_at: table.openedAt ?? null,
    bill_requested: Boolean(table.billRequested),
    bill_requested_at: table.billRequestedAt ?? null,
  };
}

function fromTableRow(row: any): Table {
  return {
    id: Number(row.id),
    number: row.number,
    status: row.status,
    clientName: row.client_name || '',
    items: Array.isArray(row.items) ? row.items : [],
    subComandas: Array.isArray(row.sub_comandas) ? row.sub_comandas : [],
    openedAt: row.opened_at ?? undefined,
    billRequested: Boolean(row.bill_requested),
    billPayment: row.bill_payment ?? undefined,
    billRequestedAt: row.bill_requested_at ?? undefined,
  };
}

function toProductRow(product: Product) {
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    description: product.description || '',
    price: Number(product.price || 0),
    image: product.image || '',
    status: product.status || 'Disponível',
    highlight: product.highlight || 'Não',
    subcategory: product.subcategory ?? null,
    addons: product.addons || [],
    is_combo: Boolean(product.isCombo),
    combo_includes_fries: Boolean(product.comboIncludesFries),
    combo_drink_options: product.comboDrinkOptions || [],
  };
}

function fromProductRow(row: any): Product {
  return {
    id: Number(row.id),
    name: row.name,
    category: row.category,
    description: row.description || '',
    price: Number(row.price || 0),
    image: row.image || '',
    status: row.status,
    highlight: row.highlight,
    subcategory: row.subcategory ?? undefined,
    addons: Array.isArray(row.addons) ? row.addons : [],
    isCombo: Boolean(row.is_combo),
    comboIncludesFries: Boolean(row.combo_includes_fries),
    comboDrinkOptions: Array.isArray(row.combo_drink_options) ? row.combo_drink_options : [],
  };
}

function toCategoryRow(category: Category) {
  return {
    id: category.id,
    name: category.name,
    subcategories: category.subcategories || [],
    addons: category.addons || [],
  };
}

function fromCategoryRow(row: any): Category {
  return {
    id: Number(row.id),
    name: row.name,
    subcategories: Array.isArray(row.subcategories) ? row.subcategories : [],
    addons: Array.isArray(row.addons) ? row.addons : [],
  };
}

function fromUserRow(row: any): SystemUser {
  return {
    id: String(row.id),
    name: row.name,
    username: row.username,
    password: '',
    role: row.role,
    phone: row.phone || '',
  };
}

async function bounded<T>(read:(signal:AbortSignal)=>PromiseLike<T>) {
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  try { return await read(controller.signal) }
  finally { clearTimeout(timeout) }
}

export function subscribeOrdersSupabase(callback: (orders: Order[]) => void, live?: (ok:boolean)=>void) {
  const db = supabase
  if (!db) return () => {}
  const cache = new Map<number,Order>()
  const dirty = new Set<number>()
  const incoming = new Map<number, Order>()
  let active = true, busy = false, connected = false, full = true
  let timer: ReturnType<typeof setTimeout> | undefined
  let retries = 0
  const schedule = (delay = 0) => {
    if (!active || busy || timer !== undefined || navigator.onLine === false) return
    timer = setTimeout(flush, delay)
  }
  async function flush() {
    timer = undefined
    if (!active || busy) return
    busy = true
    const reload = full
    full = false
    const inserted = new Map(incoming)
    incoming.clear()
    const changed = Array.from(dirty)
    dirty.clear()
    try {
      if (reload) {
        // Keyset pagination avoids skipping rows when a new order arrives mid-read.
        const next = new Map<number,Order>()
        let cursor: number | undefined
        while (active) {
          let q = db!.from('orders').select('*').order('id',{ascending:false}).limit(500)
          if (cursor !== undefined) q = q.lt('id',cursor)
          const {data,error} = await bounded(signal=>q.abortSignal(signal))
          if (error || !data) throw error
          for (const row of data) next.set(Number(row.id),fromOrderRow(row))
          if (data.length < 500) break
          cursor = Number(data[data.length-1].id)
        }
        if (!active) return
        cache.clear()
        next.forEach((v,k)=>cache.set(k,v))
      } else {
        inserted.forEach((order,id)=>cache.set(id,order))
        // Re-read only affected IDs under the current user's RLS policies.
        for (let i=0; active && i<changed.length; i+=80) {
          const ids = changed.slice(i,i+80)
          const {data,error} = await bounded(signal=>db!.from('orders').select('*').in('id',ids).abortSignal(signal))
          if (error || !data) throw error
          ids.forEach(id=>cache.delete(id))
          for (const row of data) cache.set(Number(row.id),fromOrderRow(row))
        }
      }
      retries=0
      if (active) {
        callback(Array.from(cache.values()).sort((a,b)=>b.id-a.id))
        live?.(connected && !full && navigator.onLine !== false)
      }
    } catch {
      if (active) live?.(false)
      if (reload) full=true
      changed.forEach(id=>dirty.add(id))
      retries++
    } finally {
      busy=false
      if (full || dirty.size || incoming.size) schedule(retries ? Math.min(10000,1000*2**retries) : 0)
    }
  }
  const reconnect = () => { full=true; schedule() }
  const pause = () => {
    clearTimeout(timer)
    timer=undefined
    full=true
    live?.(false)
  }
  const resume = () => {
    if(!active || navigator.onLine===false)return
    // A missed update may leave an apparently open socket with stale orders.
    clearTimeout(timer)
    timer=undefined
    reconnect()
  }
  const visible = () => { if(!document.hidden) resume() }
  const channel = db.channel(nextChannelName('orders'))
    .on('postgres_changes',{event:'*',schema:'public',table:'orders'},event=>{
      const id = Number(event.eventType==='DELETE' ? event.old.id : event.new.id)
      // Supabase has already applied row permissions to the INSERT payload.
      if (event.eventType==='INSERT' && Number.isSafeInteger(id) && Array.isArray(event.new.items)) {
        incoming.set(id,fromOrderRow(event.new))
      } else if (Number.isSafeInteger(id)) dirty.add(id)
      else full=true
      schedule()
    }).subscribe(status=>{
      if (!active) return
      connected=status==='SUBSCRIBED'
      if (!connected) live?.(false)
      if (connected) reconnect()
    })
  schedule(0)
  const fallback = setInterval(()=>{
    if (!connected && navigator.onLine !== false) reconnect()
  },5000)
  window.addEventListener('mg:delivery-sync',reconnect)
  window.addEventListener('online',resume)
  window.addEventListener('offline',pause)
  window.addEventListener('mg:retry-orders',resume)
  window.addEventListener('mg:resume',resume)
  document.addEventListener('visibilitychange',visible)
  return () => {
    active=false
    clearTimeout(timer)
    clearInterval(fallback)
    window.removeEventListener('mg:delivery-sync',reconnect)
    window.removeEventListener('online',resume)
    window.removeEventListener('offline',pause)
    window.removeEventListener('mg:retry-orders',resume)
    window.removeEventListener('mg:resume',resume)
    document.removeEventListener('visibilitychange',visible)
    db.removeChannel(channel)
  }
}

export function watchMenu(health:(ok:boolean)=>void,update:(products:Product[],categories:Category[],open:boolean)=>void) {
  const db=supabase!
  let revision=0
  let previous=''
  let active=true
  const refresh=refreshVisible(async signal=>{
    const start=revision
    const {data:menu,error}=await db.rpc('menu_snapshot').abortSignal(signal)
    if(error || !menu) throw error || Error('Cardápio indisponível')
    const signature=JSON.stringify(menu)
    if(!signal.aborted && revision===start && signature!==previous) {
      update(menu.products.map(fromProductRow),menu.categories.map(fromCategoryRow),menu.open===true)
      previous=signature
    }
    return 30000
  },health)
  const invalidate=()=>{ if(active){ revision++; refresh.wake() } }
  let connected=false
  const channel=db.channel(nextChannelName('public_menu'))
    .on('postgres_changes',{event:'*',schema:'public',table:'products'},invalidate)
    .on('postgres_changes',{event:'*',schema:'public',table:'categories'},invalidate)
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'settings',filter:'key=eq.store_status'},invalidate)
    .subscribe(status=>{ if(active && status==="SUBSCRIBED"){ if(connected) refresh.wake(); connected=true } })
  return ()=>{ active=false; refresh(); db.removeChannel(channel) }
}

export function subscribeTablesSupabase(callback: (tables: Table[]) => void) {
  const db=supabase
  if(!db) return ()=>{}
  const refresh=refreshVisible(async signal=>{
    const {data,error}=await db.from('tables').select('*').order('id').abortSignal(signal)
    if(error) throw error
    if(!signal.aborted) callback(data.map(fromTableRow))
    return 15000
  },()=>{})
  const channel=db.channel(nextChannelName('tables'))
    .on('postgres_changes',{event:'*',schema:'public',table:'tables'},()=>refresh.wake())
    .subscribe(status=>{if(status==='SUBSCRIBED') refresh.wake()})
  return ()=>{refresh();db.removeChannel(channel)}
}

export function subscribeProductsSupabase(callback: (products: Product[]) => void) {
  if (!supabase) return () => {};
  let active = true;

  const fetchAll = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('id', { ascending: true });
    if (!error && data && active) {
      callback(data.map(fromProductRow));
    }
  };

  fetchAll();

  const channel = supabase
    .channel(nextChannelName('products'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, () => {
      fetchAll();
    })
    .subscribe();

  return () => {
    active = false;
    supabase?.removeChannel(channel);
  };
}

export function subscribeCategoriesSupabase(callback: (categories: Category[]) => void) {
  if (!supabase) return () => {};
  let active = true;

  const fetchAll = async () => {
    const { data, error } = await supabase
      .from('categories')
      .select('*')
      .order('id', { ascending: true });
    if (!error && data && active) {
      callback(data.map(fromCategoryRow));
    }
  };

  fetchAll();

  const channel = supabase
    .channel(nextChannelName('categories'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'categories' }, () => {
      fetchAll();
    })
    .subscribe();

  return () => {
    active = false;
    supabase?.removeChannel(channel);
  };
}

export function subscribeStoreOpenSupabase(callback: (isOpen: boolean) => void) {
  const db=supabase!
  let rev=0, active=true
  const refresh=refreshVisible(async signal=>{
    const start=rev
    const {data,error}=await db.from('settings').select('value').eq('key','store_status').abortSignal(signal).single()
    if(error || !data) throw error || Error('Loja indisponível')
    if (!signal.aborted && start===rev) callback(data.value?.isOpen===true)
    return 15000
  })
  const channel=db.channel(nextChannelName('store_status'))
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'settings',filter:'key=eq.store_status'},event=>{
      if (!active) return
      rev++
      callback(event.new.value?.isOpen===true)
    })
    .subscribe(status=>{ if (active && status==='SUBSCRIBED') refresh.wake() })
  return ()=>{ active=false; refresh(); db.removeChannel(channel) }
}

export function subscribePixConfigSupabase(callback: (pixConfig: PixConfig | null) => void) {
  if (!supabase) return () => {};
  let active = true;

  const fetchSetting = async () => {
    const { data, error } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'pix_config')
      .maybeSingle();
    if (!error && active) {
      callback(data ? (data.value as PixConfig) : null);
    }
  };

  fetchSetting();

  const channel = supabase
    .channel(nextChannelName('pix_config'))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'settings', filter: 'key=eq.pix_config' },
      () => {
        fetchSetting();
      }
    )
    .subscribe();

  return () => {
    active = false;
    supabase?.removeChannel(channel);
  };
}

export function subscribePrinterConfigSupabase(callback: (config: any) => void) {
  if (!supabase) return () => {};
  let active = true;

  const fetchSetting = async () => {
    const { data, error } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'printer_config')
      .maybeSingle();
    if (!error && data && active) {
      callback(data.value);
    }
  };

  fetchSetting();

  const channel = supabase
    .channel(nextChannelName('printer_config'))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'settings', filter: 'key=eq.printer_config' },
      () => {
        fetchSetting();
      }
    )
    .subscribe();

  return () => {
    active = false;
    supabase?.removeChannel(channel);
  };
}

export function subscribeCaixaSupabase(callback: (caixa: CaixaRecord | null) => void) {
  if (!supabase) return () => {};
  let active = true, revision=0;

  const fetchSetting = async () => {
    const request=++revision
    const { data, error } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'caixa_status')
      .maybeSingle();
    if (!error && active && request===revision) {
      callback(data ? (data.value as CaixaRecord) : null);
    }
  };

  fetchSetting();
  window.addEventListener('mg:cash-sync',fetchSetting)
  window.addEventListener('online',fetchSetting)

  const channel = supabase
    .channel(nextChannelName('caixa_status'))
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'settings', filter: 'key=eq.caixa_status' },
      () => { void fetchSetting() }
    )
    .subscribe(status=>{if(status==='SUBSCRIBED')void fetchSetting()});

  return () => {
    active = false;
    window.removeEventListener('mg:cash-sync',fetchSetting)
    window.removeEventListener('online',fetchSetting)
    supabase?.removeChannel(channel);
  };
}

export function subscribeSystemUsersSupabase(callback: (users: SystemUser[]) => void) {
  if (!supabase) return () => {};
  let active = true;

  const fetchAll = async () => {
    const { data, error } = await supabase.from('app_users').select('*');
    if (!error && data && active) {
      callback(data.map(fromUserRow));
    }
  };

  fetchAll();

  const channel = supabase
    .channel(nextChannelName('app_users'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'app_users' }, () => {
      fetchAll();
    })
    .subscribe();

  return () => {
    active = false;
    supabase?.removeChannel(channel);
  };
}

export function subscribeEntregadoresSupabase(callback: (entregadores: Entregador[]) => void) {
  return subscribeSystemUsersSupabase((users) => {
    const entregadores = users
      .filter((u) => u.role === 'entregador' || u.username === 'entregador')
      .map((u) => ({
        id: u.id,
        name: u.name,
        phone: u.phone || '',
        username: u.username,
        password: u.password,
      }));
    callback(entregadores);
  });
}

// --- WRITERS & MUTATIONS ---

export async function saveOrderToSupabase(order: Order) {
  if (!supabase) return;
  const {data:{session}} = await supabase.auth.getSession();
  const staff = session?.user.app_metadata.megusta_staff;
  const {error} = staff || order.origin.startsWith("Mesa ")
    ? await supabase.from('orders').update(toOrderRow(order)).eq('id',order.id)
    : await supabase.from('orders').upsert(toOrderRow(order));
  if (error) console.error('Failed to save order to Supabase:', error);
}

export async function saveAllOrdersToSupabase(orders: Order[]) {
  if (!supabase || orders.length === 0) return;
  const { error } = await supabase.from('orders').upsert(orders.map(toOrderRow));
  if (error) console.error('Failed to batch save orders to Supabase:', error);
}

export async function deleteOrderFromSupabase(orderId: number) {
  if (!supabase) return;
  const { error } = await supabase.from('orders').delete().eq('id', orderId);
  if (error) console.error('Failed to delete order from Supabase:', error);
}

export async function saveTableToSupabase(table: Table) {
  if (!supabase) return;
  const { error } = await supabase.from('tables').upsert(toTableRow(table));
  if (error) console.error('Failed to save table to Supabase:', error);
}

export async function requestTableBillInSupabase(origin: string, token: string) {
  const {data,error}=await bounded(signal=>supabase!.rpc('request_table_bill',{
    p_number:origin.replace(/^Mesa /,''),p_token:token
  }).abortSignal(signal))
  if(error || data!==true) throw Error('Conta não solicitada')
}

export async function clearTableBillRequestInSupabase(tableId: number) {
  if (!supabase) return;
  const { error } = await supabase
    .from('tables')
    .update({ bill_requested: false, bill_requested_at: null })
    .eq('id', tableId);
  if (error) console.error('Failed to clear table bill request in Supabase:', error);
}

export async function saveAllTablesToSupabase(tables: Table[]) {
  if (!supabase || tables.length === 0) return;
  const { error } = await supabase.from('tables').insert(tables.map(toTableRow));
  if (error) console.error('Failed to batch save tables to Supabase:', error);
}

export async function deleteTableFromSupabase(tableId: number) {
  if (!supabase) return;
  const { error } = await supabase.from('tables').delete().eq('id', tableId).eq('status','free');
  if (error) console.error('Failed to delete table from Supabase:', error);
}

export async function saveProductToSupabase(product: Product) {
  if (!supabase) return;
  const { error } = await supabase.from('products').upsert(toProductRow(product));
  if (error) throw error;
}

export async function saveProductsToSupabase(products: Product[]) {
  if (!supabase || products.length === 0) return;
  const { error } = await supabase.from('products').upsert(products.map(toProductRow));
  if (error) console.error('Failed to save products to Supabase:', error);
}

export async function deleteProductFromSupabase(productId: number) {
  if (!supabase) return;
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) console.error('Failed to delete product from Supabase:', error);
}

export async function saveCategoryToSupabase(category: Category) {
  if (!supabase) return;
  const { error } = await supabase.from('categories').upsert(toCategoryRow(category));
  if (error) console.error('Failed to save category to Supabase:', error);
}

export async function saveCategoriesToSupabase(categories: Category[]) {
  if (!supabase || categories.length === 0) return;
  const { error } = await supabase.from('categories').upsert(categories.map(toCategoryRow));
  if (error) console.error('Failed to save categories to Supabase:', error);
}

export async function deleteCategoryFromSupabase(categoryId: number) {
  if (!supabase) return;
  const { error } = await supabase.from('categories').delete().eq('id', categoryId);
  if (error) console.error('Failed to delete category from Supabase:', error);
}

export async function savePrinterConfigToSupabase(config: any) {
  if (!supabase) return;
  const { data: existing } = await supabase
    .from('settings')
    .select('value')
    .eq('key', 'printer_config')
    .maybeSingle();
  const merged = { ...(existing?.value || {}), ...(config || {}) };
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'printer_config', value: merged });
  if (error) console.error('Failed to save printer config to Supabase:', error);
}

export async function saveStoreOpenToSupabase(isOpen: boolean) {
  const {data,error}=await bounded(signal=>supabase!.from('settings')
    .update({value:{isOpen},updated_at:new Date().toISOString()})
    .eq('key','store_status').eq('value->>isOpen',String(!isOpen))
    .select('value').abortSignal(signal).maybeSingle())
  if(error) throw error
  if(data) return data.value.isOpen===true
  // Another counter may have already committed the same change.
  const current=await bounded(signal=>supabase!.from('settings').select('value')
    .eq('key','store_status').abortSignal(signal).single())
  if(current.error || !current.data) throw Error('Status não confirmado')
  return current.data.value.isOpen===true
}

export async function savePixConfigToSupabase(config: PixConfig) {
  if (!supabase) return;
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'pix_config', value: config });
  if (error) console.error('Failed to save pix config to Supabase:', error);
}

async function manageStaff(body: object) {
  if (!supabase) throw Error('Supabase indisponível.');
  const {error} = await supabase.functions.invoke('staff-access', {body});
  if (error) {
    const result = await error.context?.json?.().catch(() => null);
    throw Error(result?.message || 'Falha na conexão. Confira a lista antes de tentar novamente.');
  }
}

export function saveSystemUserToSupabase(user: SystemUser) {
  return manageStaff({...user, username:user.username.trim().toLowerCase(),
    action:user.id?.length === 36 ? 'edit' : 'create'});
}
export function saveEntregadorToSupabase(user: Entregador) {
  return saveSystemUserToSupabase({...user,role:'entregador'});
}
export function deleteSystemUserFromSupabase(id: string) {
  return manageStaff({action:'delete',id});
}
export const deleteEntregadorFromSupabase = deleteSystemUserFromSupabase;

export async function saveCaixaToSupabase(caixa:CaixaRecord,prior:CaixaRecord|null){
  const db=supabase!
  const value={...caixa,revision:crypto.randomUUID()}
  let query
  if(prior){
    const change=db.from('settings').update({value}).eq('key','caixa_status')
      .eq('value->>id',prior.id).eq('value->>isOpen',String(prior.isOpen))
    query=prior.revision?change.eq('value->>revision',prior.revision):change.is('value->>revision',null)
  }else query=db.from('settings').insert({key:'caixa_status',value})
  const {data,error}=await query.select('value').single()
  if(error||!data)throw Error('Caixa alterado ou indisponível')
  return data.value as CaixaRecord
}

export async function addOrderSecurelyToSupabase(
  orderWithoutId: Omit<Order, 'id'>,
  localMaxId: number
): Promise<Order | null> {
  if (!supabase) return null;
  try {
    const cleanPayload = JSON.parse(JSON.stringify(orderWithoutId));
    const method = orderWithoutId.clientDeviceToken ? 'submit_menu_order' : 'create_order_atomic';
    const {data,error} = await bounded(signal => supabase!.rpc(method, {
      p_order:cleanPayload
    }).abortSignal(signal));

    if (!error && data) {
      return data as Order;
    }

    return null;
  } catch (err) {
    console.error('Supabase add order failed:', err);
    return null;
  }
}

export function subscribeMyOrdersSupabase(
  orderIds: number[],
  clientDeviceToken?: string,
  callback?: (orders: Order[]) => void
) {
  const actualCallback = typeof clientDeviceToken === 'function' ? clientDeviceToken : callback;
  const actualToken = typeof clientDeviceToken === 'string' ? clientDeviceToken : undefined;

  const safeIds = (orderIds || []).filter((id) => typeof id === 'number' && id > 3);
  if (safeIds.length === 0 || !supabase) {
    if (actualCallback) actualCallback([]);
    return () => {};
  }

  let previous = '';
  return refreshVisible(async signal => {
    const {data,error}=await supabase!.rpc('customer_orders',{ids:safeIds.slice(0,30),device:actualToken}).abortSignal(signal);
    if (error || !data) throw error;
    const rows=[...data]
    const shared=await Promise.all(safeIds.slice(0,30).filter(id=>!rows.some(o=>o.id===id)).map(async id=>{
      const key=localStorage.getItem('mg:track:'+id)
      if(!key) return
      const result=await supabase!.rpc('linked_order_status',{p_id:id,p_key:key}).abortSignal(signal)
      if(result.error) throw result.error
      if(result.data?.id===id) return {...result.data,status_only:true}
    }))
    rows.push(...shared.filter(Boolean))
    rows.sort((a,b)=>safeIds.indexOf(a.id)-safeIds.indexOf(b.id))
    const next=JSON.stringify(rows);
    if (!signal.aborted && previous!==next) {
      const orders=await Promise.all(rows.map(async(row:any)=>{
        const o=fromOrderRow(row)
        if(row.status_only) o.statusOnly=true
        if(actualToken && !o.deliveryToken && o.origin==='Delivery' && row.delivery_details?.tokenVersion===1 &&
          ['Em Preparação','Pronto','Saiu para Entrega'].includes(o.status))
          o.deliveryToken=await deviceDeliveryToken(o.id,actualToken)
        return o
      }))
      if(!signal.aborted){previous=next;actualCallback?.(orders)}
    }
    return rows.some((row:Order)=>!['Finalizado','Cancelado','Arquivado'].includes(row.status)) ? 5000 : 60000;
  });
}

export async function findClientOrderByPhoneOrCodeInSupabase(
  identifier: string, device?: string
): Promise<Order | null> {
  if (!supabase) return null;
  try {
    const rawTerm = identifier.trim();
    if (!rawTerm) return null;

    const digitsOnly = rawTerm.replace(/\D/g, '');
    const cleanTermUpper = rawTerm.toUpperCase();

    const ids = JSON.parse(localStorage.getItem('myOrderIds') || '[]').slice(0,30);
    const { data, error } = await supabase.rpc('customer_orders',{ids,device});

    if (error || !data) return null;

    const validOrders = data.map(fromOrderRow);
    const match = validOrders.find((o) => {
      if (o.protocol && o.protocol.toUpperCase() === cleanTermUpper) return true;
      if (!isNaN(Number(rawTerm)) && o.id === Number(rawTerm)) return true;
      if (digitsOnly.length >= 8) {
        const phone = o.deliveryDetails?.phone || o.clientPhone || '';
        const orderPhone = phone.replace(/\D/g, '');
        if (orderPhone && (orderPhone.endsWith(digitsOnly) || digitsOnly.endsWith(orderPhone))) {
          return true;
        }
      }
      return false;
    });

    return match || null;
  } catch (err) {
    console.error('Error finding client order in Supabase:', err);
    return null;
  }
}
