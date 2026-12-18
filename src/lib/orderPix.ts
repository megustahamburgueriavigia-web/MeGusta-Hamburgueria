import type {Order, PixConfig} from '../types'
import {generatePixPayload} from './pix'

export function orderPix(order:Order, config?:PixConfig|null) {
  if (order.paid || order.paymentMethod!=='PIX' || order.status!=='Saiu para Entrega' || order.isRefunded) return ''
  if (order.pixPayload) return order.pixPayload
  if (!config?.chave?.trim() || !config.nome?.trim()) return ''
  try {
    return generatePixPayload(config.chave,config.nome.trim(),'VIGIA',Number(order.total),String(order.id))
  } catch { return '' }
}
