import type { User, Order } from '../types'
import { packaged } from './publicOrigin'

const key = 'mg:courier:tab:1'
const panel = location.pathname === '/painel/'
const deviceKey = 'mg:courier:android:1'
const sessionKey = key+':session'
type Route = {user:User, orders:Order[], until:number}
const slot=(name:string)=>key+':'+name.replace(/^mg-panel-[a-z0-9]+/,'session')
const memory = new Map<string,string>()
let courier:string|undefined

// The Android WebView can lose its entire tab while another app is in front.
// Never share a device session between web tabs or persist other staff roles.
function sessionOwner(raw:string|null){
  if(!raw)return
  try {
    const session=JSON.parse(raw)
    if(session.access_token && session.refresh_token && session.user?.app_metadata?.megusta_staff)
      return session.user.id
  } catch {}
}
if(panel && packaged) try {
  const current=sessionStorage.getItem(sessionKey)
  const stored=JSON.parse(localStorage.getItem(deviceKey)||'null')
  if(!current && stored?.id && stored.id===sessionOwner(stored.session)){
    sessionStorage.setItem(sessionKey,stored.session)
    if(stored.route) sessionStorage.setItem(key,stored.route)
  }
} catch {}

function persist(){
  if(!packaged || !panel || !courier)return
  try {
    const session=sessionStorage.getItem(sessionKey)
    if(sessionOwner(session)!==courier){
      localStorage.removeItem(deviceKey)
      return
    }
    localStorage.setItem(deviceKey,JSON.stringify({id:courier,session,route:sessionStorage.getItem(key)}))
  } catch {}
}

export function lastRoute():Route|null {
  if(!panel) return null
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
    if(saved?.user?.role==='entregador' && saved.until>Date.now() && Array.isArray(saved.orders)
      && saved.user.id && saved.user.id===sessionOwner(sessionStorage.getItem(sessionKey))) return saved
    sessionStorage.removeItem(key)
  } catch { return null }
  return null
}
courier=lastRoute()?.user.id
persist()

export const tabAuth = {
  getItem(name:string){
    if(panel) {
      try {
        const value=sessionStorage.getItem(slot(name))
        if(value)memory.set(name,value)
        return value ?? memory.get(name) ?? null
      } catch {}
    }
    return memory.get(name) ?? null
  },
  setItem(name:string,value:string){
    memory.set(name,value)
    if(panel) try {
      sessionStorage.setItem(slot(name),value)
      if(slot(name)===sessionKey)persist()
    } catch {}
  },
  removeItem(name:string){
    memory.delete(name)
    if(panel) try {
      sessionStorage.removeItem(slot(name))
      if(slot(name)===sessionKey && packaged)localStorage.removeItem(deviceKey)
    } catch {}
  }
}
export function clearRoute(revoking=false){
  courier=undefined
  // Leave the token in memory only while Supabase revokes it on explicit exit.
  if(!revoking) memory.clear()
  if(panel && packaged)try {localStorage.removeItem(deviceKey)} catch {}
  try {
    sessionStorage.removeItem(key)
    for(const name of Object.keys(sessionStorage)) if(name.startsWith(key+':')) sessionStorage.removeItem(name)
  } catch {}
}
export function startRoute(user:User){
  const prior=lastRoute()
  courier=user.role==='entregador' ? user.id : undefined
  if(panel && packaged && !courier)try {localStorage.removeItem(deviceKey)} catch {}
  try {
    sessionStorage.removeItem(key)
    if(courier) sessionStorage.setItem(key,JSON.stringify({user,
      orders:prior?.user.id===courier?prior.orders:[],until:Date.now()+12*3600000}))
    persist()
  } catch {}
}
export function saveRoute(id:string,orders:Order[]){
  const route=lastRoute()
  if(route?.user.id!==id || id!==courier) return
  route.orders=orders.filter(o=>o.entregadorId===id && o.status==='Saiu para Entrega')
    .map(({clientDeviceToken,...order})=>order)
  try { sessionStorage.setItem(key,JSON.stringify(route));persist() } catch { sessionStorage.removeItem(key) }
}
