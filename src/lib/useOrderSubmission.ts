import {useRef,useState} from 'react'
import type {Order} from '../types'
import {newRequestId} from './storage'

// Only a digest and the retry ID survive a reload in this tab.
const slot='megusta:pending-checkout:v1'
const ttl=30*60*1000
async function retryId(key:string){
  if(!crypto.subtle)return newRequestId()
  try{
    const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key)))).join('-')
    const saved=JSON.parse(sessionStorage.getItem(slot)||'null')
    if(saved?.digest===digest && saved.until>Date.now() && typeof saved.id==='string')return saved.id
    const id=newRequestId()
    sessionStorage.setItem(slot,JSON.stringify({id,digest,until:Date.now()+ttl}))
    return id
  }catch{return newRequestId()}
}

// Keep the same key after a lost response, but never reuse it for an edited cart.
export function useOrderSubmission(submit:(order:Order)=>Promise<Order|void>) {
  const previous=useRef<{key:string;id:string}|null>(null)
  const busy=useRef(false)
  const [sending,setSending]=useState(false)
  async function send(order:Order) {
    if (busy.current) return
    busy.current=true
    setSending(true)
    try {
      const key=JSON.stringify({...order,dateTime:undefined,protocol:undefined})
      if (previous.current?.key!==key) previous.current={key,id:order.clientDeviceToken?await retryId(key):newRequestId()}
      const result=await submit({...order,requestId:previous.current.id})
      if (result) {
        previous.current=null
        if(order.clientDeviceToken){
          try{sessionStorage.removeItem(slot)}catch{/* restricted storage */}
        }
      }
      return result
    } finally {
      busy.current=false
      setSending(false)
    }
  }
  return {sending,send}
}
