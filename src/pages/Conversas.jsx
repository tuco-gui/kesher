import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import ConversationList from '@/components/conversation/ConversationList';
import MessageThread from '@/components/conversation/MessageThread';
import ChatwootInboxManager from '@/components/conversation/ChatwootInboxManager';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/AuthContext';
import { Settings } from 'lucide-react';
import moment from 'moment';

const providerLabels = { instagram: 'Instagram', facebook_page: 'Facebook', messenger: 'Messenger', google_business: 'Google', whatsapp: 'WhatsApp' };

export default function Conversas() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' && (!user?.account_role || user.account_role === 'agency_owner');
  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [managerOpen, setManagerOpen] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const data = workspace.data || {};
        const channelMap = Object.fromEntries((data.channels || []).map((c) => [c.id, c]));
        const clientMap = Object.fromEntries((data.clients || []).map((c) => [c.id, c]));

        const [convsRes, reviewsRes] = await Promise.allSettled([
          base44.entities.MetaConversation.list('-last_message_at', 500),
          base44.entities.Review.list('-created_date', 200),
        ]);
        const metaConvs = convsRes.status === 'fulfilled' ? convsRes.value : [];
        const reviews = reviewsRes.status === 'fulfilled' ? reviewsRes.value : [];

        const metaConvList = metaConvs.map((c) => {
          const ch = channelMap[c.channel_id] || {};
          const cl = clientMap[c.client_id] || {};
          const isWhatsapp = (ch.channel_type || c.provider) === 'whatsapp';
          return {
            id: c.id, source: isWhatsapp ? 'whatsapp' : 'meta', conversationId: c.id,
            participant_name: c.participant_name || 'Contato',
            client_name: cl.name, provider: ch.channel_type || c.provider,
            channel_id: c.channel_id, channelLabel: providerLabels[ch.channel_type] || ch.channel_type,
            last_message_text: c.last_message_text,
            timeLabel: c.last_message_at ? moment(c.last_message_at).fromNow() : '',
            unread_count: c.unread_count || 0, _raw: c,
          };
        });

        const reviewList = reviews.map((r) => ({
          id: `review-${r.id}`, source: 'review', reviewId: r.id,
          participant_name: r.reviewer_name || 'Avaliador',
          client_name: r.client_name, provider: 'google_business',
          channel_id: r.channel_id, channelLabel: 'Avaliação Google',
          last_message_text: r.comment || '',
          timeLabel: r.created_date ? moment(r.created_date).fromNow() : '',
          unread_count: r.response_status === 'pending' ? 1 : 0, _raw: r,
        }));

        const all = [...metaConvList, ...reviewList].sort((a, b) =>
          (b._raw.last_message_at || b._raw.created_date || '').localeCompare(a._raw.last_message_at || a._raw.created_date || '')
        );
        setConversations(all);
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, []);

  const handleSelect = async (conv) => {
    setSelected(conv);
    setMessages([]);
    try {
      if (conv.source === 'meta') {
        const msgs = await base44.entities.MetaMessage.filter({ conversation_id: conv.conversationId }, '-occurred_at', 200);
        setMessages(msgs.map((m) => ({ id: m.id, direction: m.direction, text: m.text })));
      } else {
        const r = conv._raw;
        const thread = [];
        if (r.comment) thread.push({ id: 'in', direction: 'inbound', text: r.comment });
        if (r.generated_response) thread.push({ id: 'out', direction: 'outbound', text: r.generated_response });
        setMessages(thread);
      }
    } catch (e) { console.error(e); }
  };

  const handleSend = async (text) => {
    if (!selected) return;
    if (selected.source === 'whatsapp') {
      setSending(true);
      try {
        await base44.functions.invoke('sendChatwootMessage', {
          conversation_id: selected.conversationId, text,
        });
        setMessages((prev) => [...prev, { id: Date.now(), direction: 'outbound', text }]);
      } catch (e) {
        console.error(e);
      } finally { setSending(false); }
      return;
    }
    if (selected.source !== 'meta') return;
    try {
      await base44.entities.MetaMessage.create({
        client_id: selected._raw.client_id, channel_id: selected._raw.channel_id,
        conversation_id: selected.conversationId, external_message_id: `draft-${Date.now()}`,
        direction: 'outbound', text, status: 'draft',
      });
      setMessages((prev) => [...prev, { id: Date.now(), direction: 'outbound', text }]);
    } catch (e) { console.error(e); }
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight mb-1">Conversas</h1>
          <p className="text-muted-foreground mb-6">Inbox unificado de todos os canais conectados</p>
        </div>
        {isAdmin && (
          <Button variant="outline" size="sm" onClick={() => setManagerOpen(true)}>
            <Settings className="w-4 h-4" /> Chatwoot
          </Button>
        )}
      </div>
      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando conversas...</div>
      ) : (
        <Card className="overflow-hidden p-0 h-[calc(100vh-220px)] min-h-[420px]">
          <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] h-full">
            <div className="border-r min-h-[260px]"><ConversationList conversations={conversations} selectedId={selected?.id} onSelect={handleSelect} /></div>
            <div className="min-h-[260px]"><MessageThread conversation={selected} messages={messages} onSend={handleSend} sending={sending} /></div>
          </div>
        </Card>
      )}
      <ChatwootInboxManager open={managerOpen} onClose={() => setManagerOpen(false)} />
    </div>
  );
}