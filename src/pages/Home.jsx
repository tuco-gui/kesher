import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Users, Plug, BarChart3, Settings } from 'lucide-react';

const cards = [
  { label: 'Clientes', desc: 'Gerencie seus clientes e canais', to: '/clients', icon: Users, accent: 'bg-primary' },
  { label: 'Integrações', desc: 'Configurações globais de API', to: '/integrations', icon: Plug, accent: 'bg-blue-600' },
  { label: 'Relatórios', desc: 'Métricas e avaliações', to: '/dashboard', icon: BarChart3, accent: 'bg-emerald-600' },
  { label: 'Configurações', desc: 'Preferências da conta', to: '/settings', icon: Settings, accent: 'bg-slate-600' },
];

export default function Home() {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Painel</h1>
      <p className="text-muted-foreground mb-8">Bem-vindo ao Review Manager</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(c => (
          <Link key={c.to} to={c.to}>
            <Card className="p-6 hover:shadow-md transition-shadow cursor-pointer h-full">
              <div className={`p-3 rounded-xl ${c.accent} w-fit mb-4`}><c.icon className="w-6 h-6 text-white" /></div>
              <h3 className="font-semibold text-lg">{c.label}</h3>
              <p className="text-sm text-muted-foreground mt-1">{c.desc}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}