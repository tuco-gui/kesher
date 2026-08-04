import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import CampaignStats from '@/components/automation/CampaignStats';
import ChannelPerformanceCard from '@/components/automation/ChannelPerformanceCard';
import { Card } from '@/components/ui/card';

export default function Automations() {
  const [loading, setLoading] = useState(true);
  const [channels, setChannels] = useState([]);
  const [metricsByChannel, setMetricsByChannel] = useState({});
  const [automationsByChannel, setAutomationsByChannel] = useState({});

  useEffect(() => {
    (async () => {
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const data = workspace.data || {};
        const activeChannels = (data.channels || []).filter((c) =>
          ['ativo', 'connected', 'active'].includes(String(c.status || '').toLowerCase())
        );
        const automations = data.automations || [];
        const autoByChannel = {};
        automations.forEach((a) => {
          if (a.status === 'ativa') autoByChannel[a.channel_id] = (autoByChannel[a.channel_id] || 0) + 1;
        });

        const [commentsRes, messagesRes, reviewsRes] = await Promise.allSettled([
          base44.entities.MetaComment.list('-created_date', 1000),
          base44.entities.MetaMessage.list('-created_date', 1000),
          base44.entities.Review.list('-created_date', 1000),
        ]);
        const comments = commentsRes.status === 'fulfilled' ? commentsRes.value : [];
        const messages = messagesRes.status === 'fulfilled' ? messagesRes.value : [];
        const reviews = reviewsRes.status === 'fulfilled' ? reviewsRes.value : [];

        const metrics = {};
        activeChannels.forEach((c) => { metrics[c.id] = { interactions: 0, responses: 0 }; });
        comments.forEach((cm) => {
          if (metrics[cm.channel_id]) { metrics[cm.channel_id].interactions += 1; if (cm.status === 'replied') metrics[cm.channel_id].responses += 1; }
        });
        messages.forEach((m) => {
          if (metrics[m.channel_id]) { if (m.direction === 'inbound') metrics[m.channel_id].interactions += 1; if (m.direction === 'outbound') metrics[m.channel_id].responses += 1; }
        });
        reviews.forEach((r) => {
          if (metrics[r.channel_id]) { metrics[r.channel_id].interactions += 1; if (['posted', 'generated', 'respondida'].includes(r.response_status)) metrics[r.channel_id].responses += 1; }
        });

        setChannels(activeChannels);
        setMetricsByChannel(metrics);
        setAutomationsByChannel(autoByChannel);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const totalInteractions = Object.values(metricsByChannel).reduce((s, m) => s + m.interactions, 0);
  const totalResponses = Object.values(metricsByChannel).reduce((s, m) => s + m.responses, 0);
  const avgConversion = totalInteractions ? Math.round((totalResponses / totalInteractions) * 100) : 0;

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight mb-1">Automações de campanhas</h1>
      <p className="text-muted-foreground mb-8">Desempenho por canal ativo: interações recebidas, respostas enviadas e taxa de conversão</p>

      <CampaignStats
        totalInteractions={totalInteractions}
        totalResponses={totalResponses}
        avgConversion={avgConversion}
        activeChannels={channels.length}
      />

      <h2 className="font-semibold text-lg mt-8 mb-4">Desempenho por canal</h2>
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando métricas...</div>
      ) : channels.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          Nenhum canal ativo encontrado. Conecte canais na aba Canais de uma conta para acompanhar o desempenho das campanhas.
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map((c) => (
            <ChannelPerformanceCard
              key={c.id}
              channel={c}
              metrics={metricsByChannel[c.id] || { interactions: 0, responses: 0 }}
              automationsCount={automationsByChannel[c.id] || 0}
            />
          ))}
        </div>
      )}
    </div>
  );
}