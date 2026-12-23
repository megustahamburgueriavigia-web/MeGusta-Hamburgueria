import {publicOrigin} from '../lib/publicOrigin'
import { supabase } from '../lib/supabase';
import React, { useState } from 'react';
import { SystemUser, User } from '../types';
import {
  Lock,
  UserCheck,
  Utensils,
  Eye,
  EyeOff,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';

interface StaffLoginPageProps {
  onLoginSuccess: (user: User) => void;
  systemUsers?: SystemUser[];
  isStoreOpen?: boolean;
}

export const StaffLoginPage: React.FC<StaffLoginPageProps> = ({
  onLoginSuccess,
  systemUsers = [],
  isStoreOpen = true,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const [busy, setBusy] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !supabase) return;
    setBusy(true);
    setError('');
    const login = username.trim().toLowerCase();
    try {
      if (!/^[a-z0-9][a-z0-9_-]{2,31}$/.test(login)) throw Error();
      const email = login === 'megusta' ? 'megustahamburgueria@admin.com' : login + '@staff.megusta.invalid';
      const {data:{user},error} = await supabase.auth.signInWithPassword({email,password});
      if (error || !user) throw Error();
      if (login === 'megusta' && user.app_metadata.megusta_role === 'master') {
        onLoginSuccess({id:user.id,name:'Me Gusta',username:login,role:'master'});
        return;
      }
      if (!user.app_metadata.megusta_staff) throw Error();
      const {data} = await supabase.from('app_users').select('id,name,username,phone,role')
        .eq('id',user.id).eq('username',login).single();
      if (!data || !['balcao','entregador','cozinha'].includes(data.role)) throw Error();
      onLoginSuccess(data);
    } catch {
      await supabase.auth.signOut({scope:'local'}).catch(() => {});
      setError('Não foi possível entrar. Confira usuário, senha e conexão.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0c0c0c] text-neutral-100 flex flex-col items-center justify-center p-4 sm:p-6 selection:bg-red-600 selection:text-white">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="bg-gradient-to-br from-red-600 to-red-700 w-14 h-14 rounded-2xl flex items-center justify-center shadow-xl shadow-red-950/50 border border-red-500/30">
            <Utensils className="w-7 h-7 text-white" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight italic text-white">
              ME GUSTA <span className="text-[#fbbf24]">HAMBÚRGUERIA</span>
            </h1>
            <div className="flex items-center justify-center gap-2 mt-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                Painel de Gestão & Operação
              </span>
              <span
                className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                  isStoreOpen
                    ? 'bg-emerald-950/80 text-emerald-400 border-emerald-500/50'
                    : 'bg-red-950/80 text-red-400 border-red-500/50'
                }`}
              >
                {isStoreOpen ? 'Loja Aberta' : 'Loja Fechada'}
              </span>
            </div>
          </div>
        </div>

        {/* Login Card */}
        <div className="bg-[#121212] border border-[#242424] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-center gap-3 border-b border-[#222] pb-4">
            <div className="p-2.5 bg-red-600/10 text-red-500 rounded-xl border border-red-500/20 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black uppercase tracking-tight text-white">
                Acesso Exclusivo da Equipe
              </h2>
              <p className="text-xs text-neutral-400">
                Entre para gerenciar cardápio, pedidos, mesas e entregas.
              </p>
            </div>
          </div>

          {error && (
            <div className="bg-red-950/80 border border-red-800 text-red-300 text-xs p-3 rounded-xl text-center font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1.5">
                Usuário
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Digite seu usuário"
                required
                autoFocus
                autoComplete="username"
                className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-red-500 transition-colors"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1.5">
                Senha
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite sua senha"
                  required
                  autoComplete="current-password"
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl pl-4 pr-11 py-3 text-sm text-white placeholder-neutral-600 focus:outline-none focus:border-red-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-200 p-1 cursor-pointer"
                  tabIndex={-1}
                  aria-label="Mostrar ou ocultar senha"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit" disabled={busy}
              className="w-full bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white py-3.5 rounded-xl text-sm font-black uppercase tracking-wider transition-all shadow-lg shadow-red-950/50 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
            >
              <UserCheck className="w-4 h-4" /> Entrar no Painel
            </button>
          </form>

          <div className="pt-2 border-t border-[#222] flex items-center justify-between text-[11px] text-neutral-500">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              Admin • Balcão • Entregas
            </span>
            <a
              href={publicOrigin+'/cardapio/'}
              className="inline-flex items-center gap-1 font-bold text-neutral-400 hover:text-white transition"
            >
              Cardápio <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <a href="/privacidade.html" className="block text-center text-xs text-neutral-400 underline">Política de privacidade</a>
        <p className="text-center text-[10px] font-bold text-neutral-600 tracking-wider">
          Cardoso'sSystem® • Área Administrativa Separada
        </p>
      </div>
    </div>
  );
};
