import type {Product, OrderItem} from '../types'

export function isComboProduct(p?: Partial<Product> | null) {
  return !!p && (p.isCombo === true || /combo/i.test(p.category || '') || /combo/i.test(p.name || ''))
}

export const drinkKey = (name:string) => name.trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')

export function uniqueDrinks(names:string[]) {
  const seen = new Set<string>()
  return names.map(n=>n.trim()).filter(n=>{
    const key=drinkKey(n)
    if(!key || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function isDrink(p:Product) {
  return !isComboProduct(p) && /bebida|suco|refrigerante|refri|água|agua|cerveja|milk.?shake|energético|limonada/i.test(
    [p.category,p.subcategory,p.name].join(' ')
  )
}

export function menuDrinks(products:Product[]) {
  return uniqueDrinks(products.filter(p=>p.status==='Disponível' && isDrink(p)).map(p=>p.name))
}

// Older products have an empty array. Preserve their previous menu until customized.
export function drinksFor(p:Partial<Product>|null, products:Product[]) {
  if(!isComboProduct(p)) return []
  if(p?.comboDrinkOptions?.length) return uniqueDrinks(p.comboDrinkOptions)
  const available=products.filter(x=>x.status==='Disponível' && !isComboProduct(x))
  const juices=available.filter(x=>/suco/i.test(x.name)).map(x=>x.name)
  const sodas=available.filter(x=>/bebida|refrigerante/i.test(x.category) && !/suco/i.test(x.name))
    .map(x=>/100ml/i.test(x.name)?x.name:x.name+' (100ml)')
  return uniqueDrinks([
    ...['Coca-Cola','Guaraná Antarctica','Fanta Laranja','Sprite','Kuat'].map(n=>'Refrigerante '+n+' 100ml'),
    ...sodas, ...(juices.length?juices:['Laranja','Acerola','Maracujá','Cupuaçu','Goiaba'].map(n=>'Suco Natural de '+n+' 500ml'))
  ])
}

export function outdatedCombo(items:OrderItem[],products:Product[]) {
  return items.find(item=>{
    const p=products.find(x=>x.id===item.id)
    if(!item.comboDetails && !isComboProduct(p)) return false
    return !p || p.status!=='Disponível' || !drinksFor(p,products).includes(item.comboDetails?.drinkName || '')
  })
}

export function changeLine(items:OrderItem[],index:number,delta:number) {
  return items.flatMap((item,i)=>{
    if(i!==index) return [item]
    const quantity=item.quantity+delta
    return quantity>0 ? [{...item,quantity}] : []
  })
}
