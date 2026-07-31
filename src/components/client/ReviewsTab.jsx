import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import PeriodSelector from './PeriodSelector';
import ReviewsTable from '@/components/business/ReviewsTable';

export default function ReviewsTab({ clientId }) {
  const [period, setPeriod] = useState('total');
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      const channels = (workspace.data?.channels || []).filter(channel => channel.client_id === clientId);
      const reports = await Promise.all(
        channels.map(async channel => {
          const result = await base44.functions.invoke('getChannelReport', {
            client_id: clientId,
            channel_id: channel.id,
          });
          return result.data?.reviews || [];
        }),
      );
      const unique = new Map();
      reports.flat().forEach(review => {
        const key = String(review.google_review_id || review.id).split('/').pop();
        if (!unique.has(key)) unique.set(key, review);
      });
      const canonicalReviews = Array.from(unique.values());
      const now = new Date();
      let filtered = canonicalReviews;

      if (period === 'today') {
        const todayStr = now.toDateString();
        filtered = canonicalReviews.filter(r => {
          const value = r.reviewed_at || r.review_date || r.created_date;
          return value && new Date(value).toDateString() === todayStr;
        });
      } else if (period === '7d') {
        const cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        filtered = canonicalReviews.filter(r => {
          const value = r.reviewed_at || r.review_date || r.created_date;
          return value && new Date(value) >= cutoff;
        });
      } else if (period === '15d') {
        const cutoff = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);
        filtered = canonicalReviews.filter(r => {
          const value = r.reviewed_at || r.review_date || r.created_date;
          return value && new Date(value) >= cutoff;
        });
      } else if (period === '30d') {
        const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        filtered = canonicalReviews.filter(r => {
          const value = r.reviewed_at || r.review_date || r.created_date;
          return value && new Date(value) >= cutoff;
        });
      }
      setReviews(filtered);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId, period]);

  return (
    <div className="py-6">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <h2 className="font-semibold text-lg">Avaliações</h2>
        <div className="flex items-center gap-3">
          <PeriodSelector value={period} onChange={setPeriod} />
          <Button asChild variant="outline" size="sm">
            <Link to={`/client/${clientId}/reviews/new`}><Plus className="w-4 h-4 mr-1.5" /> Nova</Link>
          </Button>
        </div>
      </div>
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando avaliações...</div>
      ) : (
        <div className="bg-card border rounded-xl p-6">
          <ReviewsTable reviews={reviews} />
        </div>
      )}
    </div>
  );
}