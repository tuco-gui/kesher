import { useState } from 'react';
import { Send } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function MessageThread({ conversation, messages, onSend, sending }) {
  const [text, setText] = useState('');
  if (!conversation) {
    return <div className="flex items-center justify-center h-full text-muted-foreground text-sm">Selecione uma conversa para visualizar</div>;
  }
  const handleSend = () => {
    if (!text.trim() || sending) return;
    onSend(text.trim());
    setText('');
  };
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b">
        <p className="font-semibold text-sm">{conversation.participant_name || 'Contato'}</p>
        <p className="text-xs text-muted-foreground">{conversation.channelLabel}{conversation.client_name ? ` · ${conversation.client_name}` : ''}</p>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/30">
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${m.direction === 'outbound' ? 'bg-primary text-primary-foreground' : 'bg-card border'}`}>
              {m.text}
            </div>
          </div>
        ))}
      </div>
      <div className="p-3 border-t flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escreva uma resposta..." onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }} />
        <Button size="icon" onClick={handleSend} disabled={sending}><Send className="w-4 h-4" /></Button>
      </div>
    </div>
  );
}