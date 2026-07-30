import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import ReviewsTable from '@/components/business/ReviewsTable';

export default function Avaliacoes() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const revs = await base44.entities.Review.list('-created_date', 200);
        setReviews(revs);
      } catch (e) {
        console.error(e);
      }
      setLoading(false);
    })();
  }, []);

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Avaliações</h1>
      <p className="text-muted-foreground mb-6">Todas as avaliações recebidas</p>
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando avaliações...</div>
      ) : (
        <div className="bg-card border rounded-xl p-6">
          <ReviewsTable reviews={reviews} showBusiness />
        </div>
      )}
    </div>
  );
}