import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Facebook, Instagram, MessageCircle, MessageSquare, CheckCircle } from 'lucide-react';

const typeLabel = (t) => ({ facebook_page: 'Facebook', instagram: 'Instagram', messenger: 'Messenger' }[t] || t);
const typeIcon = (t) => ({ facebook_page: Facebook, instagram: Instagram, messenger: MessageCircle }[t] || MessageSquare);

export default function MetaChannelView({ channel, client, onBack }) {
  const Icon = typeIcon(channel.channel_type);
  const config = channel.config || {};

  const emptyTitle =
    channel.channel_type === 'instagram' ? 'Comentários e mensagens do Instagram'
    : channel.channel_type === 'messenger' ? 'Conversas do Messenger'
    : 'Comentários e mensagens da Página';

  const emptyDesc =
    channel.channel_type === 'instagram'
      ? 'Os comentários e mensagens diretas do Instagram aparecerão aqui assim que a automação estiver ativa.'
      : channel.channel_type === 'messenger'
        ? 'As conversas recebidas pelo Messenger desta Página aparecerão aqui automaticamente.'
        : 'Os comentários nas publicações da Página do Facebook aparecerão aqui automaticamente.';

  return (
    <div>
      {onBack && (
        <Button variant="ghost" onClick={onBack} className="mb-4 -ml-2">
          <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
        </Button>
      )}

      <div className="mb-6 flex items-start gap-3">
        <div className="p-2.5 bg-primary/10 rounded-lg">
          <Icon className="w-5 h-5 text-primary" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{channel.channel_name}</h1>
          <p className="text-muted-foreground">{typeLabel(channel.channel_type)}{client ? ` · ${client.name}` : ''}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mb-6">
        <Card className="p-5">
          <p className="text-xs text-muted-foreground mb-1">Tipo de canal</p>
          <p className="font-semibold">{typeLabel(channel.channel_type)}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground mb-1">
            {channel.channel_type === 'instagram' ? 'Usuário Instagram' : 'Página do Facebook'}
          </p>
          <p className="font-semibold truncate">
            {channel.channel_type === 'instagram'
              ? (config.instagram_username ? `@${config.instagram_username}` : '—')
              : (config.page_name || '—')}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs text-muted-foreground mb-1">Status</p>
          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${channel.status === 'ativo' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
            <CheckCircle className="w-3 h-3" /> {channel.status}
          </span>
        </Card>
      </div>

      <Card className="p-12 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="p-3 bg-muted rounded-full">
            <MessageSquare className="w-6 h-6 text-muted-foreground" />
          </div>
          <h3 className="font-semibold text-lg">{emptyTitle}</h3>
          <p className="text-sm text-muted-foreground max-w-md">{emptyDesc}</p>
        </div>
      </Card>
    </div>
  );
}