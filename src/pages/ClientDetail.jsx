import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { ArrowLeft, Trash2, Save } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import OverviewTab from '@/components/client/OverviewTab';
import ChannelsTab from '@/components/client/ChannelsTab';
import IntegrationsTab from '@/components/client/IntegrationsTab';
import AutomationsTab from '@/components/client/AutomationsTab';
import ReviewsTab from '@/components/client/ReviewsTab';

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [client, setClient] = useState(null);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    (async () => {
      try {
        const c = await base44.entities.Client.get(id);
        if (!isAdmin && c.assigned_user_id !== user?.id) {
          navigate('/');
          return;
        }
        setClient(c);
        const chs = await base44.entities.Channel.filter({ client_id: id });
        setChannels(chs);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [id, isAdmin, user, navigate]);

  const toggleStatus = async () => {
    const newStatus = client.status === 'ativo' ? 'pausado' : 'ativo';
    await base44.entities.Client.update(id, { status: newStatus });
    setClient({ ...client, status: newStatus });
  };

  const handleDelete = async () => {
    try {
      await base44.entities.Review.deleteMany({ client_id: id });
      await base44.entities.Channel.deleteMany({ client_id: id });
      await base44.entities.Integration.deleteMany({ client_id: id });
      await base44.entities.Automation.deleteMany({ client_id: id });
      await base44.entities.Client.delete(id);
      toast({ title: 'Cliente excluído', description: `${client.name} foi removido.` });
      navigate('/');
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' });
    }
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  if (!client) return <div className="py-12 text-center text-muted-foreground">Cliente não encontrado.</div>;

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate('/')} className="mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
      </Button>

      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{client.name}</h1>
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

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6 flex-wrap">
          <TabsTrigger value="overview">Visão Geral</TabsTrigger>
          <TabsTrigger value="channels">Canais</TabsTrigger>
          <TabsTrigger value="integrations">Integrações</TabsTrigger>
          <TabsTrigger value="automations">Automações</TabsTrigger>
          <TabsTrigger value="reviews">Avaliações</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><OverviewTab clientId={id} /></TabsContent>
        <TabsContent value="channels"><ChannelsTab clientId={id} /></TabsContent>
        <TabsContent value="integrations"><IntegrationsTab clientId={id} /></TabsContent>
        <TabsContent value="automations"><AutomationsTab clientId={id} channels={channels} /></TabsContent>
        <TabsContent value="reviews"><ReviewsTab clientId={id} /></TabsContent>
      </Tabs>
    </div>
  );
}