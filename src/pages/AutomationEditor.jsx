// @ts-nocheck
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ArrowLeft, Bot, Brain, CheckCircle2, CircleStop, Clock, Copy, Eye, FileImage, FlaskConical, GitBranch, Hand, History, LayoutGrid, LayoutList, MessageSquare, MoreVertical, Network, NotebookPen, Plus, RotateCcw, Save, ShieldAlert, Tag, Trash2, UserCog, Video, Webhook, Workflow, Zap } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import {
  buildVisualDraftConfig,
  createDraftNode,
  createLegacyGraph,
  restoreVisualBuilderVersion,
  simulateGraph,
  validateGraph,
} from '@/components/automation-editor/automationGraph';
import { buildAutomationStateUpdate } from '@/components/automation-editor/automationActivation';
import FlowBuilderErrorBoundary from '@/components/automation-editor/FlowBuilderErrorBoundary';

const META_CHANNELS = new Set(['instagram', 'facebook_page', 'messenger']);

const nodeVisuals = {
  trigger: {
    eyebrow: 'Gatilho',
    icon: Zap,
    accent: 'border-l-[#C4191F]',
  },
  condition: {
    eyebrow: 'Condição',
    icon: GitBranch,
    accent: 'border-l-zinc-800',
  },
  message: {
    eyebrow: 'Ação',
    icon: MessageSquare,
    accent: 'border-l-[#C4191F]',
  },
  image: { eyebrow: 'Conteúdo', icon: FileImage, accent: 'border-l-zinc-700' },
  video: { eyebrow: 'Conteúdo', icon: Video, accent: 'border-l-zinc-700' },
  buttons: { eyebrow: 'Interação', icon: LayoutGrid, accent: 'border-l-[#C4191F]' },
  delay: { eyebrow: 'Lógica', icon: Clock, accent: 'border-l-amber-600' },
  ai_response: { eyebrow: 'IA', icon: Brain, accent: 'border-l-[#C4191F]' },
  tag: { eyebrow: 'Dados', icon: Tag, accent: 'border-l-emerald-700' },
  crm_update: { eyebrow: 'CRM', icon: UserCog, accent: 'border-l-emerald-700' },
  user_input: { eyebrow: 'Captura', icon: MessageSquare, accent: 'border-l-emerald-700' },
  webhook: { eyebrow: 'Integração', icon: Webhook, accent: 'border-l-zinc-900' },
  http_request: { eyebrow: 'Integração', icon: Network, accent: 'border-l-zinc-900' },
  transfer_human: { eyebrow: 'Atendimento', icon: Hand, accent: 'border-l-amber-700' },
  note: { eyebrow: 'Nota', icon: NotebookPen, accent: 'border-l-zinc-400' },
  stop: {
    eyebrow: 'Encerramento',
    icon: CircleStop,
    accent: 'border-l-zinc-500',
  },
};

function FlowNode({ data, type, selected }) {
  const visual = nodeVisuals[type] || nodeVisuals.message;
  const Icon = visual.icon;

  return (
    <div className={`min-w-[220px] rounded-xl border border-zinc-200 border-l-4 bg-white px-4 py-3 shadow-sm transition-shadow ${visual.accent} ${selected ? 'ring-2 ring-[#C4191F]/30 shadow-md' : ''}`}>
      {type !== 'trigger' && <Handle type="target" position={Position.Left} className="!h-3 !w-3 !border-2 !border-white !bg-zinc-700" />}
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-zinc-100 p-2"><Icon className="h-4 w-4 text-zinc-800" /></div>
        <div className="min-w-0">
          <p className="font-heading text-[10px] font-bold uppercase tracking-[0.16em] text-[#C4191F]">{visual.eyebrow}</p>
          <p className="mt-1 truncate text-sm font-semibold text-zinc-950">{data.label}</p>
          {type === 'condition' && <p className="mt-1 text-xs text-zinc-500">{data.keywords?.length || 0} palavra(s)-chave</p>}
          {type === 'message' && <p className="mt-1 text-xs text-zinc-500">{data.mode === 'ai' ? 'Resposta com IA' : 'Mensagem predefinida'}</p>}
        </div>
      </div>
      {type !== 'stop' && <Handle type="source" position={Position.Right} className="!h-3 !w-3 !border-2 !border-white !bg-[#C4191F]" />}
    </div>
  );
}

