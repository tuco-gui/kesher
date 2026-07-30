import { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export default function ClientFormDialog({ open, onOpenChange, onSaved }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await base44.entities.Client.create({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        status: 'ativo',
        language: 'pt-BR',
      });
      toast({ title: 'Cliente criado', description: `${name} foi adicionado.` });
      setName(''); setEmail(''); setPhone('');
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      toast({ title: 'Erro ao criar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Novo Cliente</DialogTitle></DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <Label>Nome do Cliente</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Taborda Calhas e Ferragens" />
          </div>
          <div>
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="contato@email.com" />
          </div>
          <div>
            <Label>Telefone</Label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(14) 99999-9999" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving || !name.trim()}>
            <Plus className="w-4 h-4 mr-2" /> {saving ? 'Criando...' : 'Criar Cliente'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}