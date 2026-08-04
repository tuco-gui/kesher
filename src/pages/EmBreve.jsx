import { useParams, useLocation } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Construction } from 'lucide-react';

const titles = {
  conversas: 'Conversas',
  automations: 'Automações',
  integracoes: 'Integrações',
  planos: 'Planos',
  '/admin/monitor': 'Monitor do sistema',
  '/admin/seguranca': 'Segurança',
};

export default function EmBreve() {
  const location = useLocation();
  const params = useParams();
  const title = titles[location.pathname] || titles[params?.section] || 'Em construção';

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-6">{title}</h1>
      <Card className="p-12 text-center">
        <Construction className="w-10 h-10 mx-auto text-muted-foreground mb-3" />
        <p className="text-muted-foreground">Esta seção está em construção e será disponibilizada nas próximas atualizações.</p>
      </Card>
    </div>
  );
}