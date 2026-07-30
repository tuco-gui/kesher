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
        const [clients, channels, reviews] = await Promise.all([
          base44.entities.Client.list(),
          base44.entities.Channel.list(),
          base44.entities.Review.list(),
        ]);
        setStats({
          clients: clients.length,
          channels: channels.filter(c => c.status === 'ativo').length,
          reviews: reviews.length,
        });
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const cards = [
    { label: 'Total de Clientes', value: stats.clients, icon: Users, accent: 'bg-primary' },
    { label: 'Canais Conectados', value: stats.channels, icon: Radio, accent: 'bg-blue-600' },
    { label: 'Total de Avaliações', value: stats.reviews, icon: Star, accent: 'bg-emerald-600' },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight mb-1">ReviewFlow Pro</h1>
      <p className="text-muted-foreground mb-8">Gerencie avaliações e respostas automáticas dos seus clientes</p>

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