import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Activity, Facebook, GitBranch, Instagram, MapPin, MessageCircle, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';
import AutomationTemplateGallery from '@/components/automation-editor/AutomationTemplateGallery';
import { buildAutomationStateUpdate, filterAutomationDiagnostics } from '@/components/automation-editor/automationActivation';

const channelDefinitions = {
  google_business: {
    label: 'Google Meu Negócio',
    icon: MapPin,
    types: [
      { value: 'auto_reply_review', label: 'Responder avaliações' },
      { value: 'review_notification', label: 'Notificar novas avaliações' },
    ],
  },
  instagram: {
    label: 'Instagram',
    icon: Instagram,
    types: [
      { value: 'auto_reply_comment', label: 'Responder comentários' },
      { value: 'dm_welcome', label: 'Responder mensagens do Direct' },
      { value: 'keyword_trigger', label: 'Enviar Direct por palavra-chave no comentário' },
    ],
  },
  facebook_page: {
    label: 'Facebook',
    icon: Facebook,
    types: [
      { value: 'auto_reply_comment', label: 'Responder comentários da Página' },
      { value: 'keyword_trigger', label: 'Responder comentário por palavra-chave' },
    ],
  },
  messenger: {
    label: 'Messenger',
    icon: MessageCircle,
    types: [
      { value: 'dm_welcome', label: 'Responder mensagens do Messenger' },
      { value: 'keyword_trigger', label: 'Responder mensagem por palavra-chave' },
    ],
  },
};

const automationLabels = {
  auto_reply_review: 'Responder avaliações',
  review_notification: 'Notificar novas avaliações',
  auto_reply_comment: 'Responder comentários',
  dm_welcome: 'Responder mensagens',
  keyword_trigger: 'Resposta por palavra-chave',
};

const toneOptions = [
  { value: 'profissional', label: 'Profissional' },
  { value: 'amigavel', label: 'Amigável' },
  { value: 'casual', label: 'Casual' },
  { value: 'formal', label: 'Formal' },
];

function channelLabel(channel) {
  const definition = channelDefinitions[channel.channel_type];
  return `${definition?.label || channel.channel_type} · ${channel.channel_name}`;
}

