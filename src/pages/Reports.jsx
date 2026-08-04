import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import ReviewReport from '@/components/reports/ReviewReport';
import MetaEngagementReport from '@/components/reports/MetaEngagementReport';

const channelTypeLabel = (type) => ({
  google_business: 'Google Meu Negócio',
  instagram: 'Instagram',
  facebook_page: 'Facebook',
  messenger: 'Messenger',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
  youtube: 'YouTube',
}[type] || type);

const metaTypes = ['facebook_page', 'instagram', 'messenger'];
const reviewTypes = ['google_business'];

export default function Reports() {
  const { user } = useAuth();
  const [clients, setClients] = useState([]);
  const [clientChannels, setClientChannels] = useState([]);
  const [workspaceChannels, setWorkspaceChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const response = await base44.functions.invoke('getAccessibleWorkspace');
        const nextClients = response.data?.clients || [];
        setClients(nextClients);
        setWorkspaceChannels(response.data?.channels || []);
        if (nextClients.length === 1) setClientFilter(nextClients[0].id);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [user]);

  useEffect(() => {
    if (!clientFilter) { setClientChannels([]); setChannelFilter(''); return; }
    const nextChannels = workspaceChannels.filter((channel) => channel.client_id === clientFilter);
    setClientChannels(nextChannels);
    setChannelFilter(nextChannels.length === 1 ? nextChannels[0].id : '');
  }, [clientFilter, workspaceChannels]);

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;

  const selectedClient = clients.find(c => c.id === clientFilter);
  const selectedChannel = clientChannels.find(c => c.id === channelFilter);
  const channelType = selectedChannel?.channel_type;
  const isMeta = metaTypes.includes(channelType);
  const isReview = reviewTypes.includes(channelType);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Relatórios</h1>
      <p className="text-muted-foreground mb-6">
        {isMeta ? 'Métricas de engajamento e automação por canal' : 'Métricas de avaliações por cliente e canal'}
      </p>

      <div className="flex flex-wrap gap-4 mb-6">
        <div className="w-56">
          <Label className="mb-1.5 block">Negócio</Label>
          <Select value={clientFilter} onValueChange={v => { setClientFilter(v); setChannelFilter(''); }}>
            <SelectTrigger><SelectValue placeholder="Selecione um cliente" /></SelectTrigger>
            <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="w-56">
          <Label className="mb-1.5 block">Canal</Label>
          <Select value={channelFilter} onValueChange={setChannelFilter} disabled={!clientFilter}>
            <SelectTrigger><SelectValue placeholder="Selecione um canal" /></SelectTrigger>
            <SelectContent>{clientChannels.map(ch => <SelectItem key={ch.id} value={ch.id}>{channelTypeLabel(ch.channel_type)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="w-44"><Label className="mb-1.5 block">De</Label><Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></div>
        <div className="w-44"><Label className="mb-1.5 block">Até</Label><Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></div>
      </div>

      {!clientFilter || !channelFilter ? (
        <Card className="p-12 text-center text-muted-foreground">Selecione um cliente e canal para ver o relatório.</Card>
      ) : isReview ? (
        <ReviewReport clientId={clientFilter} channelId={channelFilter} fromDate={fromDate} toDate={toDate} />
      ) : isMeta ? (
        <MetaEngagementReport channel={selectedChannel} client={selectedClient} fromDate={fromDate} toDate={toDate} />
      ) : (
        <Card className="p-12 text-center text-muted-foreground">
          Ainda não há relatório de engajamento para canais do tipo "{channelTypeLabel(channelType)}".
        </Card>
      )}
    </div>
  );
}