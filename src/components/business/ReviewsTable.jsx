import { useState } from 'react';
import StarRating from '@/components/business/StarRating';
import { Button } from '@/components/ui/button';
import { Sparkles, Send, Ban, Trash2, Pencil, ChevronDown, ChevronRight } from 'lucide-react';

const statusConfig = {
  respondida: { label: 'Respondida', className: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  pendente: { label: 'Pendente', className: 'bg-amber-50 text-amber-700 border border-amber-200' },
  generated: { label: 'Gerada', className: 'bg-red-50 text-red-700 border border-red-200' },
  gerada: { label: 'Gerada', className: 'bg-red-50 text-red-700 border border-red-200' },
  posted: { label: 'Publicada', className: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
  failed: { label: 'Falhou', className: 'bg-red-50 text-red-700 border border-red-200' },
  pending: { label: 'Pendente', className: 'bg-amber-50 text-amber-700 border border-amber-200' },
};

export default function ReviewsTable({
  reviews,
  showClient = false,
  clientNameFn,
  onGenerate,
  onPublish,
  onExclude,
  onDeleteResponse,
  onEditResponse,
}) {
  const [expanded, setExpanded] = useState(null);

  if (!reviews.length) {
    return <div className="py-16 text-center text-muted-foreground"><p className="text-sm">Nenhuma avaliação encontrada</p></div>;
  }

  const hasActions = onGenerate || onPublish || onExclude || onDeleteResponse || onEditResponse;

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
            {hasActions && <th className="pb-3 font-medium">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {reviews.map((r) => {
            const response = r.generated_response || r.response_text || '';
            const isOpen = expanded === r.id;
            return (
              <>
                <tr
                  key={r.id}
                  className={`border-b last:border-0 hover:bg-muted/30 cursor-pointer ${r.do_not_reply ? 'bg-red-50/70' : ''}`}
                  onClick={() => response && setExpanded(isOpen ? null : r.id)}
                >
                  {showClient && <td className="py-3 pr-4 text-sm font-medium">{clientNameFn ? clientNameFn(r.client_id) : (r.client_name || '—')}</td>}
                  <td className="py-3 pr-4 text-sm font-medium">
                    <span className="inline-flex items-center gap-1">
                      {response && (isOpen ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />)}
                      {r.reviewer_name || '—'}
                    </span>
                  </td>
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
                  {hasActions && (
                    <td className="py-3 whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
                      <div className="flex gap-1">
                        {!r.do_not_reply && onGenerate && !response && r.response_status !== 'posted' && <Button size="sm" variant="outline" onClick={() => onGenerate(r)}><Sparkles className="w-3.5 h-3.5 mr-1" /> Gerar</Button>}
                        {!r.do_not_reply && onPublish && response && r.response_status !== 'posted' && <Button size="sm" onClick={() => onPublish(r)}><Send className="w-3.5 h-3.5 mr-1" /> Publicar</Button>}
                        {response && onEditResponse && <Button size="sm" variant="ghost" title="Editar resposta" onClick={() => onEditResponse(r)}><Pencil className="w-3.5 h-3.5" /></Button>}
                        {response && onDeleteResponse && <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" title="Excluir resposta" onClick={() => onDeleteResponse(r)}><Trash2 className="w-3.5 h-3.5" /></Button>}
                        {onExclude && <Button size="sm" variant="ghost" className="text-red-700 hover:text-red-800" title={r.do_not_reply ? 'Avaliação bloqueada' : 'Bloquear automação'} onClick={() => onExclude(r)}><Ban className="w-3.5 h-3.5" /></Button>}
                      </div>
                    </td>
                  )}
                </tr>
                {isOpen && (
                  <tr key={`${r.id}-response`} className="bg-slate-50 border-b">
                    <td colSpan={showClient ? 7 : 6} className="px-6 py-4">
                      <div className="rounded-lg border bg-white p-4">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Resposta enviada</p>
                        <p className="text-sm whitespace-pre-wrap">{response}</p>
                        {r.response_status === 'posted' && <p className="text-xs text-emerald-700 mt-3">Publicada no Google Meu Negócio</p>}
                      </div>
                    </td>
                  </tr>
                )}
              </>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
