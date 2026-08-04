import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Star, CheckCircle, Clock, TrendingUp, ThumbsUp, ThumbsDown, Minus } from 'lucide-react';
import StatCard from '@/components/business/StatCard';
import RatingChart from '@/components/client/RatingChart';
import ReviewsTable from '@/components/business/ReviewsTable';

export default function ReviewReport({ clientId, channelId, fromDate, toDate }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const result = await base44.functions.invoke('getChannelReport', {
          client_id: clientId,
          channel_id: channelId,
          from_date: fromDate || null,
          to_date: toDate || null,
        });
        setReviews(result.data?.reviews || []);
      } catch (e) { console.error(e); setReviews([]); }
      setLoading(false);
    })();
  }, [clientId, channelId, fromDate, toDate]);

  const inRange = (d) => {
    if (!d || (!fromDate && !toDate)) return true;
    const date = new Date(d);
    if (fromDate && date < new Date(fromDate)) return false;
    if (toDate && date > new Date(toDate + 'T23:59:59')) return false;
    return true;
  };

  const filtered = reviews.filter(r => inRange(r.reviewed_at || r.review_date || r.created_date));
  const total = filtered.length;
  const avg = total ? (filtered.reduce((s, r) => s + (r.rating || 0), 0) / total).toFixed(1) : '0.0';
  const responded = filtered.filter(r => ['respondida', 'posted', 'generated'].includes(r.response_status)).length;
  const pending = filtered.filter(r => ['pendente', 'pending', 'failed'].includes(r.response_status)).length;
  const positive = filtered.filter(r => r.rating >= 4).length;
  const neutral = filtered.filter(r => r.rating === 3).length;
  const negative = filtered.filter(r => r.rating <= 2).length;
  const dist = [1, 2, 3, 4, 5].map(s => ({ star: s, count: filtered.filter(r => r.rating === s).length }));

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando avaliações...</div>;
  if (total === 0) return <Card className="p-12 text-center text-muted-foreground">Nenhuma avaliação encontrada para os filtros selecionados.</Card>;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard icon={Star} label="Total" value={total} accentClass="bg-primary" />
        <StatCard icon={TrendingUp} label="Média" value={avg} accentClass="bg-primary" />
        <StatCard icon={CheckCircle} label="Respondidas" value={responded} accentClass="bg-emerald-600" />
        <StatCard icon={Clock} label="Pendentes" value={pending} accentClass="bg-amber-500" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3 mb-6">
        <Card className="p-6"><div className="flex items-center gap-2"><ThumbsUp className="w-5 h-5 text-emerald-600" /><div><p className="text-2xl font-bold">{positive}</p><p className="text-xs text-muted-foreground">Positivas (≥4)</p></div></div></Card>
        <Card className="p-6"><div className="flex items-center gap-2"><Minus className="w-5 h-5 text-amber-500" /><div><p className="text-2xl font-bold">{neutral}</p><p className="text-xs text-muted-foreground">Neutras (=3)</p></div></div></Card>
        <Card className="p-6"><div className="flex items-center gap-2"><ThumbsDown className="w-5 h-5 text-red-600" /><div><p className="text-2xl font-bold">{negative}</p><p className="text-xs text-muted-foreground">Negativas (≤2)</p></div></div></Card>
      </div>
      <Card className="p-6 mb-6"><h3 className="font-semibold mb-4">Distribuição de Estrelas</h3><RatingChart distribution={dist} /></Card>
      <Card className="p-6"><h3 className="font-semibold mb-4">Avaliações</h3><ReviewsTable reviews={filtered} /></Card>
    </>
  );
}