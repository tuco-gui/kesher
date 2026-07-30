import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import ReviewsTable from '@/components/business/ReviewsTable';

export default function ReviewsTab({ businessId }) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const revs = await base44.entities.Review.filter({ business_id: businessId }, '-created_date', 50);
        setReviews(revs);
      } catch (e) {
        console.error(e);
      }
      setLoading(false);
    })();
  }, [businessId]);

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando avaliações...</div>;

  return (
    <div className="py-6">
      <div className="flex justify-end mb-4">
        <Button asChild variant="outline" size="sm">
          <Link to={`/business/${businessId}/reviews/new`}>
            <Plus className="w-4 h-4 mr-2" /> Nova Avaliação Manual
          </Link>
        </Button>
      </div>
      <ReviewsTable reviews={reviews} />
    </div>
  );
}