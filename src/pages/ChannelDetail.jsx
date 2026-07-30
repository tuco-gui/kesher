import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowLeft, Pause, Play, Trash2, Star, CheckCircle, Clock, TrendingUp, MapPin, Instagram, Facebook, MessageCircle, Music, Youtube } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import StatCard from '@/components/business/StatCard';
import RatingChart from '@/components/client/RatingChart';
import ReviewsTable from '@/components/business/ReviewsTable';

const channelIcons = { google_business: MapPin, instagram: Instagram, facebook_page: Facebook, messenger: MessageCircle, tiktok: Music, whatsapp: MessageCircle, youtube: Youtube };
const typeLabel = (t) => ({ google_business: 'Google Meu Negócio', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);

export default function ChannelDetail() {
  const { id, channelId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [channel, setChannel] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const ch = await base44.entities.Channel.get(channelId);
        setChannel(ch);
        const revs = await base44.entities.Review.filter({ channel_id: channelId }, '-created_date', 500);
        setReviews(revs);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [channelId]);

  const toggleStatus = async () => {
    const newStatus = channel.status === 'ativo' ? 'pausado' : 'ativo';
    await base44.entities.Channel.update(channel.id, { status: newStatus });
    setChannel({ ...channel, status: newStatus });
  };

  const handleDisconnect = async () => {
    await base44.entities.Channel.delete(channel.id);
    toast({ title: 'Canal desconectado', description: `${channel.channel_name} foi removido.` });
    navigate(`/client/${id}/channels`);
  };

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  if (!channel) return <div className="py-12 text-center text-muted-foreground">Canal não encontrado.</div>;

  const Icon = channelIcons[channel.channel_type] || MessageCircle;
  const config = channel.config || {};

  const inRange = (d) => {
    if (!d) return false;
    const date = new Date(d);
    if (fromDate && date < new Date(fromDate)) return false;
    if (toDate && date > new Date(toDate + 'T23:59:59')) return false;
    return true;
  };

  const filtered = (fromDate || toDate) ? reviews.filter(r => inRange(r.created_date)) : reviews;
  const total = filtered.length;
  const avg = total ? (filtered.reduce((s, r) => s + (r.rating || 0), 0) / total).toFixed(1) : '0.0';
  const responded = filtered.filter(r => r.response_status === 'posted' || r.response_status === 'generated').length;
  const pending = total - responded;
  const distribution = [1, 2, 3, 4, 5].map(star => ({ star, count: filtered.filter(r => r.rating === star).length }));

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate(`/client/${id}/channels`)} className="mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Voltar para Canais
      </Button>

      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-primary/10 rounded-xl"><Icon className="w-5 h-5 text-primary" /></div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{channel.channel_name}</h1>
            <p className="text-sm text-muted-foreground">{typeLabel(channel.channel_type)}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={toggleStatus}>
            {channel.status === 'ativo' ? <><Pause className="w-4 h-4 mr-2" /> Pausar</> : <><Play className="w-4 h-4 mr-2" /> Ativar</>}
          </Button>
          <Button variant="destructive" onClick={handleDisconnect}><Trash2 className="w-4 h-4 mr-2" /> Excluir</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard icon={Star} label="Total de Avaliações" value={total} accentClass="bg-primary" />
        <StatCard icon={TrendingUp} label="Média de Estrelas" value={avg} accentClass="bg-blue-600" />
        <StatCard icon={CheckCircle} label="Respondidas" value={responded} accentClass="bg-emerald-600" />
        <StatCard icon={Clock} label="Pendentes" value={pending} accentClass="bg-amber-500" />
      </div>

      <div className="flex flex-wrap gap-4 mb-6">
        <div className="w-44">
          <Label className="mb-1.5 block">De</Label>
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="w-44">
          <Label className="mb-1.5 block">Até</Label>
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      <Card className="p-6 mb-6">
        <h3 className="font-semibold mb-4">Distribuição de Notas</h3>
        <RatingChart distribution={distribution} />
      </Card>

      <Card className="p-6 mb-6">
        <h3 className="font-semibold mb-3">Informações do Canal</h3>
        <div className="grid gap-2 sm:grid-cols-2 text-sm">
          <div><span className="text-muted-foreground">Status: </span><span className="font-medium">{channel.status}</span></div>
          <div><span className="text-muted-foreground">Tipo: </span><span className="font-medium">{typeLabel(channel.channel_type)}</span></div>
          {config.zernio_account_id && <div><span className="text-muted-foreground">Zernio Account: </span><span className="font-medium">{config.zernio_account_id}</span></div>}
          {config.google_location_id && <div><span className="text-muted-foreground">Google Location: </span><span className="font-medium">{config.google_location_id}</span></div>}
          {channel.connected_at && <div><span className="text-muted-foreground">Conectado em: </span><span className="font-medium">{new Date(channel.connected_at).toLocaleDateString('pt-BR')}</span></div>}
        </div>
      </Card>

      <Card className="p-6">
        <h3 className="font-semibold mb-4">Avaliações</h3>
        {filtered.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma avaliação recebida neste canal no período.</p> : <ReviewsTable reviews={filtered} />}
      </Card>
    </div>
  );
}