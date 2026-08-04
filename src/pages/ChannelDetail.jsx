import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { ArrowLeft, Star, CheckCircle, Clock, TrendingUp, RefreshCw } from 'lucide-react';
import StatCard from '@/components/business/StatCard';
import RatingChart from '@/components/client/RatingChart';
import ReviewsTable from '@/components/business/ReviewsTable';
import MetaChannelView from '@/components/channel/MetaChannelView';
import { useToast } from '@/components/ui/use-toast';

const typeLabel = (t) => ({ google_business: 'Google Meu Negócio', instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube' }[t] || t);
const metaTypes = ['facebook_page', 'instagram', 'messenger'];

export default function ChannelDetail() {
  const { id, channelId } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [channel, setChannel] = useState(null);
  const [client, setClient] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [diagnostic, setDiagnostic] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const data = workspace.data || {};
        const ch = (data.channels || []).find((c) => c.id === channelId);
        const c = (data.clients || []).find((cl) => cl.id === id);
        if (!ch || ch.client_id !== id) { setLoading(false); return; }
        setChannel(ch);
        setClient(c);
        if (metaTypes.includes(ch.channel_type)) {
          setReviews([]);
        } else {
          const revs = await base44.functions.invoke('getChannelReport', { client_id: id, channel_id: channelId });
          setReviews(revs.data?.reviews || []);
        }
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [id, channelId]);

  const refreshReport = async () => {
    const refreshed = await base44.functions.invoke('getChannelReport', { client_id: id, channel_id: channelId });
    setReviews(refreshed.data?.reviews || []);
  };

  const testZernio = async () => {
    setSyncing(true);
    try {
      const result = await base44.functions.invoke('syncGoogleReviews', { channel_id: channelId, client_id: id, dry_run: true });
      const data = result.data || {};
      if (data.error) {
        toast({ title: 'Erro no diagnóstico', description: data.error, variant: 'destructive' });
      } else {
        setDiagnostic(data);
      }
    } catch (e) {
      toast({ title: 'Erro no diagnóstico', description: e?.response?.data?.error || e?.data?.error || e.message || 'Falha no diagnóstico da Zernio.', variant: 'destructive' });
    } finally {
      setSyncing(false);
    }
  };

  const generateResponse = async (review) => {
    try {
      const result = await base44.functions.invoke('generateReviewDraft', {
        client_id: id, channel_id: channelId,
        google_review_id: review.google_review_id,
        rating: review.rating, reviewer_name: review.reviewer_name, comment: review.comment,
      });
      if (result.data?.success) {
        setReviews(current => current.map(item => item.id === review.id
          ? { ...item, generated_response: result.data.response, response_status: 'generated', base44_review_id: result.data.review_id }
          : item));
        toast({ title: 'Resposta gerada', description: 'Revise o texto na tabela abaixo antes de publicar.' });
      } else {
        toast({ title: 'Erro ao gerar resposta', description: result.data?.error || 'Não foi possível gerar a resposta.', variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Erro ao gerar resposta', description: e?.response?.data?.error || e?.data?.error || e.message || 'Falha ao gerar resposta.', variant: 'destructive' });
    }
  };

  const excludeReview = (review) => {
    setConfirmAction({
      title: 'Bloquear avaliação',
      description: 'Bloquear esta avaliação na automação? A resposta atual será preservada.',
      onConfirm: async () => {
        try {
          const result = await base44.functions.invoke('excludeReview', { review_id: review.base44_review_id || review.id, confirm: true });
          if (result.data?.success) { await refreshReport(); toast({ title: 'Avaliação bloqueada', description: 'A avaliação foi excluída da automação.' }); }
          else toast({ title: 'Erro', description: result.data?.error || 'Não foi possível bloquear a avaliação.', variant: 'destructive' });
        } catch (e) { toast({ title: 'Erro', description: e?.response?.data?.error || e.message || 'Falha ao excluir avaliação.', variant: 'destructive' }); }
      },
    });
  };

  const deleteResponse = (review) => {
    setConfirmAction({
      title: 'Excluir resposta',
      description: 'Excluir somente a resposta desta avaliação? A avaliação continuará cadastrada.',
      onConfirm: async () => {
        try {
          const result = await base44.functions.invoke('deleteReviewResponse', { review_id: review.base44_review_id || review.id, confirm: true });
          if (result.data?.success) { await refreshReport(); toast({ title: 'Resposta excluída', description: 'A resposta foi removida com sucesso.' }); }
          else toast({ title: 'Erro', description: result.data?.error || 'Não foi possível excluir a resposta.', variant: 'destructive' });
        } catch (e) { toast({ title: 'Erro', description: e?.response?.data?.error || e.message || 'Falha ao excluir resposta.', variant: 'destructive' }); }
      },
    });
  };

  const editResponse = (review) => {
    setEditingReview(review);
    setEditingText(review.generated_response || review.response_text || '');
  };

  const saveEditedResponse = async () => {
    if (!editingReview || !editingText.trim()) return;
    try {
      const result = await base44.functions.invoke('postGoogleReviewReply', {
        review_id: editingReview.base44_review_id || editingReview.id,
        comment: editingText.trim(),
        confirm_publish: true,
        edit_existing: true,
      });
      if (result.data?.success) {
        setEditingReview(null);
        await refreshReport();
        toast({ title: 'Resposta editada', description: 'A resposta foi atualizada e publicada no Google.' });
      } else {
        toast({ title: 'Erro', description: result.data?.error || 'Não foi possível editar a resposta.', variant: 'destructive' });
      }
    } catch (e) {
      toast({ title: 'Erro', description: e?.response?.data?.error || e?.data?.error || e.message || 'Falha ao editar resposta.', variant: 'destructive' });
    }
  };

  const publishResponse = (review) => {
    if (!review.generated_response) return;
    setConfirmAction({
      title: 'Publicar resposta',
      description: 'Publicar esta resposta no Google? A ação não pode ser desfeita.',
      onConfirm: async () => {
        try {
          const result = await base44.functions.invoke('postGoogleReviewReply', {
            review_id: review.base44_review_id || review.id,
            comment: review.generated_response,
            confirm_publish: true,
          });
          if (result.data?.success) { await refreshReport(); toast({ title: 'Resposta publicada', description: 'A resposta foi publicada com sucesso no Google.' }); }
          else toast({ title: 'Erro', description: result.data?.error || 'Não foi possível publicar a resposta.', variant: 'destructive' });
        } catch (e) { toast({ title: 'Erro', description: e?.response?.data?.error || e?.data?.error || e.message || 'Falha ao publicar resposta.', variant: 'destructive' }); }
      },
    });
  };

  const syncReviews = async () => {
    setSyncing(true);
    try {
      const result = await base44.functions.invoke('syncGoogleReviews', { channel_id: channelId, client_id: id });
      const data = result.data || {};
      const refreshed = await base44.functions.invoke('getChannelReport', { client_id: id, channel_id: channelId });
      setReviews(refreshed.data?.reviews || []);
      window.dispatchEvent(new CustomEvent('reviewflow:reviews-synced'));
      const supabaseInfo = data.reviewflow_sync?.status === 'synced'
        ? ` Supabase: ${data.reviewflow_sync.created || 0} novas e ${data.reviewflow_sync.updated || 0} atualizadas.`
        : '';
      toast({
        title: 'Sincronização concluída',
        description: `${data.fetched || 0} importadas de ${data.reported_total || data.fetched || 0} informadas, ${data.created || 0} novas e ${data.updated || 0} atualizadas.${supabaseInfo}`,
      });
    } catch (e) {
      toast({ title: 'Erro na sincronização', description: e?.response?.data?.error || e?.data?.error || e.message || 'Falha ao sincronizar avaliações.', variant: 'destructive' });
    } finally {
      setSyncing(false);
    }
  };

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
  const dist = [1, 2, 3, 4, 5].map(s => ({ star: s, count: filtered.filter(r => r.rating === s).length }));

  if (loading) return <div className="py-12 text-center text-muted-foreground">Carregando...</div>;
  if (!channel) return <div className="py-12 text-center text-muted-foreground">Canal não encontrado.</div>;

  if (metaTypes.includes(channel.channel_type)) {
    return <MetaChannelView channel={channel} client={client} onBack={() => navigate(`/client/${id}`)} onCreateAutomation={() => navigate(`/client/${id}?tab=automations&channel=${channel.id}`)} />;
  }

  return (
    <div>
      <Button variant="ghost" onClick={() => navigate(`/client/${id}`)} className="mb-4 -ml-2"><ArrowLeft className="w-4 h-4 mr-2" /> Voltar</Button>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{channel.channel_name}</h1>
          <p className="text-muted-foreground">{typeLabel(channel.channel_type)}{client ? ` · ${client.name}` : ''}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={testZernio} disabled={syncing}>
            <RefreshCw className={`w-4 h-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
            Testar Zernio
          </Button>
          <Button variant="outline" onClick={syncReviews} disabled={syncing}>
            <RefreshCw className={`w-4 h-4 mr-2 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Sincronizando...' : 'Sincronizar canal'}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <StatCard icon={Star} label="Total" value={total} accentClass="bg-primary" />
        <StatCard icon={TrendingUp} label="Média" value={avg} accentClass="bg-primary" />
        <StatCard icon={CheckCircle} label="Respondidas" value={responded} accentClass="bg-emerald-600" />
        <StatCard icon={Clock} label="Pendentes" value={pending} accentClass="bg-amber-500" />
      </div>

      <div className="flex flex-wrap gap-4 mb-6">
        <div className="w-44"><Label className="mb-1.5 block">De</Label><Input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} /></div>
        <div className="w-44"><Label className="mb-1.5 block">Até</Label><Input type="date" value={toDate} onChange={e => setToDate(e.target.value)} /></div>
      </div>

      <Card className="p-6 mb-6"><h3 className="font-semibold mb-4">Distribuição de Estrelas</h3><RatingChart distribution={dist} /></Card>
      <Card className="p-6"><h3 className="font-semibold mb-4">Avaliações</h3><ReviewsTable reviews={filtered} onGenerate={generateResponse} onPublish={publishResponse} onExclude={excludeReview} onDeleteResponse={deleteResponse} onEditResponse={editResponse} /></Card>

      <Dialog open={!!editingReview} onOpenChange={(open) => !open && setEditingReview(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar resposta publicada</DialogTitle></DialogHeader>
          <div className="py-4"><Label htmlFor="edited-response">Texto da resposta</Label><Textarea id="edited-response" value={editingText} onChange={e => setEditingText(e.target.value)} className="mt-2 min-h-32" /></div>
          <DialogFooter><Button variant="outline" onClick={() => setEditingReview(null)}>Cancelar</Button><Button onClick={saveEditedResponse} disabled={!editingText.trim()}>Salvar e publicar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!diagnostic} onOpenChange={(open) => !open && setDiagnostic(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Diagnóstico Zernio</DialogTitle><DialogDescription>Resultado da consulta somente leitura à API da Zernio.</DialogDescription></DialogHeader>
          <div className="py-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Total informado:</span><span className="font-medium">{diagnostic?.reported_total ?? 'não informado'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Avaliações retornadas:</span><span className="font-medium">{diagnostic?.fetched || 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">IDs únicos:</span><span className="font-medium">{diagnostic?.unique_ids || 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Duplicadas na resposta:</span><span className="font-medium">{diagnostic?.duplicate_ids || 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Páginas consultadas:</span><span className="font-medium">{diagnostic?.pages || 0}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Mais antiga:</span><span className="font-medium">{diagnostic?.oldest_review ? new Date(diagnostic.oldest_review).toLocaleDateString('pt-BR') : 'não informado'}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Mais recente:</span><span className="font-medium">{diagnostic?.newest_review ? new Date(diagnostic.newest_review).toLocaleDateString('pt-BR') : 'não informado'}</span></div>
          </div>
          <DialogFooter><Button onClick={() => setDiagnostic(null)}>Fechar</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{confirmAction?.title}</DialogTitle><DialogDescription>{confirmAction?.description}</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmAction(null)}>Cancelar</Button>
            <Button onClick={() => { const fn = confirmAction?.onConfirm; setConfirmAction(null); if (fn) fn(); }}>Confirmar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}