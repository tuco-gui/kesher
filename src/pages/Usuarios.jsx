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
  const isAdmin = currentUser?.role === 'admin';
  const [users, setUsers] = useState([]);
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('user');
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
      const registeredEmails = new Set(u.map(user => String(user.email || '').toLowerCase()));
      const pending = (invitations || []).filter(inv => !registeredEmails.has(String(inv.email || '').toLowerCase()));
      const accepted = (invitations || []).filter(inv => registeredEmails.has(String(inv.email || '').toLowerCase()));
      for (const inv of accepted) await base44.entities.UserInvitation.update(inv.id, { status: 'accepted', accepted_user_id: u.find(user => String(user.email || '').toLowerCase() === String(inv.email || '').toLowerCase())?.id || '' });
      setPendingInvitations(pending);
      setClients(c);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    load();
  }, [isAdmin]);

  const handleInvite = async () => {
    if (!email.trim()) return;
    try {
      const result = await base44.users.inviteUser(email.trim(), role);
      const newId = result?.id || result?.user?.id || result?._id;
      if (role === 'user' && newId) {
        for (const cid of selectedClients) await base44.entities.Client.update(cid, { assigned_user_id: newId });
      }
      await base44.entities.UserInvitation.create({ email: email.trim(), role, client_ids: selectedClients, status: 'pending', invited_by_id: currentUser?.id || '' });
      toast({ title: 'Convite enviado', description: `Email enviado para ${email.trim()}. O convite ficará visível como pendente.` });
      setEmail(''); setRole('user'); setSelectedClients([]); setInviteOpen(false); load();
    } catch (e) {
      toast({ title: 'Erro ao convidar', description: e.message, variant: 'destructive' });
    }
  };

  const handleDelete = async (u) => {
    try {
      for (const c of clients.filter(c => c.assigned_user_id === u.id)) await base44.entities.Client.update(c.id, { assigned_user_id: '' });
      await base44.entities.User.delete(u.id);
      toast({ title: 'Usuário excluído' });
      load();
    } catch (e) { toast({ title: 'Erro', description: e.message, variant: 'destructive' }); }
  };

  if (!isAdmin) return null;
  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Usuários</h1>
          <p className="text-muted-foreground mt-1">Gerencie usuários e permissões</p>
        </div>
        <Button onClick={() => setInviteOpen(true)}><UserPlus className="w-4 h-4 mr-2" /> Convidar Usuário</Button>
      </div>

      {pendingInvitations.length > 0 && <Card className="p-6 mb-4"><h2 className="font-semibold mb-3">Convites pendentes</h2><div className="space-y-2">{pendingInvitations.map(inv => <div key={inv.id} className="flex items-center justify-between rounded-lg border px-3 py-2"><div><p className="text-sm font-medium">{inv.email}</p><p className="text-xs text-muted-foreground">{inv.role === 'admin' ? 'Administrador' : 'Operador'} · aguardando primeiro acesso</p></div><span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Pendente</span></div>)}</div></Card>}

      <Card className="p-6">
        {users.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">Nenhum usuário cadastrado.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-left text-sm text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Nome</th>
                  <th className="pb-3 pr-4 font-medium">Email</th>
                  <th className="pb-3 pr-4 font-medium">Role</th>
                  <th className="pb-3 pr-4 font-medium">Clientes</th>
                  <th className="pb-3 pr-4 font-medium">Data</th>
                  <th className="pb-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-3 pr-4 text-sm font-medium"><button className="text-left hover:underline" onClick={() => setSelectedUser(u)}>{u.full_name || '—'}</button></td>
                    <td className="py-3 pr-4 text-sm text-muted-foreground">{u.email}</td>
                    <td className="py-3 pr-4"><span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${roleBadge[u.role] || roleBadge.user}`}>{u.role || 'user'}</span></td>
                    <td className="py-3 pr-4 text-sm text-muted-foreground">{u.assigned_clients?.length ? u.assigned_clients.map(c => c.name).join(', ') : 'Nenhum'}</td>
                    <td className="py-3 pr-4 text-sm text-muted-foreground whitespace-nowrap">{u.created_date ? new Date(u.created_date).toLocaleDateString('pt-BR') : '—'}</td>
                    <td className="py-3 text-right">{u.id !== currentUser?.id && <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => handleDelete(u)}><Trash2 className="w-3.5 h-3.5" /></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog open={!!selectedUser} onOpenChange={(open) => !open && setSelectedUser(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Perfil e acessos</DialogTitle></DialogHeader>
          {selectedUser && <div className="space-y-4 py-4">
            <div className="flex items-center gap-3"><div className="rounded-full bg-slate-100 p-3"><UserRound className="w-5 h-5" /></div><div><p className="font-semibold">{selectedUser.full_name || 'Usuário sem nome'}</p><p className="text-sm text-muted-foreground">{selectedUser.email}</p></div></div>
            <div className="rounded-lg border p-3"><p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Permissão</p><div className="flex items-center gap-2 text-sm"><ShieldCheck className="w-4 h-4" />{selectedUser.role === 'admin' ? 'Administrador da agência' : 'Operador'}</div></div>
            <div><p className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Clientes atribuídos</p>{clients.filter(c => c.assigned_user_id === selectedUser.id).length ? <ul className="space-y-1 text-sm">{clients.filter(c => c.assigned_user_id === selectedUser.id).map(c => <li key={c.id} className="rounded border px-3 py-2">{c.name}</li>)}</ul> : <p className="text-sm text-muted-foreground">Nenhum cliente atribuído no modelo atual.</p>}</div>
          </div>}
          <DialogFooter><Button onClick={() => setSelectedUser(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Convidar Usuário</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>Email</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="usuario@email.com" /></div>
            <div>
              <Label>Role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="user">User</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
              </Select>
            </div>
            {role === 'user' && (
              <div>
                <Label className="mb-2 block">Clientes Atribuídos</Label>
                <div className="space-y-2 max-h-40 overflow-y-auto border rounded-lg p-3">
                  {clients.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum cliente.</p> : clients.map(c => (
                    <div key={c.id} className="flex items-center gap-2">
                      <Checkbox checked={selectedClients.includes(c.id)} onCheckedChange={checked => setSelectedClients(checked ? [...selectedClients, c.id] : selectedClients.filter(id => id !== c.id))} />
                      <span className="text-sm">{c.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>Cancelar</Button>
            <Button onClick={handleInvite} disabled={!email.trim()}>Convidar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}