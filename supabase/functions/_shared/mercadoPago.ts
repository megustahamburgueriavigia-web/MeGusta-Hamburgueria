// Called only by order-copy after the staff check and atomic receipt claim.
export async function createPix(token:string, id:number, total:number, email:string, request=fetch) {
  if(!token || !Number.isSafeInteger(id) || !Number.isFinite(total) || total<=0 ||
     Math.abs(Math.round(total*100)-total*100)>0.00001 ||
     typeof email!=='string' || email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw Error('Dados insuficientes para cobrança')
  const reference='megusta-'+id
  const response=await request('https://api.mercadopago.com/v1/payments',{
    method:'POST',signal:AbortSignal.timeout(12000),
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','X-Idempotency-Key':reference},
    body:JSON.stringify({transaction_amount:total,payment_method_id:'pix',
      description:'Me Gusta - Pedido '+id,external_reference:reference,payer:{email}})
  })
  if(!response.ok) throw Error('Cobrança não confirmada')
  const data=await response.json()
  const code=data.point_of_interaction?.transaction_data?.qr_code
  if(data.external_reference!==reference || data.currency_id!=='BRL' || data.payment_method_id!=='pix' ||
     data.status!=='pending' || Number(data.transaction_amount)!==total ||
     typeof code!=='string' || !code.startsWith('000201010212') || !/6304[0-9A-F]{4}$/i.test(code))
    throw Error('Confira a cobrança no Mercado Pago')
  return code
}
