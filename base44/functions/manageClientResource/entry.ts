import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const safeIntegration = (item: any) => {
  const c = item?.credentials || {};
  return {
    ...item,
    credentials: {
      account_id: c.account_id || '',
      api_url: c.api_url || '',
      instance_name: c.instance_name || '',
      configured: Boolean(c.api_token || c.api_key),
    },
  };
};

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser?.email) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, resource, client_id, id, data = {} } = body || {};
    if (!client_id || !['channel', 'integration', 'automation'].includes(resource)) {
      return Response.json({ error: 'Recurso ou empresa inválido' }, { status: 400 });
    }

    const email = String(authUser.email).trim().toLowerCase();
    const [client, rows] = await Promise.all([
      base44.asServiceRole.entities.Client.get(client_id),
      base44.asServiceRole.entities.User.filter({ email }, '-created_date', 20),
    ]);
    if (!client) return Response.json({ error: 'Empresa não encontrada' }, { status: 404 });

    const activeRows = (rows || []).filter((row: any) => row.active !== false);
    const appUser = activeRows.find((row: any) => Array.isArray(row.company_ids) && row.company_ids.includes(client_id)) || activeRows[0];
    const companyAdmin = appUser?.account_role === 'company_admin' && Array.isArray(appUser?.company_ids) && appUser.company_ids.includes(client_id);
    const permissions = appUser?.permissions || {};
    const agencyAdmin = authUser.role === 'admin' && (!appUser?.account_role || appUser.account_role === 'agency_owner');
    const owner = String(client.owner_email || '').trim().toLowerCase() === email;
    const permissionKey = resource === 'channel' ? 'manage_channels' : resource === 'automation' ? 'manage_automations' : 'edit';
    const allowed = agencyAdmin || owner || companyAdmin || Boolean(permissions[permissionKey]);
    if (!allowed) return Response.json({ error: 'Sem permissão para alterar este recurso' }, { status: 403 });

    const entity = resource === 'channel'
      ? base44.asServiceRole.entities.Channel
      : resource === 'integration'
        ? base44.asServiceRole.entities.Integration
        : base44.asServiceRole.entities.Automation;

    if (action === 'create') {
      const config = data.config || {};
      const attemptsVisualDraftActivation = resource === 'automation'
        && data.status === 'ativa'
        && (config.editor_mode === 'visual_draft' || config.execution_enabled === false);

      if (attemptsVisualDraftActivation) {
        return Response.json({
          error: 'Este fluxo visual ainda é um rascunho e não pode ser ativado.',
          code: 'VISUAL_DRAFT_ACTIVATION_BLOCKED',
        }, { status: 409 });
      }

      const created = await entity.create({ ...data, client_id });
      return Response.json({ success: true, item: resource === 'integration' ? safeIntegration(created) : created });
    }

    if (!id) return Response.json({ error: 'ID obrigatório' }, { status: 400 });
    const current = await entity.get(id);
    if (!current || current.client_id !== client_id) return Response.json({ error: 'Registro não encontrado nesta empresa' }, { status: 404 });

    if (action === 'update') {
      const currentConfig = current.config || {};
      const nextConfig = data.config || currentConfig;
      const isVisualDraft = resource === 'automation'
        && (currentConfig.editor_mode === 'visual_draft'
          || currentConfig.execution_enabled === false
          || nextConfig.editor_mode === 'visual_draft'
          || nextConfig.execution_enabled === false);
      const attemptsVisualDraftActivation = isVisualDraft && data.status === 'ativa';

      if (attemptsVisualDraftActivation) {
        return Response.json({
          error: 'Este fluxo visual ainda é um rascunho e não pode ser ativado.',
          code: 'VISUAL_DRAFT_ACTIVATION_BLOCKED',
        }, { status: 409 });
      }

      let updateData = { ...data };
      if (isVisualDraft) {
        updateData = {
          ...updateData,
          status: 'pausada',
          config: {
            ...nextConfig,
            execution_enabled: false,
            editor_mode: 'visual_draft',
          },
        };
      }
      if (resource === 'integration') {
        updateData = { ...updateData, credentials: { ...(current.credentials || {}), ...(updateData.credentials || {}) } };
      }
      const updated = await entity.update(id, updateData);
      return Response.json({ success: true, item: resource === 'integration' ? safeIntegration(updated) : updated });
    }

    if (action === 'delete') {
      await entity.delete(id);
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Ação inválida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : String(error || 'Erro desconhecido') }, { status: 500 });
  }
}