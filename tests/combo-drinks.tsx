import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {DrinkEditor,DrinkPicker} from '../src/components/ComboDrinks'
import {changeLine,drinksFor,menuDrinks,outdatedCombo,uniqueDrinks} from '../src/lib/comboDrinks'
import type {Product,OrderItem} from '../src/types'

const combo={id:1,name:'Duplo',category:'Combos',status:'Disponível',comboDrinkOptions:['Guaraná','Suco de Manga']} as Product
const options=combo.comboDrinkOptions!
const other={...combo,id:2,comboDrinkOptions:['Água']}
const products=[combo,other,...['Água','Cola'].map((name,i)=>({...combo,id:3+i,name,category:'Bebidas',status:i?'Indisponível':'Disponível'} as Product))]
assert.deepEqual(menuDrinks(products),['Água'])
assert.deepEqual(uniqueDrinks([' Água ','áGUA',' ','Guaraná']),['Água','Guaraná'])
assert.deepEqual(drinksFor(combo,products),options)
assert.deepEqual(drinksFor(other,products),['Água'])
assert.ok(drinksFor({...combo,comboDrinkOptions:[]},products).includes('Refrigerante Coca-Cola 100ml'))
const items:OrderItem[]=options.map(drinkName=>({id:1,name:'Duplo',quantity:1,price:30,comboDetails:{fries:true,drinkName,drinkType:'refrigerante'}}))
assert.equal(outdatedCombo(items,products),undefined)
assert.equal(outdatedCombo(items,[{...combo,comboDrinkOptions:['Guaraná']}]),items[1])
const more=changeLine(items,1,1)
assert.deepEqual(more.map(i=>i.quantity),[1,2])
assert.deepEqual(changeLine(more,0,-1),[more[1]])
assert.equal(items[1].quantity,1)
const editor=renderToStaticMarkup(<DrinkEditor product={combo} products={products} onChange={()=>{}}/>)
assert.match(editor,/Excluir Guaraná/)
assert.match(editor,/Água/)
assert.doesNotMatch(editor,/Cola/)
const picker=renderToStaticMarkup(<DrinkPicker options={options} value="Guaraná" select={()=>{}}/>)
assert.equal(picker.match(/type="radio"/g)?.length,2)
assert.equal(picker.match(/checked=/g)?.length,1)
assert.doesNotMatch(picker,/Água/)
console.log('OK combos, edição, opções por produto, carrinho e bebidas removidas')
