import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Link2, Check } from 'lucide-react';

export default function ChatwootInboxManager({ open, onClose }) {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [inboxes, setInboxes] = useState([]);
  const [clients, setClients] = useState([]);
  const [channels, setChannels] = useState([]);
  const [linking, setLinking] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [inboxesRes, wsRes] = await Promise.all([
        base44.functions.invoke('listChatwootInboxes'),
        base44.functions.invoke('getAccessibleWorkspace'),
      ]);
      setInboxes(inboxesRes.data?.inboxes || []);
      setClients(wsRes.data?.clients || []);
      setChannels((wsRes.data?.channels || []).filter((c) => c.channel_type === 'whatsapp'));
    } catch (e) {
      toast({ title: 'Erro', description: 'Não foi possível carregar inboxes/contas', variant: 'destructive' });
    }
    setLoading(false);
  };

  useEffect(() => { if (open) load(); }, [open]);

  const linkedClientId = (inboxId) => {
    const ch = channels.find((c) => String(c.config?.chatwoot_inbox_id) === String(inboxId));
    return ch?.client_id || '';
  };

  const handleLink = async (inbox) => {
    const clientId = linking?.[inbox.id];
    if (!clientId) {
      toast({ title: 'Selecione uma conta', description: 'Escolha para qual cliente vincular a inbox', variant: 'destructive' });
      return;
    }
    try {
      await base44.functions.invoke('connectChatwootInbox', {
        client_id: clientId, inbox_id: String(inbox.id), name: inbox.name,
      });
      toast({ title: 'Inbox vinculada', description: `${inbox.name} agora alimenta o CRM.` });
      load();
    } catch (e) {
      toast({ title: 'Erro ao vincular', description: e.message, variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Inboxes do Chatwoot</DialogTitle>
          <DialogDescription>
            Vincule cada inbox de WhatsApp a uma conta para alimentar o CRM e a inbox unificada.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
        ) : inboxes.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma inbox encontrada no Chatwoot. Crie as inboxes no painel do Chatwoot em
            <span className="font-medium"> Settings → Inboxes → Add Inbox</span>.
          </div>
        ) : (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto">
            {inboxes.map((inbox) => {
              const linked = linkedClientId(inbox.id);
              return (
                <div key={inbox.id} className="rounded-lg border p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <p className="font-medium text-sm">{inbox.name}</p>
                      <p className="text-xs text-muted-foreground capitalize">{inbox.channel_type} · ID {inbox.id}</p>
                    </div>
                    {linked && (
                      <span className="text-[11px] flex items-center gap-1 text-success">
                        <Check className="w-3 h-3" /> Vinculado
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <select
                      className="flex-1 h-9 rounded-md border border-input bg-transparent px-3 text-sm"
                      value={linking?.[inbox.id] || linked || ''}
                      onChange={(e) => setLinking((p) => ({ ...p, [inbox.id]: e.target.value }))}
                    >
                      <option value="">Selecionar conta...</option>
                      {clients.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                    <Button size="sm" onClick={() => handleLink(inbox)}>
                      <Link2 className="w-3.5 h-3.5" /> Vincular
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}