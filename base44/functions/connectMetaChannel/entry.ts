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

    const body = await req.json();
    const clientId = body.client_id;
    const channelType = body.channel_type;
    const pageId = body.page_id;
    const instagramId = body.instagram_id || null;

    if (!clientId || !pageId || !["facebook_page", "instagram", "messenger"].includes(channelType)) {
      return json({ error: "client_id, page_id e channel_type são obrigatórios" }, 400);
    }
    if (!isAuthorized(user, clientId)) {
      return json({ error: "Sem permissão para conectar canal nesta empresa" }, 403);
    }

    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id: clientId,
      integration_type: "meta",
    });
    const integration = (integrations || []).find((item) =>
      ["connected", "conectado"].includes(String(item?.status || "").toLowerCase())
    ) || integrations?.[0];
    const token = integration?.credentials?.meta_user_access_token;
    if (!token) return json({ error: "Conecte a Meta antes de conectar o canal" }, 400);

    const version = Deno.env.get("META_GRAPH_VERSION") || "v23.0";
    const url = new URL(`https://graph.facebook.com/${version}/me/accounts`);
    url.searchParams.set("fields", "id,name,instagram_business_account{id,username,name}");
    url.searchParams.set("access_token", token);
    const response = await fetch(url);
    const payload = await response.json();
    if (!response.ok) return json({ error: "Falha ao validar ativo Meta", details: payload }, 502);

    const page = (payload.data || []).find((item) => item.id === pageId);
    if (!page) return json({ error: "A Página selecionada não pertence à conexão Meta atual" }, 400);

    const linkedInstagram = page.instagram_business_account || null;
    if (channelType === "instagram" && (!linkedInstagram || linkedInstagram.id !== instagramId)) {
      return json({ error: "A conta Instagram selecionada não está vinculada à Página escolhida" }, 400);
    }

    const platform =
      channelType === "instagram" ? "instagram" :
      channelType === "messenger" ? "messenger" :
      "facebook";
    const externalAccountId =
      channelType === "instagram" ? (linkedInstagram?.id || instagramId) : pageId;

    const displayName = channelType === "instagram"
      ? (linkedInstagram?.username ? `Instagram @${linkedInstagram.username}` : "Instagram")
      : channelType === "messenger"
        ? `Messenger · ${page.name}`
        : page.name;

    const existingRows = await base44.asServiceRole.entities.Channel.filter({
      client_id: clientId,
    });
    const existing = (existingRows || []).find((item) =>
      item?.channel_type === channelType &&
      (item?.config?.external_account_id === externalAccountId ||
        (item?.config?.page_id === pageId && !item?.config?.external_account_id))
    );

    const data = {
      client_id: clientId,
      channel_type: channelType,
      channel_name: displayName,
      status: "ativo",
      connected_at: new Date().toISOString().split("T")[0],
      config: {
        provider: "meta",
        platform,
        page_id: pageId,
        page_name: page.name,
        instagram_user_id: linkedInstagram?.id || null,
        instagram_username: linkedInstagram?.username || null,
        external_account_id: externalAccountId,
      },
    };

    const channel = existing
      ? await base44.asServiceRole.entities.Channel.update(existing.id, data)
      : await base44.asServiceRole.entities.Channel.create(data);

    return json({ success: true, channel });
  } catch (error) {
    return json({ error: error?.message || "Erro interno ao conectar canal Meta" }, 500);
  }
}