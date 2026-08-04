import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Zap } from 'lucide-react';

const statusBadge = {
  ativo: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  connected: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pausado: 'bg-amber-50 text-amber-700 border-amber-200',
  inativo: 'bg-slate-50 text-slate-600 border-slate-200',
};

const typeLabels = {
  google_business: 'Google Meu Negócio',
  instagram: 'Instagram',
  facebook_page: 'Facebook',
  messenger: 'Messenger',
  whatsapp: 'WhatsApp',
  tiktok: 'TikTok',
  youtube: 'YouTube',
};

export default function ChannelPerformanceCard({ channel, metrics, automationsCount }) {
  const conversion = metrics.interactions ? Math.round((metrics.responses / metrics.interactions) * 100) : 0;
  const badgeClass = statusBadge[channel.status] || statusBadge.inativo;
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="font-semibold">{channel.channel_name || typeLabels[channel.channel_type] || channel.channel_type}</h3>
          <p className="text-xs text-muted-foreground">{typeLabels[channel.channel_type] || channel.channel_type}</p>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${badgeClass}`}>{channel.status}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center mb-4">
        <div><p className="text-2xl font-bold">{metrics.interactions}</p><p className="text-xs text-muted-foreground">Interações</p></div>
        <div><p className="text-2xl font-bold">{metrics.responses}</p><p className="text-xs text-muted-foreground">Respostas</p></div>
        <div><p className="text-2xl font-bold text-primary">{conversion}%</p><p className="text-xs text-muted-foreground">Conversão</p></div>
      </div>
      <Progress value={conversion} className="h-2 mb-3" />
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Zap className="w-3.5 h-3.5" /> {automationsCount} automação(ões) ativa(s)
      </div>
    </Card>
  );
}