import React from 'react'
import type {Product} from '../types'
import {drinksFor,menuDrinks,drinkKey} from '../lib/comboDrinks'

export function DrinkEditor({product,products,onChange}:{
  product:Partial<Product>, products:Product[], onChange:(names:string[])=>void
}) {
  const names=product.comboDrinkOptions ?? drinksFor(product,products)
  const options=menuDrinks(products).filter(n=>!names.some(x=>drinkKey(x)===drinkKey(n)))
  return <div className="space-y-3 pt-2 border-t border-amber-500/25">
    <h4 className="font-bold text-amber-400 text-sm">Bebidas do combo ({names.length})</h4>
    <p className="text-neutral-300">Cada combo inclui uma bebida. Edite os nomes e volumes abaixo. As mudanças valem só para este combo.</p>
    {names.map((name,i)=><div key={i} className="flex gap-2">
      <input aria-label={'Bebida '+(i+1)} required maxLength={90} placeholder="Ex. Guaraná 350 ml"
        className="min-w-0 flex-1 rounded-lg bg-neutral-950 p-3 text-white border border-neutral-700"
        value={name} onChange={e=>onChange(names.map((n,j)=>i===j?e.target.value:n))}/>
      <button type="button" className="text-red-300 px-2" aria-label={'Excluir '+name}
        onClick={()=>onChange(names.filter((_,j)=>i!==j))}>Excluir</button>
    </div>)}
    {options.length>0 && <select aria-label="Adicionar bebida do cardápio" value=""
      className="w-full rounded-lg p-3 bg-neutral-900 text-white border border-neutral-700"
      onChange={e=>onChange([...names,e.target.value])}>
      <option disabled value="">Adicionar do cardápio…</option>
      {options.map(n=><option key={n}>{n}</option>)}
    </select>}
    <button type="button" className="w-full rounded-lg p-3 font-bold bg-amber-400 text-black"
      onClick={()=>onChange([...names,''])}>+ Adicionar bebida</button>
    {names.length>1 && <button type="button" className="w-full py-2 text-neutral-300"
      onClick={()=>{if(confirm('Limpar as opções deste combo para montar uma nova lista?')) onChange([])}}>Limpar lista</button>}
    {!names.length && <p role="alert">Adicione pelo menos uma bebida antes de salvar.</p>}
  </div>
}

export function DrinkPicker({options,value,select}:{
  options:string[], value:string, select:(name:string)=>void
}) {
  return <fieldset className="space-y-2 min-w-0">
    <legend className="text-sm font-bold text-amber-400">Escolha uma bebida inclusa</legend>
    {options.map(name=><label key={name} className={'flex gap-3 items-center text-sm p-3 rounded-xl border cursor-pointer break-words '+(value===name?'border-amber-400 bg-amber-400/10 text-amber-300':'border-neutral-700 bg-neutral-900 text-white')}>
      <input type="radio" name="combo-drink" className="accent-amber-400 shrink-0" checked={value===name} onChange={()=>select(name)}/>
      <span className="min-w-0">{name}</span>
    </label>)}
    {value && !options.includes(value) && <p role="alert">A bebida mudou. Escolha novamente.</p>}
  </fieldset>
}
