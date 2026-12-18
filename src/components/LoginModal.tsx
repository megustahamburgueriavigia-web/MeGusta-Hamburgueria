import React, { useState, useEffect } from 'react';
import { User, SystemUser } from '../types';
import { Lock, UserCheck, X } from 'lucide-react';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: User) => void;
  systemUsers?: SystemUser[];
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
  systemUsers = [],
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // Clear inputs whenever modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setUsername('');
      setPassword('');
      setError('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    setUsername('');
    setPassword('');
    setError('');
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    window.location.assign("/painel/");
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 no-print">
      <div className="bg-neutral-900 border border-neutral-800 w-full max-w-sm rounded-2xl p-6 shadow-2xl relative space-y-4">
        <button
          onClick={handleCloseModal}
          className="absolute top-4 right-4 text-neutral-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-1">
          <div className="inline-flex p-3 bg-red-600/10 text-red-500 rounded-2xl border border-red-500/20 mb-2">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-black uppercase text-white">Acesso Restrito</h3>
          <p className="text-xs text-neutral-400">
            Entre com as credenciais do Balcão ou Administrador Master.
          </p>
        </div>

        {error && (
          <div className="bg-red-950/80 border border-red-800 text-red-300 text-xs p-2.5 rounded-lg text-center font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">
              Usuário
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Digite seu usuário"
              required
              autoComplete="off"
              className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">
              Senha
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha de acesso"
              required
              autoComplete="new-password"
              className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="pt-2 flex gap-2">
            <button
              type="button"
              onClick={handleCloseModal}
              className="w-1/2 bg-neutral-800 text-neutral-300 py-2.5 rounded-lg text-xs font-bold hover:bg-neutral-700 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="w-1/2 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5"
            >
              <UserCheck className="w-4 h-4" /> Entrar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
