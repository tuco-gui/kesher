import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Facebook,
  Instagram,
  Loader2,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from 'lucide-react';

const channelMeta = {
  facebook_page: {
    label: 'Facebook',
    icon: Facebook,
    reportTitle: 'Desempenho da Página',
  },
  instagram: {
    label: 'Instagram',
    icon: Instagram,
    reportTitle: 'Desempenho e Direct do Instagram',
  },
  messenger: {
    label: 'Messenger',
    icon: MessageCircle,
    reportTitle: 'Conversas do Messenger',
  },
};

const metricLabels = {
  posts: 'Publicações',
  followers: 'Seguidores',
  comments: 'Comentários',
  engagement: 'Engajamentos',
  conversations: 'Conversas',
  messages: 'Mensagens',
};

function MetricCard({ label, value }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 font-heading text-2xl font-bold">{value ?? '—'}</p>
    </Card>
  );
}

export default function MetaChannelView({ channel, client, onBack, onCreateAutomation }) {
  const [report, setReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [reportError, setReportError] = useState('');
  const [inboxError, setInboxError] = useState('');
  const [inbox, setInbox] = useState({ comments: [], messages: [], conversations: [] });

  const meta = channelMeta[channel.channel_type] || {
    label: channel.channel_type,
    icon: MessageSquare,
    reportTitle: 'Relatório do canal',
  };
  const Icon = meta.icon;
  const config = channel.config || {};
  const identity = channel.channel_type === 'instagram'
    ? (config.instagram_username ? `@${config.instagram_username}` : 'Perfil não identificado')
    : (config.page_name || 'Página não identificada');

  const loadReport = async () => {
    setLoadingReport(true);
    setReportError('');
    setInboxError('');

    const [reportResult, inboxResult] = await Promise.allSettled([
      base44.functions.invoke('getMetaChannelReport', { channel_id: channel.id }),
      base44.functions.invoke('getMetaInbox', { channel_id: channel.id }),
    ]);

    if (reportResult.status === 'fulfilled' && !reportResult.value.data?.error) {
      setReport(reportResult.value.data || {});
    } else {
      const error = reportResult.status === 'rejected' ? reportResult.reason : reportResult.value.data;
      const details = error?.response?.data || error?.data || error || {};
      setReportError(details.error || error?.message || 'Não foi possível atualizar o relatório deste canal. Os últimos dados válidos foram preservados.');
    }

    if (inboxResult.status === 'fulfilled' && !inboxResult.value.data?.error) {
      setInbox(inboxResult.value.data || { comments: [], messages: [], conversations: [] });
    } else {
      const error = inboxResult.status === 'rejected' ? inboxResult.reason : inboxResult.value.data;
      const details = error?.response?.data || error?.data || error || {};
      setInboxError(details.error || error?.message || 'Não foi possível atualizar as interações. Os últimos eventos válidos foram preservados.');
    }

    setLoadingReport(false);
  };

  useEffect(() => {
    loadReport();
  }, [channel.id]);

  const metrics = Object.entries(report?.metrics || {}).filter(([, value]) => value !== null && value !== undefined);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" onClick={onBack} className="-ml-2">
          <ArrowLeft className="mr-2 h-4 w-4" /> Voltar
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={loadReport} disabled={loadingReport}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loadingReport ? 'animate-spin' : ''}`} />
            {loadingReport ? 'Sincronizando...' : 'Sincronizar canal'}
          </Button>
          <Button onClick={onCreateAutomation}>
            <Sparkles className="mr-2 h-4 w-4" /> Nova automação
          </Button>
        </div>
      </div>

      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-3">
            <Icon className="h-6 w-6 text-primary" />
          </div>
          <div>
            <p className="kesher-eyebrow">{meta.label}</p>
            <h1 className="mt-1 text-2xl font-bold">{channel.channel_name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {identity}{client ? ` · Cliente: ${client.name}` : ''}
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> {channel.status}
        </span>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="kesher-eyebrow">Relatório do canal</p>
            <h2 className="mt-1 text-xl font-bold">{meta.reportTitle}</h2>
            {report?.period_label && <p className="mt-1 text-xs text-muted-foreground">Período: {report.period_label}</p>}
          </div>
          <Button variant="outline" size="sm" onClick={loadReport} disabled={loadingReport}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loadingReport ? 'animate-spin' : ''}`} />
            Atualizar relatório
          </Button>
        </div>

        {loadingReport && !report ? (
          <Card className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" /> Consultando dados da Meta...
          </Card>
        ) : reportError && !report ? (
          <Card className="border-amber-200 bg-amber-50 p-5 text-amber-900">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <h3 className="font-semibold">Relatório indisponível</h3>
                <p className="mt-1 text-sm">{reportError}</p>
                <p className="mt-2 text-xs">Reconecte a integração Meta e confirme as permissões específicas deste canal.</p>
              </div>
            </div>
          </Card>
        ) : (
          <>
            {reportError && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {reportError}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {metrics.map(([key, value]) => (
                <MetricCard key={key} label={metricLabels[key] || key} value={value} />
              ))}
            </div>

            {(report?.notices || []).map((notice) => (
              <div key={notice} className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {notice}
              </div>
            ))}

            <Card className="mt-4 overflow-hidden">
              <div className="border-b px-5 py-4">
                <h3 className="font-heading font-semibold">
                  {channel.channel_type === 'messenger' ? 'Conversas recentes' : 'Conteúdo recente'}
                </h3>
              </div>
              {(report?.items || []).length ? (
                <div className="divide-y">
                  {report.items.map((item) => (
                    <div key={item.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{item.text}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.occurred_at ? new Date(item.occurred_at).toLocaleString('pt-BR') : 'Data não informada'}
                        </p>
                      </div>
                      <div className="flex gap-3 text-xs text-muted-foreground">
                        {item.comments !== undefined && <span>{item.comments} comentários</span>}
                        {item.reactions !== undefined && <span>{item.reactions} reações</span>}
                        {item.messages !== undefined && <span>{item.messages} mensagens</span>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-3 p-10 text-center">
                  <BarChart3 className="h-7 w-7 text-muted-foreground" />
                  <p className="text-sm font-medium">Nenhum dado retornado neste período.</p>
                  <p className="max-w-md text-xs text-muted-foreground">
                    Isso pode indicar ausência real de atividade ou uma permissão específica ainda não concedida.
                  </p>
                </div>
              )}
            </Card>
          </>
        )}
      </section>

      <section>
        <div className="mb-3">
          <p className="kesher-eyebrow">Caixa de entrada</p>
          <h2 className="mt-1 text-xl font-bold">Interações recebidas pelo Kesher</h2>
          <p className="mt-1 text-sm text-muted-foreground">Comentários e mensagens recebidos pelo webhook aparecerão aqui com o estado da resposta automática.</p>
        </div>
        {inboxError && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {inboxError}
          </div>
        )}
        <Card className="overflow-hidden">
          {[...(inbox.comments || []).map((item) => ({ ...item, kind: 'comment', direction: 'inbound' })), ...(inbox.messages || []).map((item) => ({ ...item, kind: 'message' }))]
            .sort((a, b) => new Date(b.occurred_at || 0) - new Date(a.occurred_at || 0))
            .slice(0, 50)
            .map((item) => (
              <div key={`${item.kind}-${item.id}`} className="border-b px-5 py-4 last:border-b-0">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">{item.kind === 'comment' ? 'Comentário' : item.direction === 'outbound' ? 'Resposta enviada' : 'Mensagem recebida'}</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm">{item.text || 'Sem texto'}</p>
                    {item.reply_text && <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-sm"><strong>Resposta:</strong> {item.reply_text}</p>}
                    {item.error && <p className="mt-2 text-xs text-destructive">{item.error}</p>}
                  </div>
                  <div className="text-right text-xs text-muted-foreground">
                    <span className="rounded-full border px-2 py-0.5">{item.status}</span>
                    <p className="mt-2">{item.occurred_at ? new Date(item.occurred_at).toLocaleString('pt-BR') : ''}</p>
                  </div>
                </div>
              </div>
            ))}
          {!(inbox.comments || []).length && !(inbox.messages || []).length && (
            <div className="p-10 text-center text-sm text-muted-foreground">Nenhum evento recebido pelo webhook ainda.</div>
          )}
        </Card>
      </section>
    </div>
  );
}