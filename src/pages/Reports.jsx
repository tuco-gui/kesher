import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Star, CheckCircle, Clock, TrendingUp, ThumbsUp, ThumbsDown, Minus } from 'lucide-react';
import StatCard from '@/components/business/StatCard';
import ReviewsTable from '@/components/business/ReviewsTable';

export default function Reports() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [clients, setClients] = useState([]);
  const [allChannels, setAllChannels] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [clientFilter, setClientFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  useEffect(() => {
    (async () => {
      try {
        let cl = await base44.entities.Client.list('-created_date', 200);
        if (!isAdmin) cl = cl.filter(c => c.assigned_user_id === user?.id);
        const chs = await base44.entities.Channel.list('-created_date', 200);
        const revs = await base44.entities.Review.list('-created_date', 500);
        setClients(cl);
        setAllChannels(chs);
        setReviews(revs);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [user]);

  const clientChannels = clientFilter !== 'all'
    ? allChannels.filter(ch => ch.client_id === clientFilter && ch.status === 'ativo')
    : [];
  const allowedChannelIds = clientFilter !== 'all' ? new Set(clientChannels.map(ch => ch.id)) : null;

  const inRange = (d) => {
    if (!d) return false;
    const date = new Date(d);
    if (fromDate && date < new Date(fromDate)) return false;
    if (toDate && date > new Date(toDate + 'T23:59:59')) return false;
    return true;
  };

  const filtered = reviews.filter(r => {
    if (allowedChannelIds && !allowedChannelIds.has(r.channel_id)) return false;
    if (channelFilter !== 'all' && r.channel_id !== channelFilter) return false;
    if ((fromDate || toDate) && !inRange(r.created_date)) return false;
    return true;
  });

  const total = filtered.length;
  const avg = total ? (filtered.reduce((s, r) => s + (r.rating || 0), 0) / total).toFixed(1) : '0.0';
  const positive = filtered.filter(r => r.rating >= 4).length;
  const negative = filtered.filter(r => r.rating <= 2).length;
  const neutral = filtered.filter(r => r.rating === 3).length;
  const responded = filtered.filter(r => r.response_status === 'respondida').length;
  const pending = total - responded;

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Relatórios</h1>
      <p className="text-muted-foreground mb-6">Métricas de avaliações por cliente e canal</p>

      {clients.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhum cliente disponível.</p>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap gap-4 mb-6">
            <div className="w-56">
              <Label className="mb-1.5 block">Cliente</Label>
              <Select value={clientFilter} onValueChange={(v) => { setClientFilter(v); setChannelFilter('all'); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os clientes</SelectItem>
                  {clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="w-56">
              <Label className="mb-1.5 block">Canal</Label>
              <Select value={channelFilter} onValueChange={setChannelFilter}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os canais</SelectItem>
                  {clientChannels.map(ch => <SelectItem key={ch.id} value={ch.id}>{ch.channel_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="w-44">
              <Label className="mb-1.5 block">De</Label>
              <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="w-44">
              <Label className="mb-1.5 block">Até</Label>
              <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>

          {total === 0 ? (
            <Card className="p-12 text-center text-muted-foreground">
              <p>Nenhuma avaliação encontrada para os filtros selecionados.</p>
            </Card>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
                <StatCard icon={Star} label="Total de Avaliações" value={total} accentClass="bg-primary" />
                <StatCard icon={TrendingUp} label="Média de Estrelas" value={avg} accentClass="bg-blue-600" />
                <StatCard icon={CheckCircle} label="Respondidas" value={responded} accentClass="bg-emerald-600" />
                <StatCard icon={Clock} label="Pendentes" value={pending} accentClass="bg-amber-500" />
              </div>

              <div className="grid gap-4 sm:grid-cols-3 mb-6">
                <Card className="p-6">
                  <h3 className="font-semibold mb-3">Positivas</h3>
                  <div className="flex items-center gap-2"><ThumbsUp className="w-5 h-5 text-emerald-600" /><div><p className="text-2xl font-bold">{positive}</p><p className="text-xs text-muted-foreground">rating ≥ 4</p></div></div>
                </Card>
                <Card className="p-6">
                  <h3 className="font-semibold mb-3">Neutras</h3>
                  <div className="flex items-center gap-2"><Minus className="w-5 h-5 text-amber-500" /><div><p className="text-2xl font-bold">{neutral}</p><p className="text-xs text-muted-foreground">rating = 3</p></div></div>
                </Card>
                <Card className="p-6">
                  <h3 className="font-semibold mb-3">Negativas</h3>
                  <div className="flex items-center gap-2"><ThumbsDown className="w-5 h-5 text-red-600" /><div><p className="text-2xl font-bold">{negative}</p><p className="text-xs text-muted-foreground">rating ≤ 2</p></div></div>
                </Card>
              </div>

              <Card className="p-6">
                <h3 className="font-semibold mb-4">Avaliações Recentes</h3>
                <ReviewsTable reviews={filtered.slice(0, 20)} />
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}