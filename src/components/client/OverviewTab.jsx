import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Star, MapPin, Instagram, Facebook, MessageCircle, Music, Youtube } from 'lucide-react';
import ReviewsTable from '@/components/business/ReviewsTable';

const channelIcons = { google_business: MapPin, instagram: Instagram, facebook_page: Facebook, messenger: MessageCircle, tiktok: Music, whatsapp: MessageCircle, youtube: Youtube };
const typeLabel = (t) => ({ google_business: 'Google Meu Negócio', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);

export default function OverviewTab({ clientId }) {
  const [channels, setChannels] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const chs = await base44.entities.Channel.filter({ client_id: clientId, status: 'ativo' });
        const revs = await base44.entities.Review.filter({ client_id: clientId }, '-created_date', 200);
        setChannels(chs);
        setReviews(revs);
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

  const reviewsByChannel = (chId) => reviews.filter(r => r.channel_id === chId);
  const avg = (rs) => rs.length ? (rs.reduce((s, r) => s + (r.rating || 0), 0) / rs.length).toFixed(1) : '0.0';
  const responded = (rs) => rs.filter(r => r.response_status === 'posted' || r.response_status === 'generated').length;
  const lastDate = (rs) => {
    if (!rs.length) return '—';
    const sorted = [...rs].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
    return new Date(sorted[0].created_date).toLocaleDateString('pt-BR');
  };

  return (
    <div className="space-y-6 py-6">
      <div>
        <h2 className="font-semibold text-lg mb-4">Canais Conectados</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map(ch => {
            const Icon = channelIcons[ch.channel_type] || MessageCircle;
            const rs = reviewsByChannel(ch.id);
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
      <div>
        <h2 className="font-semibold text-lg mb-4">Avaliações Recentes</h2>
        <div className="bg-card border rounded-xl p-6">
          {reviews.length === 0 ? <p className="text-sm text-muted-foreground text-center py-8">Nenhuma avaliação recebida.</p> : <ReviewsTable reviews={reviews.slice(0, 10)} />}
        </div>
      </div>
    </div>
  );
}