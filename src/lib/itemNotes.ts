import type {OrderItem} from '../types'

export const noteLimit = 160

export function cleanNote(value:string) {
  return value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,noteLimit)
}

// Older combos used notes for the automatic fries and drink description.
export function customerNote(item:OrderItem) {
  const combo=item.comboDetails
  if(combo && item.notes===`🍟 Batata Frita Inclusa • ${combo.drinkType==='suco'?'🧃':'🥤'} ${combo.drinkName}`) return ''
  return item.notes || ''
}

export function addCartItem(cart:OrderItem[],item:OrderItem) {
  const note=cleanNote(item.notes || '')
  const index=cart.findIndex(row=>row.id===item.id && row.price===item.price &&
    customerNote(row)===note && JSON.stringify(row.addons || [])===JSON.stringify(item.addons || []) &&
    JSON.stringify(row.comboDetails)===JSON.stringify(item.comboDetails))
  if(index<0) return [...cart,{...item,notes:note || undefined}]
  return cart.map((row,i)=>i===index?{...row,quantity:row.quantity+item.quantity}:row)
}
