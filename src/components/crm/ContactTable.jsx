import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import moment from 'moment';
import { Contact as ContactIcon, Instagram, Facebook, MessageCircle, Star } from 'lucide-react';

export const sourceMeta = {
  google_review: { label: 'Avaliação Google', icon: Star, className: 'bg-amber-100 text-amber-700' },
  instagram: { label: 'Instagram', icon: Instagram, className: 'bg-pink-100 text-pink-700' },
  facebook: { label: 'Facebook', icon: Facebook, className: 'bg-blue-100 text-blue-700' },
  messenger: { label: 'Messenger', icon: MessageCircle, className: 'bg-sky-100 text-sky-700' },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle, className: 'bg-green-100 text-green-700' },
  manual: { label: 'Manual', icon: ContactIcon, className: 'bg-slate-100 text-slate-700' },
};

export const statusMeta = {
  novo: 'bg-blue-100 text-blue-700',
  contatado: 'bg-amber-100 text-amber-700',
  convertido: 'bg-green-100 text-green-700',
  perdido: 'bg-red-100 text-red-700',
};

export const statusLabel = { novo: 'Novo', contatado: 'Contatado', convertido: 'Convertido', perdido: 'Perdido' };

export default function ContactTable({ contacts, onSelect }) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Origem</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Última interação</TableHead>
            <TableHead className="text-right">Interações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {contacts.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6} className="text-center text-muted-foreground py-10">Nenhum contato encontrado</TableCell>
            </TableRow>
          ) : contacts.map((c) => {
            const sm = sourceMeta[c.source] || sourceMeta.manual;
            const Icon = sm.icon;
            return (
              <TableRow key={c.id} onClick={() => onSelect(c)} className="cursor-pointer">
                <TableCell className="font-medium">{c.name || '—'}</TableCell>
                <TableCell className="text-muted-foreground">{c.client_name || '—'}</TableCell>
                <TableCell>
                  <Badge variant="secondary" className={`gap-1 ${sm.className}`}>
                    <Icon className="w-3 h-3" /> {sm.label}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={statusMeta[c.status]}>{statusLabel[c.status] || c.status}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">{c.last_interaction_at ? moment(c.last_interaction_at).fromNow() : '—'}</TableCell>
                <TableCell className="text-right text-muted-foreground">{c.interaction_count || 0}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}