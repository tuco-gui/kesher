import { useState, useEffect } from 'react';
import { useParams, useNavigate, Outlet, Link, useLocation } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { ArrowLeft, Trash2, LayoutGrid, Radio, Plug, Zap, Pencil } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';

const subNav = [
  { label: 'Visão Geral', to: '', icon: LayoutGrid, end: true },
  { label: 'Canais', to: 'channels', icon: Radio },
  { label: 'Integrações', to: 'integrations', icon: Plug },
  { label: 'Automações', to: 'automations', icon: Zap },
];

export default function ClientLayout() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [client, setClient] = useState(null);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');

  const load = async () => {
    try {
      const response = await base44.functions.invoke('getAccessibleWorkspace');
      const workspace = response.data || {};
      const c = (workspace.clients || []).find(item => item.id === id);
      if (!c) { navigate('/clients'); return; }
      setClient(c);
      setChannels((workspace.channels || []).filter(channel => channel.client_id === id));
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

  const toggleStatus = async () => {
    const newStatus = client.status === 'ativo' ? 'pausado' : 'ativo';
    await base44.entities.Client.update(id, { status: newStatus });
    setClient({ ...client, status: newStatus });
  };

  const openEdit = () => { setEditName(client.name); setEditOpen(true); };

  const handleSaveEdit = async () => {
    try {
      await base44.entities.Client.update(id, { name: editName });
      setClient({ ...client, name: editName });
      setEditOpen(false);
      toast({ title: 'Cliente atualizado' });
    } catch (e) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    }
  };

  const handleDelete = async () => {
    try {
      await base44.entities.Channel.deleteMany({ client_id: id });
      await base44.entities.Integration.deleteMany({ client_id: id });
      await base44.entities.Automation.deleteMany({ client_id: id });
      await base44.entities.Client.delete(id);
      toast({ title: 'Cliente excluído', description: `${client.name} foi removido.` });
      navigate('/clients');
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' });
    }
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  if (!client) return <div className="py-12 text-center text-muted-foreground">Cliente não encontrado.</div>;

  const isActive = (to, end) => {
    const path = location.pathname;
    if (end) return path === `/client/${id}`;
    return path.startsWith(`/client/${id}/${to}`);
  };

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate('/clients')} className="mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
      </Button>

      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight">{client.name}</h1>
              <Button variant="ghost" size="sm" onClick={openEdit}><Pencil className="w-4 h-4" /></Button>
            </div>
            {client.email && <p className="text-sm text-muted-foreground">{client.email}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={client.status === 'ativo'} onCheckedChange={toggleStatus} />
            <span className="text-sm text-muted-foreground">{client.status === 'ativo' ? 'Ativo' : 'Pausado'}</span>
          </div>
        </div>
        {isAdmin && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive" size="sm"><Trash2 className="w-4 h-4 mr-2" /> Excluir Cliente</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir cliente?</AlertDialogTitle>
                <AlertDialogDescription>
                  Esta ação não pode ser desfeita. O cliente "{client.name}" e todos os dados associados (canais, integrações, automações, avaliações) serão removidos permanentemente.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Cliente</DialogTitle></DialogHeader>
          <div className="py-4 space-y-2">
            <Label>Nome do Cliente</Label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancelar</Button>
            <Button onClick={handleSaveEdit}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex gap-1 mb-6 border-b overflow-x-auto">
        {subNav.map(item => (
          <Link
            key={item.to || 'overview'}
            to={`/client/${id}${item.to ? '/' + item.to : ''}`}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${isActive(item.to, item.end) ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            <item.icon className="w-4 h-4" /> {item.label}
          </Link>
        ))}
      </div>

      <Outlet context={{ client, channels, clientId: id }} />
    </div>
  );
}