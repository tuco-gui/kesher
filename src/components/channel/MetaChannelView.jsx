import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  ArrowLeft,
  CheckCircle2,
  CircleDashed,
  Facebook,
  Instagram,
  MessageCircle,
  MessageSquare,
  ShieldCheck,
  Webhook,
} from 'lucide-react';

const channelMeta = {
  facebook_page: {
    label: 'Facebook',
    icon: Facebook,
    inboxTitle: 'Comentários da Página',
    inboxDescription: 'Os comentários aparecerão aqui quando a captura de eventos Meta estiver configurada.',
  },
  instagram: {
    label: 'Instagram',
    icon: Instagram,
    inboxTitle: 'Comentários e mensagens do Instagram',
    inboxDescription: 'O perfil está conectado. A próxima etapa é ativar a captura segura de comentários e mensagens.',
  },
  messenger: {
    label: 'Messenger',
    icon: MessageCircle,
    inboxTitle: 'Conversas do Messenger',
    inboxDescription: 'A Página está conectada. As conversas aparecerão após a assinatura dos eventos do Messenger.',
  },
};

function StatusItem({ complete, icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
      <div className={`mt-0.5 rounded-full p-1.5 ${complete ? 'bg-emerald-50 text-emerald-700' : 'bg-muted text-muted-foreground'}`}>
        {complete ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
      </div>
      <div>
        <p className="font-heading text-sm font-semibold">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

export default function MetaChannelView({ channel, client, onBack }) {
  const meta = channelMeta[channel.channel_type] || {
    label: channel.channel_type,
    icon: MessageSquare,
    inboxTitle: 'Atividade do canal',
    inboxDescription: 'Os eventos deste canal aparecerão aqui quando a captura estiver ativa.',
  };
  const Icon = meta.icon;
  const config = channel.config || {};
  const isConnected = channel.status === 'ativo' && Boolean(config.external_account_id);
  const hasSelectedAsset = channel.channel_type === 'instagram'
    ? Boolean(config.instagram_user_id)
    : Boolean(config.page_id);
  const identity = channel.channel_type === 'instagram'
    ? (config.instagram_username ? `@${config.instagram_username}` : 'Perfil não identificado')
    : (config.page_name || 'Página não identificada');

  return (
    <div className="space-y-6">
      <Button variant="ghost" onClick={onBack} className="-ml-2">
        <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
      </Button>

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <Icon className="h-6 w-6 text-primary" />
          </div>
          <div>
            <p className="kesher-eyebrow">Canal conectado</p>
            <h1 className="mt-1 text-2xl font-bold">{channel.channel_name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {meta.label}{client ? ` · ${client.name}` : ''}
            </p>
          </div>
        </div>
        <span className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
          isConnected
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-amber-200 bg-amber-50 text-amber-800'
        }`}>
          {isConnected ? <CheckCircle2 className="h-3.5 w-3.5" /> : <CircleDashed className="h-3.5 w-3.5" />}
          {isConnected ? 'Conectado' : 'Configuração incompleta'}
        </span>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Plataforma</p>
          <p className="mt-2 font-heading font-semibold">{meta.label}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {channel.channel_type === 'instagram' ? 'Perfil profissional' : 'Página vinculada'}
          </p>
          <p className="mt-2 truncate font-heading font-semibold">{identity}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Situação</p>
          <p className="mt-2 font-heading font-semibold">
            {isConnected ? 'Autorização preservada' : 'Revisão necessária'}
          </p>
        </Card>
      </div>

      <section>
        <div className="mb-3">
          <p className="kesher-eyebrow">Diagnóstico da integração</p>
          <h2 className="mt-1 text-lg font-bold">Etapas para receber interações</h2>
        </div>
        <div className="grid gap-3 lg:grid-cols-3">
          <StatusItem
            complete={isConnected}
            icon={ShieldCheck}
            title="Conta autorizada"
            description={isConnected ? 'A autorização e o canal foram preservados.' : 'A autorização Meta precisa ser revisada.'}
          />
          <StatusItem
            complete={hasSelectedAsset}
            icon={Icon}
            title="Ativo selecionado"
            description={hasSelectedAsset ? identity : 'Selecione a Página ou o perfil profissional deste canal.'}
          />
          <StatusItem
            complete={false}
            icon={Webhook}
            title="Eventos e caixa de entrada"
            description="A captura de comentários e mensagens ainda precisa ser ativada e validada."
          />
        </div>
      </section>

      <Card className="border-dashed p-8 text-center sm:p-12">
        <div className="flex flex-col items-center gap-3">
          <div className="rounded-full bg-muted p-3">
            <MessageSquare className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="text-lg font-semibold">{meta.inboxTitle}</h2>
          <p className="max-w-lg text-sm leading-relaxed text-muted-foreground">{meta.inboxDescription}</p>
          <div className="mt-2 rounded-lg border bg-muted/40 px-4 py-3 text-left text-xs text-muted-foreground">
            Nenhuma resposta automática será enviada até a caixa de entrada ser validada e a automação ser aprovada.
          </div>
        </div>
      </Card>
    </div>
  );
}
