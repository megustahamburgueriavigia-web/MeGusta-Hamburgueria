import React, { useState } from 'react';
import { User } from '../types';
import {
  LayoutDashboard,
  ShieldAlert,
  LogOut,
  Bell,
  Armchair,
  Send,
  Bike,
  Printer,
} from 'lucide-react';

interface HeaderProps {
  online:boolean; live:boolean; lastSync:number;
  currentView: string;
  setCurrentView: (view: string) => void;
  currentUser: User | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  hasPendingAlert: boolean;
  onAcknowledgeAlert: () => void;
  isStoreOpen?: boolean;
  onToggleStoreOpen?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  online,live,lastSync,
  currentView,
  setCurrentView,
  currentUser,
  onOpenLogin,
  onLogout,
  hasPendingAlert,
  onAcknowledgeAlert,
  isStoreOpen = true,
  onToggleStoreOpen,
}) => {
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  return (
    <header className="bg-[#121212] border-b border-[#222] sticky top-0 z-30 no-print shadow-2xl w-full max-w-full overflow-hidden">
      {/* Top Banner for Logged-In User & Security Status */}
      {currentUser && (
        <div className="bg-red-950/90 border-b border-red-900/50 text-red-200 px-3 sm:px-4 py-1.5 text-xs flex justify-between items-center gap-2 flex-wrap w-full max-w-full overflow-hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="font-semibold truncate text-[11px] sm:text-xs">
              Sessão: <strong className="font-black text-white">{currentUser.name}</strong> (
              {currentUser.role === 'master' ? '👑 Admin Master' : currentUser.role === 'entregador' ? '🛵 Entregador' : '🏪 Balcão'}
              )
            </span>
          </div>
          {['master','balcao'].includes(currentUser.role) && <button
            className="rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-black"
            onClick={()=>setCurrentView(currentView==='kitchen'?currentUser.role==='master'?'admin-dashboard':'balcao-dashboard':'kitchen')}>
            {currentView==='kitchen'?'Voltar':'Cozinha'}
          </button>}
          <Connection online={online} live={live} lastSync={lastSync}/>
          <button
            onClick={onLogout}
            className="bg-[#1a1a1a] hover:bg-neutral-800 text-neutral-300 px-2.5 py-1 rounded-lg transition text-[10px] sm:text-[11px] font-bold flex items-center gap-1 border border-[#333] shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-red-500" /> Sair
          </button>
        </div>
      )}

      {/* Main Header Row */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 py-2 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-4 w-full max-w-full">
        {/* Brand Logo & Store Status */}
        <div
          onClick={() => {
            if (currentUser?.role === 'master') {
              setCurrentView('admin-dashboard');
            } else if (currentUser?.role === 'balcao') {
              setCurrentView('balcao-dashboard');
            } else if (currentUser?.role === 'entregador') {
              setCurrentView('entregador-dashboard');
            } else {
              setCurrentView('client-menu');
            }
          }}
          className="flex items-center gap-2 sm:gap-3 cursor-pointer group min-w-0"
        >
          <img src="/icon-180.png" alt="" className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl shrink-0" />
          <div className="min-w-0 flex flex-col justify-center">
            <h1 className="text-base sm:text-xl lg:text-2xl font-black tracking-tight leading-none italic text-white flex items-center gap-1 whitespace-nowrap">
              ME GUSTA <span className="text-[#fbbf24]">HAMBÚRGUERIA</span>
            </h1>
            <div className="flex items-center gap-2 mt-0.5 sm:mt-1">
              <span className="text-[9px] sm:text-[10px] text-neutral-400 font-bold uppercase tracking-wider truncate">
                Vigia-PA • Sol Nascente
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (currentUser && onToggleStoreOpen) {
                    setShowConfirmModal(true);
                  }
                }}
                className={`text-[8px] sm:text-[9px] font-black uppercase px-2 py-0.5 rounded-full border flex items-center gap-1 transition shrink-0 ${
                  isStoreOpen
                    ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/60 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                    : 'bg-red-950/90 text-red-400 border-red-500/60 shadow-[0_0_8px_rgba(239,68,68,0.25)] animate-pulse'
                } ${onToggleStoreOpen ? 'hover:scale-105 cursor-pointer active:scale-95' : 'cursor-default'}`}
                title={onToggleStoreOpen ? 'Clique para alterar status do atendimento' : undefined}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isStoreOpen ? 'bg-emerald-400 animate-pulse' : 'bg-red-500'}`} />
                <span>{isStoreOpen ? 'LOJA ABERTA' : 'LOJA FECHADA'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Navigation Buttons */}
        <div className="flex items-center max-w-full overflow-x-auto gap-1.5 sm:gap-2.5 shrink-0">
          {hasPendingAlert && currentUser && (
            <button
              onClick={onAcknowledgeAlert}
              className="bg-[#fbbf24] hover:bg-amber-400 text-black px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-black uppercase tracking-wider transition flex items-center gap-1.5 animate-bounce shadow-lg shadow-amber-500/20 cursor-pointer"
              title="Novo pedido recebido!"
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin text-black" />
              <span className="hidden sm:inline">🔔 Novo Pedido!</span>
            </button>
          )}

          {currentUser && (
            <>
              {currentUser.role === 'balcao' && (
                <div className="flex items-center gap-1 sm:gap-2 flex-wrap sm:flex-nowrap overflow-x-auto no-scrollbar py-0.5 max-w-full">
                  <button
                    onClick={() => setCurrentView('balcao-dashboard')}
                    className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-md shrink-0 ${
                      currentView.startsWith('balcao')
                        ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-red-950/60 ring-2 ring-red-500/50 scale-[1.02]'
                        : 'bg-[#181818] text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-700'
                    }`}
                  >
                    <LayoutDashboard className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-red-400" />
                    <span>Balcão</span>
                  </button>

                  <button
                    onClick={() => setCurrentView('tables')}
                    className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-md shrink-0 ${
                      currentView === 'tables'
                        ? 'bg-gradient-to-r from-amber-600 to-amber-700 text-white shadow-amber-950/60 ring-2 ring-amber-500/50 scale-[1.02]'
                        : 'bg-[#181818] text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-700'
                    }`}
                  >
                    <Armchair className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
                    <span>Mesas</span>
                  </button>

                  <button
                    onClick={() => setCurrentView('entregas')}
                    className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-md shrink-0 ${
                      currentView === 'entregas'
                        ? 'bg-gradient-to-r from-purple-600 to-purple-700 text-white shadow-purple-950/60 ring-2 ring-purple-500/50 scale-[1.02]'
                        : 'bg-[#181818] text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-700'
                    }`}
                  >
                    <Bike className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-purple-400" />
                    <span>Entregas</span>
                  </button>

                  <button
                    onClick={() => setCurrentView('impressora')}
                    className={`px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer shadow-md shrink-0 ${
                      currentView === 'impressora'
                        ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-blue-950/60 ring-2 ring-blue-500/50 scale-[1.02]'
                        : 'bg-[#181818] text-neutral-300 hover:bg-neutral-800 hover:text-white border border-neutral-700'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400" />
                    <span>Impressora</span>
                  </button>
                </div>
              )}

              {currentUser.role === 'entregador' && (
                <button
                  onClick={() => setCurrentView('entregador-dashboard')}
                  className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
                    currentView === 'entregador-dashboard'
                      ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-900/30'
                      : 'bg-[#1a1a1a] text-neutral-400 hover:bg-neutral-800 hover:text-white border border-[#333]'
                  }`}
                >
                  <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> Minhas Entregas
                </button>
              )}

              {currentUser.role === 'master' && (
                <button type="button" className="rounded-xl px-3 py-2 bg-neutral-800 text-xs font-bold" onClick={() => setCurrentView('balcao-dashboard')}>Balcão</button>
              )}
              {currentUser.role === 'master' && (
                <button
                  onClick={() => setCurrentView('admin-dashboard')}
                  className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black uppercase tracking-wider transition-all flex items-center gap-2 ${
                    currentView.startsWith('admin')
                      ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-900/30'
                      : 'bg-[#1a1a1a] text-neutral-400 hover:bg-neutral-800 hover:text-white border border-[#333]'
                  }`}
                >
                  <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#fbbf24]" /> Admin
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-[9999] no-print">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl">
            <h3 className="text-white font-black text-lg mb-2">
              {isStoreOpen ? 'Fechar Loja?' : 'Abrir Loja?'}
            </h3>
            <p className="text-neutral-400 text-sm mb-6">
              {isStoreOpen 
                ? 'Deseja FECHAR a loja? Isso bloqueará imediatamente novos pedidos no cardápio online.'
                : 'Deseja ABRIR a loja para receber novos pedidos online?'}
            </p>
            <div className="flex gap-3">
              <button 
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-white py-2.5 rounded-xl text-xs font-bold transition"
              >
                Cancelar
              </button>
              <button 
                onClick={() => {
                  if (onToggleStoreOpen) onToggleStoreOpen();
                  setShowConfirmModal(false);
                }}
                className={`flex-1 text-white py-2.5 rounded-xl text-xs font-bold transition ${isStoreOpen ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

const logKey='mg:connection:v1'
const labels=['Sem internet','Reconectando','Conectado']
type Entry={time:number,state:number}
const clock=(time:number)=>new Date(time).toLocaleString('pt-BR')
function readLog():Entry[]{
  try{
    const rows=JSON.parse(localStorage.getItem(logKey)||'[]')
    if(Array.isArray(rows))return rows.filter(r=>Number.isFinite(r?.time)&&[0,1,2].includes(r.state)).slice(0,20)
  }catch{}
  return []
}

function Connection({online,live,lastSync}:Pick<HeaderProps,'online'|'live'|'lastSync'>){
  const state=!online?0:live?2:1
  const [log,setLog]=useState(readLog)
  const [open,toggle]=useState(false)
  const [retry,setRetry]=useState(false)
  React.useEffect(()=>{
    // Ignore the normal short subscription handshake on startup.
    const timer=setTimeout(()=>{
      const rows=readLog()
      if(rows[0]?.state===state)return
      const next=[{time:Date.now(),state},...rows].slice(0,20)
      setLog(next)
      try{localStorage.setItem(logKey,JSON.stringify(next))}catch{}
    },state===1?3000:0)
    return ()=>clearTimeout(timer)
  },[state])
  React.useEffect(()=>{
    if(!retry)return
    const timer=setTimeout(()=>setRetry(false),3000)
    return ()=>clearTimeout(timer)
  },[retry])
  return <>
    <button type="button" aria-expanded={open} aria-label="Estado da conexão dos pedidos"
      className={'rounded-full px-2 py-1 text-[11px] font-bold '+(state===2?'bg-emerald-950 text-emerald-300':'bg-amber-950 text-amber-200')}
      onClick={()=>toggle(!open)}>● {labels[state]}</button>
    {open && <section className="order-last w-full rounded-lg bg-zinc-950 p-3 text-zinc-100">
      <p role="status">{lastSync?'Última atualização dos pedidos em '+clock(lastSync):'Aguardando a primeira atualização dos pedidos.'}</p>
      <button type="button" disabled={!online||retry} className="my-2 rounded bg-amber-400 px-3 py-2 font-bold text-black disabled:opacity-60"
        onClick={()=>{setRetry(true);window.dispatchEvent(new Event('mg:retry-orders'))}}>
        {retry?'Atualização solicitada':'Sincronizar pedidos'}
      </button>
      <details>
        <summary className="cursor-pointer">Histórico de conexão neste dispositivo</summary>
        <ol className="max-h-32 overflow-auto mt-2">{log.map(r=><li key={r.time}>{clock(r.time)} · {labels[r.state]}</li>)}</ol>
      </details>
    </section>}
  </>
}
