import React, { useState } from 'react';
import { SystemUser } from '../../types';
import { Plus, Trash2, Edit, X, UserCheck, KeySquare, Shield, Phone, MessageSquare } from 'lucide-react';

interface UserManagementProps {
  users: SystemUser[];
  onSaveUser: (user: SystemUser) => void;
  onDeleteUser: (id: string) => void;
}

export const UserManagement: React.FC<UserManagementProps> = ({ users, onSaveUser, onDeleteUser }) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);

  const emptyUser: SystemUser = {
    id: '',
    name: '',
    username: '',
    password: '',
    phone: '',
    role: 'entregador',
  };

  const [formData, setFormData] = useState<SystemUser>(emptyUser);

  const openNew = () => {
    setEditingUser(null);
    setFormData({ ...emptyUser, id: Date.now().toString() });
    setModalOpen(true);
  };

  const openEdit = (user: SystemUser) => {
    setEditingUser(user);
    setFormData({
      ...user,
      phone: user.phone || '',
    });
    setModalOpen(true);
  };

  const [busy,setBusy] = useState(false);
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
    await onSaveUser({
      ...formData,
      name: formData.name.trim(),
      username: formData.username.trim(),
      phone: formData.phone?.trim() || '',
    });
    setFormData(emptyUser);
    setModalOpen(false);
    } catch (e) { alert(e.message); }
    finally { setBusy(false); }
  };

  const roleColors: Record<string, string> = {
    master: 'bg-red-900/40 text-red-400 border-red-800',
    cozinha: 'bg-amber-900/40 text-amber-300 border-amber-800',
    balcao: 'bg-blue-900/40 text-blue-400 border-blue-800',
    entregador: 'bg-green-900/40 text-green-400 border-green-800',
  };

  const roleNames: Record<string, string> = {
    master: 'Admin',
    cozinha: 'Cozinha',
    balcao: 'Balcão',
    entregador: 'Entregador',
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-black text-white uppercase flex items-center gap-2">
            <Shield className="w-6 h-6 text-red-500" /> Controle de Acessos & Usuários
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            Cadastre e edite logins, senhas e telefones de contato de toda a equipe.
          </p>
        </div>
        <button
          onClick={openNew}
          className="bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase transition shadow-lg flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Novo Usuário
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {users.map((user) => {
          const rawPhone = (user.phone || '').replace(/\D/g, '');
          return (
            <div key={user.id} className="bg-[#121212] border border-[#222] p-5 rounded-2xl shadow-xl flex flex-col justify-between hover:border-neutral-700 transition">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <span className={`px-2 py-1 rounded text-[10px] font-black uppercase border ${roleColors[user.role]}`}>
                    {roleNames[user.role] || user.role}
                  </span>
                  <h3 className="text-lg font-bold text-white mt-2 truncate">{user.name}</h3>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => openEdit(user)}
                    className="p-2 bg-neutral-900 text-neutral-400 hover:text-white rounded-lg transition cursor-pointer"
                    title="Editar Usuário"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={async () => {
                      if (confirm(`Tem certeza que deseja remover ${user.name}?`)) {
                        try { await onDeleteUser(user.id); } catch (e) { alert(e.message); }
                      }
                    }}
                    className="p-2 bg-neutral-900 text-red-400 hover:text-red-300 rounded-lg transition cursor-pointer"
                    title="Excluir Usuário"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2 bg-[#0a0a0a] border border-[#222] p-3 rounded-xl mt-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-neutral-500 font-bold uppercase">Login</span>
                  <span className="text-sm font-black text-neutral-300">{user.username}</span>
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-neutral-800/80">
                  <span className="text-[10px] text-neutral-500 font-bold uppercase flex items-center gap-1">
                    <Phone className="w-3 h-3 text-emerald-400" /> Contato
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-emerald-400">
                      {user.phone || 'Sem telefone'}
                    </span>
                    {rawPhone && (
                      <a
                        href={`https://wa.me/55${rawPhone}`}
                        target="_blank"
                        rel="noreferrer"
                        className="p-1 bg-emerald-950/80 text-emerald-400 hover:text-white rounded border border-emerald-800/80"
                        title="Conversar no WhatsApp"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-neutral-900 border border-neutral-800 w-full max-w-md rounded-3xl p-6 relative shadow-2xl">
            <button
              onClick={() => setModalOpen(false)}
              className="absolute top-4 right-4 text-neutral-500 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="mb-6 flex items-center gap-3">
              <div className="bg-red-600/20 p-3 rounded-2xl border border-red-500/30">
                <KeySquare className="w-6 h-6 text-red-500" />
              </div>
              <div>
                <h3 className="text-xl font-black text-white uppercase">
                  {editingUser ? 'Editar Usuário' : 'Novo Usuário'}
                </h3>
                <p className="text-xs text-neutral-400 font-medium mt-1">Gerencie credenciais e contato</p>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Nome Completo *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 transition-colors"
                  placeholder="Ex: João Silva"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Telefone / WhatsApp de Contato</label>
                <input
                  type="tel"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 transition-colors font-mono"
                  placeholder="Ex: (91) 98586-8931"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Nome de Usuário (Login) *</label>
                <input
                  type="text"
                  required
                  disabled={!!editingUser}
                  pattern="[a-zA-Z0-9][a-zA-Z0-9_\-]{2,31}"
                  title="3 a 32 caracteres, sem espaços ou acentos. Use letras, números, hífen ou sublinhado."
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 transition-colors"
                  placeholder="Ex: joao_silva"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Senha {editingUser ? '(opcional)' : '*'}</label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={10}
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 transition-colors"
                  placeholder={editingUser ? "Deixe em branco para manter" : "Mínimo de 10 caracteres"}
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-neutral-400 uppercase mb-1">Nível de Acesso *</label>
                <select
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
                  className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-red-500 transition-colors appearance-none"
                >
                  <option value="entregador">Entregador (App Entregas)</option>
                  <option value="cozinha">Cozinha (somente visualização)</option>
                  <option value="balcao">Balcão (Caixa / Pedidos)</option>

                </select>
              </div>

              <button
                type="submit" disabled={busy}
                className="w-full bg-red-600 hover:bg-red-500 text-white py-4 rounded-xl text-sm font-black uppercase tracking-wider transition-all shadow-lg flex justify-center items-center gap-2 mt-4 cursor-pointer active:scale-95"
              >
                <UserCheck className="w-5 h-5" />
                Salvar Usuário
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
