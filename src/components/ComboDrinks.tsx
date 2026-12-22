import React from 'react'
import type {Product} from '../types'
import {drinksFor,menuDrinks,drinkKey,uniqueDrinks} from '../lib/comboDrinks'

export function DrinkEditor({product,products,onChange}:{
  product:Partial<Product>, products:Product[], onChange:(names:string[])=>void
}) {
  const names=product.comboDrinkOptions ?? drinksFor(product,products)
  const [initial]=React.useState(()=>names)
  const options=uniqueDrinks([...menuDrinks(products),...initial])
  return <div className="space-y-3 pt-2 border-t border-amber-500/25">
    <h4 className="font-bold text-amber-400 text-sm">Bebidas do combo ({names.length})</h4>
    <fieldset className="space-y-2">
      <legend className="text-white text-sm font-semibold">Quais bebidas o cliente pode escolher?</legend>
      <p className="text-neutral-300">Marque as opções permitidas. O cliente escolhe uma por combo.</p>
      {options.map(option=>{
        const matches=(n:string)=>drinkKey(n)===drinkKey(option)
        const checked=names.some(matches)
        return <label key={option} className={'flex gap-3 items-center rounded-lg p-3 border cursor-pointer '+(checked?'border-amber-400 bg-amber-400/10 text-amber-200':'border-neutral-700 text-white')}>
          <input type="checkbox" className="accent-amber-400 w-5 h-5 shrink-0" checked={checked}
            onChange={()=>onChange(checked?names.filter(n=>!matches(n)):[...names,option])}/>
          <span className="break-words min-w-0">{option}</span>
        </label>
      })}
    </fieldset>
    <h5 className="font-bold text-white">Editar bebidas selecionadas</h5>
    <p className="text-neutral-300">Nomes e volumes valem só para este combo.</p>
    {names.map((name,i)=><div key={i} className="flex gap-2">
      <input aria-label={'Bebida '+(i+1)} required maxLength={90} placeholder="Ex. Guaraná 350 ml"
        className="min-w-0 flex-1 rounded-lg bg-neutral-950 p-3 text-white border border-neutral-700"
        value={name} onChange={e=>onChange(names.map((n,j)=>i===j?e.target.value:n))}/>
      <button type="button" className="text-red-300 px-2" aria-label={'Excluir '+name}
        onClick={()=>onChange(names.filter((_,j)=>i!==j))}>Excluir</button>
    </div>)}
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
