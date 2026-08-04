import { useState, useEffect, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import ContactTable, { sourceMeta, statusLabel } from '@/components/crm/ContactTable';
import ContactKanban from '@/components/crm/ContactKanban';
import ContactDetailSheet from '@/components/crm/ContactDetailSheet';
import ContactFormDialog from '@/components/crm/ContactFormDialog';
import { RefreshCw, Plus, Search, LayoutGrid, List } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import moment from 'moment';

export default function Crm() {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [contacts, setContacts] = useState([]);
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [view, setView] = useState('kanban');
  const [selected, setSelected] = useState(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      const data = workspace.data || {};
      const accClients = data.clients || [];
      setClients(accClients);
      const ids = new Set(accClients.map((c) => c.id));
      const all = await base44.entities.Contact.list('-last_interaction_at', 500);
      setContacts(all.filter((c) => ids.has(c.client_id)));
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

  const handleStatusChange = async (contact, newStatus) => {
    setContacts((prev) => prev.map((c) => (c.id === contact.id ? { ...c, status: newStatus } : c)));
    try {
      await base44.entities.Contact.update(contact.id, { status: newStatus });
    } catch (e) {
      toast({ title: 'Erro ao mover', description: e.message, variant: 'destructive' });
      setContacts((prev) => prev.map((c) => (c.id === contact.id ? { ...c, status: contact.status } : c)));
    }
  };

  const filtered = useMemo(() => {
    return contacts.filter((c) => {
      if (clientFilter !== 'all' && c.client_id !== clientFilter) return false;
      if (sourceFilter !== 'all' && c.source !== sourceFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!(c.name || '').toLowerCase().includes(q) && !(c.email || '').toLowerCase().includes(q) && !(c.phone || '').toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [contacts, clientFilter, sourceFilter, statusFilter, search]);

  const handleSelect = (c) => { setSelected(c); setSheetOpen(true); };

  const counts = useMemo(() => {
    const byStatus = { novo: 0, contatado: 0, convertido: 0, perdido: 0 };
    contacts.forEach((c) => { if (byStatus[c.status] !== undefined) byStatus[c.status]++; });
    return byStatus;
  }, [contacts]);

  const reminders = useMemo(() => {
    const endToday = moment().endOf('day');
    return contacts
      .filter((c) => c.follow_up_at && moment(c.follow_up_at).isSameOrBefore(endToday))
      .sort((a, b) => moment(a.follow_up_at).diff(moment(b.follow_up_at)));
  }, [contacts]);

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">CRM</h1>
          <p className="text-muted-foreground">Captura centralizada de clientes de todos os canais</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleSync} disabled={syncing}>
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} /> Sincronizar
          </Button>
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="w-4 h-4" /> Novo contato
          </Button>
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

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {Object.entries(statusLabel).map(([k, v]) => (
          <div key={k} className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">{v}</p>
            <p className="text-2xl font-bold mt-1">{counts[k] || 0}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col md:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar por nome, email ou telefone" className="pl-9" />
        </div>
        <Select value={clientFilter} onValueChange={setClientFilter}>
          <SelectTrigger className="md:w-48"><SelectValue placeholder="Cliente" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os clientes</SelectItem>
            {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sourceFilter} onValueChange={setSourceFilter}>
          <SelectTrigger className="md:w-44"><SelectValue placeholder="Origem" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as origens</SelectItem>
            {Object.entries(sourceMeta).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="md:w-40"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {Object.entries(statusLabel).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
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
        <ContactKanban contacts={filtered} onSelect={handleSelect} onStatusChange={handleStatusChange} />
      ) : (
        <ContactTable contacts={filtered} onSelect={handleSelect} />
      )}

      <ContactDetailSheet contact={selected} open={sheetOpen} onOpenChange={setSheetOpen} onSaved={load} />
      <ContactFormDialog open={formOpen} onOpenChange={setFormOpen} clients={clients} onSaved={load} />
    </div>
  );
}