const nodeTypes = Object.fromEntries(
  Object.keys(nodeVisuals).map((type) => [type, (props) => <FlowNode {...props} type={type} />]),
);

function PaletteButton({ icon: Icon, label, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-left text-sm font-medium text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="rounded-md bg-zinc-100 p-1.5"><Icon className="h-4 w-4" /></span>
      <span>{label}</span>
      <Plus className="ml-auto h-3.5 w-3.5 text-zinc-400" />
    </button>
  );
}

export default function AutomationEditor() {
  const { id: clientId, automationId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const [automation, setAutomation] = useState(null);
  const [channel, setChannel] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState('');
  const [validation, setValidation] = useState({ valid: false, errors: [] });
  const [simulationEvent, setSimulationEvent] = useState('comment');
  const [simulationText, setSimulationText] = useState('');
  const [simulationResult, setSimulationResult] = useState(null);
  const [restoredVersion, setRestoredVersion] = useState(null);
  const [builderMode, setBuilderMode] = useState(location.state?.builderMode === 'basic' ? 'basic' : 'flow');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [graphViewport, setGraphViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await base44.functions.invoke('getAccessibleWorkspace');
        const workspace = response.data || {};
        const nextAutomation = (workspace.automations || []).find(
          (item) => item.id === automationId && item.client_id === clientId,
        );
        const nextChannel = (workspace.channels || []).find(
          (item) => item.id === nextAutomation?.channel_id && item.client_id === clientId,
        );

        if (!nextAutomation || !nextChannel || !META_CHANNELS.has(nextChannel.channel_type)) {
          throw new Error('Esta automação Meta não está disponível para esta conta.');
        }

        const graph = createLegacyGraph(nextAutomation);
        if (!active) return;
        setAutomation(nextAutomation);
        setChannel(nextChannel);
        setNodes(graph.nodes);
        setEdges(graph.edges);
        setGraphViewport(graph.viewport || { x: 0, y: 0, zoom: 1 });
        setValidation(validateGraph(graph));
      } catch (error) {
        toast({
          title: 'Editor indisponível',
          description: error.message,
          variant: 'destructive',
        });
        navigate(`/client/${clientId}?tab=automations`, { replace: true });
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [automationId, clientId, navigate, setEdges, setNodes, toast]);

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) || null,
    [nodes, selectedNodeId],
  );

  const visualVersions = useMemo(() => {
    const versions = Array.isArray(automation?.config?.visual_builder_versions)
      ? automation.config.visual_builder_versions
      : [];
    return [...versions].reverse();
  }, [automation]);

  const onConnect = useCallback((connection) => {
    if (!connection.source || !connection.target || connection.source === connection.target) return;
    setEdges((currentEdges) => addEdge({ ...connection, type: 'smoothstep' }, currentEdges));
  }, [setEdges]);

  const updateSelectedNode = (patch) => {
    if (!selectedNode) return;
    setNodes((currentNodes) => currentNodes.map((node) => (
      node.id === selectedNode.id
        ? { ...node, data: { ...node.data, ...patch } }
        : node
    )));
  };

  const addNode = (type) => {
    if (nodes.length >= 30) {
      toast({ title: 'Limite do rascunho', description: 'Este editor aceita até 30 etapas.' });
      return;
    }
    if (type === 'trigger' && nodes.some((node) => node.type === 'trigger')) {
      toast({ title: 'Gatilho já existe', description: 'Cada fluxo pode possuir somente um gatilho.' });
      return;
    }

    const node = createDraftNode(type, nodes.length);
    if (!node) return;
    setNodes((currentNodes) => [...currentNodes, node]);
    setSelectedNodeId(node.id);
  };

  const removeSelectedNode = () => {
    if (!selectedNode || selectedNode.type === 'trigger') return;
    setNodes((currentNodes) => currentNodes.filter((node) => node.id !== selectedNode.id));
    setEdges((currentEdges) => currentEdges.filter(
      (edge) => edge.source !== selectedNode.id && edge.target !== selectedNode.id,
    ));
    setSelectedNodeId('');
  };

  const runValidation = () => {
    const result = validateGraph({ nodes, edges });
    setValidation(result);
    toast({
      title: result.valid ? 'Fluxo válido' : 'Fluxo ainda incompleto',
      description: result.valid
        ? 'O rascunho está estruturalmente correto, mas permanece desativado.'
        : result.errors[0],
      variant: result.valid ? undefined : 'destructive',
    });
    return result;
  };

  const runSimulation = () => {
    const result = simulateGraph({ nodes, edges }, {
      eventType: simulationEvent,
      text: simulationText,
    });
    setSimulationResult(result);
  };

  const restoreVersion = (snapshot) => {
    const confirmed = window.confirm('Restaurar esta versão no editor? Alterações ainda não salvas no canvas serão substituídas.');
    if (!confirmed) return;

    const restoredGraph = restoreVisualBuilderVersion(snapshot);
    const restoredValidation = validateGraph(restoredGraph);
    setNodes(restoredGraph.nodes);
    setEdges(restoredGraph.edges);
    setGraphViewport(restoredGraph.viewport || { x: 0, y: 0, zoom: 1 });
    setValidation(restoredValidation);
    setSelectedNodeId('');
    setSimulationResult(null);
    setRestoredVersion(snapshot.version_number || '?');
    toast({
      title: `Versão ${snapshot.version_number || ''} carregada`,
      description: 'A restauração está somente no editor. Salve o rascunho para registrá-la como uma nova versão.',
    });
  };

  const saveDraft = async () => {
    const result = runValidation();
    setSaving(true);

    try {
      const nextConfig = buildVisualDraftConfig(automation.config || {}, {
        nodes: result.graph.nodes,
        edges: result.graph.edges,
        viewport: graphViewport,
      }, {
        restoredFromVersion: restoredVersion,
      });

      await base44.functions.invoke('manageClientResource', {
        action: 'update',
        resource: 'automation',
        client_id: clientId,
        id: automation.id,
        data: {
          name: automation.name,
          channel_id: automation.channel_id,
          automation_type: automation.automation_type,
          config: nextConfig,
          status: 'pausada',
        },
      });

      setAutomation((current) => ({
        ...current,
        config: nextConfig,
        status: 'pausada',
      }));
      setRestoredVersion(null);
      toast({
        title: 'Rascunho salvo',
        description: 'Execução Meta permanece desativada. Nenhuma mensagem foi enviada.',
      });
    } catch (error) {
      toast({
        title: 'Não foi possível salvar',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const publishAutomation = async () => {
    const result = runValidation();
    if (!result.valid) return;
    setPublishing(true);
    try {
      const draftConfig = buildVisualDraftConfig(automation.config || {}, {
        nodes: result.graph.nodes,
        edges: result.graph.edges,
        viewport: graphViewport,
      });
      const nextState = buildAutomationStateUpdate({ ...automation, config: draftConfig }, true);
      const subscription = await base44.functions.invoke('ensureMetaWebhookSubscription', {
        channel_id: channel.id,
        automation_type: automation.automation_type,
      });
      if (subscription.data?.error || subscription.data?.success !== true) {
        throw new Error(subscription.data?.error || 'A Meta não confirmou a assinatura dos eventos.');
      }
      await base44.functions.invoke('manageClientResource', {
        action: 'update',
        resource: 'automation',
        client_id: clientId,
        id: automation.id,
        data: {
          name: automation.name,
          channel_id: automation.channel_id,
          automation_type: automation.automation_type,
          config: nextState.config,
          status: nextState.status,
        },
      });
      setAutomation((current) => ({ ...current, config: nextState.config, status: nextState.status }));
      toast({ title: 'Automação publicada e ativada', description: 'O webhook foi assinado e o runtime está autorizado a executar este fluxo.' });
    } catch (error) {
      toast({ title: 'Não foi possível publicar', description: error?.response?.data?.error || error.message, variant: 'destructive' });
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-zinc-200 border-t-[#C4191F]" /></div>;
  }

  if (!automation || !channel) return null;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F5F5F5] p-4 lg:p-6">
      <div className="mx-auto max-w-[1800px]">
        <div className="mb-4 flex flex-col gap-4 rounded-xl border border-zinc-200 bg-white px-4 py-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/client/${clientId}?tab=automations`}><ArrowLeft className="mr-2 h-4 w-4" /> Voltar</Link>
            </Button>
            <div className="border-l border-zinc-200 pl-4">
              <p className="kesher-eyebrow">{channel.channel_type.replace('_page', '').replace('_', ' ')}</p>
              <h1 className="mt-1 font-heading text-xl font-bold text-zinc-950">{automation.name}</h1>
              <p className="mt-1 text-sm text-zinc-500">{channel.channel_name}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${automation.status === 'ativa' && automation.config?.execution_enabled ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
              <ShieldAlert className="mr-1.5 h-3.5 w-3.5" /> {automation.status === 'ativa' && automation.config?.execution_enabled ? 'Publicada — execução ativa' : 'Rascunho — execução desativada'}
            </span>
            <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-1">
              <Button size="sm" variant={builderMode === 'basic' ? 'default' : 'ghost'} onClick={() => setBuilderMode('basic')}><LayoutList className="mr-2 h-4 w-4" /> Básico</Button>
              <Button size="sm" variant={builderMode === 'flow' ? 'default' : 'ghost'} onClick={() => setBuilderMode('flow')}><Workflow className="mr-2 h-4 w-4" /> Fluxos</Button>
            </div>
            <Button variant="outline" onClick={() => setPreviewOpen((value) => !value)}><Eye className="mr-2 h-4 w-4" /> Visualização</Button>
            <Button onClick={publishAutomation} disabled={publishing}>{publishing ? 'Publicando...' : automation.status === 'ativa' && automation.config?.execution_enabled ? 'Republicar' : 'Publicar e ativar'}</Button>
            <div className="relative">
              <Button variant="outline" size="icon" onClick={() => setActionsOpen((value) => !value)} aria-label="Mais ações"><MoreVertical className="h-4 w-4" /></Button>
              {actionsOpen && <div className="absolute right-0 top-11 z-40 w-60 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl"><button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100"><Copy className="h-4 w-4" /> Duplicar rascunho</button><button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100"><Workflow className="h-4 w-4" /> Converter canal</button><button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100"><Copy className="h-4 w-4" /> Copiar para outro cliente</button><div className="my-1 border-t" /><button type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-zinc-400" disabled><RotateCcw className="h-4 w-4" /> Reverter para publicado</button></div>}
            </div>
            <Button variant="outline" onClick={runValidation}><CheckCircle2 className="mr-2 h-4 w-4" /> Validar</Button>
            <Button onClick={saveDraft} disabled={saving}><Save className="mr-2 h-4 w-4" /> {saving ? 'Salvando...' : 'Salvar rascunho'}</Button>
          </div>
        </div>

        <div className="mb-4 rounded-xl border border-zinc-300 bg-zinc-950 px-4 py-3 text-sm text-white">
          Salvar rascunho pausa a execução. Publicar e ativar valida o fluxo, confirma a assinatura do webhook e libera o runtime Meta.
          {restoredVersion && (
            <span className="ml-2 font-semibold text-amber-300">Versão {restoredVersion} carregada em memória; salve para criar uma nova versão.</span>
          )}
        </div>

        <div className="grid min-h-[720px] gap-4 xl:grid-cols-[240px_minmax(0,1fr)_320px]">
          <Card className="h-fit space-y-3 p-4">
            <div>
              <p className="kesher-eyebrow">Etapas</p>
              <h2 className="mt-1 font-heading text-base font-bold">Montar fluxo</h2>
            </div>
            <PaletteButton icon={Zap} label="Gatilho" onClick={() => addNode('trigger')} disabled={nodes.some((node) => node.type === 'trigger')} />
            <PaletteButton icon={GitBranch} label="Condição" onClick={() => addNode('condition')} />
            <p className="pt-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">Conteúdo</p>
            <PaletteButton icon={MessageSquare} label="Mensagem" onClick={() => addNode('message')} />
            <PaletteButton icon={FileImage} label="Imagem" onClick={() => addNode('image')} />
            <PaletteButton icon={Video} label="Vídeo" onClick={() => addNode('video')} />
            <PaletteButton icon={LayoutGrid} label="Botões e escolhas" onClick={() => addNode('buttons')} />
            <p className="pt-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">Lógica e IA</p>
            <PaletteButton icon={Clock} label="Aguardar" onClick={() => addNode('delay')} />
            <PaletteButton icon={Brain} label="Resposta com IA" onClick={() => addNode('ai_response')} />
            <p className="pt-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">Dados e integrações</p>
            <PaletteButton icon={Tag} label="Aplicar tag" onClick={() => addNode('tag')} />
            <PaletteButton icon={UserCog} label="Atualizar CRM" onClick={() => addNode('crm_update')} />
            <PaletteButton icon={MessageSquare} label="Capturar dado do usuário" onClick={() => addNode('user_input')} />
            <PaletteButton icon={Webhook} label="Webhook" onClick={() => addNode('webhook')} />
            <PaletteButton icon={Network} label="Requisição HTTP" onClick={() => addNode('http_request')} />
            <PaletteButton icon={Hand} label="Transferir para humano" onClick={() => addNode('transfer_human')} />
            <PaletteButton icon={NotebookPen} label="Nota interna" onClick={() => addNode('note')} />
            <PaletteButton icon={CircleStop} label="Encerramento" onClick={() => addNode('stop')} />
            <div className="border-t border-zinc-200 pt-3 text-xs text-zinc-500">
              Conecte as etapas pelos pontos laterais. Limite: 30 etapas e 40 conexões.
            </div>
          </Card>

          <Card className="relative min-h-[720px] overflow-hidden bg-[#FAFAFA]">
            {builderMode === 'basic' ? (
              <div className="grid h-[720px] grid-cols-[280px_minmax(0,1fr)]">
                <aside className="overflow-y-auto border-r border-zinc-200 bg-white p-4"><p className="kesher-eyebrow">Etapas da comunicação</p><div className="mt-4 space-y-2">{nodes.map((node, index) => <button key={node.id} type="button" onClick={() => setSelectedNodeId(node.id)} className={`w-full rounded-xl border p-3 text-left ${selectedNodeId === node.id ? 'border-[#C4191F] bg-red-50' : 'border-zinc-200 bg-white'}`}><p className="text-xs font-semibold text-zinc-500">Etapa {index + 1}</p><p className="mt-1 text-sm font-bold text-zinc-900">{node.data.label}</p></button>)}</div><Button variant="outline" className="mt-3 w-full" onClick={() => addNode('message')}><Plus className="mr-2 h-4 w-4" /> Criar nova etapa</Button></aside>
                <div className="flex items-center justify-center bg-zinc-100 p-8"><div className="w-full max-w-sm rounded-[2.5rem] border-[10px] border-zinc-900 bg-white p-6 shadow-xl"><div className="mx-auto mb-8 h-5 w-28 rounded-full bg-zinc-900" />{nodes.filter((node) => node.type === 'message').length ? <div className="space-y-3">{nodes.filter((node) => node.type === 'message').map((node) => <div key={node.id} className="mr-8 rounded-2xl rounded-tl-sm bg-zinc-100 p-4 text-sm">{node.data.mode === 'ai' ? 'Resposta gerada com IA' : node.data.text || 'Configure esta mensagem'}</div>)}</div> : <p className="text-center text-sm text-zinc-400">Adicione uma mensagem para visualizar a conversa.</p>}</div></div>
              </div>
            ) : (
            <FlowBuilderErrorBoundary>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={(_, node) => setSelectedNodeId(node.id)}
                onPaneClick={() => setSelectedNodeId('')}
                viewport={graphViewport}
                onViewportChange={setGraphViewport}
                minZoom={0.25}
                maxZoom={2}
                defaultEdgeOptions={{ type: 'smoothstep', animated: false, style: { stroke: '#52525b', strokeWidth: 2 } }}
                colorMode="light"
              >
                <Background color="#d4d4d8" gap={24} size={1} />
                <MiniMap
                  nodeColor={(node) => node.type === 'trigger' || node.type === 'message' ? '#C4191F' : '#27272a'}
                  maskColor="rgba(250,250,250,0.75)"
                />
                <Controls />
              </ReactFlow>
            </FlowBuilderErrorBoundary>
            )}
            {previewOpen && <div className="absolute inset-y-4 right-4 z-30 w-80 rounded-2xl border border-zinc-200 bg-white p-4 shadow-2xl"><div className="flex items-center justify-between"><h3 className="font-heading font-bold">Visualização</h3><Button variant="ghost" size="sm" onClick={() => setPreviewOpen(false)}>Fechar</Button></div><div className="mt-6 rounded-[2rem] border-8 border-zinc-900 p-5"><div className="space-y-3">{nodes.filter((node) => node.type === 'message').map((node) => <div key={node.id} className="rounded-2xl bg-zinc-100 p-3 text-sm">{node.data.mode === 'ai' ? 'Resposta com IA' : node.data.text || node.data.label}</div>)}</div></div></div>}
          </Card>

          <div className="space-y-4">
            <Card className="p-4">
              <p className="kesher-eyebrow">Configuração</p>
              <h2 className="mt-1 font-heading text-base font-bold">{selectedNode ? 'Editar etapa' : 'Selecione uma etapa'}</h2>

              {!selectedNode ? (
                <p className="mt-4 text-sm text-zinc-500">Clique em uma etapa no canvas para editar seu conteúdo.</p>
              ) : (
                <div className="mt-4 space-y-4">
                  <div>
                    <Label>Título da etapa</Label>
                    <Input value={selectedNode.data.label || ''} onChange={(event) => updateSelectedNode({ label: event.target.value })} maxLength={120} />
                  </div>

                  {selectedNode.type === 'trigger' && (
                    <div>
                      <Label>Evento recebido</Label>
                      <Select value={selectedNode.data.trigger === 'comment' ? 'comment_any' : selectedNode.data.trigger === 'message' ? 'default_reply' : selectedNode.data.trigger || 'comment_any'} onValueChange={(value) => updateSelectedNode({ trigger: value })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="comment_any">Comentário em qualquer publicação ou Reel</SelectItem>
                          <SelectItem value="comment_specific">Comentário em publicação ou Reel específico</SelectItem>
                          <SelectItem value="live_comment">Comentário durante uma Live</SelectItem>
                          <SelectItem value="dm_keyword">Palavra-chave recebida no Direct</SelectItem>
                          <SelectItem value="story_reply">Resposta ou reação a Story</SelectItem>
                          <SelectItem value="default_reply">Qualquer mensagem recebida</SelectItem>
                          <SelectItem value="new_follower">Novo seguidor</SelectItem>
                        </SelectContent>
                      </Select>

                      {selectedNode.data.trigger === 'comment_specific' && (
                        <div className="mt-3">
                          <Label>ID da publicação ou Reel</Label>
                          <Input value={selectedNode.data.content_id || ''} onChange={(event) => updateSelectedNode({ content_id: event.target.value })} placeholder="Selecione ou informe o conteúdo" maxLength={200} />
                        </div>
                      )}

                      {['comment_any', 'comment_specific', 'live_comment', 'dm_keyword'].includes(selectedNode.data.trigger) && (
                        <div className="mt-3">
                          <Label>Palavras-chave opcionais</Label>
                          <Input
                            value={(selectedNode.data.keywords || []).join(', ')}
                            onChange={(event) => updateSelectedNode({ keywords: event.target.value.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 20) })}
                            placeholder="quero, preço, catálogo"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {selectedNode.type === 'condition' && (
                    <>
                      <div>
                        <Label>Correspondência</Label>
                        <Select value={selectedNode.data.match || 'contains'} onValueChange={(value) => updateSelectedNode({ match: value })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="contains">Contém</SelectItem>
                            <SelectItem value="exact">É exatamente</SelectItem>
                            <SelectItem value="startsWith">Começa com</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Palavras-chave</Label>
                        <Input
                          value={(selectedNode.data.keywords || []).join(', ')}
                          onChange={(event) => updateSelectedNode({
                            keywords: event.target.value.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 20),
                          })}
                          placeholder="preço, catálogo, orçamento"
                        />
                      </div>
                    </>
                  )}

                  {['message', 'ai_response'].includes(selectedNode.type) && (
                    <>
                      <div>
                        <Label>Modo</Label>
                        <Select value={selectedNode.data.mode || 'template'} onValueChange={(value) => updateSelectedNode({ mode: value })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="template">Mensagem predefinida</SelectItem>
                            <SelectItem value="ai">Gerar com IA</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label>Entrega futura</Label>
                        <Select value={selectedNode.data.delivery || 'message'} onValueChange={(value) => updateSelectedNode({ delivery: value })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="public_reply">Resposta pública</SelectItem>
                            <SelectItem value="private_reply">Direct pelo comentário</SelectItem>
                            <SelectItem value="message">Mensagem/Direct</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      {selectedNode.data.mode === 'ai' ? (
                        <div>
                          <Label>Tom</Label>
                          <Select value={selectedNode.data.tone || 'amigavel'} onValueChange={(value) => updateSelectedNode({ tone: value })}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="amigavel">Amigável</SelectItem>
                              <SelectItem value="profissional">Profissional</SelectItem>
                              <SelectItem value="casual">Casual</SelectItem>
                              <SelectItem value="formal">Formal</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      ) : (
                        <div>
                          <Label>Mensagem</Label>
                          <Textarea
                            value={selectedNode.data.text || ''}
                            onChange={(event) => updateSelectedNode({ text: event.target.value })}
                            rows={6}
                            maxLength={1200}
                            placeholder="Escreva a resposta..."
                          />
                        </div>
                      )}
                    </>
                  )}

                  {['image', 'video'].includes(selectedNode.type) && (
                <>
                  <div>
                    <Label>URL da mídia</Label>
                    <Input value={selectedNode.data.url || ''} onChange={(event) => updateSelectedNode({ url: event.target.value })} placeholder="https://..." maxLength={1000} />
                  </div>
                  <div>
                    <Label>Legenda</Label>
                    <Textarea value={selectedNode.data.caption || ''} onChange={(event) => updateSelectedNode({ caption: event.target.value })} rows={3} maxLength={500} />
                  </div>
                </>
              )}

              {selectedNode.type === 'buttons' && (
                <>
                  <div>
                    <Label>Pergunta</Label>
                    <Textarea value={selectedNode.data.text || ''} onChange={(event) => updateSelectedNode({ text: event.target.value })} rows={3} maxLength={500} />
                  </div>
                  <div>
                    <Label>Opções, separadas por vírgula</Label>
                    <Input value={(selectedNode.data.options || []).join(', ')} onChange={(event) => updateSelectedNode({ options: event.target.value.split(',').map((value) => value.trim()).filter(Boolean).slice(0, 10) })} placeholder="Comprar, Saber mais, Falar com atendente" />
                  </div>
                </>
              )}

              {selectedNode.type === 'delay' && (
                <div>
                  <Label>Tempo de espera, em segundos</Label>
                  <Input type="number" min="1" max="86400" value={selectedNode.data.seconds || 5} onChange={(event) => updateSelectedNode({ seconds: Number(event.target.value) })} />
                </div>
              )}

              {selectedNode.type === 'user_input' && (
                <>
                  <div>
                    <Label>Tipo de dado</Label>
                    <Select value={selectedNode.data.input_type || 'text'} onValueChange={(value) => updateSelectedNode({ input_type: value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="text">Texto</SelectItem>
                        <SelectItem value="email">E-mail</SelectItem>
                        <SelectItem value="phone">Telefone</SelectItem>
                        <SelectItem value="number">Número</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>Campo de destino</Label>
                    <Input value={selectedNode.data.field || ''} onChange={(event) => updateSelectedNode({ field: event.target.value })} placeholder="Ex.: phone, email ou interesse" maxLength={120} />
                  </div>
                  <div>
                    <Label>Texto de consentimento</Label>
                    <Textarea value={selectedNode.data.consent_text || ''} onChange={(event) => updateSelectedNode({ consent_text: event.target.value })} rows={3} maxLength={500} />
                  </div>
                  <label className="flex items-center gap-2 text-sm text-zinc-700">
                    <input type="checkbox" checked={selectedNode.data.required !== false} onChange={(event) => updateSelectedNode({ required: event.target.checked })} />
                    Resposta obrigatória
                  </label>
                </>
              )}

              {['tag', 'crm_update', 'transfer_human', 'note'].includes(selectedNode.type) && (
                <div>
                  <Label>{selectedNode.type === 'tag' ? 'Tag' : selectedNode.type === 'crm_update' ? 'Alteração no CRM' : selectedNode.type === 'transfer_human' ? 'Equipe ou responsável' : 'Conteúdo da nota'}</Label>
                  <Textarea value={selectedNode.data.value || ''} onChange={(event) => updateSelectedNode({ value: event.target.value })} rows={3} maxLength={500} />
                </div>
              )}

              {['webhook', 'http_request'].includes(selectedNode.type) && (
                <>
                  <div>
                    <Label>Método</Label>
                    <Select value={selectedNode.data.method || 'POST'} onValueChange={(value) => updateSelectedNode({ method: value })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GET">GET</SelectItem>
                        <SelectItem value="POST">POST</SelectItem>
                        <SelectItem value="PUT">PUT</SelectItem>
                        <SelectItem value="PATCH">PATCH</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label>URL</Label>
                    <Input value={selectedNode.data.url || ''} onChange={(event) => updateSelectedNode({ url: event.target.value })} placeholder="https://..." maxLength={1000} />
                  </div>
                </>
              )}

              {selectedNode.type !== 'trigger' && (
                    <Button variant="outline" className="w-full text-destructive hover:text-destructive" onClick={removeSelectedNode}>
                      <Trash2 className="mr-2 h-4 w-4" /> Remover etapa
                    </Button>
                  )}
                </div>
              )}
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2">
                {validation.valid ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Bot className="h-5 w-5 text-[#C4191F]" />}
                <h2 className="font-heading text-sm font-bold">{validation.valid ? 'Estrutura válida' : 'Validação do rascunho'}</h2>
              </div>
              {validation.valid ? (
                <p className="mt-2 text-sm text-zinc-600">O fluxo possui gatilho e caminho até o encerramento.</p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm text-zinc-600">
                  {validation.errors.slice(0, 5).map((error) => <li key={error}>• {error}</li>)}
                </ul>
              )}
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-[#C4191F]" />
                <h2 className="font-heading text-sm font-bold">Histórico do rascunho</h2>
              </div>
              <p className="mt-2 text-xs text-zinc-500">Até cinco versões anteriores. Restaurar apenas carrega uma cópia no editor; o histórico original não é apagado.</p>
              {visualVersions.length === 0 ? (
                <p className="mt-3 rounded-lg border border-dashed border-zinc-300 px-3 py-3 text-sm text-zinc-500">O histórico aparecerá após o próximo salvamento.</p>
              ) : (
                <div className="mt-3 space-y-2">
                  {visualVersions.map((snapshot, index) => (
                    <div key={`${snapshot.version_number || 'sem-versao'}-${snapshot.saved_at || index}`} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-zinc-900">Versão {snapshot.version_number || '?'}</p>
                        <p className="truncate text-xs text-zinc-500">
                          {snapshot.saved_at ? new Date(snapshot.saved_at).toLocaleString('pt-BR') : 'Data não registrada'}
                        </p>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={() => restoreVersion(snapshot)}>
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Restaurar
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2">
                <FlaskConical className="h-5 w-5 text-[#C4191F]" />
                <h2 className="font-heading text-sm font-bold">Simular sem enviar</h2>
              </div>
              <div className="mt-4 space-y-3">
                <div>
                  <Label>Evento de teste</Label>
                  <Select value={simulationEvent} onValueChange={setSimulationEvent}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="comment">Comentário</SelectItem>
                      <SelectItem value="message">Mensagem/Direct</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Texto recebido</Label>
                  <Textarea
                    value={simulationText}
                    onChange={(event) => setSimulationText(event.target.value)}
                    rows={3}
                    maxLength={1200}
                    placeholder="Ex.: Quero receber o catálogo"
                  />
                </div>
                <Button variant="outline" className="w-full" onClick={runSimulation}>
                  <FlaskConical className="mr-2 h-4 w-4" /> Rodar simulação local
                </Button>
              </div>

              {simulationResult && (
                <div className={`mt-4 rounded-lg border px-3 py-3 text-sm ${
                  simulationResult.matched
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                }`}>
                  <p className="font-semibold">{simulationResult.matched ? 'O fluxo responderia' : 'O fluxo não responderia'}</p>
                  <p className="mt-1 text-xs">
                    Etapas percorridas: {simulationResult.steps.map((step) => step.data.label).join(' → ') || 'nenhuma'}
                  </p>
                  {simulationResult.preview && (
                    <div className="mt-3 rounded-md bg-white/80 p-2 text-xs">
                      <p><strong>Entrega:</strong> {simulationResult.preview.delivery}</p>
                      <p><strong>Modo:</strong> {simulationResult.preview.mode === 'ai' ? 'IA' : 'Template'}</p>
                      {simulationResult.preview.text && <p className="mt-1"><strong>Prévia:</strong> {simulationResult.preview.text}</p>}
                    </div>
                  )}
                </div>
              )}
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
