import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Zap, Pause, Play, Pencil, MessageSquare, Bell } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const autoTypes = {
  auto_reply_review: { label: 'Resposta Automática de Avaliações', icon: MessageSquare },
  auto_reply_comment: { label: 'Resposta Automática de Comentários', icon: MessageSquare },
  keyword_trigger: { label: 'Gatilho por Palavra-chave', icon: Zap },
  dm_welcome: { label: 'Mensagem de Boas-vindas (DM)', icon: MessageSquare },
  review_notification: { label: 'Notificação de Avaliações', icon: Bell },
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
  const [autoType, setAutoType] = useState('auto_reply_review');
  const [channelId, setChannelId] = useState('');
  const [autoName, setAutoName] = useState('');
  const [templateMode, setTemplateMode] = useState('manual');
  const [positiveTemplates, setPositiveTemplates] = useState(['', '', '']);
  const [negativeTemplates, setNegativeTemplates] = useState(['', '', '']);
  const [responseTone, setResponseTone] = useState('profissional');
  const [notificationNumbers, setNotificationNumbers] = useState([]);
  const [newNumber, setNewNumber] = useState('');
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const autos = await base44.entities.Automation.filter({ client_id: clientId });
      setAutomations(autos);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const openAdd = () => {
    setEditTarget(null);
    setAutoType('auto_reply_review');
    setChannelId(channels[0]?.id || '');
    setAutoName('');
    setTemplateMode('manual');
    setPositiveTemplates(['', '', '']);
    setNegativeTemplates(['', '', '']);
    setResponseTone('profissional');
    setNotificationNumbers([]);
    setDialogOpen(true);
  };

  const openEdit = (auto) => {
    setEditTarget(auto);
    setAutoType(auto.automation_type);
    setChannelId(auto.channel_id);
    setAutoName(auto.name || '');
    const cfg = auto.config || {};
    setTemplateMode(cfg.mode || 'manual');
    setPositiveTemplates((cfg.positive_templates || ['', '', '']).slice(0, 3).concat(['', '', '']).slice(0, 3));
    setNegativeTemplates((cfg.negative_templates || ['', '', '']).slice(0, 3).concat(['', '', '']).slice(0, 3));
    setResponseTone(cfg.response_tone || 'profissional');
    setNotificationNumbers(cfg.notification_numbers || []);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const config = {};
    if (autoType === 'auto_reply_review') {
      config.mode = templateMode;
      if (templateMode === 'manual') {
        config.positive_templates = positiveTemplates;
        config.negative_templates = negativeTemplates;
        config.last_used_positive_index = editTarget?.config?.last_used_positive_index || 0;
        config.last_used_negative_index = editTarget?.config?.last_used_negative_index || 0;
      } else {
        config.response_tone = responseTone;
      }
    } else if (autoType === 'review_notification') {
      config.notification_numbers = notificationNumbers;
    }

    try {
      if (editTarget) {
        await base44.entities.Automation.update(editTarget.id, { name: autoName, channel_id: channelId, config });
      } else {
        await base44.entities.Automation.create({
          client_id: clientId,
          channel_id: channelId,
          automation_type: autoType,
          name: autoName || autoTypes[autoType]?.label,
          config,
          status: 'ativa',
        });
      }
      toast({ title: 'Automação salva', description: 'Configurações atualizadas com sucesso.' });
      setDialogOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    }
  };

  const toggleStatus = async (auto) => {
    const newStatus = auto.status === 'ativa' ? 'pausada' : 'ativa';
    await base44.entities.Automation.update(auto.id, { status: newStatus });
    load();
  };

  return (
    <div className="py-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-lg">Automações</h2>
        <Button onClick={openAdd}><Plus className="w-4 h-4 mr-2" /> Criar Automação</Button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : automations.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhuma automação configurada.</p>
          <p className="text-sm mt-1">Clique em "Criar Automação" para começar.</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {automations.map(auto => {
            const cfg = autoTypes[auto.automation_type] || {};
            const Icon = cfg.icon || Zap;
            const ch = channels.find(c => c.id === auto.channel_id);
            return (
              <Card key={auto.id} className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-primary/10 rounded-lg"><Icon className="w-4 h-4 text-primary" /></div>
                    <div>
                      <h3 className="font-semibold text-sm">{auto.name}</h3>
                      <p className="text-xs text-muted-foreground">{cfg.label || auto.automation_type}{ch ? ` · ${ch.channel_name}` : ''}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${auto.status === 'ativa' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                    {auto.status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => toggleStatus(auto)}>
                    {auto.status === 'ativa' ? <><Pause className="w-3.5 h-3.5 mr-1.5" /> Pausar</> : <><Play className="w-3.5 h-3.5 mr-1.5" /> Ativar</>}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(auto)}>
                    <Pencil className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editTarget ? 'Editar Automação' : 'Criar Automação'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <Label>Tipo de Automação</Label>
                <Select value={autoType} onValueChange={setAutoType} disabled={!!editTarget}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(autoTypes).map(([v, c]) => <SelectItem key={v} value={v}>{c.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Canal</Label>
                <Select value={channelId} onValueChange={setChannelId}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {channels.map(ch => <SelectItem key={ch.id} value={ch.id}>{ch.channel_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label>Nome da Automação</Label>
              <Input value={autoName} onChange={(e) => setAutoName(e.target.value)} placeholder={autoTypes[autoType]?.label} />
            </div>

            {autoType === 'auto_reply_review' && (
              <>
                <div>
                  <Label className="mb-2 block">Modo de Resposta</Label>
                  <div className="flex gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="templateMode" checked={templateMode === 'manual'} onChange={() => setTemplateMode('manual')} />
                      <span className="text-sm">Templates Manuais</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="radio" name="templateMode" checked={templateMode === 'ia'} onChange={() => setTemplateMode('ia')} />
                      <span className="text-sm">Módulo de IA</span>
                    </label>
                  </div>
                </div>
                {templateMode === 'manual' ? (
                  <>
                    <div>
                      <Label className="mb-2 block">Templates Positivos (3)</Label>
                      {positiveTemplates.map((t, i) => (
                        <Textarea key={i} value={t} onChange={(e) => { const arr = [...positiveTemplates]; arr[i] = e.target.value; setPositiveTemplates(arr); }} rows={2} className="mb-2" placeholder={`Template positivo ${i + 1}...`} />
                      ))}
                    </div>
                    <div>
                      <Label className="mb-2 block">Templates Negativos (3)</Label>
                      {negativeTemplates.map((t, i) => (
                        <Textarea key={i} value={t} onChange={(e) => { const arr = [...negativeTemplates]; arr[i] = e.target.value; setNegativeTemplates(arr); }} rows={2} className="mb-2" placeholder={`Template negativo ${i + 1}...`} />
                      ))}
                    </div>
                  </>
                ) : (
                  <div>
                    <Label>Tom de Resposta</Label>
                    <Select value={responseTone} onValueChange={setResponseTone}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {toneOptions.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                      </SelectContent>
                    </Select>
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
                    <Input value={newNumber} onChange={(e) => setNewNumber(e.target.value)} placeholder="5514999999999" />
                    <Button type="button" variant="outline" onClick={() => { if (newNumber.trim()) { setNotificationNumbers([...notificationNumbers, newNumber.trim()]); setNewNumber(''); } }}>Adicionar</Button>
                  </div>
                  <div className="space-y-1">
                    {notificationNumbers.map((n, i) => (
                      <div key={i} className="flex items-center justify-between bg-muted/50 rounded-md px-3 py-1.5">
                        <span className="text-sm">{n}</span>
                        <Button type="button" variant="ghost" size="sm" onClick={() => setNotificationNumbers(notificationNumbers.filter((_, idx) => idx !== i))}>Remover</Button>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">Todas as avaliações serão notificadas por padrão.</p>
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