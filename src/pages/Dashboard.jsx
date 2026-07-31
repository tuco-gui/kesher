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
import { Plus } from 'lucide-react';
import StatusBadge from '@/components/business/StatusBadge';
import { useToast } from '@/components/ui/use-toast';

const channelTypeLabel = (t) => ({ google_business: 'Google', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === 'admin';
  const [agencyAdmin, setAgencyAdmin] = useState(isAdmin);
  const [canCreateBusiness, setCanCreateBusiness] = useState(isAdmin || user?.account_role === 'company_admin' || user?.company_role === 'admin');
  const [clients, setClients] = useState([]);
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', language: 'pt-BR', status: 'ativo' });

  const load = async () => {
    setLoading(true);
    try {
      const response = await base44.functions.invoke('getAccessibleWorkspace');
      const workspace = response.data || {};
      setAgencyAdmin(workspace.agency_admin ?? isAdmin);
      setCanCreateBusiness(Boolean(workspace.agency_admin || user?.account_role === 'company_admin' || user?.company_role === 'admin' || user?.permissions?.manage_businesses || user?.permissions?.edit));
      setClients(workspace.clients || []);
      setChannels(workspace.channels || []);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  const channelsFor = (clientId) => channels.filter(ch => ch.client_id === clientId);

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    try {
      await base44.entities.Client.create({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        language: form.language,
        status: form.status,
      });
      toast({ title: 'Negócio criado' });
      setForm({ name: '', email: '', phone: '', language: 'pt-BR', status: 'ativo' });
      setDialogOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{agencyAdmin ? 'Contas da agência' : 'Negócios da empresa'}</h1>
          <p className="text-muted-foreground mt-1">{agencyAdmin ? 'Gerencie empresas, negócios e canais conectados' : 'Gerencie os negócios e canais autorizados para este acesso'}</p>
        </div>
        {canCreateBusiness && <Button onClick={() => setDialogOpen(true)}><Plus className="w-4 h-4 mr-2" /> Novo negócio</Button>}
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 mb-6">
            <Card className="p-5 cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate('/clients')}>
              <div className="text-sm text-muted-foreground">Total de negócios</div>
              <div className="text-3xl font-bold mt-1">{clients.length}</div>
              <div className="text-xs text-muted-foreground mt-2">Negócios disponíveis para este acesso</div>
            </Card>
            <Card className="p-5 cursor-pointer hover:shadow-md transition-shadow" onClick={() => navigate('/dashboard')}>
              <div className="text-sm text-muted-foreground">Canais conectados</div>
              <div className="text-3xl font-bold mt-1">{channels.length}</div>
              <div className="text-xs text-muted-foreground mt-2">Canais autorizados neste ambiente</div>
            </Card>
          </div>
          {clients.length === 0 ? (
            <Card className="p-12 text-center text-muted-foreground">Nenhum negócio disponível para este usuário.</Card>
          ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {clients.map(c => {
            const chs = channelsFor(c.id);
            return (
              <Card key={c.id} className="p-5 hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/client/${c.id}`)}>
                <div className="flex items-start justify-between mb-3">
                  <h3 className="font-semibold pr-2">{c.name}</h3>
                  <StatusBadge status={c.status} />
                </div>
                <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                  {chs.length > 0 ? chs.map(ch => (
                    <span key={ch.id} className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-primary/10 text-primary">{ch.channel_name || channelTypeLabel(ch.channel_type)}</span>
                  )) : <span className="text-xs text-muted-foreground">Sem canais conectados</span>}
                </div>
              </Card>
            );
          })}
        </div>
          )}
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo negócio</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>Nome da empresa ou negócio</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nome do negócio" /></div>
            <div><Label>Email</Label><Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></div>
            <div><Label>Telefone</Label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></div>
            <div>
              <Label>Idioma</Label>
              <Select value={form.language} onValueChange={v => setForm({ ...form, language: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="pt-BR">Português (BR)</SelectItem><SelectItem value="en">English</SelectItem></SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="ativo">Ativo</SelectItem><SelectItem value="pausado">Pausado</SelectItem><SelectItem value="inativo">Inativo</SelectItem></SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleCreate} disabled={!form.name.trim()}>Criar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}