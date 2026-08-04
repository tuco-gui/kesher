import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

const providerLabels = { instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', google_business: 'Google', whatsapp: 'WhatsApp' };

export default function ConversationList({ conversations, selectedId, onSelect }) {
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b">
        <div className="relative">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar conversas..." className="pl-9" />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {conversations.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Nenhuma conversa encontrada.</div>
        ) : conversations.map((c) => (
          <button key={c.id} onClick={() => onSelect(c)} className={`w-full text-left flex gap-3 p-3 border-b hover:bg-accent/50 ${selectedId === c.id ? 'bg-accent' : ''}`}>
            <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center text-sm font-semibold text-primary shrink-0">
              {(c.participant_name || c.client_name || '?').charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-sm truncate">{c.participant_name || 'Contato'}</p>
                <span className="text-[11px] text-muted-foreground shrink-0">{c.timeLabel}</span>
              </div>
              <p className="text-xs text-muted-foreground truncate">{c.last_message_text || '—'}</p>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{providerLabels[c.provider] || c.provider}</span>
                {c.client_name && <span className="text-[10px] text-muted-foreground truncate">{c.client_name}</span>}
                {c.unread_count > 0 && <span className="ml-auto text-[10px] bg-primary text-primary-foreground rounded-full px-1.5 py-0.5">{c.unread_count}</span>}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}