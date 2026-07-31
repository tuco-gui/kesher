import StarRating from '@/components/business/StarRating';
import { Button } from '@/components/ui/button';
import { Sparkles, Send, Ban } from 'lucide-react';

const statusConfig = {
  respondida: { label: "Respondida", className: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
  pendente: { label: "Pendente", className: "bg-amber-50 text-amber-700 border border-amber-200" },
  generated: { label: "Gerada", className: "bg-red-50 text-red-700 border border-red-200" },
  gerada: { label: "Gerada", className: "bg-red-50 text-red-700 border border-red-200" },
  posted: { label: "Publicada", className: "bg-emerald-50 text-emerald-700 border border-emerald-200" },
  failed: { label: "Falhou", className: "bg-red-50 text-red-700 border border-red-200" },
  falha: { label: "Falha", className: "bg-red-50 text-red-700 border border-red-200" },
  pending: { label: "Pendente", className: "bg-amber-50 text-amber-700 border border-amber-200" },
};

export default function ReviewsTable({ reviews, showClient = false, clientNameFn, onGenerate, onPublish, onExclude }) {
  if (!reviews.length) {
    return (
      <div className="py-16 text-center text-muted-foreground">
        <p className="text-sm">Nenhuma avaliação encontrada</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b text-left text-sm text-muted-foreground">
            {showClient && <th className="pb-3 pr-4 font-medium">Cliente</th>}
            <th className="pb-3 pr-4 font-medium">Avaliador</th>
            <th className="pb-3 pr-4 font-medium">Estrelas</th>
            <th className="pb-3 pr-4 font-medium">Comentário</th>
            <th className="pb-3 pr-4 font-medium">Status</th>
            <th className="pb-3 font-medium">Data</th>
            {(onGenerate || onPublish) && <th className="pb-3 font-medium">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {reviews.map((r) => (
            <tr key={r.id} className={`border-b last:border-0 hover:bg-muted/30 ${r.do_not_reply ? 'bg-red-50/70' : ''}`}>
              {showClient && <td className="py-3 pr-4 text-sm font-medium">{clientNameFn ? clientNameFn(r.client_id) : (r.client_name || '—')}</td>}
              <td className="py-3 pr-4 text-sm font-medium">{r.reviewer_name || '—'}</td>
              <td className="py-3 pr-4"><StarRating rating={r.rating} /></td>
              <td className="py-3 pr-4 text-sm text-muted-foreground max-w-xs truncate">{r.comment || 'Sem comentário'}</td>
              <td className="py-3 pr-4">
                {r.do_not_reply ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300"><Ban className="w-3 h-3" /> Não responder</span>
                ) : (
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusConfig[r.response_status]?.className || ''}`}>
                    {statusConfig[r.response_status]?.label || r.response_status}
                  </span>
                )}
              </td>
              <td className="py-3 text-sm text-muted-foreground whitespace-nowrap">
                {(r.reviewed_at || r.review_date || r.created_date) ? new Date(r.reviewed_at || r.review_date || r.created_date).toLocaleDateString('pt-BR') : '—'}
              </td>
              {(onGenerate || onPublish) && (
                <td className="py-3 whitespace-nowrap">
                  <div className="flex gap-1">
                    {!r.do_not_reply && onGenerate && !r.generated_response && r.response_status !== 'posted' && <Button size="sm" variant="outline" onClick={() => onGenerate(r)}><Sparkles className="w-3.5 h-3.5 mr-1" /> Gerar</Button>}
                    {!r.do_not_reply && onPublish && r.generated_response && r.response_status !== 'posted' && <Button size="sm" onClick={() => onPublish(r)}><Send className="w-3.5 h-3.5 mr-1" /> Publicar</Button>}
                    {onExclude && <Button size="sm" variant="ghost" className="text-red-700 hover:text-red-800" onClick={() => onExclude(r)} title={r.do_not_reply ? 'Remover resposta publicada' : 'Bloquear automação'}><Ban className="w-3.5 h-3.5 mr-1" />{r.do_not_reply ? 'Remover resposta' : ''}</Button>}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}