import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Building2, Radio, BarChart3, ArrowRight } from 'lucide-react';

export default function Home() {
  const { user } = useAuth();
  const [stats, setStats] = useState({ businesses: 0, channels: 0 });
  const [agencyAdmin, setAgencyAdmin] = useState(user?.role === 'admin');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const response = await base44.functions.invoke('getAccessibleWorkspace');
        const workspace = response.data || {};
        setAgencyAdmin(workspace.agency_admin ?? user?.role === 'admin');
        const connectedChannels = (workspace.channels || []).filter(channel =>
          ['ativo', 'connected', 'active'].includes(String(channel.status || '').toLowerCase())
        );
        setStats({ businesses: (workspace.clients || []).length, channels: connectedChannels.length });
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [user]);

  const cards = [
    { label: 'Total de negócios', value: stats.businesses, icon: Building2, accent: 'bg-primary', href: '/clients' },
    { label: 'Canais conectados', value: stats.channels, icon: Radio, accent: 'bg-primary', href: '/clients' },
    { label: 'Relatórios', value: 'Abrir', icon: BarChart3, accent: 'bg-emerald-600', href: '/dashboard' },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight mb-1">Kesher</h1>
      <p className="text-muted-foreground mb-8">{agencyAdmin ? 'Hub de automações sociais para seus clientes e canais' : 'Visão geral dos seus negócios e canais conectados'}</p>

      <div className="grid gap-4 sm:grid-cols-3 mb-8">
        {cards.map(c => (
          <Link to={c.href} className="block">
            <Card className="p-6 h-full hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{c.label}</p>
                  <p className="text-3xl font-bold mt-1">{loading ? '...' : c.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${c.accent}`}><c.icon className="w-6 h-6 text-white" /></div>
              </div>
              <div className="text-xs text-muted-foreground mt-3">Acessar <ArrowRight className="inline w-3 h-3 ml-1" /></div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="flex gap-3">
        <Button asChild variant="outline"><Link to="/dashboard">Abrir relatórios</Link></Button>
      </div>
    </div>
  );
}