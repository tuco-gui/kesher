import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog';
import { sourceMeta } from './ContactTable';
import ContactConversationsPanel from './ContactConversationsPanel';
import { base44 } from '@/api/base44Client';
import { toast } from '@/components/ui/use-toast';
import { Trash2, Plus, X } from 'lucide-react';
import moment from 'moment';

export default function ContactDetailSheet({ contact, pipelines, open, onOpenChange, onSaved }) {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [reminderNote, setReminderNote] = useState('');
  const [pipelineId, setPipelineId] = useState('');
  const [stage, setStage] = useState('');
  const [custom, setCustom] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (contact) {
      setEmail(contact.email || '');
      setPhone(contact.phone || '');
      setNotes(contact.notes || '');
      setFollowUp(contact.follow_up_at ? moment(contact.follow_up_at).format('YYYY-MM-DD') : '');
      setReminderNote(contact.reminder_note || '');
      setPipelineId(contact.pipeline_id || '');
      setStage(contact.stage || '');
      setCustom(contact.custom_fields && typeof contact.custom_fields === 'object' ? contact.custom_fields : {});
    }
  }, [contact]);

  const sm = contact ? sourceMeta[contact.source] || sourceMeta.manual : null;
  const contactPipeline = pipelines.find((p) => p.id === pipelineId);
  const clientPipelines = pipelines.filter((p) => p.client_id === contact?.client_id);
  const stages = contactPipeline?.stages || [];

  const setField = (k, v) => setCustom((p) => ({ ...p, [k]: v }));
  const renameField = (oldK, newK) => { if (!newK || oldK === newK) return; setCustom((p) => { const c = { ...p }; c[newK] = c[oldK]; delete c[oldK]; return c; }); };
  const removeField = (k) => setCustom((p) => { const c = { ...p }; delete c[k]; return c; });
  const addField = () => setCustom((p) => ({ ...p, [`campo_${Object.keys(p).length + 1}`]: '' }));

  const handleSave = async () => {
    setSaving(true);
    try {
      const cleanedCustom = Object.fromEntries(Object.entries(custom).filter(([k, v]) => k.trim() && v != null && String(v).trim() !== ''));
      await base44.entities.Contact.update(contact.id, {
        email, phone, notes, pipeline_id: pipelineId, stage,
        follow_up_at: followUp || null, reminder_note: reminderNote, custom_fields: cleanedCustom,
      });
      toast({ title: 'Contato atualizado' });
      onSaved?.();
      onOpenChange?.(false);
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await base44.entities.Contact.delete(contact.id);
      toast({ title: 'Contato excluído' });
      onSaved?.();
      onOpenChange?.(false);
    } catch (e) {
      toast({ title: 'Erro ao excluir', description: e.message, variant: 'destructive' });
    }
    setDeleting(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-5xl">
        <SheetHeader>
          <SheetTitle>{contact?.name || 'Contato'}</SheetTitle>
          <SheetDescription className="flex items-center gap-2">
            {sm && <Badge variant="secondary" className={sm.className}>{sm.label}</Badge>}
            {contact?.last_interaction_at && <span>Última interação {moment(contact.last_interaction_at).fromNow()}</span>}
          </SheetDescription>
        </SheetHeader>
        {contact && (
          <div className="mt-4 grid flex-1 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className="text-sm text-muted-foreground space-y-0.5">
                <p><span className="font-medium text-foreground">Cliente:</span> {contact.client_name || '—'}</p>
                <p><span className="font-medium text-foreground">Interações:</span> {contact.interaction_count || 0}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Pipeline</Label>
                  <Select value={pipelineId} onValueChange={(v) => { setPipelineId(v); const p = pipelines.find((x) => x.id === v); setStage(p?.stages?.[0]?.key || ''); }}>
                    <SelectTrigger><SelectValue placeholder="Pipeline" /></SelectTrigger>
                    <SelectContent>
                      {clientPipelines.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Fase</Label>
                  <Select value={stage} onValueChange={setStage}>
                    <SelectTrigger><SelectValue placeholder="Fase" /></SelectTrigger>
                    <SelectContent>
                      {stages.map((s) => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}
                      {stages.length === 0 && <SelectItem value={contact.stage || ''} disabled>Sem fases</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label>Email</Label>
                  <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplo.com" />
                </div>
                <div className="space-y-2">
                  <Label>Telefone</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+55..." />
                </div>
              </div>
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
                <Label className="text-amber-800">Lembrete</Label>
                <Input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
                <Input value={reminderNote} onChange={(e) => setReminderNote(e.target.value)} placeholder="Nota do lembrete" />
              </div>
              <div className="space-y-2">
                <Label>Observações</Label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Anotações sobre o contato..." />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Campos personalizados</Label>
                  <Button type="button" variant="ghost" size="sm" onClick={addField}><Plus className="w-3.5 h-3.5" /> Adicionar</Button>
                </div>
                {Object.entries(custom).map(([k, v]) => (
                  <div key={k} className="flex items-center gap-2">
                    <Input className="flex-1" value={k} onChange={(e) => renameField(k, e.target.value)} placeholder="Campo" />
                    <Input className="flex-1" value={v || ''} onChange={(e) => setField(k, e.target.value)} placeholder="Valor" />
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeField(k)}><X className="w-4 h-4" /></Button>
                  </div>
                ))}
                {Object.keys(custom).length === 0 && <p className="text-xs text-muted-foreground">Nenhum campo personalizado.</p>}
              </div>
            </div>
            <div className="min-h-[420px] lg:min-h-0">
              <ContactConversationsPanel contact={contact} />
            </div>
          </div>
        )}
        <SheetFooter className="mt-6 flex-row gap-2 sm:justify-between">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="text-destructive hover:bg-destructive/10" disabled={deleting || !contact}>
                <Trash2 className="w-4 h-4" /> Excluir
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Excluir contato?</AlertDialogTitle>
                <AlertDialogDescription>Esta ação não pode ser desfeita. O contato "{contact?.name}" será removido permanentemente.</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button onClick={handleSave} disabled={saving || !contact}>{saving ? 'Salvando...' : 'Salvar'}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}