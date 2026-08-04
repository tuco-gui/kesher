import { useState, useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { sourceMeta, statusLabel } from './ContactTable';
import { base44 } from '@/api/base44Client';
import { toast } from '@/components/ui/use-toast';
import moment from 'moment';

export default function ContactDetailSheet({ contact, open, onOpenChange, onSaved }) {
  const [status, setStatus] = useState('novo');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (contact) {
      setStatus(contact.status || 'novo');
      setEmail(contact.email || '');
      setPhone(contact.phone || '');
      setNotes(contact.notes || '');
    }
  }, [contact]);

  const sm = contact ? sourceMeta[contact.source] || sourceMeta.manual : null;

  const handleSave = async () => {
    setSaving(true);
    try {
      await base44.entities.Contact.update(contact.id, { status, email, phone, notes });
      toast({ title: 'Contato atualizado' });
      onSaved?.();
      onOpenChange?.(false);
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{contact?.name || 'Contato'}</SheetTitle>
          <SheetDescription className="flex items-center gap-2">
            {sm && <Badge variant="secondary" className={sm.className}>{sm.label}</Badge>}
            {contact?.last_interaction_at && <span>Última interação {moment(contact.last_interaction_at).fromNow()}</span>}
          </SheetDescription>
        </SheetHeader>
        {contact && (
          <div className="space-y-4 mt-4">
            <div className="text-sm text-muted-foreground space-y-0.5">
              <p><span className="font-medium text-foreground">Cliente:</span> {contact.client_name || '—'}</p>
              <p><span className="font-medium text-foreground">Interações:</span> {contact.interaction_count || 0}</p>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(statusLabel).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Email</Label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemplo.com" />
            </div>
            <div className="space-y-2">
              <Label>Telefone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+55..." />
            </div>
            <div className="space-y-2">
              <Label>Observações</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} placeholder="Anotações sobre o contato..." />
            </div>
          </div>
        )}
        <SheetFooter className="mt-6">
          <Button onClick={handleSave} disabled={saving || !contact}>{saving ? 'Salvando...' : 'Salvar alterações'}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}