import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Badge } from '@/components/ui/badge';
import { sourceMeta } from './ContactTable';
import { Bell } from 'lucide-react';
import moment from 'moment';

export default function ContactKanban({ contacts, stages, onSelect, onStageChange }) {
  const byStage = (key) => contacts.filter((c) => c.stage === key);

  const onDragEnd = (res) => {
    if (!res.destination || res.destination.droppableId === res.source.droppableId) return;
    const contact = contacts.find((c) => c.id === res.draggableId);
    if (contact) onStageChange?.(contact, res.destination.droppableId);
  };

  if (!stages || stages.length === 0) {
    return <div className="rounded-xl border bg-card p-8 text-center text-muted-foreground">Selecione um pipeline com fases definidas.</div>;
  }

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 overflow-x-auto">
        {stages.map((col) => {
          const items = byStage(col.key);
          return (
            <Droppable key={col.key} droppableId={col.key}>
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className="rounded-xl border bg-muted/30 p-2 min-h-[240px] flex flex-col">
                  <div className="flex items-center justify-between px-1 pb-2 mb-2 border-b border-border">
                    <span className="text-xs font-semibold">{col.label}</span>
                    <span className="text-xs text-muted-foreground">{items.length}</span>
                  </div>
                  <div className="space-y-2 flex-1">
                    {items.map((c, i) => {
                      const sm = sourceMeta[c.source] || sourceMeta.manual;
                      const overdue = c.follow_up_at && moment(c.follow_up_at).isBefore(moment(), 'day');
                      return (
                        <Draggable key={c.id} draggableId={c.id} index={i}>
                          {(p) => (
                            <div ref={p.innerRef} {...p.draggableProps} {...p.dragHandleProps}
                              onClick={() => onSelect?.(c)}
                              className="rounded-lg border bg-card p-3 shadow-sm cursor-pointer hover:shadow-md transition">
                              <div className="flex items-start justify-between gap-1">
                                <p className="font-medium text-sm leading-tight">{c.name}</p>
                                {overdue && <Bell className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">{c.client_name || '—'}</p>
                              <div className="flex items-center gap-1 mt-2 flex-wrap">
                                <Badge variant="secondary" className={`text-[10px] ${sm.className}`}>{sm.label}</Badge>
                                {c.follow_up_at && !overdue && <span className="text-[10px] text-muted-foreground">{moment(c.follow_up_at).format('DD/MM')}</span>}
                              </div>
                            </div>
                          )}
                        </Draggable>
                      );
                    })}
                    {provided.placeholder}
                    {items.length === 0 && <p className="text-center text-xs text-muted-foreground py-6">Vazio</p>}
                  </div>
                </div>
              )}
            </Droppable>
          );
        })}
      </div>
    </DragDropContext>
  );
}