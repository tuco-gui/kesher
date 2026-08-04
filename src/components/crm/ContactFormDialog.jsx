import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { base44 } from '@/api/base44Client';
import { toast } from '@/components/ui/use-toast';
import { Plus } from 'lucide-react';

export default function ContactFormDialog({ open, onOpenChange, clients, pipelines, onSaved }) {
  const [form, setForm] = useState({ client_id: '', pipeline_id: '', name: '', email: '', phone: '', notes: '' });
  const [saving, setSaving] = useState(false);

  const clientPipelines = pipelines.filter((p) => p.client_id === form.client_id);
  const selectedPipeline = clientPipelines.find((p) => p.id === form.pipeline_id) || clientPipelines[0];
  const stage = selectedPipeline?.stages?.[0]?.key || '';

  const set = (k, v) => setForm((p) => {
    const next = { ...p, [k]: v };
    if (k === 'client_id') {
      const fp = pipelines.find((pp) => pp.client_id === v);
      next.pipeline_id = fp?.id || '';
    }
    return next;
  });

  const handleSave = async () => {
    if (!form.client_id || !form.name) {
      toast({ title: 'Preencha cliente e nome', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      const client = clients.find((c) => c.id === form.client_id);
      await base44.entities.Contact.create({
        ...form, client_name: client?.name || '', source: 'manual',
        external_id: 'manual-' + Date.now(), status: 'novo', tags: [], interaction_count: 0,
        pipeline_id: selectedPipeline?.id || '', stage,
      });
      toast({ title: 'Contato criado' });
      onSaved?.();
      onOpenChange?.(false);
    } catch (e) {
      toast({ title: 'Erro ao criar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo contato</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Select value={form.client_id} onValueChange={(v) => set('client_id', v)}>
              <SelectTrigger><SelectValue placeholder="Selecione o cliente" /></SelectTrigger>
              <SelectContent>
                {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Pipeline</Label>
            <Select value={form.pipeline_id} onValueChange={(v) => set('pipeline_id', v)}>
              <SelectTrigger><SelectValue placeholder="Selecione o pipeline" /></SelectTrigger>
              <SelectContent>
                {clientPipelines.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {selectedPipeline && <p className="text-xs text-muted-foreground">Fase inicial: {selectedPipeline.stages?.[0]?.label || '—'}</p>}
          </div>
          <div className="space-y-2">
            <Label>Nome</Label>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Telefone</Label>
              <Input value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Observações</Label>
            <Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} rows={3} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSave} disabled={saving}><Plus className="w-4 h-4" /> {saving ? 'Salvando...' : 'Criar contato'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}