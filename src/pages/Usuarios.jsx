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
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { UserPlus, Trash2, Pencil } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const roleBadge = { admin: 'bg-emerald-50 text-emerald-700 border-emerald-200', user: 'bg-blue-50 text-blue-700 border-blue-200' };

export default function Usuarios() {
  const { user: currentUser } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isAdmin = currentUser?.role === 'admin';

  const [users, setUsers] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [email, setEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [role, setRole] = useState('user');
  const [selectedBusinesses, setSelectedBusinesses] = useState([]);

  const [editRole, setEditRole] = useState('user');
  const [editBusinesses, setEditBusinesses] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const [u, b] = await Promise.all([
        base44.entities.User.list(),
        base44.entities.Client.list('-created_date', 200),
      ]);
      setUsers(u);
      setBusinesses(b);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => {
    if (!isAdmin) { navigate('/'); return; }
    load();
  }, [isAdmin, navigate]);

  const getAssignedNames = (userId) => businesses.filter(b => b.assigned_user_id === userId).map(b => b.name);

  const handleInvite = async () => {
    if (!email.trim()) return;
    try {
      const result = await base44.users.inviteUser(email.trim(), role);
      const newUserId = result?.id || result?.user?.id || result?._id;
      if (role === 'user' && newUserId && selectedBusinesses.length > 0) {
        for (const bizId of selectedBusinesses) {
          await base44.entities.Client.update(bizId, { assigned_user_id: newUserId });
        }
      }
      toast({ title: 'Convite enviado', description: `Email enviado para ${email.trim()}.` });
      setEmail(''); setInviteName(''); setRole('user'); setSelectedBusinesses([]);
      setInviteOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Erro ao convidar', description: e.message, variant: 'destructive' });
    }
  };

  const openEdit = (u) => {
    setEditTarget(u);
    setEditRole(u.role || 'user');
    setEditBusinesses(businesses.filter(b => b.assigned_user_id === u.id).map(b => b.id));
  };

  const handleEditSave = async () => {
    if (!editTarget) return;
    try {
      await base44.entities.User.update(editTarget.id, { role: editRole });
      const currentAssigned = businesses.filter(b => b.assigned_user_id === editTarget.id).map(b => b.id);
      if (editRole === 'admin') {
        for (const id of currentAssigned) {
          await base44.entities.Client.update(id, { assigned_user_id: '' });
        }
      } else {
        const toAssign = editBusinesses.filter(id => !currentAssigned.includes(id));
        const toUnassign = currentAssigned.filter(id => !editBusinesses.includes(id));
        for (const id of toAssign) await base44.entities.Client.update(id, { assigned_user_id: editTarget.id });
        for (const id of toUnassign) await base44.entities.Client.update(id, { assigned_user_id: '' });
      }
      toast({ title: 'Usuário atualizado', description: 'Alterações salvas com sucesso.' });
      setEditTarget(null);
      load();
    } catch (e) {
      toast({ title: 'Erro ao atualizar', description: e.message, variant: 'destructive' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const assigned = businesses.filter(b => b.assigned_user_id === deleteTarget.id);
      for (const b of assigned) await base44.entities.Client.update(b.id, { assigned_user_id: '' });
      await base44.entities.User.delete(deleteTarget.id);
      toast({ title: 'Usuário excluído', description: `${deleteTarget.full_name || deleteTarget.email} foi removido.` });
      setDeleteTarget(null);
      load();
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' });
    }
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
        <Button onClick={() => setInviteOpen(true)}>
          <UserPlus className="w-4 h-4 mr-2" /> Convidar Usuário
        </Button>
      </div>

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
                {users.map((u) => {
                  const assigned = getAssignedNames(u.id);
                  return (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="py-3 pr-4 text-sm font-medium">{u.full_name || '—'}</td>
                      <td className="py-3 pr-4 text-sm text-muted-foreground">{u.email}</td>
                      <td className="py-3 pr-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${roleBadge[u.role] || roleBadge.user}`}>
                          {u.role || 'user'}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-sm text-muted-foreground max-w-xs">
                        {assigned.length > 0 ? assigned.join(', ') : '—'}
                      </td>
                      <td className="py-3 pr-4 text-sm text-muted-foreground whitespace-nowrap">
                        {u.created_date ? new Date(u.created_date).toLocaleDateString('pt-BR') : '—'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => openEdit(u)}>
                            <Pencil className="w-3.5 h-3.5 mr-1.5" /> Editar
                          </Button>
                          {u.id !== currentUser?.id && (
                            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(u)}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Invite Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Convidar Usuário</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="usuario@email.com" />
            </div>
            <div>
              <Label>Nome Completo</Label>
              <Input value={inviteName} onChange={(e) => setInviteName(e.target.value)} placeholder="Será definido no cadastro" disabled />
              <p className="text-xs text-muted-foreground mt-1">O nome será definido pelo usuário ao se cadastrar.</p>
            </div>
            <div>
              <Label>Role</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {role === 'user' && (
              <div>
                <Label className="mb-2 block">Clientes Atribuídos</Label>
                <div className="space-y-2 max-h-40 overflow-y-auto border rounded-lg p-3">
                  {businesses.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum cliente cadastrado.</p>
                  ) : businesses.map((b) => (
                    <div key={b.id} className="flex items-center gap-2">
                      <Checkbox
                        checked={selectedBusinesses.includes(b.id)}
                        onCheckedChange={(checked) => {
                          if (checked) setSelectedBusinesses([...selectedBusinesses, b.id]);
                          else setSelectedBusinesses(selectedBusinesses.filter(id => id !== b.id));
                        }}
                      />
                      <span className="text-sm">{b.name}</span>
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

      {/* Edit Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Usuário</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Email</Label>
              <Input value={editTarget?.email || ''} disabled />
            </div>
            <div>
              <Label>Nome</Label>
              <Input value={editTarget?.full_name || '—'} disabled />
            </div>
            <div>
              <Label>Role</Label>
              <Select value={editRole} onValueChange={setEditRole}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">User</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {editRole === 'user' && (
              <div>
                <Label className="mb-2 block">Clientes Atribuídos</Label>
                <div className="space-y-2 max-h-40 overflow-y-auto border rounded-lg p-3">
                  {businesses.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum cliente cadastrado.</p>
                  ) : businesses.map((b) => (
                    <div key={b.id} className="flex items-center gap-2">
                      <Checkbox
                        checked={editBusinesses.includes(b.id)}
                        onCheckedChange={(checked) => {
                          if (checked) setEditBusinesses([...editBusinesses, b.id]);
                          else setEditBusinesses(editBusinesses.filter(id => id !== b.id));
                        }}
                      />
                      <span className="text-sm">{b.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>Cancelar</Button>
            <Button onClick={handleEditSave}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir usuário?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O usuário "{deleteTarget?.full_name || deleteTarget?.email}" será removido. Os clientes atribuídos serão desvinculados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}