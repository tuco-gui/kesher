import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { MapPin, Instagram, Facebook, MessageCircle, Music, Youtube } from 'lucide-react';
import StatusBadge from '@/components/business/StatusBadge';

const channelIcons = {
  google_business: MapPin,
  instagram: Instagram,
  facebook_page: Facebook,
  messenger: MessageCircle,
  tiktok: Music,
  whatsapp: MessageCircle,
  youtube: Youtube,
};

export default function ClientCard({ client, channels = [], reviewCount = 0 }) {
  return (
    <Link to={`/client/${client.id}`}>
      <Card className="p-5 hover:shadow-md transition-shadow cursor-pointer h-full">
        <div className="flex items-start justify-between mb-3">
          <h3 className="font-semibold pr-2">{client.name}</h3>
          <StatusBadge status={client.status} />
        </div>
        <div className="flex items-center gap-2 mb-3 min-h-[20px]">
          {channels.length > 0 ? channels.map(ch => {
            const Icon = channelIcons[ch.channel_type] || MessageCircle;
            return <Icon key={ch.id} className="w-4 h-4 text-muted-foreground" />;
          }) : <span className="text-xs text-muted-foreground">Sem canais conectados</span>}
        </div>
        <p className="text-sm text-muted-foreground">{reviewCount} avaliações</p>
      </Card>
    </Link>
  );
}