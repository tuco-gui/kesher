import { Card } from '@/components/ui/card';
import { Users, Send, TrendingUp, Radio } from 'lucide-react';

export default function CampaignStats({ totalInteractions, totalResponses, avgConversion, activeChannels }) {
  const cards = [
    { label: 'Interações', value: totalInteractions, icon: Users, accent: 'bg-primary' },
    { label: 'Respostas enviadas', value: totalResponses, icon: Send, accent: 'bg-emerald-600' },
    { label: 'Taxa de conversão', value: `${avgConversion}%`, icon: TrendingUp, accent: 'bg-emerald-600' },
    { label: 'Canais ativos', value: activeChannels, icon: Radio, accent: 'bg-primary' },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((c) => (
        <Card key={c.label} className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-muted-foreground">{c.label}</p>
              <p className="text-3xl font-bold mt-1">{c.value}</p>
            </div>
            <div className={`p-3 rounded-xl ${c.accent}`}><c.icon className="w-6 h-6 text-white" /></div>
          </div>
        </Card>
      ))}
    </div>
  );
}