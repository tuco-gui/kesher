import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Building2, CheckCircle, Clock, Star, Plus, Settings, Eye } from 'lucide-react';
import StatusBadge from '@/components/business/StatusBadge';
import StatCard from '@/components/business/StatCard';
import BusinessFormDialog from '@/components/business/BusinessFormDialog';

export default function Dashboard() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [businesses, setBusinesses] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [biz, rev] = await Promise.all([
        base44.entities.BusinessProfile.list('-created_date', 200),
        base44.entities.Review.list('-created_date', 200),
      ]);
      setBusinesses(isAdmin ? biz : biz.filter(b => b.assigned_user_id === user?.id));
      setReviews(rev);
    } catch (e) {
      console.error(e);
    }
    setLoading(false);
  };

  useEffect(() => { if (user) loadData(); }, [user]);

  const activeCount = businesses.filter((b) => b.status === 'ativo').length;
  const respondedCount = reviews.filter((r) => r.response_status === 'posted' || r.response_status === 'generated').length;
  const pendingCount = reviews.filter((r) => r.response_status === 'pending').length;

  const getBusinessStats = (bizId) => {
    const bizReviews = reviews.filter((r) => r.business_id === bizId);
    const responded = bizReviews.filter((r) => r.response_status === 'posted' || r.response_status === 'generated');
    const lastResponse = responded.sort((a, b) => new Date(b.updated_date) - new Date(a.updated_date))[0];
    return { count: bizReviews.length, lastDate: lastResponse?.updated_date };
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight">Review Auto-Reply Manager</h1>
        <p className="text-muted-foreground mt-1">Gerenciamento de respostas automáticas do Google</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <StatCard icon={Building2} label="Total de Negócios" value={businesses.length} accentClass="bg-primary" />
        <StatCard icon={CheckCircle} label="Negócios Ativos" value={activeCount} accentClass="bg-emerald-600" />
        <StatCard icon={Star} label="Respostas Enviadas" value={respondedCount} accentClass="bg-blue-600" />
        <StatCard icon={Clock} label="Avaliações Pendentes" value={pendingCount} accentClass="bg-amber-500" />
      </div>

      <Card className="p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-lg">Negócios</h2>
          {isAdmin && <Button onClick={() => setDialogOpen(true)}>
            <Plus className="w-4 h-4 mr-2" /> Novo Negócio
          </Button>}
        </div>

        {loading ? (
          <div className="py-12 text-center text-muted-foreground">Carregando negócios...</div>
        ) : businesses.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <p>Nenhum negócio {isAdmin ? 'cadastrado' : 'atribuído a você'}.</p>
            {isAdmin && <p className="text-sm mt-1">Clique em "Novo Negócio" para começar.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-left text-sm text-muted-foreground">
                  <th className="pb-3 pr-4 font-medium">Negócio</th>
                  <th className="pb-3 pr-4 font-medium">Status</th>
                  <th className="pb-3 pr-4 font-medium">Avaliações</th>
                  <th className="pb-3 pr-4 font-medium">Última Resposta</th>
                  <th className="pb-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {businesses.map((b) => {
                  const stats = getBusinessStats(b.id);
                  return (
                    <tr key={b.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="py-3 pr-4 text-sm font-medium">{b.name}</td>
                      <td className="py-3 pr-4"><StatusBadge status={b.status} /></td>
                      <td className="py-3 pr-4 text-sm text-muted-foreground">{stats.count}</td>
                      <td className="py-3 pr-4 text-sm text-muted-foreground">
                        {stats.lastDate ? new Date(stats.lastDate).toLocaleDateString('pt-BR') : '—'}
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <Button asChild variant="outline" size="sm">
                            <Link to={`/business/${b.id}/settings`}>
                              <Settings className="w-3.5 h-3.5 mr-1.5" /> Configurar
                            </Link>
                          </Button>
                          <Button asChild variant="ghost" size="sm">
                            <Link to={`/business/${b.id}/settings?tab=avaliacoes`}>
                              <Eye className="w-3.5 h-3.5 mr-1.5" /> Ver Avaliações
                            </Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <BusinessFormDialog open={dialogOpen} onOpenChange={setDialogOpen} onSaved={loadData} />
    </div>
  );
}