import assert from 'node:assert/strict'
import {addCartItem,cleanNote,customerNote} from '../src/lib/itemNotes'
const burger={id:1,name:'Burger',price:32,quantity:1}
const one=addCartItem([],{...burger,notes:' Sem cebola '})
const two=addCartItem(one,{...burger,notes:'Sem queijo'})
const three=addCartItem(two,{...burger,notes:'Sem cebola'})
assert.deepEqual(three.map(i=>[i.quantity,i.notes]),[[2,'Sem cebola'],[1,'Sem queijo']])
assert.equal(one[0].quantity,1)
assert.equal(addCartItem(three,burger).length,3)
const comboDetails={fries:true,drinkType:'suco' as const,drinkName:'Suco'}
const combo={...burger,comboDetails}
assert.equal(customerNote({...combo,notes:'🍟 Batata Frita Inclusa • 🧃 Suco'}),'')
assert.equal(customerNote({...combo,notes:'Sem gelo'}),'Sem gelo')
assert.equal(addCartItem([combo],{...combo,notes:'Sem gelo'}).length,2)
assert.equal(cleanNote('  sem\ncebola  '),'sem cebola')
assert.equal(cleanNote('x'.repeat(200)).length,160)
console.log('OK observações por item e agrupamento')
