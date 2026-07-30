import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Plus, Trash2, Send } from 'lucide-react';
import { base44 } from '@/api/base44Client';

export default function NotificationsTab({ business, update, isAdmin }) {
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState(null);

  const numbers = business.notification_numbers || [];

  const addNumber = () => update('notification_numbers', [...numbers, '']);
  const removeNumber = (i) => update('notification_numbers', numbers.filter((_, idx) => idx !== i));
  const updateNumber = (i, val) => {
    const updated = [...numbers];
    updated[i] = val;
    update('notification_numbers', updated);
  };

  const handleSendTest = async () => {
    setSending(true);
    setSendResult(null);
    try {
      const response = await base44.functions.invoke('sendTestNotification', { business_id: business.id });
      setSendResult(response.data);
    } catch (e) {
      setSendResult({ success: false, error: e.message });
    }
    setSending(false);
  };

  return (
    <div className="space-y-8 py-6 max-w-2xl">
      <div>
        <Label className="mb-3 block">Números de Notificação (WhatsApp)</Label>
        <div className="space-y-2">
          {numbers.length === 0 && (
            <p className="text-sm text-muted-foreground py-2">Nenhum número cadastrado.</p>
          )}
          {numbers.map((num, i) => (
            <div key={i} className="flex gap-2">
              <Input
                value={num}
                onChange={(e) => updateNumber(i, e.target.value)}
                placeholder="5514999999999"
              />
              <Button variant="outline" size="icon" onClick={() => removeNumber(i)}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>
        <Button variant="outline" className="mt-2" onClick={addNumber}>
          <Plus className="w-4 h-4 mr-2" /> Adicionar Número
        </Button>
      </div>

      <div className="flex items-center justify-between rounded-lg border p-4">
        <div className="pr-4">
          <Label>Notificar apenas avaliações negativas</Label>
          <p className="text-sm text-muted-foreground mt-1">Se ativado, envia alertas apenas para avaliações de 1 a 3 estrelas.</p>
        </div>
        <Switch
          checked={business.notify_on_negative}
          onCheckedChange={(v) => update('notify_on_negative', v)}
        />
      </div>

      {isAdmin && <div className="space-y-4 border-t pt-6">
        <h3 className="font-semibold text-base">Configurações da Evolution API</h3>
        <div>
          <Label>Evolution API URL</Label>
          <Input
            value={business.evolution_api_url || ''}
            onChange={(e) => update('evolution_api_url', e.target.value)}
            placeholder="https://evo.figueiramarketing.com.br"
          />
        </div>
        <div>
          <Label>Nome da Instância</Label>
          <Input
            value={business.evolution_instance_name || ''}
            onChange={(e) => update('evolution_instance_name', e.target.value)}
            placeholder="Guilherme014"
          />
        </div>
      </div>}

      <div className="border-t pt-6">
        <Button onClick={handleSendTest} disabled={sending || numbers.filter(n => n.trim()).length === 0}>
          <Send className="w-4 h-4 mr-2" /> {sending ? 'Enviando...' : 'Enviar Mensagem de Teste'}
        </Button>
        {sendResult && (
          <div className={`mt-3 p-3 rounded-lg text-sm ${sendResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {sendResult.success
              ? `✅ ${sendResult.sent_count} mensagem(ns) enviada(s) com sucesso!`
              : `❌ ${sendResult.error || 'Erro ao enviar mensagem'}`}
            {sendResult.results && sendResult.results.length > 0 && (
              <ul className="mt-2 text-xs space-y-1">
                {sendResult.results.map((r, i) => (
                  <li key={i}>{r.number}: {r.success ? '✓ Enviado' : `✗ ${r.error || r.status || 'Falhou'}`}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}