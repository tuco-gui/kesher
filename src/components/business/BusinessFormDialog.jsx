import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';

export default function BusinessFormDialog({ open, onOpenChange, onSaved }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await base44.entities.BusinessProfile.create({
        name: name.trim(),
        status: 'ativo',
        positive_templates: [],
        negative_templates: [],
        last_used_positive_index: 0,
        last_used_negative_index: 0,
        notification_numbers: [],
        notify_on_negative: true,
        response_tone: 'profissional',
        language: 'pt-BR',
      });
      setName('');
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      console.error(e);
    }
    setSaving(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo Negócio</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <Label>Nome do Negócio</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Pizzaria Bella Italia"
              onKeyDown={(e) => e.key === 'Enter' && handleSave()}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? 'Criando...' : 'Criar Negócio'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}