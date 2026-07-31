import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Zap, Pencil, Trash2, MessageSquare, Bell } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const autoTypes = {
  auto_reply_review: { label: 'Resposta Automática de Avaliações', icon: MessageSquare },
  review_notification: { label: 'Notificação de Avaliações', icon: Bell },
};

const normalizeTemplates = (values) => {
  const items = Array.isArray(values) ? values.slice(0, 5) : [];
  return items.length ? items : [''];
};

const toneOptions = [
  { value: 'profissional', label: 'Profissional' },
  { value: 'amigavel', label: 'Amigável' },
  { value: 'casual', label: 'Casual' },
  { value: 'formal', label: 'Formal' },
];

export default function AutomationsTab({ clientId, channels = [] }) {
  const [automations, setAutomations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [name, setName] = useState('');
  const [channelId, setChannelId] = useState('');
  const [autoType, setAutoType] = useState('auto_reply_review');
  const [mode, setMode] = useState('manual');
  const [positive, setPositive] = useState(['']);
  const [negative, setNegative] = useState(['']);
  const [tone, setTone] = useState('profissional');
  const [numbers, setNumbers] = useState([]);
  const [newNumber, setNewNumber] = useState('');
  const [notifyOnlyNegative, setNotifyOnlyNegative] = useState(false);
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      setAutomations((workspace.data?.automations || []).filter(a => a.client_id === clientId));
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const openAdd = () => {
    setEditTarget(null);
    setName(''); setChannelId(channels[0]?.id || ''); setAutoType('auto_reply_review');
    setMode('manual'); setPositive(['']); setNegative(['']); setTone('profissional');
    setNumbers([]); setNewNumber(''); setNotifyOnlyNegative(false);
    setDialogOpen(true);
  };

  const openEdit = (a) => {
    setEditTarget(a);
    setName(a.name || ''); setChannelId(a.channel_id); setAutoType(a.automation_type);
    const c = a.config || {};
    setMode(c.mode || 'manual');
    setPositive(normalizeTemplates(c.positive_templates));
    setNegative(normalizeTemplates(c.negative_templates));
    setTone(c.response_tone || 'profissional');
    setNumbers(c.notification_numbers || []);
    setNotifyOnlyNegative(!!c.notify_only_negative);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!channelId) { toast({ title: 'Selecione um canal', variant: 'destructive' }); return; }
    const config = { ...(editTarget?.config || {}) };
    if (autoType === 'auto_reply_review') {
      if (mode === 'manual') {
        const positiveFilled = positive.filter((item) => item.trim());
        const negativeFilled = negative.filter((item) => item.trim());
        const hasEmptySlot = positive.some((item) => !item.trim()) || negative.some((item) => !item.trim());
        if (!positiveFilled.length || !negativeFilled.length || hasEmptySlot) {
          toast({ title: 'Templates incompletos', description: 'Preencha ou remova todos os campos adicionados. É necessário ter pelo menos um positivo e um negativo.', variant: 'destructive' });
          return;
        }
        config.positive_templates = positiveFilled;
        config.negative_templates = negativeFilled;
      }
      config.mode = mode;
      config.response_tone = tone;
      config.last_used_positive_index = Number(config.last_used_positive_index || 0);
      config.last_used_negative_index = Number(config.last_used_negative_index || 0);
    } else if (autoType === 'review_notification') {
      config.notification_numbers = numbers;
      config.notify_only_negative = notifyOnlyNegative;
    }
    try {
      if (editTarget) {
        await base44.functions.invoke('manageClientResource', { action: 'update', resource: 'automation', client_id: clientId, id: editTarget.id, data: { name, channel_id: channelId, config } });
      } else {
        await base44.functions.invoke('manageClientResource', { action: 'create', resource: 'automation', client_id: clientId, data: { channel_id: channelId, automation_type: autoType, name: name || autoTypes[autoType].label, config, status: 'ativa' } });
      }
      toast({ title: 'Automação salva' });
      setDialogOpen(false);
      load();
    } catch (e) { toast({ title: 'Erro', description: e.message, variant: 'destructive' }); }
  };

  const handleDelete = async (a) => {
    try { await base44.functions.invoke('manageClientResource', { action: 'delete', resource: 'automation', client_id: clientId, id: a.id }); toast({ title: 'Automação excluída' }); load(); }
    catch (e) { toast({ title: 'Erro', description: e.message, variant: 'destructive' }); }
  };

  return (
    <div className="py-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-lg">Automações</h2>
        <Button onClick={openAdd} disabled={!channels.length}><Plus className="w-4 h-4 mr-2" /> Nova Automação</Button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : automations.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhuma automação configurada.</p>
          <p className="text-sm mt-1">Clique em "Nova Automação" para começar.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {automations.map(a => {
            const cfg = autoTypes[a.automation_type] || { label: a.automation_type, icon: Zap };
            const Icon = cfg.icon;
            const ch = channels.find(c => c.id === a.channel_id);
            return (
              <Card key={a.id} className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-primary/10 rounded-lg"><Icon className="w-4 h-4 text-primary" /></div>
                    <div>
                      <h3 className="font-semibold text-sm">{a.name}</h3>
                      <p className="text-xs text-muted-foreground">{cfg.label}{ch ? ` · ${ch.channel_name}` : ''}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${a.status === 'ativa' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>{a.status}</span>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(a)}><Pencil className="w-3.5 h-3.5 mr-1.5" /> Editar</Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => handleDelete(a)}><Trash2 className="w-3.5 h-3.5" /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editTarget ? 'Editar Automação' : 'Nova Automação'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div><Label>Nome</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="Nome da automação" /></div>
            <div>
              <Label>Canal</Label>
              <Select value={channelId} onValueChange={setChannelId}>
                <SelectTrigger><SelectValue placeholder="Selecione um canal" /></SelectTrigger>
                <SelectContent>{channels.map(ch => <SelectItem key={ch.id} value={ch.id}>{ch.channel_name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label>Tipo</Label>
              <Select value={autoType} onValueChange={setAutoType} disabled={!!editTarget}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(autoTypes).map(([v, c]) => <SelectItem key={v} value={v}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            {autoType === 'auto_reply_review' && (
              <>
                <div>
                  <Label className="mb-2 block">Modo de Resposta</Label>
                  <div className="flex gap-6">
                    <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="mode" checked={mode === 'manual'} onChange={() => setMode('manual')} /><span className="text-sm">Templates Manuais</span></label>
                    <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="mode" checked={mode === 'ia'} onChange={() => setMode('ia')} /><span className="text-sm">Módulo de IA</span></label>
                  </div>
                </div>
                {mode === 'manual' ? (
                  <>
                    <div>
                      <Label className="mb-2 block">Templates Positivos (3)</Label>
                      {positive.map((t, i) => (<div key={i} className="flex gap-2 mb-2"><Textarea value={t} onChange={(e) => { const arr = [...positive]; arr[i] = e.target.value; setPositive(arr); }} rows={2} placeholder={`Template positivo ${i + 1}...`} />{positive.length > 1 && <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setPositive(positive.filter((_, idx) => idx !== i))}><Trash2 className="w-4 h-4" /></Button>}</div>))}
                      {positive.length < 5 && <Button type="button" variant="outline" size="sm" onClick={() => setPositive([...positive, ''])}><Plus className="w-4 h-4 mr-1" /> Adicionar template</Button>}
                    </div>
                    <div>
                      <Label className="mb-2 block">Templates Negativos (3)</Label>
                      {negative.map((t, i) => (<div key={i} className="flex gap-2 mb-2"><Textarea value={t} onChange={e => { const arr = [...negative]; arr[i] = e.target.value; setNegative(arr); }} rows={2} placeholder={`Template negativo ${i + 1}...`} />{negative.length > 1 && <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setNegative(negative.filter((_, idx) => idx !== i))}><Trash2 className="w-4 h-4" /></Button>}</div>))}
                      {negative.length < 5 && <Button type="button" variant="outline" size="sm" onClick={() => setNegative([...negative, ''])}><Plus className="w-4 h-4 mr-1" /> Adicionar template</Button>}
                    </div>
                  </>
                ) : (
                  <div>
                    <Label>Tom de Resposta</Label>
                    <Select value={tone} onValueChange={setTone}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{toneOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent></Select>
                    <p className="text-xs text-muted-foreground mt-1">A IA gerará a resposta automaticamente com o tom selecionado.</p>
                  </div>
                )}
              </>
            )}

            {autoType === 'review_notification' && (
              <>
                <div>
                  <Label className="mb-2 block">Números de Notificação (WhatsApp)</Label>
                  <div className="flex gap-2 mb-2">
                    <Input value={newNumber} onChange={e => setNewNumber(e.target.value)} placeholder="5514999999999" />
                    <Button type="button" variant="outline" onClick={() => { if (newNumber.trim()) { setNumbers([...numbers, newNumber.trim()]); setNewNumber(''); } }}>Adicionar</Button>
                  </div>
                  <div className="space-y-1">
                    {numbers.map((n, i) => (
                      <div key={i} className="flex items-center justify-between bg-muted/50 rounded-md px-3 py-1.5">
                        <span className="text-sm">{n}</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setNumbers(numbers.filter((_, idx) => idx !== i))}>Remover</Button>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={notifyOnlyNegative} onCheckedChange={setNotifyOnlyNegative} />
                  <Label className="cursor-pointer">Notificar apenas avaliações negativas</Label>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={!channelId}>Salvar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}