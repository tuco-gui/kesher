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
        const [revs, cls] = await Promise.all([
          base44.entities.Review.list('-created_date', 200),
          base44.entities.Client.list('-created_date', 200),
        ]);
        const allowedClientIds = isAdmin ? null : cls.filter(c => c.assigned_user_id === user?.id).map(c => c.id);
        setClients(cls);
        setReviews(allowedClientIds ? revs.filter(r => allowedClientIds.includes(r.client_id)) : revs);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [user]);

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