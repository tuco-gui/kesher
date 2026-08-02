import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, MapPin, Instagram, Facebook, MessageCircle, Music, Youtube, Pause, Play, Trash2, AlertCircle, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const channelTypes = [
  { value: 'google_business', label: 'Google Meu Negócio', icon: MapPin },
  { value: 'instagram', label: 'Instagram', icon: Instagram },
  { value: 'facebook_page', label: 'Facebook', icon: Facebook },
  { value: 'messenger', label: 'Messenger', icon: MessageCircle },
  { value: 'tiktok', label: 'TikTok', icon: Music },
  { value: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { value: 'youtube', label: 'YouTube', icon: Youtube },
];

const typeLabel = (t) => channelTypes.find(c => c.value === t)?.label || t;
const typeIcon = (t) => channelTypes.find(c => c.value === t)?.icon || MessageCircle;

export default function ChannelsTab({ clientId }) {
  const navigate = useNavigate();
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [channelType, setChannelType] = useState('google_business');
  const [channelName, setChannelName] = useState('');
  const [zernioIntegrations, setZernioIntegrations] = useState([]);
  const [metaConnected, setMetaConnected] = useState(false);
  const [metaAssets, setMetaAssets] = useState([]);
  const [selectedMetaPageId, setSelectedMetaPageId] = useState('');
  const [selectedInstagramId, setSelectedInstagramId] = useState('');
  const [loadingMetaAssets, setLoadingMetaAssets] = useState(false);
  const [selectedIntegrationId, setSelectedIntegrationId] = useState('');
  const [locations, setLocations] = useState([]);
  const [selectedLocationId, setSelectedLocationId] = useState('');
  const [loadingLocations, setLoadingLocations] = useState(false);
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      const chs = (workspace.data?.channels || []).filter(ch => ch.client_id === clientId);
      setChannels(chs);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const openConnect = async () => {
    setChannelType('google_business');
    setChannelName('');
    setSelectedIntegrationId('');
    setLocations([]);
    setSelectedLocationId('');
    setMetaAssets([]);
    setSelectedMetaPageId('');
    setSelectedInstagramId('');
    setDialogOpen(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      const all = (workspace.data?.integrations || []).filter(i => i.client_id === clientId);
      setZernioIntegrations(all.filter(i => i.integration_type === 'zernio'));
      setMetaConnected(all.some(i => i.integration_type === 'meta' && i.status === 'conectado'));
    } catch (e) { console.error(e); }
  };

  const onIntegrationChange = async (integId) => {
    setSelectedIntegrationId(integId);
    setSelectedLocationId('');
    setLocations([]);
    setLoadingLocations(true);
    try {
      const resp = await base44.functions.invoke('listZernioLocations', {
        client_id: clientId,
        integration_id: integId,
      });
      const data = resp.data;
      if (data.error) { toast({ title: 'Erro', description: data.error, variant: 'destructive' }); }
      else { setLocations(data.locations || []); }
    } catch (e) {
      const details = e?.response?.data || e?.data || {};
      toast({
        title: 'Erro ao buscar locations',
        description: details.error || details.detail || e.message || 'Falha ao consultar a Zernio.',
        variant: 'destructive',
      });
    }
    setLoadingLocations(false);
  };

  const loadMetaAssets = async () => {
    setLoadingMetaAssets(true);
    try {
      const resp = await base44.functions.invoke('listMetaAssets', { client_id: clientId });
      const data = resp.data || {};
      if (data.error) toast({ title: 'Erro na Meta', description: data.error, variant: 'destructive' });
      else setMetaAssets(data.pages || []);
    } catch (e) {
      const details = e?.response?.data || e?.data || {};
      toast({ title: 'Erro ao buscar Páginas', description: details.error || e.message || 'Falha ao consultar a Meta.', variant: 'destructive' });
    }
    setLoadingMetaAssets(false);
  };

  const onLocationChange = (locId) => {
    setSelectedLocationId(locId);
    const loc = locations.find(l => l.location_id === locId);
    if (loc && !channelName) setChannelName(loc.display_name);
  };

  const handleConnect = async () => {
    try {
      if (['tiktok', 'whatsapp', 'youtube'].includes(channelType)) {
        toast({ title: 'Canal em preparação', description: 'A conexão deste canal será liberada em uma próxima etapa.', variant: 'destructive' });
        return;
      }
      if (['instagram', 'facebook_page', 'messenger'].includes(channelType)) {
        if (!metaConnected) {
          toast({ title: 'Conecte a Meta primeiro', description: 'Abra a aba Integrações e conecte sua conta Meta.', variant: 'destructive' });
          return;
        }
        if (!selectedMetaPageId) {
          toast({ title: 'Selecione uma Página', description: 'Escolha a Página do Facebook para este canal.', variant: 'destructive' });
          return;
        }
        if (channelType === 'instagram' && !selectedInstagramId) {
          toast({ title: 'Selecione o Instagram', description: 'Escolha a conta profissional vinculada à Página.', variant: 'destructive' });
          return;
        }
        const resp = await base44.functions.invoke('connectMetaChannel', { client_id: clientId, channel_type: channelType, page_id: selectedMetaPageId, instagram_id: selectedInstagramId || undefined });
        if (resp.data?.error) throw new Error(resp.data.error);
        toast({ title: 'Canal conectado', description: 'A conexão Meta foi salva com segurança.' });
        setDialogOpen(false);
        load();
        return;
      }

      const config = {};
      if (channelType === 'google_business') {
        const loc = locations.find(l => l.location_id === selectedLocationId);
        if (!loc) { toast({ title: 'Selecione um location', variant: 'destructive' }); return; }
        config.zernio_account_id = loc.account_id;
        config.google_location_id = loc.location_id;
        config.zernio_integration_id = selectedIntegrationId;
      }
      const createdResponse = await base44.functions.invoke('manageClientResource', {
        action: 'create', resource: 'channel', client_id: clientId,
        data: { channel_type: channelType, channel_name: channelName || typeLabel(channelType), status: 'ativo', config, connected_at: new Date().toISOString().split('T')[0] },
      });
      const createdChannel = createdResponse.data?.item;
      if (!createdChannel?.id) throw new Error(createdResponse.data?.error || 'Não foi possível criar o canal');

      let syncMessage = 'Canal conectado e avaliações sincronizadas.';
      try {
        const sync = await base44.functions.invoke('syncGoogleReviews', {
          channel_id: createdChannel.id,
          client_id: clientId,
          integration_id: selectedIntegrationId,
        });
        const result = sync.data || {};
        syncMessage = `Canal conectado. ${result.fetched || 0} avaliações encontradas e ${result.created || 0} novas importadas.`;
      } catch (syncError) {
        console.error('Review sync error:', syncError);
        syncMessage = 'Canal conectado, mas a importação das avaliações falhou. Abra o canal e tente sincronizar novamente.';
      }
      toast({ title: 'Canal conectado', description: syncMessage });
      setDialogOpen(false);
      setChannelName('');
      load();
    } catch (e) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    }
  };

  const toggleStatus = async (ch) => {
    const newStatus = ch.status === 'ativo' ? 'pausado' : 'ativo';
    await base44.functions.invoke('manageClientResource', { action: 'update', resource: 'channel', client_id: clientId, id: ch.id, data: { status: newStatus } });
    load();
  };

  const handleDisconnect = async (ch) => {
    await base44.functions.invoke('manageClientResource', { action: 'delete', resource: 'channel', client_id: clientId, id: ch.id });
    toast({ title: 'Canal desconectado', description: `${ch.channel_name} foi removido.` });
    load();
  };

  return (
    <div className="py-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-lg">Canais Conectados</h2>
        <Button onClick={openConnect}><Plus className="w-4 h-4 mr-2" /> Conectar Canal</Button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : channels.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhum canal conectado.</p>
          <p className="text-sm mt-1">Clique em "Conectar Canal" para começar.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map(ch => {
            const Icon = typeIcon(ch.channel_type);
            return (
              <Card key={ch.id} className="p-5 hover:shadow-md transition-shadow cursor-pointer" onClick={() => navigate(`/client/${clientId}/channels/${ch.id}`)}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-primary/10 rounded-lg"><Icon className="w-4 h-4 text-primary" /></div>
                    <div>
                      <h3 className="font-semibold text-sm">{ch.channel_name}</h3>
                      <p className="text-xs text-muted-foreground">{typeLabel(ch.channel_type)}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${ch.status === 'ativo' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                    {ch.status}
                  </span>
                </div>
                {ch.connected_at && <p className="text-xs text-muted-foreground mb-3">Conectado em {new Date(ch.connected_at).toLocaleDateString('pt-BR')}</p>}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={(e) => { e.stopPropagation(); toggleStatus(ch); }}>
                    {ch.status === 'ativo' ? <><Pause className="w-3.5 h-3.5 mr-1.5" /> Pausar</> : <><Play className="w-3.5 h-3.5 mr-1.5" /> Ativar</>}
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); handleDisconnect(ch); }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Conectar Canal</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Tipo de Canal</Label>
              <Select value={channelType} onValueChange={(value) => { setChannelType(value); setSelectedMetaPageId(''); setSelectedInstagramId(''); setMetaAssets([]); if (['instagram', 'facebook_page', 'messenger'].includes(value) && metaConnected) loadMetaAssets(); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {channelTypes.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Nome do Canal (opcional)</Label>
              <Input value={channelName} onChange={(e) => setChannelName(e.target.value)} placeholder={typeLabel(channelType)} />
            </div>
            {['instagram', 'facebook_page', 'messenger'].includes(channelType) && (
              <>
                {!metaConnected ? (
                  <div className="flex items-start gap-2 p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span>Conecte a Meta primeiro na aba Integrações. Nenhum canal será criado sem uma conexão real.</span></div>
                ) : loadingMetaAssets ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-2"><Loader2 className="w-4 h-4 animate-spin" /> Carregando Páginas autorizadas...</div>
                ) : metaAssets.length === 0 ? (
                  <div className="flex items-start gap-2 p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>Nenhuma Página ou conta Instagram profissional encontrada. Reautorize a conexão Meta na aba Integrações com as permissões corretas (Páginas e Instagram profissional).</span>
                  </div>
                ) : (
                  <>
                    <div>
                      <Label>{channelType === 'messenger' ? 'Página do Facebook (Messenger)' : 'Página do Facebook'}</Label>
                      <Select value={selectedMetaPageId} onValueChange={(value) => { setSelectedMetaPageId(value); setSelectedInstagramId(''); if (!channelName) setChannelName(metaAssets.find(p => p.page_id === value)?.page_name || ''); }}>
                        <SelectTrigger><SelectValue placeholder="Selecione uma Página" /></SelectTrigger>
                        <SelectContent>{metaAssets.map(p => <SelectItem key={p.page_id} value={p.page_id}>{p.page_name}</SelectItem>)}</SelectContent>
                      </Select>
                      {channelType === 'messenger' && <p className="text-xs text-muted-foreground mt-1">O Messenger representa as mensagens recebidas pela Página do Facebook selecionada.</p>}
                    </div>
                    {channelType === 'instagram' && selectedMetaPageId && (
                      <div>
                        <Label>Conta profissional do Instagram</Label>
                        <Select value={selectedInstagramId} onValueChange={setSelectedInstagramId}>
                          <SelectTrigger><SelectValue placeholder="Selecione o Instagram" /></SelectTrigger>
                          <SelectContent>{metaAssets.filter(p => p.page_id === selectedMetaPageId && p.instagram).map(p => <SelectItem key={p.instagram.id} value={p.instagram.id}>@{p.instagram.username || p.instagram.name || p.instagram.id}</SelectItem>)}</SelectContent>
                        </Select>
                        {!metaAssets.find(p => p.page_id === selectedMetaPageId)?.instagram && <p className="text-xs text-muted-foreground mt-1">Esta Página não possui um Instagram profissional vinculado.</p>}
                      </div>
                    )}
                  </>
                )}
              </>
            )}
            {channelType === 'google_business' && (
              <>
                {zernioIntegrations.length === 0 ? (
                  <div className="flex items-start gap-2 p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>Adicione uma integração Zernio primeiro na aba Integrações.</span>
                  </div>
                ) : (
                  <>
                    <div>
                      <Label>Integração</Label>
                      <Select value={selectedIntegrationId} onValueChange={onIntegrationChange}>
                        <SelectTrigger><SelectValue placeholder="Selecione a integração Zernio" /></SelectTrigger>
                        <SelectContent>
                          {zernioIntegrations.map(i => (
                            <SelectItem key={i.id} value={i.id}>
                              {i.credentials?.account_id ? `Zernio (${i.credentials.account_id})` : 'Zernio API'}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    {loadingLocations ? (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Carregando locations...
                      </div>
                    ) : selectedIntegrationId ? (
                      <div>
                        <Label>Google Meu Negócio</Label>
                        <Select value={selectedLocationId} onValueChange={onLocationChange}>
                          <SelectTrigger><SelectValue placeholder="Selecione o location" /></SelectTrigger>
                          <SelectContent>
                            {locations.map(l => (
                              <SelectItem key={l.location_id} value={l.location_id}>
                                {l.display_name}{l.address ? ` — ${l.address}` : ''}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {locations.length === 0 && (
                          <p className="text-xs text-muted-foreground mt-1">Nenhum location encontrado.</p>
                        )}
                      </div>
                    ) : null}
                  </>
                )}
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleConnect}>Conectar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}