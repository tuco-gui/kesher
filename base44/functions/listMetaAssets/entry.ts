import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function isAuthorized(user, clientId) {
  const role = String(user?.app_role || user?.role || "").toLowerCase();
  if (["admin", "owner", "superadmin", "super_admin"].includes(role)) return true;
  const permissions = user?.permissions || {};
  if (permissions?.all === true || permissions?.manage_channels === true || permissions?.edit_settings === true) return true;
  const ids = Array.isArray(user?.client_ids) ? user.client_ids : [];
  return ids.includes(clientId);
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: "Não autenticado" }, 401);

    const { client_id } = await req.json();
    if (!client_id || !isAuthorized(user, client_id)) {
      return json({ error: "Sem permissão para consultar os ativos Meta desta empresa" }, 403);
    }

    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id,
      integration_type: "meta",
    });
    const integration = (integrations || []).find((item) =>
      ["connected", "conectado"].includes(String(item?.status || "").toLowerCase())
    ) || integrations?.[0];
    const token = integration?.credentials?.meta_user_access_token;
    if (!token) return json({ error: "Conecte a Meta antes de listar os ativos" }, 400);

    const version = Deno.env.get("META_GRAPH_VERSION") || "v23.0";
    const url = new URL(`https://graph.facebook.com/${version}/me/accounts`);
    url.searchParams.set("fields", "id,name,instagram_business_account{id,username,name}");
    url.searchParams.set("access_token", token);
    const response = await fetch(url);
    const payload = await response.json();
    if (!response.ok) return json({ error: "Falha ao consultar Páginas Meta", details: payload }, 502);

    const pages = (payload.data || []).map((page) => ({
      page_id: page.id,
      page_name: page.name,
      instagram: page.instagram_business_account
        ? {
            id: page.instagram_business_account.id,
            username: page.instagram_business_account.username || null,
            name: page.instagram_business_account.name || null,
          }
        : null,
    }));

    return json({ pages });
  } catch (error) {
    return json({ error: error?.message || "Erro interno" }, 500);
  }
}