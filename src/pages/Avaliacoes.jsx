import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import ReviewsTable from '@/components/business/ReviewsTable';

export default function Avaliacoes() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [reviews, setReviews] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [cls, channels] = await Promise.all([
          base44.entities.Client.list('-created_date', 200),
          base44.entities.Channel.list('-created_date', 500),
        ]);
        const allowedClientIds = isAdmin
          ? null
          : new Set(cls.filter(c => c.assigned_user_id === user?.id).map(c => c.id));
        const visibleChannels = channels.filter(channel =>
          !allowedClientIds || allowedClientIds.has(channel.client_id)
        );
        const reports = await Promise.all(
          visibleChannels.map(async channel => {
            const result = await base44.functions.invoke('getChannelReport', {
              client_id: channel.client_id,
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
        setClients(cls);
        setReviews(Array.from(unique.values()));
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [user, isAdmin]);

  const clientName = (clientId) => clients.find(c => c.id === clientId)?.name;

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Avaliações</h1>
      <p className="text-muted-foreground mb-6">Todas as avaliações recebidas</p>
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando avaliações...</div>
      ) : (
        <div className="bg-card border rounded-xl p-6">
          <ReviewsTable reviews={reviews} showClient clientNameFn={clientName} />
        </div>
      )}
    </div>
  );
}