export default function AutomationsTab({ clientId, channels = [] }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const requestedChannelId = searchParams.get('channel') || '';
  const [automations, setAutomations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('automations');
  const [editTarget, setEditTarget] = useState(null);
  const [name, setName] = useState('');
  const [channelId, setChannelId] = useState('');
  const [autoType, setAutoType] = useState('');
  const [mode, setMode] = useState('manual');
  const [templates, setTemplates] = useState(['']);
  const [negativeTemplates, setNegativeTemplates] = useState(['']);
  const [keywords, setKeywords] = useState('');
  const [tone, setTone] = useState('profissional');
  const [numbers, setNumbers] = useState([]);
  const [newNumber, setNewNumber] = useState('');
  const [notifyOnlyNegative, setNotifyOnlyNegative] = useState(false);
  const [diagnosticTarget, setDiagnosticTarget] = useState(null);
  const [diagnostics, setDiagnostics] = useState({ comments: [], messages: [], events: [] });
  const [diagnosticsLoading, setDiagnosticsLoading] = useState(false);
  const { toast } = useToast();

  const selectedChannel = channels.find((channel) => channel.id === channelId);
  const availableTypes = channelDefinitions[selectedChannel?.channel_type]?.types || [];

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      setAutomations((workspace.data?.automations || []).filter((automation) => automation.client_id === clientId));
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [clientId]);

  const resetForChannel = (nextChannelId) => {
    const nextChannel = channels.find((channel) => channel.id === nextChannelId);
    const firstType = channelDefinitions[nextChannel?.channel_type]?.types?.[0]?.value || '';
    setChannelId(nextChannelId);
    setAutoType(firstType);
    setMode('manual');
    setTemplates(['']);
    setNegativeTemplates(['']);
    setKeywords('');
    setTone('profissional');
    setNumbers([]);
    setNewNumber('');
    setNotifyOnlyNegative(false);
  };

  const openAdd = () => {
    setGalleryOpen(true);
  };

  const openTemplate = async (template) => {
    const templateChannel = channels.find((channel) => channel.id === template.channelId);
    if (!templateChannel) return;

    if (!['instagram', 'facebook_page', 'messenger'].includes(templateChannel.channel_type)) {
      setEditTarget(null);
      resetForChannel(template.channelId);
      setChannelId(template.channelId);
      setAutoType(template.automationType);
      setName(template.name || 'Nova automação');
      setKeywords(template.keywords || '');
      setDialogOpen(true);
      return;
    }

    try {
      const keywordValues = String(template.keywords || '').split(',').map((value) => value.trim()).filter(Boolean);
      const response = await base44.functions.invoke('manageClientResource', {
        action: 'create',
        resource: 'automation',
        client_id: clientId,
        data: {
          name: template.name || 'Nova automação',
          channel_id: template.channelId,
          automation_type: template.automationType,
          status: 'pausada',
          config: {
            template_id: template.id,
            template_title: template.title,
            mode: template.id === 'faq-ai' ? 'ia' : 'manual',
            response_tone: 'amigavel',
            keywords: keywordValues,
            message_templates: template.automationType === 'keyword_trigger'
              ? ['Olá! Recebi seu interesse e vou enviar as informações por aqui.']
              : ['Olá! Como posso ajudar você?'],
            execution_enabled: false,
            editor_mode: 'visual_draft',
          },
        },
      });
      const created = response.data?.item;
      if (!created?.id) throw new Error('O Kesher não confirmou a criação do rascunho.');
      await load();
      navigate(`/client/${clientId}/automations/${created.id}/editor`, { state: { builderMode: 'basic' } });
    } catch (error) {
      toast({ title: 'Não foi possível criar o modelo', description: error.message, variant: 'destructive' });
    }
  };

  useEffect(() => {
    if (requestedChannelId && channels.some((channel) => channel.id === requestedChannelId)) {
      openAdd();
    }
  }, [requestedChannelId, channels.length]);

  const openEdit = (automation) => {
    const config = automation.config || {};
    setEditTarget(automation);
    setName(automation.name || '');
    setChannelId(automation.channel_id || '');
    setAutoType(automation.automation_type || '');
    setMode(config.mode || 'manual');
    setTemplates(config.message_templates || config.positive_templates || ['']);
    setNegativeTemplates(config.negative_templates || ['']);
    setKeywords((config.keywords || []).join(', '));
    setTone(config.response_tone || 'profissional');
    setNumbers(config.notification_numbers || []);
    setNotifyOnlyNegative(Boolean(config.notify_only_negative));
    setDialogOpen(true);
  };

  const validateTemplates = (values, label) => {
    const filled = values.map((value) => value.trim()).filter(Boolean);
    if (!filled.length) {
      toast({ title: `${label} obrigatório`, description: 'Adicione pelo menos uma resposta antes de salvar.', variant: 'destructive' });
      return null;
    }
    return filled;
  };

  const handleSave = async () => {
    if (!selectedChannel || !autoType) {
      toast({ title: 'Selecione o canal e o tipo de automação', variant: 'destructive' });
      return;
    }

    const config = { mode, response_tone: tone };
    if (autoType === 'auto_reply_review') {
      if (mode === 'manual') {
        const positive = validateTemplates(templates, 'Resposta para avaliação positiva');
        const negative = validateTemplates(negativeTemplates, 'Resposta para avaliação negativa');
        if (!positive || !negative) return;
        config.positive_templates = positive;
        config.negative_templates = negative;
      }
    } else if (autoType === 'review_notification') {
      config.notification_numbers = numbers;
      config.notify_only_negative = notifyOnlyNegative;
    } else {
      if (mode === 'manual') {
        const messages = validateTemplates(templates, 'Resposta automática');
        if (!messages) return;
        config.message_templates = messages;
      }
      if (autoType === 'keyword_trigger') {
        config.trigger_event = selectedChannel.channel_type === 'messenger' ? 'message' : 'comment';
        const parsedKeywords = keywords.split(',').map((value) => value.trim()).filter(Boolean);
        if (!parsedKeywords.length) {
          toast({ title: 'Palavra-chave obrigatória', description: 'Informe pelo menos uma palavra-chave separada por vírgula.', variant: 'destructive' });
          return;
        }
        config.keywords = parsedKeywords;
      }
    }

    const isMetaChannel = ['instagram', 'facebook_page', 'messenger'].includes(selectedChannel.channel_type);
    const data = {
      name: name.trim() || `${automationLabels[autoType]} · ${channelDefinitions[selectedChannel.channel_type]?.label}`,
      channel_id: channelId,
      automation_type: autoType,
      config,
      status: editTarget?.status || (isMetaChannel ? 'pausada' : 'ativa'),
    };

    try {
      await base44.functions.invoke('manageClientResource', {
        action: editTarget ? 'update' : 'create',
        resource: 'automation',
        client_id: clientId,
        id: editTarget?.id,
        data,
      });
      toast({
        title: 'Automação salva',
        description: isMetaChannel && !editTarget ? 'A automação Meta foi criada pausada para homologação.' : undefined,
      });
      setDialogOpen(false);
      load();
    } catch (error) {
      toast({ title: 'Erro', description: error.message, variant: 'destructive' });
    }
  };

  const handleToggle = async (automation) => {
    try {
      const activating = automation.status !== 'ativa';
      const nextState = buildAutomationStateUpdate(automation, activating);
      const nextStatus = nextState.status;
      const channel = channels.find((item) => item.id === automation.channel_id);
      if (nextStatus === 'ativa' && channel && ['instagram', 'facebook_page', 'messenger'].includes(channel.channel_type)) {
        const subscription = await base44.functions.invoke('ensureMetaWebhookSubscription', {
          channel_id: channel.id,
          automation_type: automation.automation_type,
        });
        if (subscription.data?.error || subscription.data?.success !== true) {
          throw new Error(subscription.data?.error || 'A Meta não confirmou a assinatura dos eventos deste canal.');
        }
        const validation = await base44.functions.invoke('getMetaChannelReport', { channel_id: channel.id });
        if (validation.data?.error) throw new Error(validation.data.error);
      }
      await base44.functions.invoke('manageClientResource', {
        action: 'update',
        resource: 'automation',
        client_id: clientId,
        id: automation.id,
        data: { status: nextStatus, config: nextState.config },
      });
      toast({ title: nextStatus === 'ativa' ? 'Automação ativada' : 'Automação pausada' });
      load();
    } catch (error) {
      toast({ title: 'Não foi possível ativar', description: error?.response?.data?.error || error.message, variant: 'destructive' });
    }
  };

  const openDiagnostics = async (automation) => {
    const channel = channels.find((item) => item.id === automation.channel_id);
    setDiagnosticTarget(automation);
    setDiagnostics({ comments: [], messages: [], events: [] });
    if (!channel) return;
    setDiagnosticsLoading(true);
    try {
      const response = await base44.functions.invoke('getMetaInbox', { channel_id: channel.id });
      if (response.data?.error) throw new Error(response.data.error);
      setDiagnostics(filterAutomationDiagnostics(response.data || {}, automation.id));
    } catch (error) {
      setDiagnostics({ comments: [], messages: [], events: [{ id: 'load-error', status: 'error', error: error.message }] });
    } finally {
      setDiagnosticsLoading(false);
    }
  };

  const handleDelete = async (automation) => {
    try {
      await base44.functions.invoke('manageClientResource', {
        action: 'delete',
        resource: 'automation',
        client_id: clientId,
        id: automation.id,
      });
      toast({ title: 'Automação excluída' });
      load();
    } catch (error) {
      toast({ title: 'Erro', description: error.message, variant: 'destructive' });
    }
  };

  const renderedAutomations = useMemo(() => automations.map((automation) => ({
    ...automation,
    channel: channels.find((channel) => channel.id === automation.channel_id),
  })), [automations, channels]);

  return (
    <div className="py-6">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Automações por canal</h2>
          <p className="mt-1 text-sm text-muted-foreground">Cada canal possui gatilhos e mensagens compatíveis com sua plataforma.</p>
        </div>
        <Button onClick={openAdd} disabled={!channels.length}><Plus className="mr-2 h-4 w-4" /> Nova automação</Button>
      </div>

      <div className="mb-6 flex flex-wrap gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-2">
        <Button variant={activeSection === 'automations' ? 'default' : 'ghost'} onClick={() => setActiveSection('automations')}>Minhas automações</Button>
        <Button variant={activeSection === 'basic' ? 'default' : 'ghost'} onClick={() => setActiveSection('basic')}>Básico</Button>
        <Button variant={activeSection === 'sequences' ? 'default' : 'ghost'} onClick={() => setActiveSection('sequences')}>Sequências</Button>
      </div>

      {activeSection === 'basic' ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[
            ['Cumprimentar novos seguidores', 'Envie uma primeira mensagem quando o canal permitir este gatilho.'],
            ['Iniciadores de conversa', 'Configure perguntas frequentes para facilitar o primeiro contato.'],
            ['Palavras-chave', 'Inicie fluxos quando uma palavra ou frase for recebida.'],
            ['Resposta padrão', 'Defina uma resposta segura quando nenhuma regra específica corresponder.'],
            ['Menu principal', 'Organize atalhos permanentes para informações e fluxos importantes.'],
          ].map(([title, description]) => <Card key={title} className="p-5"><p className="kesher-eyebrow">Automação básica</p><h3 className="mt-2 font-heading text-base font-bold">{title}</h3><p className="mt-2 min-h-12 text-sm text-muted-foreground">{description}</p><Button variant="outline" className="mt-4" onClick={openAdd}>Configurar</Button></Card>)}
        </div>
      ) : activeSection === 'sequences' ? (
        <Card className="overflow-hidden"><div className="flex items-center justify-between border-b p-5"><div><h3 className="font-heading text-lg font-bold">Sequências</h3><p className="mt-1 text-sm text-muted-foreground">Séries programadas de mensagens para contatos inscritos.</p></div><Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" /> Nova sequência</Button></div><div className="grid grid-cols-[minmax(0,1fr)_100px_100px_120px_100px] gap-3 border-b bg-zinc-50 px-5 py-3 text-xs font-semibold text-zinc-500"><span>Nome</span><span>Assinantes</span><span>Mensagens</span><span>Taxa de abertura</span><span>CTR</span></div><div className="grid grid-cols-[minmax(0,1fr)_100px_100px_120px_100px] gap-3 px-5 py-5 text-sm"><span className="font-semibold">Nenhuma sequência configurada</span><span>0</span><span>0</span><span>—</span><span>—</span></div></Card>
      ) : loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : renderedAutomations.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">Nenhuma automação configurada.</Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {renderedAutomations.map((automation) => {
            const channel = automation.channel;
            const definition = channelDefinitions[channel?.channel_type];
            const Icon = definition?.icon || Zap;
            const isMetaChannel = ['instagram', 'facebook_page', 'messenger'].includes(channel?.channel_type);
            const isVisualDraft = automation.config?.editor_mode === 'visual_draft';
            return (
              <Card key={automation.id} className="p-5">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="rounded-lg bg-primary/10 p-2"><Icon className="h-4 w-4 text-primary" /></div>
                    <div>
                      <p className="kesher-eyebrow">{definition?.label || 'Canal não identificado'}</p>
                      <h3 className="mt-1 text-sm font-semibold">{automation.name}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{automationLabels[automation.automation_type] || automation.automation_type}</p>
                      {channel && <p className="mt-1 text-xs font-medium">{channel.channel_name}</p>}
                    </div>
                  </div>
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                    automation.status === 'ativa'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}>{automation.status}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isMetaChannel && (
                    <Button
                      variant="default"
                      size="sm"
                      className="flex-1"
                      onClick={() => navigate(`/client/${clientId}/automations/${automation.id}/editor`)}
                    >
                      <GitBranch className="mr-1.5 h-3.5 w-3.5" /> Editor visual
                    </Button>
                  )}
                  <Button variant={automation.status === 'ativa' ? 'outline' : 'default'} size="sm" onClick={() => handleToggle(automation)}>{automation.status === 'ativa' ? 'Pausar' : isVisualDraft ? 'Publicar e ativar' : 'Validar e ativar'}</Button>
                  {isMetaChannel && <Button variant="outline" size="sm" onClick={() => openDiagnostics(automation)}><Activity className="mr-1.5 h-3.5 w-3.5" /> Logs</Button>}
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(automation)}><Pencil className="mr-1.5 h-3.5 w-3.5" /> Editar formulário</Button>
                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => handleDelete(automation)}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AutomationTemplateGallery
        open={galleryOpen}
        onOpenChange={setGalleryOpen}
        channels={channels}
        onSelect={openTemplate}
      />

      <Dialog open={Boolean(diagnosticTarget)} onOpenChange={(open) => { if (!open) setDiagnosticTarget(null); }}>
        <DialogContent className="max-h-[85vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Logs · {diagnosticTarget?.name}</DialogTitle>
          </DialogHeader>
          {diagnosticsLoading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">Carregando eventos do webhook...</div>
          ) : (
            <div className="space-y-5 py-2">
              <div className="grid gap-3 sm:grid-cols-3">
                <Card className="p-4"><p className="text-xs text-muted-foreground">Eventos</p><p className="mt-1 text-xl font-bold">{diagnostics.events.length}</p></Card>
                <Card className="p-4"><p className="text-xs text-muted-foreground">Comentários</p><p className="mt-1 text-xl font-bold">{diagnostics.comments.length}</p></Card>
                <Card className="p-4"><p className="text-xs text-muted-foreground">Mensagens</p><p className="mt-1 text-xl font-bold">{diagnostics.messages.length}</p></Card>
              </div>
              {[...diagnostics.events, ...diagnostics.comments, ...diagnostics.messages]
                .sort((a, b) => new Date(b.received_at || b.occurred_at || 0) - new Date(a.received_at || a.occurred_at || 0))
                .slice(0, 100)
                .map((item) => (
                  <div key={item.id} className="rounded-lg border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase text-primary">{item.event_type || (item.external_comment_id ? 'comentário' : 'mensagem')}</span>
                      <span className="rounded-full border px-2 py-0.5 text-xs">{item.status || 'sem status'}</span>
                    </div>
                    {(item.text || item.reply_text) && <p className="mt-2 whitespace-pre-wrap text-sm">{item.text || item.reply_text}</p>}
                    {item.error && <p className="mt-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{item.error}</p>}
                    <p className="mt-2 text-xs text-muted-foreground">{item.received_at || item.occurred_at ? new Date(item.received_at || item.occurred_at).toLocaleString('pt-BR') : ''}</p>
                  </div>
                ))}
              {!diagnostics.events.length && !diagnostics.comments.length && !diagnostics.messages.length && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                  Nenhum evento foi associado a esta automação. Se você acabou de comentar, isso indica que o webhook não recebeu o evento ou que nenhuma automação publicada correspondeu ao gatilho.
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader><DialogTitle>{editTarget ? 'Editar automação' : 'Nova automação'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <Label>Canal</Label>
              <Select value={channelId} onValueChange={resetForChannel} disabled={Boolean(editTarget)}>
                <SelectTrigger><SelectValue placeholder="Selecione um canal" /></SelectTrigger>
                <SelectContent>{channels.map((channel) => <SelectItem key={channel.id} value={channel.id}>{channelLabel(channel)}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            {selectedChannel && (
              <div className="rounded-lg border bg-muted/40 px-4 py-3 text-sm">
                <strong>{channelDefinitions[selectedChannel.channel_type]?.label}:</strong> {selectedChannel.channel_name}
              </div>
            )}

            <div>
              <Label>Tipo de automação</Label>
              <Select value={autoType} onValueChange={setAutoType} disabled={Boolean(editTarget)}>
                <SelectTrigger><SelectValue placeholder="Selecione o tipo" /></SelectTrigger>
                <SelectContent>{availableTypes.map((type) => <SelectItem key={type.value} value={type.value}>{type.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div><Label>Nome interno</Label><Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Instagram · Comentários comerciais" /></div>

            {autoType === 'review_notification' ? (
              <>
                <div>
                  <Label>Números para notificação</Label>
                  <div className="mt-1 flex gap-2"><Input value={newNumber} onChange={(event) => setNewNumber(event.target.value)} placeholder="5514999999999" /><Button type="button" variant="outline" onClick={() => { if (newNumber.trim()) setNumbers([...numbers, newNumber.trim()]); setNewNumber(''); }}>Adicionar</Button></div>
                </div>
                <div className="flex items-center gap-3"><Switch checked={notifyOnlyNegative} onCheckedChange={setNotifyOnlyNegative} /><Label>Notificar somente avaliações negativas</Label></div>
              </>
            ) : (
              <>
                <div>
                  <Label>Modo de resposta</Label>
                  <Select value={mode} onValueChange={setMode}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="manual">Resposta predefinida automática</SelectItem><SelectItem value="ia">Resposta automática com IA</SelectItem></SelectContent></Select>
                </div>
                {mode === 'ia' && (
                  <div><Label>Tom da resposta gerada</Label><Select value={tone} onValueChange={setTone}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{toneOptions.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select><p className="mt-1 text-xs text-muted-foreground">A IA criará a resposta no momento do comentário ou da mensagem. Nenhum template é necessário.</p></div>
                )}
                {autoType === 'keyword_trigger' && <div><Label>Palavras-chave</Label><Input value={keywords} onChange={(event) => setKeywords(event.target.value)} placeholder="preço, orçamento, catálogo" /><p className="mt-1 text-xs text-muted-foreground">Separe palavras ou frases por vírgula.</p></div>}
                {mode === 'manual' && <div>
                  <Label>{autoType === 'auto_reply_review' ? 'Respostas para avaliações positivas' : 'Respostas automáticas predefinidas'}</Label>
                  {templates.map((template, index) => (
                    <div key={index} className="mt-2 flex gap-2"><Textarea value={template} onChange={(event) => setTemplates(templates.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} rows={3} placeholder="Escreva uma resposta adequada a este canal..." />{templates.length > 1 && <Button type="button" variant="ghost" onClick={() => setTemplates(templates.filter((_, itemIndex) => itemIndex !== index))}><Trash2 className="h-4 w-4" /></Button>}</div>
                  ))}
                  {templates.length < 5 && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setTemplates([...templates, ''])}><Plus className="mr-1 h-4 w-4" /> Adicionar variação</Button>}
                  <p className="mt-2 text-xs text-muted-foreground">Estas respostas serão enviadas automaticamente quando a regra estiver ativa. Não existe fila de revisão no modo predefinido.</p>
                </div>}
                {autoType === 'auto_reply_review' && mode === 'manual' && (
                  <div>
                    <Label>Respostas para avaliações negativas</Label>
                    {negativeTemplates.map((template, index) => (
                      <Textarea key={index} className="mt-2" value={template} onChange={(event) => setNegativeTemplates(negativeTemplates.map((item, itemIndex) => itemIndex === index ? event.target.value : item))} rows={3} placeholder="Resposta acolhedora e orientada à solução..." />
                    ))}
                  </div>
                )}
              </>
            )}

            {selectedChannel && ['instagram', 'facebook_page', 'messenger'].includes(selectedChannel.channel_type) && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                A automação será criada pausada. O próprio Kesher fará a validação técnica do canal antes da ativação; você não precisará configurar cada automação no painel da Meta.
              </div>
            )}
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button><Button onClick={handleSave}>Salvar automação</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
