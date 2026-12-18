export function randomDeliveryToken(){
  return String(1000+crypto.getRandomValues(new Uint32Array(1))[0]%9000)
}

export async function deviceDeliveryToken(id:number,device:string){
  const input=new TextEncoder().encode('mg:delivery:v1:'+id+':'+device)
  const digest=await crypto.subtle.digest('SHA-256',input)
  return String(1000+new DataView(digest).getUint32(0)%9000)
}
