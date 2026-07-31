import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { ArrowLeft, Sparkles } from 'lucide-react';
import StarRating from '@/components/business/StarRating';

export default function NewReview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [channel, setChannel] = useState(null);
  const [rating, setRating] = useState(5);
  const [reviewerName, setReviewerName] = useState('');
  const [comment, setComment] = useState('');
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const c = (workspace.data?.clients || []).find(item => item.id === id);
        if (!c) throw new Error('Negócio não encontrado ou sem acesso');
        setClient(c);
        const chs = (workspace.data?.channels || []).filter(channel => channel.client_id === id);
        setChannel(chs.find(ch => ch.channel_type === 'google_business') || chs[0] || null);
      } catch (e) { console.error(e); }
    })();
  }, [id]);

  const handleGenerate = async () => {
    setGenerating(true);
    setResult(null);
    try {
      const response = await base44.functions.invoke('generateReviewResponse', {
        client_id: id,
        channel_id: channel?.id || '',
        google_review_id: 'manual-' + Date.now(),
        rating,
        reviewer_name: reviewerName,
        comment,
      });
      setResult(response.data);
    } catch (e) {
      setResult({ success: false, error: e.message });
    }
    setGenerating(false);
  };

  return (
    <div className="max-w-2xl">
      <Button variant="ghost" onClick={() => navigate(`/client/${id}`)} className="mb-4 -ml-2">
        <ArrowLeft className="w-4 h-4 mr-2" /> Voltar
      </Button>

      <h1 className="text-2xl font-bold tracking-tight mb-1">Nova Avaliação Manual</h1>
      <p className="text-muted-foreground mb-6">
        Adicione uma avaliação de teste para gerar uma resposta automática{client ? ` para ${client.name}` : ''}.
      </p>

      <Card className="p-6 space-y-6">
        <div>
          <Label className="mb-2 block">Avaliação (estrelas)</Label>
          <StarRating rating={rating} interactive onChange={setRating} size={28} />
        </div>
        <div>
          <Label>Nome do Cliente</Label>
          <Input value={reviewerName} onChange={(e) => setReviewerName(e.target.value)} placeholder="João Silva" />
        </div>
        <div>
          <Label>Comentário</Label>
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} placeholder="Ótimo atendimento, recomendo!" />
        </div>
        <Button onClick={handleGenerate} disabled={generating}>
          <Sparkles className="w-4 h-4 mr-2" /> {generating ? 'Gerando resposta...' : 'Gerar Resposta'}
        </Button>

        {result && (
          <div className="border-t pt-4">
            {result.success ? (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm font-medium">Resposta gerada</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary capitalize">{result.sentiment}</span>
                  <span className="text-xs text-muted-foreground">Template #{result.template_used_index + 1}</span>
                </div>
                <div className="bg-muted/50 p-4 rounded-lg whitespace-pre-wrap text-sm">{result.response}</div>
              </div>
            ) : (
              <p className="text-sm text-red-600">❌ {result.error}</p>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}