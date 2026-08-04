import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { base44 } from '@/api/base44Client';
import { toast } from '@/components/ui/use-toast';
import { Plus, Trash2, GripVertical, X } from 'lucide-react';

const typeLabel = { leads: 'Leads', pos_venda: 'Pós-venda', custom: 'Personalizado' };
const slug = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'fase';

export default function PipelineManagerDialog({ open, onOpenChange, clients, pipelines, onSaved }) {
  const [list, setList] = useState([]);
  const [clientId, setClientId] = useState('');
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState('custom');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setList(pipelines || []);
      setClientId(clients[0]?.id || '');
      setNewName('');
      setNewType('custom');
    }
  }, [open, pipelines, clients]);

  const visible = list.filter((p) => p.client_id === clientId);

  const updateLocal = (id, patch) => setList((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const addStage = (id) => {
    const p = list.find((x) => x.id === id);
    const label = `Nova fase ${(p?.stages?.length || 0) + 1}`;
    updateLocal(id, { stages: [...(p?.stages || []), { key: slug(label) + '_' + Date.now().toString(36), label }] });
  };
  const editStage = (id, idx, label) => {
    const p = list.find((x) => x.id === id);
    const stages = [...(p.stages || [])];
    stages[idx] = { ...stages[idx], label, key: stages[idx].key };
    updateLocal(id, { stages });
  };
  const removeStage = (id, idx) => {
    const p = list.find((x) => x.id === id);
    updateLocal(id, { stages: (p.stages || []).filter((_, i) => i !== idx) });
  };
  const removePipeline = (id) => setList((prev) => prev.filter((p) => p.id !== id));

  const handleSave = async () => {
    setSaving(true);
    try {
      for (const p of visible) {
        await base44.entities.Pipeline.update(p.id, { name: p.name, stages: p.stages || [] });
      }
      for (const p of list.filter((x) => x.client_id === clientId && x._deleted)) {
        await base44.entities.Pipeline.delete(p.id).catch(() => {});
      }
      toast({ title: 'Pipelines atualizados' });
      onSaved?.();
      onOpenChange?.(false);
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  const handleCreate = async () => {
    if (!clientId || !newName.trim()) {
      toast({ title: 'Informe cliente e nome', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const created = await base44.entities.Pipeline.create({
        client_id: clientId, name: newName.trim(), pipeline_type: newType,
        stages: newType === 'leads' ? [{ key: 'novo', label: 'Novo' }, { key: 'contatado', label: 'Contatado' }, { key: 'qualificado', label: 'Qualificado' }, { key: 'convertido', label: 'Convertido' }, { key: 'perdido', label: 'Perdido' }]
          : newType === 'pos_venda' ? [{ key: 'nova', label: 'Nova avaliação' }, { key: 'respondida', label: 'Respondida' }, { key: 'acompanhamento', label: 'Em acompanhamento' }, { key: 'resolvido', label: 'Resolvido' }]
          : [{ key: 'novo', label: 'Novo' }],
        position: visible.length,
      });
      setList((prev) => [...prev, created]);
      setNewName('');
      toast({ title: 'Pipeline criado' });
    } catch (e) {
      toast({ title: 'Erro ao criar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Gerenciar pipelines</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {visible.map((p) => (
            <div key={p.id} className="rounded-lg border p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Input className="font-medium" value={p.name} onChange={(e) => updateLocal(p.id, { name: e.target.value })} />
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{typeLabel[p.pipeline_type] || p.pipeline_type}</Badge>
                  <Button variant="ghost" size="icon" onClick={() => removePipeline(p.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
                </div>
              </div>
              <div className="space-y-1.5">
                {(p.stages || []).map((s, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <GripVertical className="w-4 h-4 text-muted-foreground" />
                    <Input className="flex-1 h-8" value={s.label} onChange={(e) => editStage(p.id, idx, e.target.value)} />
                    <Button variant="ghost" size="icon" onClick={() => removeStage(p.id, idx)}><X className="w-4 h-4" /></Button>
                  </div>
                ))}
                <Button variant="ghost" size="sm" onClick={() => addStage(p.id)}><Plus className="w-3.5 h-3.5" /> Nova fase</Button>
              </div>
            </div>
          ))}

          <div className="rounded-lg border border-dashed p-3 space-y-2">
            <p className="text-sm font-medium">Novo pipeline</p>
            <div className="flex gap-2">
              <Input placeholder="Nome do pipeline" value={newName} onChange={(e) => setNewName(e.target.value)} />
              <Select value={newType} onValueChange={setNewType}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="leads">Leads</SelectItem>
                  <SelectItem value="pos_venda">Pós-venda</SelectItem>
                  <SelectItem value="custom">Personalizado</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={handleCreate}><Plus className="w-4 h-4" /> Criar</Button>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSave} disabled={saving}>{saving ? 'Salvando...' : 'Salvar alterações'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}