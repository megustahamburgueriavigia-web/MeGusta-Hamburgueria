import {useRef,useState} from 'react'
import type {Order} from '../types'
import {newRequestId} from './storage'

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
      if (previous.current?.key!==key) previous.current={key,id:newRequestId()}
      const result=await submit({...order,requestId:previous.current.id})
      if (result) previous.current=null
      return result
    } finally {
      busy.current=false
      setSending(false)
    }
  }
  return {sending,send}
}
