import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { ArrowLeft, Pencil } from 'lucide-react';
import StatusBadge from '@/components/business/StatusBadge';
import OverviewTab from '@/components/client/OverviewTab';
import ChannelsTab from '@/components/client/ChannelsTab';
import IntegrationsTab from '@/components/client/IntegrationsTab';
import AutomationsTab from '@/components/client/AutomationsTab';
import CompanyUsersTab from '@/components/client/CompanyUsersTab';
import { useToast } from '@/components/ui/use-toast';

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAgencyAdmin = user?.role === 'admin' && (!user.account_role || user.account_role === 'agency_owner');
  const { toast } = useToast();
  const [client, setClient] = useState(null);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const c = await base44.entities.Client.get(id);
        const hasCompany = Array.isArray(user?.company_ids) && user.company_ids.includes(id);
        const isCompanyAdmin = user?.account_role === 'company_admin' && hasCompany;
        const canAccess = isAgencyAdmin || isCompanyAdmin || String(c.owner_email || '').toLowerCase() === String(user?.email || '').toLowerCase() || c.assigned_user_id === user?.id || hasCompany;
        if (!canAccess) { navigate('/clients'); return; }
        setClient(c);
        setChannels(await base44.entities.Channel.filter({ client_id: id }));
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [id, user?.id, user?.account_role, JSON.stringify(user?.company_ids)]);

  const canManageMembers = isAgencyAdmin || (user?.account_role === 'company_admin' && Array.isArray(user?.company_ids) && user.company_ids.includes(id)) || String(client?.owner_email || '').toLowerCase() === String(user?.email || '').toLowerCase();

  const handleSaveEdit = async () => {
    try {
      await base44.entities.Client.update(id, { name: editName });
      setClient({ ...client, name: editName }); setEditOpen(false);
      toast({ title: 'Empresa atualizada' });
    } catch (e) { toast({ title: 'Erro', description: e.message, variant: 'destructive' }); }
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  if (!client) return <div className="py-12 text-center text-muted-foreground">Empresa não encontrada.</div>;

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate('/clients')} className="mb-4 -ml-2"><ArrowLeft className="w-4 h-4 mr-2" /> Voltar</Button>
      <div className="flex items-center gap-3 mb-6"><h1 className="text-2xl font-bold tracking-tight">{client.name}</h1><StatusBadge status={client.status} />{isAgencyAdmin && <Button variant="ghost" size="sm" onClick={() => { setEditName(client.name); setEditOpen(true); }}><Pencil className="w-4 h-4" /></Button>}</div>
      <Tabs defaultValue="overview"><TabsList><TabsTrigger value="overview">Visão Geral</TabsTrigger><TabsTrigger value="channels">Canais</TabsTrigger><TabsTrigger value="integrations">Integrações</TabsTrigger><TabsTrigger value="automations">Automações</TabsTrigger>{canManageMembers && <TabsTrigger value="users">Usuários</TabsTrigger>}</TabsList>
        <TabsContent value="overview" className="mt-6"><OverviewTab clientId={id} /></TabsContent>
        <TabsContent value="channels" className="mt-6"><ChannelsTab clientId={id} /></TabsContent>
        <TabsContent value="integrations" className="mt-6"><IntegrationsTab clientId={id} /></TabsContent>
        <TabsContent value="automations" className="mt-6"><AutomationsTab clientId={id} channels={channels} /></TabsContent>
        {canManageMembers && <TabsContent value="users" className="mt-6"><CompanyUsersTab clientId={id} /></TabsContent>}
      </Tabs>
      <Dialog open={editOpen} onOpenChange={setEditOpen}><DialogContent><DialogHeader><DialogTitle>Editar Empresa</DialogTitle></DialogHeader><div className="py-4 space-y-2"><Label>Nome da empresa</Label><Input value={editName} onChange={e => setEditName(e.target.value)} /></div><DialogFooter><Button variant="outline" onClick={() => setEditOpen(false)}>Cancelar</Button><Button onClick={handleSaveEdit}>Salvar</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}