import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Star, CheckCircle, Clock, TrendingUp } from 'lucide-react';
import StatCard from '@/components/business/StatCard';
import RatingChart from '@/components/client/RatingChart';
import ReviewsTable from '@/components/business/ReviewsTable';

const typeLabel = (t) => ({ google_business: 'Google Meu Negócio', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);

export default function ChannelDetail() {
  const { id, channelId } = useParams();
  const navigate = useNavigate();
  const [channel, setChannel] = useState(null);
  const [client, setClient] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [ch, c, revs] = await Promise.all([
          base44.entities.Channel.get(channelId),
          base44.entities.Client.get(id),
          base44.entities.Review.filter({ channel_id: channelId }, '-created_date', 500),
        ]);
        setChannel(ch);
        setClient(c);
        setReviews(revs);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [id, channelId]);

  const inRange = (d) => {
    if (!d || (!fromDate && !toDate)) return true;
    const date = new Date(d);
    if (fromDate && date < new Date(fromDate)) return false;
    if (toDate && date > new Date(toDate + 'T23:59:59')) return false;
    return true;
  };
  const filtered = reviews.filter(r => inRange(r.created_date));
  const total = filtered.length;
  const avg = total ? (filtered.reduce((s, r) => s + (r.rating || 0), 0) / total).toFixed(1) : '0.0';
  const responded = filtered.filter(r => r.response_status === 'respondida').length;
  const pending = filtered.filter(r => r.response_status === 'pendente').length;
  const dist = [1, 2, 3, 4, 5].map(s => ({ star: s, count: filtered.filter(r => r.rating === s).length }));

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  if (!channel) return <div className="py-12 text-center text-muted-foreground">Canal não encontrado.</div>;

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate(`/client/${id}`)} className="mb-4 -ml-2"><ArrowLeft className="w-4 h-4 mr-2" /> Voltar</Button>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight">{channel.channel_name}</h1>
        <p className="text-muted-foreground">{typeLabel(channel.channel_type)}{client ? ` · ${client.name}` : ''}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard icon={Star} label="Total" value={total} accentClass="bg-primary" />
        <StatCard icon={TrendingUp} label="Média" value={avg} accentClass="bg-blue-600" />
        <StatCard icon={CheckCircle} label="Respondidas" value={responded} accentClass="bg-emerald-600" />
        <StatCard icon={Clock} label="Pendentes" value={pending} accentClass="bg-amber-500" />
      </div>

      <div className="flex flex-wrap gap-4 mb-6">
        <div className="w-44"><Label className="mb-1.5 block">De</Label><Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></div>
        <div className="w-44"><Label className="mb-1.5 block">Até</Label><Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></div>
      </div>

      <Card className="p-6 mb-6"><h3 className="font-semibold mb-4">Distribuição de Estrelas</h3><RatingChart distribution={dist} /></Card>
      <Card className="p-6"><h3 className="font-semibold mb-4">Avaliações</h3><ReviewsTable reviews={filtered} /></Card>
    </div>
  );
}