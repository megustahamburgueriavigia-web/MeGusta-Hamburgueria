import type {Order} from '../types'
import {supabase} from './supabase'
import {printIncomingOrder,flagPaperCheck} from './printer'

// Reserve only once across counters. A failed or ambiguous print needs a paper check.
const requests=new Map<number,Promise<void>>()
export function pendingReservation(id:number){return requests.get(id)}
export function printArrival(order:Order){
  if(order.status!=='Novo' || order.isRefunded || !supabase) return
  const existing=requests.get(order.id)
  if(existing) return existing
  const db=supabase
  const job=(async()=>{
    try{
      const request=new AbortController()
      const timer=setTimeout(()=>request.abort(),8000)
      try{
        const {data,error}=await db.rpc('claim_arrival_print',{p_id:order.id}).abortSignal(request.signal)
        if(error) throw error
        if(data===true) void printIncomingOrder(order)
      } finally {clearTimeout(timer)}
    } catch {flagPaperCheck(order.id)}
  })()
  requests.set(order.id,job)
  return job
}
