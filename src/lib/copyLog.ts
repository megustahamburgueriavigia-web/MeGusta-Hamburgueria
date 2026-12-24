const key='mg:copies:v1'
export const copyStates={
  pending:'Aguardando resposta',
  accepted:'Aceita pela API do WhatsApp',
  manual:'Envio manual · confirme no WhatsApp',
  skipped:'Sem autorização ou telefone válido',
  uncertain:'Sem confirmação. Confira antes de reenviar'
}
type State=keyof typeof copyStates
interface Entry{id:number,time:number,state:State}
export function copyHistory():Entry[]{
  try{
    const entries=JSON.parse(localStorage.getItem(key)||'[]')
    return entries.filter((e:Entry)=>Number.isSafeInteger(e.id)&&Number.isFinite(e.time)&&
      Object.prototype.hasOwnProperty.call(copyStates,e.state)).slice(0,30)
  }catch{return []}
}
export function recordCopy(id:number,state:State){
  try{
    const log=[{id,time:Date.now(),state},...copyHistory().filter(e=>e.id!==id)].slice(0,30)
    localStorage.setItem(key,JSON.stringify(log))
    window.dispatchEvent(new Event('mg:copies'))
  }catch{ /* Receipt processing must continue if storage is unavailable. */ }
}
