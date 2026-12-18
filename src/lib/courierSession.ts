import type { User, Order } from '../types'

// Only the courier's tab may resume a route. Never restore admin or counter access.
const key = 'mg:courier:tab:1'
const panel = location.pathname === '/painel/'
type Route = {user:User, orders:Order[], until:number}
export function lastRoute():Route|null {
  if(!panel) return null
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
    if(saved?.user?.role==='entregador' && saved.until>Date.now()) return saved
    sessionStorage.removeItem(key)
  } catch { return null }
  return null
}

// Normalize the per-tab Supabase key for reloads without sharing sessions across tabs.
const slot=(name:string)=>key+':'+name.replace(/^mg-panel-[a-z0-9]+/,'session')
const memory = new Map<string,string>()
let courier = lastRoute()?.user.id
export const tabAuth = {
  getItem(name:string){
    if(courier) {
      try { return sessionStorage.getItem(slot(name)) ?? memory.get(name) ?? null } catch {}
    }
    return memory.get(name) ?? null
  },
  setItem(name:string,value:string){
    memory.set(name,value)
    if(courier) try { sessionStorage.setItem(slot(name),value) } catch {}
  },
  removeItem(name:string){
    memory.delete(name)
    if(panel) try { sessionStorage.removeItem(slot(name)) } catch {}
  }
}
export function clearRoute(){
  courier=undefined
  try {
    sessionStorage.removeItem(key)
    for(const name of Object.keys(sessionStorage)) if(name.startsWith(key+':')) sessionStorage.removeItem(name)
  } catch {}
}
export function startRoute(user:User){
  clearRoute()
  if(user.role!=='entregador') return
  courier=user.id
  try {
    for(const [name,value] of memory) sessionStorage.setItem(slot(name),value)
    sessionStorage.setItem(key,JSON.stringify({user,orders:[],until:Date.now()+12*3600000}))
  } catch {}
}
export function saveRoute(id:string,orders:Order[]){
  const route=lastRoute()
  if(route?.user.id!==id || id!==courier) return
  route.orders=orders.filter(o=>o.entregadorId===id && o.status==='Saiu para Entrega')
    .map(({clientDeviceToken,pixPayload,...order})=>order)
  try { sessionStorage.setItem(key,JSON.stringify(route)) } catch { clearRoute() }
}
