import { useState, useEffect } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Plug, Lock, Trash2 } from 'lucide-react';
import { useToast } from '@/components/ui/use-toast';

const integrationTypes = [
  { value: 'zernio', label: 'Zernio API' },
  { value: 'evolution', label: 'Evolution API' },
  { value: 'meta', label: 'Meta API' },
  { value: 'tiktok', label: 'TikTok API' },
  { value: 'youtube', label: 'YouTube API' },
];

const statusBadge = {
  conectado: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  erro: 'bg-red-50 text-red-700 border-red-200',
  desconectado: 'bg-slate-50 text-slate-600 border-slate-200',
};

export default function IntegrationsTab({ clientId }) {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin' || user?.account_role === 'company_admin' || Boolean(user?.permissions?.edit);
  const [integrations, setIntegrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [integType, setIntegType] = useState('zernio');
  const [apiToken, setApiToken] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [apiUrl, setApiUrl] = useState('');
  const [instanceName, setInstanceName] = useState('');
  const { toast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const workspace = await base44.functions.invoke('getAccessibleWorkspace');
      const ints = (workspace.data?.integrations || []).filter(i => i.client_id === clientId);
      setIntegrations(ints);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const pollForMetaConnection = () => {
    let attempts = 0;
    const timer = window.setInterval(async () => {
      attempts += 1;
      try {
        const workspace = await base44.functions.invoke('getAccessibleWorkspace');
        const connected = (workspace.data?.integrations || []).some((item) =>
          item.client_id === clientId &&
          item.integration_type === 'meta' &&
          ['connected', 'conectado'].includes(String(item.status || '').toLowerCase())
        );
        if (connected) {
          window.clearInterval(timer);
          setDialogOpen(false);
          toast({ title: 'Meta conectada', description: 'A conexão foi concluída com sucesso.' });
          load();
          return;
        }
      } catch (_) {
        // O callback pode concluir enquanto a janela ainda está voltando.
      }
      if (attempts >= 80) {
        window.clearInterval(timer);
        toast({
          title: 'Aguardando conexão Meta',
          description: 'A autorização foi concluída, mas a atualização demorou. Atualize a tela para continuar.',
          variant: 'destructive',
        });
      }
    }, 1500);
  };

  useEffect(() => {
    const handleOAuthMessage = (event) => {
      const data = event?.data;
      if (!data || data.source !== 'kesher-meta-oauth' || data.clientId !== clientId) return;
      setDialogOpen(false);
      if (data.status === 'connected') {
        toast({ title: 'Meta conectada', description: data.message || 'A conexão foi concluída com sucesso.' });
      } else if (data.status === 'cancelled') {
        toast({ title: 'Conexão cancelada', description: data.message || 'A autorização da Meta não foi concluída.' });
      } else {
        toast({ title: 'Erro na conexão Meta', description: data.message || 'Não foi possível concluir a conexão. Tente novamente.', variant: 'destructive' });
      }
      load();
    };
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [clientId]);

  const openAdd = () => {
    setEditTarget(null);
    setIntegType('zernio');
    setApiToken(''); setApiKey(''); setApiUrl(''); setInstanceName('');
    setDialogOpen(true);
  };

  const openEdit = (integ) => {
    setEditTarget(integ);
    setIntegType(integ.integration_type);
    const c = integ.credentials || {};
    setApiToken(c.api_token || '');
    setApiKey(c.api_key || '');
    setApiUrl(c.api_url || '');
    setInstanceName(c.instance_name || '');
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (integType === 'meta' && !editTarget) {
      try {
        const oauthWindow = window.open('about:blank', 'kesher-meta-oauth', 'popup=yes,width=640,height=760');
        if (!oauthWindow) {
          throw new Error('Permita pop-ups para concluir a conexão com a Meta.');
        }
        const resp = await base44.functions.invoke('startMetaOAuth', { client_id: clientId });
        const data = resp.data || {};
        if (data.error || !data.authorization_url) throw new Error(data.error || 'URL de autorização não recebida.');
        pollForMetaConnection();
        oauthWindow.location.href = data.authorization_url;
      } catch (e) {
        const details = e?.response?.data || e?.data || {};
        const missing = Array.isArray(details.missing_secrets) ? ` Segredos ausentes: ${details.missing_secrets.join(', ')}.` : '';
        toast({
          title: 'Não foi possível iniciar a Meta',
          description: `${details.error || e.message || 'Erro desconhecido.'}${missing}`,
          variant: 'destructive',
        });
      }
      return;
    }

    const credentials = {};
    if (integType === 'zernio') credentials.api_token = apiToken;
    else if (integType === 'evolution') { credentials.api_key = apiKey; credentials.api_url = apiUrl; credentials.instance_name = instanceName; }
    else credentials.api_token = apiToken;

    try {
      if (editTarget) {
        await base44.functions.invoke('manageClientResource', { action: 'update', resource: 'integration', client_id: clientId, id: editTarget.id, data: { credentials, status: 'conectado' } });
      } else {
        await base44.functions.invoke('manageClientResource', { action: 'create', resource: 'integration', client_id: clientId, data: { integration_type: integType, credentials, status: 'conectado' } });
      }
      toast({ title: 'Integração salva', description: 'Credenciais atualizadas com sucesso.' });
      setDialogOpen(false);
      load();
    } catch (e) {
      toast({ title: 'Erro', description: e.message, variant: 'destructive' });
    }
  };

  const handleDelete = async (integ) => {
    await base44.functions.invoke('manageClientResource', { action: 'delete', resource: 'integration', client_id: clientId, id: integ.id });
    toast({ title: 'Integração removida' });
    load();
  };

  return (
    <div className="py-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-lg">Integrações</h2>
        {isAdmin ? (
          <Button onClick={openAdd}><Plus className="w-4 h-4 mr-2" /> Adicionar Integração</Button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"><Lock className="w-3.5 h-3.5" /> Somente leitura</span>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center text-muted-foreground">Carregando...</div>
      ) : integrations.length === 0 ? (
        <Card className="p-12 text-center text-muted-foreground">
          <p>Nenhuma integração configurada.</p>
          {isAdmin && <p className="text-sm mt-1">Clique em "Adicionar Integração" para começar.</p>}
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {integrations.map(integ => {
            const label = integrationTypes.find(i => i.value === integ.integration_type)?.label || integ.integration_type;
            return (
              <Card key={integ.id} className="p-5">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-primary/10 rounded-lg"><Plug className="w-4 h-4 text-primary" /></div>
                    <div>
                      <h3 className="font-semibold text-sm">{label}</h3>
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${statusBadge[integ.status] || statusBadge.desconectado}`}>
                        {integ.status}
                      </span>
                    </div>
                  </div>
                </div>
                {integ.credentials?.api_url && <p className="text-xs text-muted-foreground mb-3 truncate">{integ.credentials.api_url}</p>}
                {isAdmin && (
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => openEdit(integ)}>Editar</Button>
                    <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => handleDelete(integ)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editTarget ? 'Editar Integração' : 'Adicionar Integração'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            {!editTarget && (
              <div>
                <Label>Tipo de Integração</Label>
                <Select value={integType} onValueChange={setIntegType} disabled={!!editTarget}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {integrationTypes.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            {integType === 'meta' ? (
              <div className="space-y-3">
                <div className="p-3 rounded-md bg-slate-50 border text-sm text-slate-700">A Meta será conectada por OAuth. Nenhum token será digitado ou exposto no navegador.</div>
                <p className="text-xs text-muted-foreground">Depois da autorização, você poderá escolher a Página do Facebook e o Instagram profissional na aba Canais.</p>
              </div>
            ) : integType === 'evolution' ? (
              <>
                <div>
                  <Label>Evolution API URL</Label>
                  <Input value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} placeholder="https://evo.figueiramarketing.com.br" />
                </div>
                <div>
                  <Label>Nome da Instância</Label>
                  <Input value={instanceName} onChange={(e) => setInstanceName(e.target.value)} placeholder="Guilherme014" />
                </div>
                <div>
                  <Label>API Key</Label>
                  <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="API key" />
                </div>
              </>
            ) : (
              <div>
                <Label>API Token</Label>
                <Input type="password" value={apiToken} onChange={(e) => setApiToken(e.target.value)} placeholder="Token da API" />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave}>{integType === 'meta' && !editTarget ? 'Conectar com Meta' : 'Salvar'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}