import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { base44 } from '@/api/base44Client';
import { User, Shield, LogOut, Plug, Zap, Save, Eye, EyeOff, Database } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

export default function Settings() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const isAgencyAdmin = user?.role === 'admin' && (!user?.account_role || user.account_role === 'agency_owner');
  const [workspace, setWorkspace] = useState({ clients: [], integrations: [] });
  const [settingsId, setSettingsId] = useState(null);
  const [zernioToken, setZernioToken] = useState('');
  const [evolutionKey, setEvolutionKey] = useState('');
  const [showZernio, setShowZernio] = useState(false);
  const [showEvolution, setShowEvolution] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingSupabase, setTestingSupabase] = useState(false);
  const [inventoryingSupabase, setInventoryingSupabase] = useState(false);
  const [readingReviewflow, setReadingReviewflow] = useState(false);
  const [syncingReviewflow, setSyncingReviewflow] = useState(false);
  const [syncingConfiguration, setSyncingConfiguration] = useState(false);
  const [supabaseResult, setSupabaseResult] = useState(null);
  const [supabaseInventory, setSupabaseInventory] = useState(null);
  const [reviewflowResult, setReviewflowResult] = useState(null);
  const [syncResult, setSyncResult] = useState(null);
  const [configurationResult, setConfigurationResult] = useState(null);
  const [integrityChecking, setIntegrityChecking] = useState(false);
  const [integrityResult, setIntegrityResult] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const response = await base44.functions.invoke('getAccessibleWorkspace');
        setWorkspace(response.data || { clients: [], integrations: [] });
        if (isAgencyAdmin) {
          const settings = await base44.entities.AppSettings.list(null, 10);
          if (settings.length > 0) {
            setSettingsId(settings[0].id);
            setZernioToken(settings[0].zernio_api_token || '');
            setEvolutionKey(settings[0].evolution_api_key || '');
          }
        }
      } catch (e) { console.error(e); }
      setLoading(false);
    })();
  }, [isAgencyAdmin]);

  const handleTestSupabase = async () => {
    setTestingSupabase(true);
    setSupabaseResult(null);
    try {
      const response = await base44.functions.invoke('supabaseHealth');
      setSupabaseResult(response.data);
    } catch (error) {
      const details = error?.response?.data || error?.data || {};
      setSupabaseResult({
        success: false,
        ...details,
        error: details.message || details.error || error.message,
        http_status: error?.response?.status,
      });
    } finally {
      setTestingSupabase(false);
    }
  };

  const handleInventorySupabase = async () => {
    setInventoryingSupabase(true);
    setSupabaseInventory(null);
    try {
      const response = await base44.functions.invoke('supabaseInventory');
      setSupabaseInventory(response.data);
    } catch (error) {
      const details = error?.response?.data || error?.data || {};
      setSupabaseInventory({
        success: false,
        ...details,
        error: details.message || details.error || error.message,
        http_status: error?.response?.status,
      });
    } finally {
      setInventoryingSupabase(false);
    }
  };

  const handleReadReviewflow = async () => {
    setReadingReviewflow(true);
    setReviewflowResult(null);
    try {
      const response = await base44.functions.invoke('supabaseReviewflow');
      setReviewflowResult(response.data);
    } catch (error) {
      const details = error?.response?.data || error?.data || {};
      setReviewflowResult({
        success: false,
        ...details,
        error: details.message || details.error || error.message,
        http_status: error?.response?.status,
      });
    } finally {
      setReadingReviewflow(false);
    }
  };

  const handleSyncReviewflow = async () => {
    setSyncingReviewflow(true);
    setSyncResult(null);
    try {
      const response = await base44.functions.invoke('syncInitialReviewflow');
      setSyncResult(response.data);
    } catch (error) {
      const details = error?.response?.data || error?.data || {};
      setSyncResult({
        success: false,
        ...details,
        error: details.message || details.error || error.message,
        http_status: error?.response?.status,
      });
    } finally {
      setSyncingReviewflow(false);
    }
  };

  const handleIntegrityCheck = async () => {
    setIntegrityChecking(true);
    setIntegrityResult(null);
    try {
      const response = await base44.functions.invoke('reviewflowIntegrity');
      setIntegrityResult(response.data);
    } catch (error) {
      const details = error?.response?.data || error?.data || {};
      setIntegrityResult({
        success: false,
        ...details,
        error: details.message || details.error || error.message,
        http_status: error?.response?.status,
      });
    } finally {
      setIntegrityChecking(false);
    }
  };

  const handleSyncConfiguration = async () => {
    setSyncingConfiguration(true);
    setConfigurationResult(null);
    try {
      const response = await base44.functions.invoke('syncTabordaConfiguration');
      setConfigurationResult(response.data);
    } catch (error) {
      const details = error?.response?.data || error?.data || {};
      setConfigurationResult({
        success: false,
        ...details,
        error: details.message || details.error || error.message,
        http_status: error?.response?.status,
      });
    } finally {
      setSyncingConfiguration(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const data = { zernio_api_token: zernioToken, evolution_api_key: evolutionKey };
      if (settingsId) {
        await base44.entities.AppSettings.update(settingsId, data);
      } else {
        const created = await base44.entities.AppSettings.create(data);
        setSettingsId(created.id);
      }
      toast({ title: 'Configurações salvas', description: 'Integrações globais atualizadas.' });
    } catch (e) {
      toast({ title: 'Erro ao salvar', description: e.message, variant: 'destructive' });
    }
    setSaving(false);
  };

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight mb-1">Configurações</h1>
      <p className="text-muted-foreground mb-6">Integrações e preferências técnicas do sistema</p>

      {isAgencyAdmin ? (
      <>
      <div className="mb-3"><h2 className="text-lg font-semibold">Integrações do sistema</h2><p className="text-sm text-muted-foreground">Credenciais e conexões usadas pelas automações.</p></div>
      <div className="grid gap-6 max-w-2xl mb-8">
        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-primary/10 rounded-xl"><Plug className="w-5 h-5 text-primary" /></div>
            <div><h3 className="font-semibold">Zernio API</h3><p className="text-sm text-muted-foreground">Token da API do Zernio (global)</p></div>
          </div>
          <Label className="mb-2 block">Zernio API Token</Label>
          <div className="relative">
            <Input type={showZernio ? 'text' : 'password'} value={zernioToken} onChange={(e) => setZernioToken(e.target.value)} placeholder="Cole o token aqui" className="pr-10" />
            <button type="button" onClick={() => setShowZernio(!showZernio)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">{showZernio ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-primary/10 rounded-xl"><Zap className="w-5 h-5 text-primary" /></div>
            <div><h3 className="font-semibold">Evolution API</h3><p className="text-sm text-muted-foreground">API key da Evolution API (global)</p></div>
          </div>
          <Label className="mb-2 block">Evolution API Key</Label>
          <div className="relative">
            <Input type={showEvolution ? 'text' : 'password'} value={evolutionKey} onChange={(e) => setEvolutionKey(e.target.value)} placeholder="Cole a API key aqui" className="pr-10" />
            <button type="button" onClick={() => setShowEvolution(!showEvolution)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">{showEvolution ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
          </div>
        </Card>

        <div className="flex flex-wrap gap-3 items-center">
          <Button onClick={handleSave} disabled={saving || loading} className="w-fit"><Save className="w-4 h-4 mr-2" /> {saving ? 'Salvando...' : 'Salvar Configurações'}</Button>
          <Button variant="outline" onClick={handleTestSupabase} disabled={testingSupabase || loading} className="w-fit"><Database className="w-4 h-4 mr-2" /> {testingSupabase ? 'Testando Supabase...' : 'Testar Supabase'}</Button>
          <Button variant="outline" onClick={handleInventorySupabase} disabled={inventoryingSupabase || loading} className="w-fit"><Database className="w-4 h-4 mr-2" /> {inventoryingSupabase ? 'Lendo estrutura...' : 'Ler estrutura do Supabase'}</Button>
          <Button variant="outline" onClick={handleReadReviewflow} disabled={readingReviewflow || loading} className="w-fit"><Database className="w-4 h-4 mr-2" /> {readingReviewflow ? 'Lendo ReviewFlow...' : 'Ler dados do ReviewFlow'}</Button>
          <Button variant="outline" onClick={handleSyncReviewflow} disabled={syncingReviewflow || loading} className="w-fit"><Database className="w-4 h-4 mr-2" /> {syncingReviewflow ? 'Sincronizando...' : 'Sincronizar organização e clientes'}</Button>
          <Button variant="outline" onClick={handleIntegrityCheck} disabled={integrityChecking || loading} className="w-fit"><Database className="w-4 h-4 mr-2" /> {integrityChecking ? 'Diagnosticando duplicados...' : 'Diagnosticar duplicados'}</Button>
        </div>
        {supabaseResult && (
          <div className={`p-3 rounded-lg text-sm ${supabaseResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {supabaseResult.success ? '✅ ' : '❌ '}{supabaseResult.message || supabaseResult.error}
            {supabaseResult.upstream_status ? ` (Supabase HTTP ${supabaseResult.upstream_status})` : ''}
            {supabaseResult.http_status ? ` (Função HTTP ${supabaseResult.http_status})` : ''}
            {supabaseResult.code ? ` [${supabaseResult.code}]` : ''}
            {Array.isArray(supabaseResult.missing) && supabaseResult.missing.length > 0 ? ` Secrets ausentes: ${supabaseResult.missing.join(', ')}` : ''}
          </div>
        )}
        {supabaseInventory && (
          <div className={`p-3 rounded-lg text-sm mt-3 ${supabaseInventory.success ? 'bg-slate-50 text-slate-700 border border-slate-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {supabaseInventory.success ? '✅ ' : '❌ '}{supabaseInventory.message || supabaseInventory.error}
            {supabaseInventory.table_count !== undefined ? ` Tabelas expostas: ${supabaseInventory.table_count}.` : ''}
            {supabaseInventory.tables?.length ? ` ${supabaseInventory.tables.join(', ')}` : ''}
            {supabaseInventory.structures?.length ? (
              <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-xs">{JSON.stringify(supabaseInventory.structures, null, 2)}</pre>
            ) : null}
          </div>
        )}
        {reviewflowResult && (
          <div className={`p-3 rounded-lg text-sm mt-3 ${reviewflowResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {reviewflowResult.success ? '✅ ' : '❌ '}{reviewflowResult.message || reviewflowResult.error}
            {reviewflowResult.http_status ? ` (Função HTTP ${reviewflowResult.http_status})` : ''}
            {reviewflowResult.code ? ` [${reviewflowResult.code}]` : ''}
            {reviewflowResult.success ? (
              <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-xs">{JSON.stringify({ organizations: reviewflowResult.organizations || [], clients: reviewflowResult.clients || [] }, null, 2)}</pre>
            ) : null}
          </div>
        )}
        {syncResult && (
          <div className={`p-3 rounded-lg text-sm mt-3 ${syncResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {syncResult.success ? '✅ ' : '❌ '}{syncResult.message || syncResult.error}
            {syncResult.http_status ? ` (Função HTTP ${syncResult.http_status})` : ''}
            {syncResult.code ? ` [${syncResult.code}]` : ''}
            {syncResult.success ? (
              <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-xs">{JSON.stringify({ organization: syncResult.organization || null, owner: syncResult.owner || null, clients: syncResult.clients || [] }, null, 2)}</pre>
            ) : null}
          </div>
        )}
        {integrityResult && (
          <div className={`p-3 rounded-lg text-sm mt-3 ${integrityResult.success ? 'bg-slate-50 text-slate-700 border border-slate-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {integrityResult.success ? '✅ ' : '❌ '}{integrityResult.message || integrityResult.error}
            {integrityResult.http_status ? ` (Função HTTP ${integrityResult.http_status})` : ''}
            {integrityResult.success ? (
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-xs">{JSON.stringify({
                total_review_rows: integrityResult.total_review_rows,
                unique_review_keys: integrityResult.unique_review_keys,
                duplicate_group_count: integrityResult.duplicate_group_count,
                duplicate_row_count: integrityResult.duplicate_row_count,
                unique_constraint: integrityResult.unique_constraint,
                base44_channels: integrityResult.base44_channels,
                reviewflow_channels: integrityResult.reviewflow_channels,
                duplicates: integrityResult.duplicates,
              }, null, 2)}</pre>
            ) : null}
          </div>
        )}
        {configurationResult && (
          <div className={`p-3 rounded-lg text-sm mt-3 ${configurationResult.success ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {configurationResult.success ? '✅ ' : '❌ '}{configurationResult.message || configurationResult.error}
            {configurationResult.http_status ? ` (Função HTTP ${configurationResult.http_status})` : ''}
            {configurationResult.code ? ` [${configurationResult.code}]` : ''}
            {configurationResult.success ? (
              <pre className="mt-3 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-white/70 p-2 text-xs">{JSON.stringify({ base44_client: configurationResult.base44_client || null, reviewflow_client: configurationResult.reviewflow_client || null, synced: configurationResult.synced || null }, null, 2)}</pre>
            ) : null}
          </div>
        )}
      </div>
      </>
      ) : (
        <Card className="p-6 max-w-2xl mb-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2.5 bg-primary/10 rounded-xl"><Plug className="w-5 h-5 text-primary" /></div>
            <div><h2 className="font-semibold">Integrações da empresa</h2><p className="text-sm text-muted-foreground">Conexões disponíveis para os negócios autorizados.</p></div>
          </div>
          <div className="space-y-2 mb-4">
            {(workspace.integrations || []).length > 0 ? workspace.integrations.map(integration => (
              <div key={integration.id} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                <span className="font-medium">{integration.provider || integration.type || 'Integração'}</span>
                <span className="text-emerald-600">{integration.status || 'conectado'}</span>
              </div>
            )) : <p className="text-sm text-muted-foreground">Nenhuma conexão cadastrada para esta empresa.</p>}
          </div>
          <Button variant="outline" onClick={() => workspace.clients?.[0]?.id && navigate('/client/' + workspace.clients[0].id)}>
            Adicionar conexão
          </Button>
        </Card>
      )}

      <div className="mb-3"><h2 className="text-lg font-semibold">Meu perfil</h2><p className="text-sm text-muted-foreground">Dados da sua sessão e acesso atual.</p></div>
      <Card className="p-6 max-w-2xl">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2.5 bg-primary/10 rounded-xl"><User className="w-5 h-5 text-primary" /></div>
          <div><p className="font-semibold">{user?.full_name || user?.email}</p><p className="text-sm text-muted-foreground">{user?.email}</p></div>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4"><Shield className="w-4 h-4" /> Perfil: {user?.role === 'admin' ? 'Administrador' : 'Usuário'}</div>
        <Button variant="outline" onClick={() => base44.auth.logout()}><LogOut className="w-4 h-4 mr-2" /> Sair</Button>
      </Card>
    </div>
  );
}