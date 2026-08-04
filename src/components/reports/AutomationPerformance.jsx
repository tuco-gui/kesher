import { Card } from '@/components/ui/card';
import { Zap, CheckCircle2, Clock, AlertCircle } from 'lucide-react';

const typeLabel = (t) => ({
  auto_reply_review: 'Resposta de avaliação',
  auto_reply_comment: 'Resposta de comentário',
  keyword_trigger: 'Gatilho por palavra-chave',
  dm_welcome: 'Boas-vindas no Direct',
  review_notification: 'Notificação de avaliação',
}[t] || t || 'Automação');

export default function AutomationPerformance({ rows, totalInteractions, totalReplied, responseRate }) {
  if (!rows.length) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        Nenhuma automação com atividade registrada neste período.
      </Card>
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3 mb-6">
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-primary" />
            <div><p className="text-2xl font-bold">{totalInteractions}</p><p className="text-xs text-muted-foreground">Interações recebidas</p></div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <div><p className="text-2xl font-bold">{totalReplied}</p><p className="text-xs text-muted-foreground">Respostas enviadas</p></div>
          </div>
        </Card>
        <Card className="p-6">
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-amber-500" />
            <div><p className="text-2xl font-bold">{responseRate}%</p><p className="text-xs text-muted-foreground">Taxa de resposta</p></div>
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b px-5 py-4">
          <h3 className="font-heading font-semibold">Performance por automação</h3>
          <p className="mt-1 text-xs text-muted-foreground">Quantas interações cada automação atendeu e quantas respostas foram enviadas.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-5 py-3 text-left font-semibold">Automação</th>
                <th className="px-5 py-3 text-left font-semibold">Tipo</th>
                <th className="px-5 py-3 text-right font-semibold">Recebidas</th>
                <th className="px-5 py-3 text-right font-semibold">Respondidas</th>
                <th className="px-5 py-3 text-right font-semibold">Falhas</th>
                <th className="px-5 py-3 text-right font-semibold">Taxa</th>
                <th className="px-5 py-3 text-center font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row) => (
                <tr key={row.id} className="hover:bg-muted/30">
                  <td className="px-5 py-3 font-medium">{row.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{typeLabel(row.type)}</td>
                  <td className="px-5 py-3 text-right">{row.received}</td>
                  <td className="px-5 py-3 text-right text-emerald-600 font-semibold">{row.replied}</td>
                  <td className="px-5 py-3 text-right">{row.failed > 0 ? <span className="inline-flex items-center gap-1 text-destructive"><AlertCircle className="w-3.5 h-3.5" />{row.failed}</span> : 0}</td>
                  <td className="px-5 py-3 text-right font-semibold">{row.rate}%</td>
                  <td className="px-5 py-3 text-center">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${row.status === 'ativa' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                      {row.status === 'ativa' ? 'Ativa' : 'Pausada'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}