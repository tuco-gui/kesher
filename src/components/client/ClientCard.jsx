import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import StatusBadge from '@/components/business/StatusBadge';

const typeLabel = (t) => ({ google_business: 'Google Meu Negócio', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);

export default function ClientCard({ client, channels = [] }) {
  const activeChannels = channels.filter(ch => ch.status === 'ativo');
  return (
    <Link to={`/client/${client.id}`}>
      <Card className="p-5 hover:shadow-md transition-shadow cursor-pointer h-full">
        <div className="flex items-start justify-between mb-3">
          <h3 className="font-semibold pr-2">{client.name}</h3>
          <StatusBadge status={client.status} />
        </div>
        <div className="flex flex-wrap gap-1.5 min-h-[24px]">
          {activeChannels.length > 0 ? activeChannels.map(ch => (
            <span key={ch.id} className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-primary/10 text-primary">
              {ch.channel_name || typeLabel(ch.channel_type)}
            </span>
          )) : <span className="text-xs text-muted-foreground">Sem canais conectados</span>}
        </div>
      </Card>
    </Link>
  );
}