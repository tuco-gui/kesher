import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MessageThread from '@/components/conversation/MessageThread';
import { toast } from '@/components/ui/use-toast';
import { Link2, X } from 'lucide-react';
import moment from 'moment';

const providerLabels = { instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', whatsapp: 'WhatsApp' };

export default function ContactConversationsPanel({ contact }) {
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [candidates, setCandidates] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const convs = await base44.entities.MetaConversation.filter({ contact_id: contact.id }, '-last_message_at', 50);
      setConversations(convs);
      setSelected((prev) => convs.find((c) => c.id === prev?.id) || convs[0] || null);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { if (contact?.id) load(); }, [contact?.id]);

  useEffect(() => {
    if (!selected) { setMessages([]); return; }
    (async () => {
      try {
        const msgs = await base44.entities.MetaMessage.filter({ conversation_id: selected.id }, '-occurred_at', 200);
        setMessages(msgs.slice().reverse().map((m) => ({ id: m.id, direction: m.direction, text: m.text })));
      } catch (e) { console.error(e); setMessages([]); }
    })();
  }, [selected?.id]);

  const handleSend = async (text) => {
    if (!selected) return;
    setSending(true);
    try {
      if (selected.provider === 'whatsapp') {
        await base44.functions.invoke('sendChatwootMessage', { conversation_id: selected.id, text });
      } else {
        await base44.entities.MetaMessage.create({
          client_id: selected.client_id, channel_id: selected.channel_id, conversation_id: selected.id,
          external_message_id: `draft-${Date.now()}`, direction: 'outbound', text, status: 'draft',
        });
      }
      setMessages((prev) => [...prev, { id: Date.now(), direction: 'outbound', text }]);
    } catch (e) {
      toast({ title: 'Não foi possível enviar', description: e.message, variant: 'destructive' });
    }
    setSending(false);
  };

  const openLinkDialog = async () => {
    setLinkOpen(true);
    try {
      const all = await base44.entities.MetaConversation.filter({ client_id: contact.client_id }, '-last_message_at', 200);
      setCandidates(all.filter((c) => c.contact_id !== contact.id));
    } catch (e) { console.error(e); }
  };

  const linkConversation = async (conv) => {
    try {
      await base44.entities.MetaConversation.update(conv.id, { contact_id: contact.id });
      toast({ title: 'Conversa vinculada' });
      setLinkOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Erro ao vincular', description: e.message, variant: 'destructive' });
    }
  };

  const unlinkConversation = async (conv) => {
    try {
      await base44.entities.MetaConversation.update(conv.id, { contact_id: '' });
      toast({ title: 'Conversa desvinculada' });
      load();
    } catch (e) {
      toast({ title: 'Erro ao desvincular', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <div className="flex h-full min-h-[420px] flex-col rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b p-2">
        <p className="text-xs font-semibold text-muted-foreground">Conversas do lead</p>
        <Button variant="ghost" size="sm" onClick={openLinkDialog}><Link2 className="w-3.5 h-3.5" /> Vincular número</Button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[160px_1fr]">
        <div className="overflow-y-auto border-r">
          {loading ? (
            <div className="p-4 text-center text-xs text-muted-foreground">Carregando...</div>
          ) : conversations.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">Nenhuma conversa vinculada a este lead ainda.</div>
          ) : conversations.map((c) => (
            <div key={c.id} className={`group relative flex items-center border-b ${selected?.id === c.id ? 'bg-accent' : ''}`}>
              <button type="button" onClick={() => setSelected(c)} className="flex-1 min-w-0 p-2.5 text-left">
                <p className="truncate text-xs font-medium">{c.participant_id || c.participant_name}</p>
                <p className="text-[10px] text-muted-foreground">{providerLabels[c.provider] || c.provider}</p>
                <p className="text-[10px] text-muted-foreground">{c.last_message_at ? moment(c.last_message_at).fromNow() : ''}</p>
              </button>
              <button type="button" title="Desvincular" onClick={() => unlinkConversation(c)} className="mr-1 hidden shrink-0 rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive group-hover:block">
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <div className="min-h-0">
          <MessageThread conversation={selected} messages={messages} onSend={handleSend} sending={sending} />
        </div>
      </div>

      <Dialog open={linkOpen} onOpenChange={setLinkOpen}>
        <DialogContent className="max-h-[70vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Vincular conversa a {contact.name}</DialogTitle></DialogHeader>
          {candidates.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma conversa disponível para vincular neste cliente.</p>
          ) : (
            <div className="space-y-1">
              {candidates.map((c) => (
                <button key={c.id} type="button" onClick={() => linkConversation(c)} className="flex w-full items-center justify-between gap-2 rounded-lg border p-3 text-left text-sm hover:bg-accent">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.participant_name || c.participant_id}</p>
                    <p className="truncate text-xs text-muted-foreground">{c.participant_id} · {providerLabels[c.provider] || c.provider}{c.contact_id ? ' · já vinculada a outro lead' : ''}</p>
                  </div>
                  <Link2 className="w-4 h-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
