import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { UserPlus, Trash2, UserRound, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const roleBadge = { admin: 'bg-red-50 text-red-700 border-red-200', user: 'bg-slate-100 text-slate-600 border-slate-200' };

export default function Usuarios() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isAgencyAdmin = currentUser?.role === 'admin' && (!currentUser.account_role || currentUser.account_role === 'agency_owner');
  const [users, setUsers] = useState([]);
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [accountRole, setAccountRole] = useState('operator');
  const [selectedClients, setSelectedClients] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [userResponse, c, invitations] = await Promise.all([
        base44.functions.invoke('listAppUsers'),
        base44.entities.Client.list('-created_date', 200),
        base44.entities.UserInvitation.filter({ status: 'pending' }, '-created_date', 200),
      ]);
      const u = userResponse.data?.users || [];
      setUsers(u);
      const registeredEmails = new Set(u.map(x => String(x.email || '').toLowerCase()));
      const pending = (invitations || []).filter(inv => !registeredEmails.has(String(inv.email || '').toLowerCase()));
      setPendingInvitations(pending);
      setClients(c);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { if (!isAgencyAdmin) navigate('/'); else load(); }, [isAgencyAdmin]);

  const toggleClient = (id, checked) => setSelectedClients(prev => checked ? [...new Set([...prev, id])] : prev.filter(x => x !== id));

  const handleInvite = async () => {
    if (!email.trim() || selectedClients.length === 0) {
      toast({ title: 'Selecione uma empresa', description: 'Todo usuário convidado precisa estar vinculado a pelo menos uma empresa.', variant: 'destructive' });
      return;
    }
    try {
      await base44.users.inviteUser(email.trim(), 'user');
      await base44.entities.UserInvitation.create({
        email: email.trim(),
        role: 'user',
        account_role: accountRole,
        client_ids: selectedClients,
        permissions: accountRole === 'company_admin' ? { view: true, edit: true, manage_channels: true, manage_automations: true } : { view: true },
        status: 'pending',
        invited_by_id: currentUser?.id || '',
      });
      toast({ title: 'Convite enviado', description: 'O acesso está vinculado à empresa selecionada.' });
      setEmail(''); setAccountRole('operator'); setSelectedClients([]); setInviteOpen(false); load();
    } catch (e) { toast({ title: 'Erro ao convidar', description: e.response?.data?.error || e.message, variant: 'destructive' }); }
  };

  const handleDelete = async (u) => {
    try {
      await base44.entities.User.update(u.id, { active: false });
      toast({ title: 'Usuário desativado', description: 'O acesso foi preservado para auditoria.' });
      load();
    } catch (e) { toast({ title: 'Erro', description: e.message, variant: 'destructive' }); }
  };

  if (!isAgencyAdmin) return null;
  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;

  const assignedFor = u => clients.filter(c => (u.company_ids || []).includes(c.id) || c.assigned_user_id === u.id);
  const displayRole = u => u.role === 'admin' && (!u.account_role || u.account_role === 'agency_owner') ? 'Superadministrador da agência' : u.account_role === 'company_admin' ? 'Administrador da empresa' : 'Operador';

  return (
    <div>
      <div className="flex items-center justify-between mb-6"><div><h1 className="text-2xl font-bold tracking-tight">Usuários</h1><p className="text-muted-foreground mt-1">Usuários da agência e responsáveis por cada empresa</p></div><Button onClick={() => setInviteOpen(true)}><UserPlus className="w-4 h-4 mr-2" /> Convidar Usuário</Button></div>
      {pendingInvitations.length > 0 && <Card className="p-6 mb-4"><h2 className="font-semibold mb-3">Convites pendentes</h2><div className="space-y-2">{pendingInvitations.map(inv => <div key={inv.id} className="flex items-center justify-between rounded-lg border px-3 py-2"><div><p className="text-sm font-medium">{inv.email}</p><p className="text-xs text-muted-foreground">{inv.account_role === 'company_admin' ? 'Administrador da empresa' : 'Operador'} · {clients.filter(c => (inv.client_ids || []).includes(c.id)).map(c => c.name).join(', ') || 'empresa não identificada'}</p></div><span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Pendente</span></div>)}</div></Card>}
      <Card className="p-6">
        {users.length === 0 ? <div className="py-12 text-center text-muted-foreground">Nenhum usuário cadastrado.</div> : <div className="overflow-x-auto"><table className="w-full"><thead><tr className="border-b text-left text-sm text-muted-foreground"><th className="pb-3 pr-4 font-medium">Nome</th><th className="pb-3 pr-4 font-medium">Email</th><th className="pb-3 pr-4 font-medium">Papel</th><th className="pb-3 pr-4 font-medium">Empresas</th><th className="pb-3 pr-4 font-medium">Status</th><th className="pb-3 font-medium text-right">Ações</th></tr></thead><tbody>{users.map(u => <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30 cursor-pointer" onClick={() => setSelectedUser(u)}><td className="py-3 pr-4 text-sm font-medium">{u.full_name || '—'}</td><td className="py-3 pr-4 text-sm text-muted-foreground">{u.email}</td><td className="py-3 pr-4"><span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${roleBadge[u.role] || roleBadge.user}`}>{displayRole(u)}</span></td><td className="py-3 pr-4 text-sm text-muted-foreground">{assignedFor(u).map(c => c.name).join(', ') || 'Todas (agência)'}</td><td className="py-3 pr-4 text-sm">{u.active === false ? <span className="text-red-600">Desativado</span> : <span className="text-emerald-600">Ativo</span>}</td><td className="py-3 text-right">{u.id !== currentUser?.id && <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={e => { e.stopPropagation(); handleDelete(u); }}><Trash2 className="w-3.5 h-3.5" /></Button>}</td></tr>)}</tbody></table></div>}
      </Card>

      <Dialog open={!!selectedUser} onOpenChange={open => !open && setSelectedUser(null)}><DialogContent><DialogHeader><DialogTitle>Perfil e acessos</DialogTitle></DialogHeader>{selectedUser && <div className="space-y-4 py-4"><div className="flex items-center gap-3"><div className="rounded-full bg-slate-100 p-3"><UserRound className="w-5 h-5" /></div><div><p className="font-semibold">{selectedUser.full_name || 'Usuário sem nome'}</p><p className="text-sm text-muted-foreground">{selectedUser.email}</p></div></div><div className="rounded-lg border p-3"><p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Papel</p><div className="flex items-center gap-2 text-sm"><ShieldCheck className="w-4 h-4" />{displayRole(selectedUser)}</div></div><div><p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Empresas atribuídas</p>{assignedFor(selectedUser).length ? <ul className="space-y-1 text-sm">{assignedFor(selectedUser).map(c => <li key={c.id} className="rounded border px-3 py-2">{c.name}</li>)}</ul> : <p className="text-sm text-muted-foreground">Acesso de agência.</p>}</div><div><p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Permissões</p><p className="text-sm text-muted-foreground">{Object.keys(selectedUser.permissions || {}).filter(k => selectedUser.permissions[k]).join(', ') || 'Definidas pelo papel'}</p></div></div>}<DialogFooter><Button onClick={() => setSelectedUser(null)}>Fechar</Button></DialogFooter></DialogContent></Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}><DialogContent><DialogHeader><DialogTitle>Convidar usuário para empresa</DialogTitle></DialogHeader><div className="space-y-4 py-4"><div><Label>Email</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="usuario@email.com" /></div><div><Label>Papel na empresa</Label><Select value={accountRole} onValueChange={setAccountRole}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="company_admin">Administrador da empresa</SelectItem><SelectItem value="operator">Operador</SelectItem></SelectContent></Select><p className="text-xs text-muted-foreground mt-1">Ambos ficam restritos às empresas selecionadas.</p></div><div><Label className="mb-2 block">Empresas atribuídas</Label><div className="space-y-2 max-h-40 overflow-y-auto border rounded-lg p-3">{clients.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma empresa cadastrada.</p> : clients.map(c => <label key={c.id} className="flex items-center gap-2 text-sm"><Checkbox checked={selectedClients.includes(c.id)} onCheckedChange={checked => toggleClient(c.id, checked)} />{c.name}</label>)}</div></div></div><DialogFooter><Button variant="outline" onClick={() => setInviteOpen(false)}>Cancelar</Button><Button onClick={handleInvite} disabled={!email.trim() || selectedClients.length === 0}>Convidar</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}