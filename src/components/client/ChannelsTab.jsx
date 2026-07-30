import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, MapPin, Instagram, Facebook, MessageCircle, Music, Youtube, Pause, Play, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const channelTypes = [
  { value: 'google_business', label: 'Google Meu Negócio', icon: MapPin },
  { value: 'instagram', label: 'Instagram', icon: Instagram },
  { value: 'facebook_page', label: 'Facebook', icon: Facebook },
  { value: 'messenger', label: 'Messenger', icon: MessageCircle },
  { value: 'tiktok', label: 'TikTok', icon: Music },
  { value: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { value: 'youtube', label: 'YouTube', icon: Youtube },
];

const typeLabel = (t) => channelTypes.find(c => c.value === t)?.label || t;
const typeIcon = (t) => channelTypes.find(c => c.value === t)?.icon || MessageCircle;

export default function ChannelsTab({ clientId }) {
  const [channels, setChannels] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [channelType, setChannelType] = useState('google_business');
  const [channelName, setChannelName] = useState('');
  const [zernioAccountId, setZernioAccountId] = useState('');
  const [googleLocationId, setGoogleLocationId] = useState('');
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const chs = await base44.entities.Channel.filter({ client_id: clientId });
      setChannels(chs);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const handleConnect = async () => {
    try {
      const config = {};
      if (channelType === 'google_business') {
        config.zernio_account_id = zernioAccountId;
        config.google_location_id = googleLocationId;
      }
      await base44.entities.Channel.create({
        client_id: clientId,
        channel_type: channelType,
        channel_name: channelName || typeLabel(channelType),
        status: 'ativo',
        config,
        connected_at: new Date().toISOString(),
      });
      toast({ title: 'Canal conectado', description: 'Canal conectado com sucesso.' });
      setDialogOpen(false);
      setChannelName(''); setZernioAccountId(''); setGoogleLocationId('');
      load();
    } catch (e) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    }
  };

  const toggleStatus = async (ch) => {
    const newStatus = ch.status === 'ativo' ? 'pausado' : 'ativo';
    await base44.entities.Channel.update(ch.id, { status: newStatus });
    load();
  };

  const handleDisconnect = async (ch) => {
    await base44.entities.Channel.delete(ch.id);
    toast({ title: 'Canal desconectado', description: `${ch.channel_name} foi removido.` });
    load();
  };

  return (
    <div className="py-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-lg">Canais Conectados</h2>
        <Button onClick={() => setDialogOpen(true)}><Plus className="w-4 h-4 mr-2" /> Conectar Canal</Button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : channels.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhum canal conectado.</p>
          <p className="text-sm mt-1">Clique em "Conectar Canal" para começar.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map(ch => {
            const Icon = typeIcon(ch.channel_type);
            return (
              <Card key={ch.id} className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-primary/10 rounded-lg"><Icon className="w-4 h-4 text-primary" /></div>
                    <div>
                      <h3 className="font-semibold text-sm">{ch.channel_name}</h3>
                      <p className="text-xs text-muted-foreground">{typeLabel(ch.channel_type)}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${ch.status === 'ativo' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                    {ch.status}
                  </span>
                </div>
                {ch.connected_at && <p className="text-xs text-muted-foreground mb-3">Conectado em {new Date(ch.connected_at).toLocaleDateString('pt-BR')}</p>}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => toggleStatus(ch)}>
                    {ch.status === 'ativo' ? <><Pause className="w-3.5 h-3.5 mr-1.5" /> Pausar</> : <><Play className="w-3.5 h-3.5 mr-1.5" /> Ativar</>}
                  </Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => handleDisconnect(ch)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Conectar Canal</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Tipo de Canal</Label>
              <Select value={channelType} onValueChange={setChannelType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {channelTypes.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Nome do Canal (opcional)</Label>
              <Input value={channelName} onChange={(e) => setChannelName(e.target.value)} placeholder={typeLabel(channelType)} />
            </div>
            {channelType === 'google_business' && (
              <>
                <div>
                  <Label>Zernio Account ID</Label>
                  <Input value={zernioAccountId} onChange={(e) => setZernioAccountId(e.target.value)} placeholder="zrn_..." />
                </div>
                <div>
                  <Label>Google Location ID</Label>
                  <Input value={googleLocationId} onChange={(e) => setGoogleLocationId(e.target.value)} placeholder="ChIJ..." />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleConnect}>Conectar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}