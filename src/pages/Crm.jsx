import { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import ContactTable, { sourceMeta } from '@/components/crm/ContactTable';
import ContactKanban from '@/components/crm/ContactKanban';
import ContactDetailSheet from '@/components/crm/ContactDetailSheet';
import ContactFormDialog from '@/components/crm/ContactFormDialog';
import PipelineManagerDialog from '@/components/crm/PipelineManagerDialog';
import { RefreshCw, Plus, Search, LayoutGrid, List, Settings2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import moment from 'moment';

const DEFAULT_LEADS_STAGES = [
  { key: 'novo', label: 'Novo' }, { key: 'contatado', label: 'Contatado' },
  { key: 'qualificado', label: 'Qualificado' }, { key: 'convertido', label: 'Convertido' }, { key: 'perdido', label: 'Perdido' },
];
const DEFAULT_POS_VENDA_STAGES = [
  { key: 'nova', label: 'Nova avaliação' }, { key: 'respondida', label: 'Respondida' },
  { key: 'acompanhamento', label: 'Em acompanhamento' }, { key: 'resolvido', label: 'Resolvido' },
];

export default function Crm() {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [clients, setClients] = useState([]);
  const [pipelines, setPipelines] = useState([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [view, setView] = useState('kanban');
  const [selectedPipelineId, setSelectedPipelineId] = useState('');
  const [selected, setSelected] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [pipelineMgrOpen, setPipelineMgrOpen] = useState(false);

  const ensureDefaults = async (accClients) => {
    const existing = await base44.entities.Pipeline.list('-created_date', 500);
    const byClient = {};
    existing.forEach((p) => { (byClient[p.client_id] = byClient[p.client_id] || []).push(p); });
    const toCreate = [];
    for (const c of accClients) {
      const list = byClient[c.id] || [];
      if (!list.some((p) => p.pipeline_type === 'leads')) toCreate.push({ client_id: c.id, name: 'Leads', pipeline_type: 'leads', stages: DEFAULT_LEADS_STAGES, position: 0 });
      if (!list.some((p) => p.pipeline_type === 'pos_venda')) toCreate.push({ client_id: c.id, name: 'Pós-venda', pipeline_type: 'pos_venda', stages: DEFAULT_POS_VENDA_STAGES, position: 1 });
    }
    if (toCreate.length) await base44.entities.Pipeline.bulkCreate(toCreate);
  };

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      const accClients = (workspace.data || {}).clients || [];
      setClients(accClients);
      const accIds = new Set(accClients.map((c) => c.id));
      await ensureDefaults(accClients);
      const allPipelines = await base44.entities.Pipeline.list('-position', 500);
      const myPipelines = allPipelines.filter((p) => accIds.has(p.client_id));
      setPipelines(myPipelines);

      const all = await base44.entities.Contact.list('-last_interaction_at', 500);
      let myContacts = all.filter((c) => accIds.has(c.client_id));

      // migrate contacts missing pipeline_id/stage
      const defByClient = {};
      myPipelines.forEach((p) => { defByClient[p.client_id] = defByClient[p.client_id] || {}; defByClient[p.client_id][p.pipeline_type] = p; });
      const updates = [];
      myContacts = myContacts.map((c) => {
        if (c.pipeline_id && c.stage) return c;
        const isReview = c.source === 'google_review';
        const def = defByClient[c.client_id]?.[isReview ? 'pos_venda' : 'leads'] || defByClient[c.client_id]?.['leads'];
        if (!def) return c;
        updates.push({ id: c.id, pipeline_id: def.id, stage: def.stages[0]?.key || '' });
        return { ...c, pipeline_id: def.id, stage: def.stages[0]?.key || '' };
      });
      if (updates.length) await base44.entities.Contact.bulkUpdate(updates).catch((e) => console.error(e));

      setContacts(myContacts);
      setSelectedPipelineId((prev) => prev || myPipelines[0]?.id || '');
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await base44.functions.invoke('syncContacts', {});
      const d = res.data || {};
      toast({ title: 'Sincronização concluída', description: `${d.created || 0} novos · ${d.updated || 0} atualizados` });
      await load();
    } catch (e) { toast({ title: 'Erro na sincronização', description: e.message, variant: 'destructive' }); }
    setSyncing(false);
  };

  const handleStageChange = async (contact, newStage) => {
    setContacts((prev) => prev.map((c) => (c.id === contact.id ? { ...c, stage: newStage } : c)));
    try {
      await base44.entities.Contact.update(contact.id, { stage: newStage });
    } catch (e) {
      toast({ title: 'Erro ao mover', description: e.message, variant: 'destructive' });
      setContacts((prev) => prev.map((c) => (c.id === contact.id ? { ...c, stage: contact.stage } : c)));
    }
  };

  const selectedPipeline = pipelines.find((p) => p.id === selectedPipelineId);
  const pipelineOptions = clientFilter === 'all' ? pipelines : pipelines.filter((p) => p.client_id === clientFilter);

  const filtered = useMemo(() => {
    let list = contacts;
    if (selectedPipelineId) list = list.filter((c) => c.pipeline_id === selectedPipelineId);
    if (clientFilter !== 'all') list = list.filter((c) => c.client_id === clientFilter);
    if (sourceFilter !== 'all') list = list.filter((c) => c.source === sourceFilter);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter((c) => (c.name || '').toLowerCase().includes(q) || (c.email || '').toLowerCase().includes(q) || (c.phone || '').toLowerCase().includes(q));
    }
    return list;
  }, [contacts, selectedPipelineId, clientFilter, sourceFilter, search]);

  const stageCounts = useMemo(() => {
    const counts = {};
    (selectedPipeline?.stages || []).forEach((s) => (counts[s.key] = 0));
    filtered.forEach((c) => { if (c.stage in counts) counts[c.stage]++; });
    return counts;
  }, [filtered, selectedPipeline]);

  const reminders = useMemo(() => {
    const endToday = moment().endOf('day');
    return contacts.filter((c) => c.follow_up_at && moment(c.follow_up_at).isSameOrBefore(endToday)).sort((a, b) => moment(a.follow_up_at).diff(moment(b.follow_up_at)));
  }, [contacts]);

  const handleSelect = (c) => { setSelected(c); setSheetOpen(true); };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">CRM</h1>
          <p className="text-muted-foreground">Pipelines e captura centralizada de clientes</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setPipelineMgrOpen(true)}><Settings2 className="w-4 h-4" /> Pipelines</Button>
          <Button variant="outline" onClick={handleSync} disabled={syncing}><RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} /> Sincronizar</Button>
          <Button onClick={() => setFormOpen(true)}><Plus className="w-4 h-4" /> Novo contato</Button>
        </div>
      </div>

      {reminders.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 mb-5">
          <p className="text-xs font-semibold text-amber-800 mb-2">Lembretes vencendo hoje ou atrasados ({reminders.length})</p>
          <div className="flex flex-wrap gap-2">
            {reminders.slice(0, 8).map((c) => (
              <button key={c.id} onClick={() => handleSelect(c)} className="rounded-lg border border-amber-300 bg-card px-3 py-1.5 text-xs hover:bg-amber-100 transition">
                <span className="font-medium">{c.name}</span>
                <span className="text-muted-foreground ml-2">{moment(c.follow_up_at).format('DD/MM')}</span>
                {c.reminder_note && <span className="text-muted-foreground ml-2">— {c.reminder_note}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedPipeline && (
        <div className="flex flex-wrap gap-3 mb-6">
          {(selectedPipeline.stages || []).map((s) => (
            <div key={s.key} className="rounded-xl border bg-card p-3 flex-1 min-w-[120px]">
              <p className="text-xs text-muted-foreground truncate">{s.label}</p>
              <p className="text-2xl font-bold mt-0.5">{stageCounts[s.key] || 0}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, email ou telefone" className="pl-9" />
        </div>
        <Select value={clientFilter} onValueChange={(v) => { setClientFilter(v); const opts = v === 'all' ? pipelines : pipelines.filter((p) => p.client_id === v); setSelectedPipelineId(opts[0]?.id || ''); }}>
          <SelectTrigger className="md:w-44"><SelectValue placeholder="Cliente" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os clientes</SelectItem>
            {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={selectedPipelineId} onValueChange={setSelectedPipelineId}>
          <SelectTrigger className="md:w-48"><SelectValue placeholder="Pipeline" /></SelectTrigger>
          <SelectContent>
            {pipelineOptions.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sourceFilter} onValueChange={setSourceFilter}>
          <SelectTrigger className="md:w-40"><SelectValue placeholder="Origem" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as origens</SelectItem>
            {Object.entries(sourceMeta).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <div className="flex rounded-lg border overflow-hidden">
          <Button variant={view === 'kanban' ? 'default' : 'ghost'} size="sm" className="rounded-none" onClick={() => setView('kanban')}><LayoutGrid className="w-4 h-4" /></Button>
          <Button variant={view === 'list' ? 'default' : 'ghost'} size="sm" className="rounded-none" onClick={() => setView('list')}><List className="w-4 h-4" /></Button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando contatos...</div>
      ) : view === 'kanban' ? (
        <ContactKanban contacts={filtered} stages={selectedPipeline?.stages || []} onSelect={handleSelect} onStageChange={handleStageChange} />
      ) : (
        <ContactTable contacts={filtered} onSelect={handleSelect} />
      )}

      <ContactDetailSheet contact={selected} pipelines={pipelines} open={sheetOpen} onOpenChange={setSheetOpen} onSaved={load} />
      <ContactFormDialog open={formOpen} onOpenChange={setFormOpen} clients={clients} pipelines={pipelines} onSaved={load} />
      <PipelineManagerDialog open={pipelineMgrOpen} onOpenChange={setPipelineMgrOpen} clients={clients} pipelines={pipelines} onSaved={load} />
    </div>
  );
}