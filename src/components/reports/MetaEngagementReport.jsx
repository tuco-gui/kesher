import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RefreshCw, MessageCircle, MessageSquare, Users, TrendingUp, CheckCircle2, Clock, Loader2, BarChart3 } from 'lucide-react';
import StatCard from '@/components/business/StatCard';
import AutomationPerformance from '@/components/reports/AutomationPerformance';

const metricLabels = {
  posts: 'Publicações',
  followers: 'Seguidores',
  comments: 'Comentários',
  engagement: 'Engajamentos',
  conversations: 'Conversas',
  messages: 'Mensagens',
};

const metricIcons = {
  posts: BarChart3,
  followers: Users,
  comments: MessageCircle,
  engagement: TrendingUp,
  conversations: MessageSquare,
  messages: MessageSquare,
};

export default function MetaEngagementReport({ channel, client, fromDate, toDate }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [comments, setComments] = useState([]);
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [automations, setAutomations] = useState([]);

  const inRange = (d) => {
    if (!d || (!fromDate && !toDate)) return true;
    const date = new Date(d);
    if (fromDate && date < new Date(fromDate)) return false;
    if (toDate && date > new Date(toDate + 'T23:59:59')) return false;
    return true;
  };

  const load = async () => {
    setLoading(true);
    setError('');
    const [reportRes, commentsRes, messagesRes, convRes, autoRes] = await Promise.allSettled([
      base44.functions.invoke('getMetaChannelReport', { channel_id: channel.id }),
      base44.entities.MetaComment.filter({ channel_id: channel.id }, '-occurred_at', 500),
      base44.entities.MetaMessage.filter({ channel_id: channel.id }, '-occurred_at', 500),
      base44.entities.MetaConversation.filter({ channel_id: channel.id }, '-last_message_at', 500),
      base44.entities.Automation.filter({ channel_id: channel.id }, '-created_date', 100),
    ]);

    if (reportRes.status === 'fulfilled' && !reportRes.value.data?.error) {
      setReport(reportRes.value.data || {});
    } else {
      const err = reportRes.status === 'rejected' ? reportRes.reason : reportRes.value.data;
      setError(err?.response?.data?.error || err?.data?.error || err?.message || 'Não foi possível carregar o relatório de engajamento.');
    }
    if (commentsRes.status === 'fulfilled') setComments(commentsRes.value || []);
    if (messagesRes.status === 'fulfilled') setMessages(messagesRes.value || []);
    if (convRes.status === 'fulfilled') setConversations(convRes.value || []);
    if (autoRes.status === 'fulfilled') setAutomations(autoRes.value || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [channel.id]);

  const fComments = comments.filter(c => inRange(c.occurred_at || c.created_date));
  const fMessages = messages.filter(m => inRange(m.occurred_at || m.created_date));
  const fConversations = conversations.filter(c => inRange(c.last_message_at || c.created_date));

  const commentsReceived = fComments.length;
  const commentsReplied = fComments.filter(c => c.status === 'replied').length;
  const commentsPending = fComments.filter(c => ['received', 'draft', 'queued'].includes(c.status)).length;
  const messagesInbound = fMessages.filter(m => m.direction === 'inbound').length;
  const messagesOutbound = fMessages.filter(m => m.direction === 'outbound').length;
  const activeConv = fConversations.filter(c => c.status === 'open').length;
  const closedConv = fConversations.filter(c => c.status === 'closed').length;

  const totalInteractions = commentsReceived + messagesInbound;
  const totalReplied = commentsReplied + messagesOutbound;
  const responseRate = totalInteractions ? Math.round((totalReplied / totalInteractions) * 100) : 0;

  const autoMap = new Map(automations.map(a => [a.id, a]));
  const autoStats = new Map();
  const tally = (autoId, field) => {
    if (!autoId) autoId = 'manual';
    if (!autoStats.has(autoId)) autoStats.set(autoId, { received: 0, replied: 0, failed: 0 });
    autoStats.get(autoId)[field]++;
  };
  fComments.forEach(c => {
    tally(c.automation_id, 'received');
    if (c.status === 'replied') tally(c.automation_id, 'replied');
    if (c.status === 'failed') tally(c.automation_id, 'failed');
  });
  fMessages.forEach(m => {
    tally(m.automation_id, 'received');
    if (m.status === 'sent') tally(m.automation_id, 'replied');
    if (m.status === 'failed') tally(m.automation_id, 'failed');
  });
  const automationRows = [...autoStats.entries()].map(([id, s]) => {
    const a = autoMap.get(id) || {};
    return {
      id,
      name: a.name || (id === 'manual' ? 'Sem automação (manual)' : 'Automação removida'),
      type: a.automation_type,
      status: a.status,
      ...s,
      rate: s.received ? Math.round((s.replied / s.received) * 100) : 0,
    };
  }).sort((a, b) => b.received - a.received);

  const metrics = Object.entries(report?.metrics || {}).filter(([, v]) => v !== null && v !== undefined);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Relatório de Engajamento</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {channel.channel_name}{client ? ` · ${client.name}` : ''}{report?.period_label ? ` · ${report.period_label}` : ''}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Atualizar
        </Button>
      </div>

      {loading && !report ? (
        <Card className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Consultando dados de engajamento...
        </Card>
      ) : (
        <>
          {error && !report && (
            <Card className="border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">{error}</Card>
          )}

          {/* Métricas do canal (Meta API) */}
          {metrics.length > 0 && (
            <div>
              <p className="kesher-eyebrow mb-3">Métricas do canal</p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {metrics.map(([key, value]) => {
                  const Icon = metricIcons[key] || BarChart3;
                  return <StatCard key={key} icon={Icon} label={metricLabels[key] || key} value={value} accentClass="bg-primary" />;
                })}
              </div>
            </div>
          )}

          {/* Resumo de interações recebidas pelo Kesher */}
          <div>
            <p className="kesher-eyebrow mb-3">Interações recebidas</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard icon={MessageCircle} label="Comentários recebidos" value={commentsReceived} accentClass="bg-primary" />
              <StatCard icon={CheckCircle2} label="Comentários respondidos" value={commentsReplied} accentClass="bg-emerald-600" />
              <StatCard icon={Clock} label="Comentários pendentes" value={commentsPending} accentClass="bg-amber-500" />
              <StatCard icon={MessageSquare} label="Mensagens (recebidas / enviadas)" value={`${messagesInbound} / ${messagesOutbound}`} accentClass="bg-primary" />
            </div>
          </div>

          {/* Conversas */}
          <div>
            <p className="kesher-eyebrow mb-3">Conversas</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card className="p-6"><div className="flex items-center gap-2"><MessageSquare className="w-5 h-5 text-primary" /><div><p className="text-2xl font-bold">{fConversations.length}</p><p className="text-xs text-muted-foreground">Total</p></div></div></Card>
              <Card className="p-6"><div className="flex items-center gap-2"><Clock className="w-5 h-5 text-amber-500" /><div><p className="text-2xl font-bold">{activeConv}</p><p className="text-xs text-muted-foreground">Ativas</p></div></div></Card>
              <Card className="p-6"><div className="flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-emerald-600" /><div><p className="text-2xl font-bold">{closedConv}</p><p className="text-xs text-muted-foreground">Encerradas</p></div></div></Card>
            </div>
          </div>

          {/* Performance por automação */}
          <div>
            <p className="kesher-eyebrow mb-3">Automações e campanhas</p>
            <AutomationPerformance
              rows={automationRows}
              totalInteractions={totalInteractions}
              totalReplied={totalReplied}
              responseRate={responseRate}
            />
          </div>
        </>
      )}
    </div>
  );
}