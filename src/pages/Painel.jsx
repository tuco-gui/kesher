import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Link } from 'react-router-dom';
import { Building2, Radio, MessageSquare, Zap, TrendingUp, Users, Star, CheckCircle2, ArrowRight, BarChart3 } from 'lucide-react';
import StatCard from '@/components/business/StatCard';

export default function Painel() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [agencyAdmin, setAgencyAdmin] = useState(user?.role === 'admin');
  const [stats, setStats] = useState({
    negocios: 0,
    canais: 0,
    contatos: 0,
    conversasAtivas: 0,
    fluxosAtivos: 0,
    taxaResposta: 0,
    avaliacoes: 0,
    respondidas: 0,
  });

  useEffect(() => {
    (async () => {
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const data = workspace.data || {};
        setAgencyAdmin(data.agency_admin ?? user?.role === 'admin');
        const clients = data.clients || [];
        const channels = (data.channels || []).filter((c) =>
          ['ativo', 'connected', 'active'].includes(String(c.status || '').toLowerCase())
        );
        const automations = (data.automations || []).filter((a) => a.status === 'ativa');

        const [convsRes, commentsRes, messagesRes, reviewsRes] = await Promise.allSettled([
          base44.entities.MetaConversation.list('-created_date', 500),
          base44.entities.MetaComment.list('-created_date', 500),
          base44.entities.MetaMessage.list('-created_date', 500),
          base44.entities.Review.list('-created_date', 500),
        ]);

        const conversations = convsRes.status === 'fulfilled' ? convsRes.value : [];
        const allComments = commentsRes.status === 'fulfilled' ? commentsRes.value : [];
        const allMessages = messagesRes.status === 'fulfilled' ? messagesRes.value : [];
        const reviews = reviewsRes.status === 'fulfilled' ? reviewsRes.value : [];

        const participantIds = new Set(conversations.map((c) => c.participant_id).filter(Boolean));
        const contatos = participantIds.size || conversations.length;
        const conversasAtivas = conversations.filter((c) => c.status === 'open').length;

        const received = allComments.length + allMessages.filter((m) => m.direction === 'inbound').length;
        const replied = allComments.filter((c) => c.status === 'replied').length + allMessages.filter((m) => m.direction === 'outbound').length;
        const taxaResposta = received ? Math.round((replied / received) * 100) : 0;

        const avaliacoes = reviews.length;
        const respondidas = reviews.filter((r) => ['posted', 'generated', 'respondida'].includes(r.response_status)).length;

        setStats({
          negocios: clients.length,
          canais: channels.length,
          contatos,
          conversasAtivas,
          fluxosAtivos: automations.length,
          taxaResposta,
          avaliacoes,
          respondidas,
        });
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [user]);

  const cards = [
    { label: 'Negócios', value: stats.negocios, icon: Building2, accent: 'bg-primary', href: '/clients' },
    { label: 'Canais ativos', value: stats.canais, icon: Radio, accent: 'bg-primary', href: '/clients' },
    { label: 'Contatos', value: stats.contatos, icon: Users, accent: 'bg-emerald-600', href: '/conversas' },
    { label: 'Conversas ativas', value: stats.conversasAtivas, icon: MessageSquare, accent: 'bg-emerald-600', href: '/conversas' },
    { label: 'Fluxos publicados', value: stats.fluxosAtivos, icon: Zap, accent: 'bg-primary', href: '/automations' },
    { label: 'Taxa de resposta', value: `${stats.taxaResposta}%`, icon: TrendingUp, accent: 'bg-emerald-600', href: '/dashboard' },
    { label: 'Avaliações', value: stats.avaliacoes, icon: Star, accent: 'bg-amber-500', href: '/dashboard' },
    { label: 'Respondidas', value: stats.respondidas, icon: CheckCircle2, accent: 'bg-emerald-600', href: '/dashboard' },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight mb-1">Painel</h1>
      <p className="text-muted-foreground mb-8">{agencyAdmin ? 'Visão geral da agência, canais e automações' : 'Visão geral dos seus negócios e canais'}</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {cards.map((c) => (
          <Link key={c.label} to={c.href} className="block">
            <Card className="p-6 h-full hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{c.label}</p>
                  <p className="text-3xl font-bold mt-1">{loading ? '...' : c.value}</p>
                </div>
                <div className={`p-3 rounded-xl ${c.accent}`}><c.icon className="w-6 h-6 text-white" /></div>
              </div>
              <div className="text-xs text-muted-foreground mt-3">Acessar <ArrowRight className="inline w-3 h-3 ml-1" /></div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-6">
          <h3 className="font-semibold mb-2">Atalhos</h3>
          <div className="flex flex-wrap gap-2">
            <Link to="/clients" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-accent"><Building2 className="w-4 h-4" /> Contas</Link>
            <Link to="/dashboard" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-accent"><BarChart3 className="w-4 h-4" /> Relatórios</Link>
            <Link to="/automations" className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm hover:bg-accent"><Zap className="w-4 h-4" /> Automações</Link>
          </div>
        </Card>
        <Card className="p-6">
          <h3 className="font-semibold mb-2">Resumo de respostas</h3>
          <p className="text-sm text-muted-foreground">Taxa de resposta automática em canais Meta e avaliações do Google respondidas.</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <div><p className="text-2xl font-bold">{stats.taxaResposta}%</p><p className="text-xs text-muted-foreground">Taxa Meta</p></div>
            <div><p className="text-2xl font-bold">{stats.avaliacoes ? Math.round((stats.respondidas / stats.avaliacoes) * 100) : 0}%</p><p className="text-xs text-muted-foreground">Taxa Google</p></div>
          </div>
        </Card>
      </div>
    </div>
  );
}