import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export default function GeneralTab({ business, update, isAdmin }) {
  return (
    <div className="grid gap-6 md:grid-cols-2 max-w-3xl py-6">
      <div>
        <Label>Nome do Negócio</Label>
        <Input value={business.name || ''} onChange={(e) => update('name', e.target.value)} />
      </div>
      <div>
        <Label>Status</Label>
        <Select value={business.status || 'ativo'} onValueChange={(v) => update('status', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ativo">Ativo</SelectItem>
            <SelectItem value="pausado">Pausado</SelectItem>
            <SelectItem value="inativo">Inativo</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <Label>Google Location ID</Label>
        <Input value={business.google_location_id || ''} onChange={(e) => update('google_location_id', e.target.value)} placeholder="ChIJ..." />
      </div>
      {isAdmin && <div>
        <Label>Zernio Account ID</Label>
        <Input value={business.zernio_account_id || ''} onChange={(e) => update('zernio_account_id', e.target.value)} placeholder="zrn_..." />
      </div>}
      <div>
        <Label>Email do Proprietário</Label>
        <Input type="email" value={business.owner_email || ''} onChange={(e) => update('owner_email', e.target.value)} placeholder="contato@exemplo.com" />
      </div>
      <div>
        <Label>Idioma</Label>
        <Input value={business.language || 'pt-BR'} onChange={(e) => update('language', e.target.value)} placeholder="pt-BR" />
      </div>
      <div>
        <Label>Tom de Resposta</Label>
        <Select value={business.response_tone || 'profissional'} onValueChange={(v) => update('response_tone', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="profissional">Profissional</SelectItem>
            <SelectItem value="amigavel">Amigável</SelectItem>
            <SelectItem value="casual">Casual</SelectItem>
            <SelectItem value="formal">Formal</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}