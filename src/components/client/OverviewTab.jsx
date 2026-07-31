import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { MapPin, Instagram, Facebook, MessageCircle, Music, Youtube } from 'lucide-react';

const channelIcons = { google_business: MapPin, instagram: Instagram, facebook_page: Facebook, messenger: MessageCircle, tiktok: Music, whatsapp: MessageCircle, youtube: Youtube };
const typeLabel = (t) => ({ google_business: 'Google Meu Negócio', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);

export default function OverviewTab({ clientId }) {
  const [channels, setChannels] = useState([]);
  const [reviewsByChannel, setReviewsByChannel] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const chs = (workspace.data?.channels || []).filter(ch => ch.client_id === clientId && ch.status === 'ativo');
        const map = {};
        await Promise.all(chs.map(async ch => {
          const report = await base44.functions.invoke('getChannelReport', { client_id: clientId, channel_id: ch.id });
          map[ch.id] = report.data?.reviews || [];
        }));
        setChannels(chs);
        setReviewsByChannel(map);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [clientId]);

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;

  if (channels.length === 0) {
    return (
      <Card className="p-12 text-center">
        <p className="text-muted-foreground">Nenhum canal conectado.</p>
        <p className="text-sm mt-1 mb-4">Conecte um canal para começar a receber avaliações.</p>
        <Button asChild><Link to={`/client/${clientId}/channels`}>Ir para Canais</Link></Button>
      </Card>
    );
  }

  const avg = (rs) => rs.length ? (rs.reduce((s, r) => s + (r.rating || 0), 0) / rs.length).toFixed(1) : '0.0';
  const responded = (rs) => rs.filter(r => ['respondida', 'posted', 'generated'].includes(r.response_status)).length;
  const lastDate = (rs) => {
    if (!rs.length) return '—';
    const dateOf = r => r.reviewed_at || r.review_date || r.created_date;
    const sorted = [...rs].sort((a, b) => new Date(dateOf(b)) - new Date(dateOf(a)));
    return dateOf(sorted[0]) ? new Date(dateOf(sorted[0])).toLocaleDateString('pt-BR') : '—';
  };

  return (
    <div className="space-y-6 py-6">
      <div>
        <h2 className="font-semibold text-lg mb-4">Canais Conectados</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map(ch => {
            const Icon = channelIcons[ch.channel_type] || MessageCircle;
            const rs = reviewsByChannel[ch.id] || [];
            return (
              <Link key={ch.id} to={`/client/${clientId}/channels/${ch.id}`}>
                <Card className="p-5 hover:shadow-md transition-shadow cursor-pointer h-full">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="p-2 bg-primary/10 rounded-lg"><Icon className="w-4 h-4 text-primary" /></div>
                    <div><h3 className="font-semibold text-sm">{ch.channel_name}</h3><p className="text-xs text-muted-foreground">{typeLabel(ch.channel_type)}</p></div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div><span className="text-muted-foreground">Avaliações: </span><span className="font-medium">{rs.length}</span></div>
                    <div><span className="text-muted-foreground">Média: </span><span className="font-medium">{avg(rs)} ★</span></div>
                    <div><span className="text-muted-foreground">Respondidas: </span><span className="font-medium">{responded(rs)}</span></div>
                    <div><span className="text-muted-foreground">Pendentes: </span><span className="font-medium">{rs.length - responded(rs)}</span></div>
                  </div>
                  <p className="text-xs text-muted-foreground mt-3">Última avaliação: {lastDate(rs)}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}