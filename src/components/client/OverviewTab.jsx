import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Star, CheckCircle, Clock, TrendingUp } from 'lucide-react';
import PeriodSelector from './PeriodSelector';
import RatingChart from './RatingChart';
import StatCard from '@/components/business/StatCard';

export default function OverviewTab({ clientId }) {
  const [period, setPeriod] = useState('30d');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const resp = await base44.functions.invoke('getChannelReport', { client_id: clientId, period });
        setReport(resp.data);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [clientId, period]);

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando relatório...</div>;

  return (
    <div className="space-y-6 py-6">
      <PeriodSelector value={period} onChange={setPeriod} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Star} label="Total de Avaliações" value={report?.total || 0} accentClass="bg-primary" />
        <StatCard icon={CheckCircle} label="Respondidas" value={report?.responded || 0} accentClass="bg-emerald-600" />
        <StatCard icon={Clock} label="Não Respondidas" value={report?.unresponded || 0} accentClass="bg-amber-500" />
        <StatCard icon={TrendingUp} label="Média de Estrelas" value={report?.avg_rating || '0.0'} accentClass="bg-blue-600" />
      </div>
      <Card className="p-6">
        <h3 className="font-semibold mb-4">Distribuição de Notas</h3>
        <RatingChart distribution={report?.distribution || []} />
      </Card>
      {(report?.insights?.top_compliments?.length > 0 || report?.insights?.top_complaints?.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="p-6">
            <h3 className="font-semibold mb-3 text-emerald-700">Principais Elogios</h3>
            <ul className="space-y-2">
              {(report.insights.top_compliments || []).map((c, i) => <li key={i} className="text-sm">• {c}</li>)}
            </ul>
          </Card>
          <Card className="p-6">
            <h3 className="font-semibold mb-3 text-red-700">Principais Reclamações</h3>
            <ul className="space-y-2">
              {(report.insights.top_complaints || []).map((c, i) => <li key={i} className="text-sm">• {c}</li>)}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}