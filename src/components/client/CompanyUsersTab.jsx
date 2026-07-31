import { useEffect, useState } from 'react';
import { base44, sendBase44Invite } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { UserPlus, UserRound, RefreshCw, XCircle, Pencil } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const permissionLabels = [
  ['view', 'Visualizar dados'],
  ['edit', 'Editar configurações'],
  ['delete_response', 'Excluir respostas'],
  ['manage_channels', 'Gerenciar canais'],
  ['manage_automations', 'Gerenciar automações'],
];

const initialPermissions = { view: true };

export default function CompanyUsersTab({ clientId }) {
  const { toast } = useToast();
  const [data, setData] = useState({ users: [], invitations: [] });
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editMember, setEditMember] = useState(null);
  const [email, setEmail] = useState('');
  const [accountRole, setAccountRole] = useState('operator');
  const [permissions, setPermissions] = useState(initialPermissions);
  const [profile, setProfile] = useState({ phone: '', job_title: '', avatar_url: '', active: true });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const response = await base44.functions.invoke('listCompanyUsers', { client_id: clientId });
      setData(response.data || { users: [], invitations: [] });
    } catch (e) {
      toast({ title: 'Acesso não autorizado', description: e.response?.data?.error || e.message, variant: 'destructive' });
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const manage = async (payload) => base44.functions.invoke('manageCompanyMember', { client_id: clientId, ...payload });

  const resend = async (inv) => {
    try {
      await sendBase44Invite(String(inv.email).trim(), 'user');
      await manage({ action: 'resend_invitation', invitation_id: inv.id });
      toast({ title: 'Convite reenviado', description: 'O convite foi enviado pelo Base44.' });
    } catch (e) {
      toast({ title: 'Falha ao reenviar', description: e.response?.data?.error || e.message, variant: 'destructive' });
    }
  };

  const cancelInvite = async (inv) => {
    try { await manage({ action: 'cancel_invitation', invitation_id: inv.id }); toast({ title: 'Convite cancelado' }); load(); }
    catch (e) { toast({ title: 'Falha ao cancelar', description: e.message, variant: 'destructive' }); }
  };

  const openEdit = (member) => {
    setEditMember(member);
    setAccountRole(member.account_role || 'operator');
    setPermissions(member.permissions || {});
    setProfile({ phone: member.phone || '', job_title: member.job_title || '', avatar_url: member.avatar_url || '', active: member.active !== false });
  };

  const saveEdit = async () => {
    setSaving(true);
    try {
      await manage({ action: 'update_member', user_id: editMember.id, profile: { ...profile, account_role: accountRole, permissions } });
      toast({ title: 'Perfil atualizado' });
      setEditMember(null);
      load();
    } catch (e) { toast({ title: 'Falha ao atualizar', description: e.response?.data?.error || e.message, variant: 'destructive' }); }
    setSaving(false);
  };

  const toggleActive = async (member, active) => {
    try {
      await manage({ action: 'update_member', user_id: member.id, profile: { active, account_role: member.account_role, permissions: member.permissions || {} } });
      setData(d => ({ ...d, users: d.users.map(u => u.id === member.id ? { ...u, active } : u) }));
    } catch (e) { toast({ title: 'Falha ao atualizar acesso', description: e.response?.data?.error || e.message, variant: 'destructive' }); }
  };

  const invite = async () => {
    if (!email.trim()) return;
    setSaving(true);
    try {
      await sendBase44Invite(email.trim(), 'user');
      await base44.functions.invoke('createCompanyInvitation', { email: email.trim(), client_id: clientId, account_role: accountRole, permissions });
      toast({ title: 'Convite enviado', description: 'O usuário terá acesso somente a esta empresa.' });
      setEmail(''); setAccountRole('operator'); setPermissions(initialPermissions); setInviteOpen(false); load();
    } catch (e) {
      toast({ title: 'Não foi possível convidar', description: e.response?.data?.error || e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  if (loading) return <div className="py-8 text-center text-muted-foreground">Carregando usuários da empresa...</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div><h2 className="text-lg font-semibold">Usuários da empresa</h2><p className="text-sm text-muted-foreground">Administre acessos e permissões desta empresa.</p></div>
        <Button onClick={() => setInviteOpen(true)}><UserPlus className="w-4 h-4 mr-2" /> Convidar usuário</Button>
      </div>
      <Card className="p-5">
        {data.users.length === 0 && data.invitations.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum usuário vinculado ainda.</p> : (
          <div className="divide-y">
            {data.users.map(member => (
              <div key={member.id} className="flex items-center justify-between py-3">
                <button type="button" className="flex items-center gap-3 text-left hover:opacity-80" onClick={() => openEdit(member)}>
                  <div className="rounded-full bg-muted p-2"><UserRound className="w-4 h-4" /></div>
                  <div><p className="font-medium">{member.full_name || member.email || 'Usuário'}</p><p className="text-xs text-muted-foreground">{member.email}</p></div>
                </button>
                <div className="flex items-center gap-3"><div className="text-right"><p className="text-sm">{member.account_role === 'company_admin' ? 'Administrador da empresa' : 'Operador'}</p><p className={`text-xs ${member.active === false ? 'text-red-600' : 'text-emerald-600'}`}>{member.active === false ? 'Desativado' : 'Ativo'}</p></div><Switch checked={member.active !== false} onCheckedChange={v => toggleActive(member, v)} /><Button variant="ghost" size="sm" onClick={() => openEdit(member)} aria-label="Editar usuário"><Pencil className="w-4 h-4" /></Button></div>
              </div>
            ))}
            {data.invitations.map(inv => <div key={inv.id} className="flex items-center justify-between py-3"><div><p className="font-medium">{inv.email}</p><p className="text-xs text-muted-foreground">Convite pendente · {inv.account_role === 'company_admin' ? 'Administrador da empresa' : 'Operador'}</p></div><div className="flex items-center gap-1"><Button variant="ghost" size="sm" onClick={() => resend(inv)}><RefreshCw className="w-4 h-4 mr-1" />Reenviar</Button><Button variant="ghost" size="sm" onClick={() => cancelInvite(inv)}><XCircle className="w-4 h-4 mr-1" />Cancelar</Button></div></div>)}
          </div>
        )}
      </Card>

      {inviteOpen && <Card className="p-5 border-primary/30">
        <h3 className="font-semibold mb-4">Convidar usuário para esta empresa</h3>
        <div className="space-y-4">
          <div><Label>Email</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="usuario@empresa.com" /></div>
          <div><Label>Papel</Label><select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={accountRole} onChange={e => setAccountRole(e.target.value)}><option value="operator">Operador</option><option value="company_admin">Administrador da empresa</option></select></div>
          <div><Label className="mb-2 block">Permissões</Label><div className="grid sm:grid-cols-2 gap-2">{permissionLabels.map(([key,label]) => <label key={key} className="flex items-center gap-2 text-sm"><Checkbox checked={!!permissions[key]} onCheckedChange={checked => setPermissions(p => ({ ...p, [key]: !!checked }))} />{label}</label>)}</div></div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setInviteOpen(false)}>Cancelar</Button><Button disabled={!email.trim() || saving} onClick={invite}>{saving ? 'Enviando...' : 'Enviar convite'}</Button></div>
        </div>
      </Card>}

      <Dialog open={!!editMember} onOpenChange={open => !open && setEditMember(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar usuário</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>E-mail</Label><Input value={editMember?.email || ''} disabled /></div>
            <div className="grid grid-cols-2 gap-3"><div><Label>Cargo</Label><Input value={profile.job_title} onChange={e => setProfile(p => ({ ...p, job_title: e.target.value }))} /></div><div><Label>Telefone</Label><Input value={profile.phone} onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))} /></div></div>
            <div><Label>Papel</Label><select className="mt-1 w-full rounded-md border bg-background px-3 py-2 text-sm" value={accountRole} onChange={e => setAccountRole(e.target.value)}><option value="operator">Operador</option><option value="company_admin">Administrador da empresa</option></select></div>
            <div><Label className="mb-2 block">Permissões</Label><div className="grid sm:grid-cols-2 gap-2">{permissionLabels.map(([key,label]) => <label key={key} className="flex items-center gap-2 text-sm"><Checkbox checked={!!permissions[key]} onCheckedChange={checked => setPermissions(p => ({ ...p, [key]: !!checked }))} />{label}</label>)}</div></div>
            <div className="flex items-center justify-between rounded-md border p-3"><div><p className="text-sm font-medium">Status do acesso</p><p className="text-xs text-muted-foreground">{profile.active ? 'Ativo' : 'Desativado'}</p></div><Switch checked={profile.active} onCheckedChange={active => setProfile(p => ({ ...p, active }))} /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setEditMember(null)}>Cancelar</Button><Button disabled={saving} onClick={saveEdit}>{saving ? 'Salvando...' : 'Salvar alterações'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}