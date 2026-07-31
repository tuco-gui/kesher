import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Users, Radio, Star, ArrowRight } from 'lucide-react';

export default function Home() {
  const [stats, setStats] = useState({ clients: 0, channels: 0, reviews: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [clients, channels] = await Promise.all([
          base44.entities.Client.list(),
          base44.entities.Channel.list(),
        ]);
        const connectedChannels = channels.filter(c => c.status === 'ativo');
        const reports = await Promise.all(
          connectedChannels.map(async channel => {
            const result = await base44.functions.invoke('getChannelReport', {
              client_id: channel.client_id,
              channel_id: channel.id,
            });
            return result.data?.reviews || [];
          }),
        );
        const uniqueReviews = new Set(reports.flat().map(review =>
          String(review.google_review_id || review.id).split('/').pop()
        ));
        setStats({
          clients: clients.length,
          channels: connectedChannels.length,
          reviews: uniqueReviews.size,
        });
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const cards = [
    { label: 'Total de Clientes', value: stats.clients, icon: Users, accent: 'bg-primary' },
    { label: 'Canais Conectados', value: stats.channels, icon: Radio, accent: 'bg-primary' },
    { label: 'Total de Avaliações', value: stats.reviews, icon: Star, accent: 'bg-emerald-600' },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight mb-1">Kesher</h1>
      <p className="text-muted-foreground mb-8">Hub de automações sociais para seus clientes e canais</p>

      <div className="grid gap-4 sm:grid-cols-3 mb-8">
        {cards.map(c => (
          <Card key={c.label} className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{c.label}</p>
                <p className="text-3xl font-bold mt-1">{loading ? '...' : c.value}</p>
              </div>
              <div className={`p-3 rounded-xl ${c.accent}`}><c.icon className="w-6 h-6 text-white" /></div>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex gap-3">
        <Button asChild><Link to="/clients">Ver Clientes <ArrowRight className="w-4 h-4 ml-2" /></Link></Button>
        <Button asChild variant="outline"><Link to="/dashboard">Ver Relatórios</Link></Button>
      </div>
    </div>
  );
}