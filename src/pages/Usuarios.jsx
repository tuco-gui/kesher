import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44, sendBase44Invite } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';
import { UserPlus, Trash2, UserRound, ShieldCheck, RefreshCw, XCircle, Pencil } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const roleBadge = { admin: 'bg-red-50 text-red-700 border-red-200', user: 'bg-slate-100 text-slate-600 border-slate-200' };
const permissionOptions = [['view','Visualizar dados'],['edit','Editar configurações'],['delete_response','Excluir respostas'],['manage_channels','Gerenciar canais'],['manage_automations','Gerenciar automações']];

export default function Usuarios() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isAgencyAdmin = currentUser?.role === 'admin' && (!currentUser.account_role || currentUser.account_role === 'agency_owner');
  const [users, setUsers] = useState([]), [pendingInvitations, setPendingInvitations] = useState([]), [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true), [inviteOpen, setInviteOpen] = useState(false), [profileOpen, setProfileOpen] = useState(false);
  const [email, setEmail] = useState(''), [accountRole, setAccountRole] = useState('operator'), [selectedClients, setSelectedClients] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null), [profile, setProfile] = useState({});
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [uRes, c, invitations] = await Promise.all([base44.functions.invoke('listAppUsers'), base44.entities.Client.list('-created_date', 200), base44.entities.UserInvitation.filter({ status: 'pending' }, '-created_date', 200)]);
      const u = uRes.data?.users || [];
      setUsers(u); setClients(c);
      const emails = new Set(u.map(x => String(x.email || '').toLowerCase()));
      setPendingInvitations((invitations || []).filter(inv => !emails.has(String(inv.email || '').toLowerCase())));
    } catch (e) { console.error(e); }
    setLoading(false);
  };
  useEffect(() => { if (!isAgencyAdmin) navigate('/'); else load(); }, [isAgencyAdmin]);

  const selected = u => { setSelectedUser(u); setProfile({ account_role: u.account_role || 'operator', company_ids: u.company_ids || [], permissions: u.permissions || {}, phone: u.phone || '', job_title: u.job_title || '', avatar_url: u.avatar_url || '', active: u.active !== false }); setProfileOpen(true); };
  const toggleClient = (id, checked) => setSelectedClients(p => checked ? [...new Set([...p,id])] : p.filter(x => x !== id));
  const callManage = async (payload) => { const r = await base44.functions.invoke('manageUserAccess', payload); return r.data; };

  const handleInvite = async () => {
    if (!email.trim() || !selectedClients.length) { toast({ title:'Selecione uma empresa', description:'O convite precisa estar vinculado a pelo menos uma empresa.', variant:'destructive' }); return; }
    setBusy(true);
    try {
      const normalizedEmail = email.trim().toLowerCase();
      await sendBase44Invite(normalizedEmail, 'user');
      const previous = await base44.entities.UserInvitation.filter({ email: normalizedEmail, status: 'pending' }, '-created_date', 50);
      await Promise.all((previous || []).filter(inv => (inv.client_ids || []).some(id => selectedClients.includes(id))).map(inv => base44.entities.UserInvitation.update(inv.id, { status: 'revoked' })));
      await base44.entities.UserInvitation.create({ email: normalizedEmail, role:'user', account_role:accountRole, client_ids:selectedClients, permissions:accountRole === 'company_admin' ? {view:true,edit:true,manage_channels:true,manage_automations:true} : {view:true}, status:'pending', invited_by_id:currentUser?.id || '' });
      toast({ title:'Convite enviado', description:'O convite foi criado; verifique também o spam do destinatário.' });
      setInviteOpen(false); setEmail(''); setSelectedClients([]); setAccountRole('operator'); load();
    } catch (e) { toast({ title:'Falha no convite', description:e.response?.data?.error || e.message, variant:'destructive' }); }
    setBusy(false);
  };

  const resend = async inv => { setBusy(true); try { await sendBase44Invite(String(inv.email).trim(), 'user'); await callManage({action:'resend_invitation', invitation_id:inv.id}); toast({title:'Convite reenviado',description:'O convite nativo foi enviado pelo Base44.'}); } catch(e) { toast({title:'Falha ao reenviar',description:e.response?.data?.error || e.message,variant:'destructive'}); } setBusy(false); };
  const cancelInvite = async inv => { if (!confirm('Cancelar este convite?')) return; try { await callManage({action:'cancel_invitation', invitation_id:inv.id}); toast({title:'Convite cancelado'}); load(); } catch(e) { toast({title:'Falha ao cancelar',description:e.message,variant:'destructive'}); } };
  const toggleInline = async (u, active) => { try { await callManage({ action:'update_profile', user_id:u.id, profile:{ account_role:u.account_role || 'operator', company_ids:u.company_ids || [], permissions:u.permissions || {}, phone:u.phone || '', job_title:u.job_title || '', avatar_url:u.avatar_url || '', active } }); setUsers(p=>p.map(x=>x.id===u.id?{...x,active}:x)); } catch(e) { toast({title:'Falha ao atualizar status',description:e.message,variant:'destructive'}); } };
  const handlePhoto = async file => { if (!file) return; setBusy(true); try { const result = await base44.integrations.Core.UploadFile({ file }); setProfile(p=>({...p, avatar_url:result.file_url})); toast({title:'Foto carregada'}); } catch(e) { toast({title:'Falha ao carregar foto',description:e.message,variant:'destructive'}); } setBusy(false); };
  const saveProfile = async () => { if (profile.account_role !== 'agency_owner' && !profile.company_ids.length) { toast({title:'Selecione uma empresa',description:'Usuários de empresa precisam ter pelo menos uma empresa vinculada.',variant:'destructive'}); return; } setBusy(true); try { const r = await callManage({action:'update_profile',user_id:selectedUser.id,profile}); setUsers(p=>p.map(u=>u.id===selectedUser.id ? {...u,...(r.user||profile)} : u)); setProfileOpen(false); toast({title:'Perfil atualizado'}); } catch(e) { toast({title:'Falha ao salvar',description:e.response?.data?.error || e.message,variant:'destructive'}); } setBusy(false); };
  const assignedFor = u => clients.filter(c => (u.company_ids || []).includes(c.id) || c.assigned_user_id === u.id);
  const displayRole = u => u.role === 'admin' && (!u.account_role || u.account_role === 'agency_owner') ? 'Superadministrador da agência' : u.account_role === 'company_admin' ? 'Administrador da empresa' : 'Operador';

  if (!isAgencyAdmin) return null;
  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  return <div>
    <div className="flex items-center justify-between mb-6"><div><h1 className="text-2xl font-bold">Usuários</h1><p className="text-muted-foreground mt-1">Gerencie acessos da agência e das empresas.</p></div><Button onClick={()=>setInviteOpen(true)}><UserPlus className="w-4 h-4 mr-2"/>Convidar usuário</Button></div>
    {pendingInvitations.length > 0 && <Card className="p-6 mb-4"><h2 className="font-semibold mb-3">Convites pendentes</h2><div className="space-y-2">{pendingInvitations.map(inv=><div key={inv.id} className="flex items-center justify-between border rounded-lg px-3 py-2"><div><p className="text-sm font-medium">{inv.email}</p><p className="text-xs text-muted-foreground">{inv.account_role==='company_admin'?'Administrador da empresa':'Operador'} · {clients.filter(c=>(inv.client_ids||[]).includes(c.id)).map(c=>c.name).join(', ')}</p></div><div className="flex items-center gap-1"><Button variant="ghost" size="sm" onClick={()=>resend(inv)} disabled={busy}><RefreshCw className="w-4 h-4 mr-1"/>Reenviar</Button><Button variant="ghost" size="sm" onClick={()=>cancelInvite(inv)}><XCircle className="w-4 h-4 mr-1"/>Cancelar</Button></div></div>)}</div></Card>}
    <Card className="p-6"><div className="overflow-x-auto"><table className="w-full"><thead><tr className="border-b text-left text-sm text-muted-foreground"><th className="pb-3 pr-4">Nome</th><th className="pb-3 pr-4">E-mail</th><th className="pb-3 pr-4">Papel</th><th className="pb-3 pr-4">Empresas</th><th className="pb-3 pr-4">Status</th><th className="pb-3 text-right">Ações</th></tr></thead><tbody>{users.map(u=><tr key={u.id} className="border-b last:border-0 hover:bg-muted/30 cursor-pointer" onClick={()=>selected(u)}><td className="py-3 pr-4 font-medium">{u.full_name||'—'}</td><td className="py-3 pr-4 text-sm text-muted-foreground">{u.email}</td><td className="py-3 pr-4"><span className={`inline-flex px-2 py-0.5 rounded-full text-xs border ${roleBadge[u.role]||roleBadge.user}`}>{displayRole(u)}</span></td><td className="py-3 pr-4 text-sm text-muted-foreground">{assignedFor(u).map(c=>c.name).join(', ')||'Todas (agência)'}</td><td className="py-3 pr-4 text-sm"><div className="flex items-center gap-2"><Switch checked={u.active !== false} disabled={u.id===currentUser?.id} onCheckedChange={v=>toggleInline(u,v)}/><span className={u.active===false?'text-red-600':'text-emerald-600'}>{u.active===false?'Desativado':'Ativo'}</span></div></td><td className="py-3 text-right">{u.id!==currentUser?.id&&<Button variant="ghost" size="sm" onClick={e=>{e.stopPropagation();selected(u)}}><Pencil className="w-4 h-4"/></Button>}</td></tr>)}</tbody></table></div></Card>

    <Dialog open={profileOpen} onOpenChange={setProfileOpen}><DialogContent className="max-w-2xl"><DialogHeader><DialogTitle>Editar perfil e acessos</DialogTitle></DialogHeader>{selectedUser&&<div className="space-y-4 py-2"><div className="flex items-center gap-3"><div className="rounded-full bg-muted p-3"><UserRound/></div><div><p className="font-semibold">{selectedUser.full_name||'Usuário sem nome'}</p><p className="text-sm text-muted-foreground">{selectedUser.email}</p></div></div><div className="grid sm:grid-cols-2 gap-3"><div><Label>Cargo</Label><Input value={profile.job_title} onChange={e=>setProfile({...profile,job_title:e.target.value})}/></div><div><Label>Telefone</Label><Input value={profile.phone} onChange={e=>setProfile({...profile,phone:e.target.value})}/></div><div><Label>Foto</Label><label className="mt-1 flex h-10 cursor-pointer items-center justify-center rounded-md border bg-background px-3 text-sm hover:bg-muted"><span>{profile.avatar_url ? 'Trocar foto' : 'Selecionar foto'}</span><input type="file" accept="image/*" className="hidden" onChange={e=>handlePhoto(e.target.files?.[0])}/></label>{profile.avatar_url && <img src={profile.avatar_url} alt="Foto do usuário" className="mt-2 h-12 w-12 rounded-full object-cover"/>}</div><div><Label>Papel</Label><Select value={profile.account_role} onValueChange={v=>setProfile({...profile,account_role:v})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="company_admin">Administrador da empresa</SelectItem><SelectItem value="operator">Operador</SelectItem></SelectContent></Select></div></div><div><Label className="mb-2 block">Empresas</Label><div className="grid sm:grid-cols-2 gap-2 border rounded-lg p-3">{clients.map(c=><label key={c.id} className="flex items-center gap-2 text-sm"><Checkbox checked={profile.company_ids.includes(c.id)} onCheckedChange={v=>setProfile({...profile,company_ids:v?[...profile.company_ids,c.id]:profile.company_ids.filter(x=>x!==c.id)})}/>{c.name}</label>)}</div></div><div><Label className="mb-2 block">Permissões</Label><div className="grid sm:grid-cols-2 gap-2">{permissionOptions.map(([k,l])=><label key={k} className="flex items-center gap-2 text-sm"><Checkbox checked={!!profile.permissions[k]} onCheckedChange={v=>setProfile({...profile,permissions:{...profile.permissions,[k]:!!v}})}/>{l}</label>)}</div></div><div className="flex items-center justify-between rounded-lg border p-3"><div><p className="font-medium">Status do acesso</p><p className="text-sm text-muted-foreground">{profile.active?'Ativo':'Desativado'}</p></div><Switch checked={profile.active} onCheckedChange={v=>setProfile({...profile,active:v})}/></div></div>}<DialogFooter><Button variant="outline" onClick={()=>setProfileOpen(false)}>Cancelar</Button><Button onClick={saveProfile} disabled={busy}>{busy?'Salvando...':'Salvar alterações'}</Button></DialogFooter></DialogContent></Dialog>

    <Dialog open={inviteOpen} onOpenChange={setInviteOpen}><DialogContent><DialogHeader><DialogTitle>Convidar usuário para empresa</DialogTitle></DialogHeader><div className="space-y-4 py-4"><div><Label>E-mail</Label><Input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="usuario@email.com"/></div><div><Label>Papel na empresa</Label><Select value={accountRole} onValueChange={setAccountRole}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="company_admin">Administrador da empresa</SelectItem><SelectItem value="operator">Operador</SelectItem></SelectContent></Select></div><div><Label className="mb-2 block">Empresas atribuídas</Label><div className="space-y-2 max-h-40 overflow-y-auto border rounded-lg p-3">{clients.map(c=><label key={c.id} className="flex items-center gap-2 text-sm"><Checkbox checked={selectedClients.includes(c.id)} onCheckedChange={v=>toggleClient(c.id,v)}/>{c.name}</label>)}</div></div></div><DialogFooter><Button variant="outline" onClick={()=>setInviteOpen(false)}>Cancelar</Button><Button onClick={handleInvite} disabled={!email.trim()||!selectedClients.length||busy}>Convidar</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}