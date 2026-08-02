import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function isAuthorized(user: any, clientId: string) {
  const role = String(user?.app_role || user?.role || "").toLowerCase();
  if (["admin", "owner", "superadmin", "super_admin"].includes(role)) return true;
  const permissions = user?.permissions || {};
  const clientIds = [
    ...(Array.isArray(user?.client_ids) ? user.client_ids : []),
    ...(Array.isArray(user?.company_ids) ? user.company_ids : []),
  ];
  return permissions.all === true
    || permissions.manage_channels === true
    || permissions.edit_settings === true
    || clientIds.includes(clientId);
}

async function graph(path: string, token: string, version: string, init?: RequestInit) {
  const response = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    method: init?.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    body: init?.body,
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error?.message || "A Meta recusou a assinatura do webhook.");
  }
  return payload;
}

export default async function(req: Request) {
  try {
    if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: "Não autenticado" }, 401);

    const body = await req.json();
    const channelId = String(body?.channel_id || "");
    const automationType = String(body?.automation_type || "");
    if (!channelId) return json({ error: "channel_id é obrigatório" }, 400);

    const channel = await base44.asServiceRole.entities.Channel.get(channelId);
    if (!channel) return json({ error: "Canal não encontrado" }, 404);
    if (!isAuthorized(user, channel.client_id)) return json({ error: "Sem permissão para este canal" }, 403);
    if (!["instagram", "facebook_page", "messenger"].includes(channel.channel_type)) {
      return json({ error: "Este canal não utiliza Webhooks da Meta" }, 400);
    }

    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id: channel.client_id,
      integration_type: "meta",
    });
    const integration = (integrations || []).find((item: any) =>
      ["connected", "conectado"].includes(String(item?.status || "").toLowerCase())
    ) || integrations?.[0];
    const userToken = integration?.credentials?.meta_user_access_token;
    if (!userToken) return json({ error: "Integração Meta desconectada" }, 409);

    const version = integration?.credentials?.graph_version
      || Deno.env.get("META_GRAPH_VERSION")
      || "v23.0";
    const pageId = String(channel?.config?.page_id || "");
    if (!pageId) return json({ error: "Página Meta não identificada" }, 409);

    const accounts = await graph("me/accounts?fields=id,access_token", userToken, version);
    const page = (accounts?.data || []).find((item: any) => String(item.id) === pageId);
    if (!page?.access_token) return json({ error: "A Página não está mais autorizada" }, 409);

    const targetId = channel.channel_type === "instagram"
      ? String(channel?.config?.instagram_user_id || "")
      : pageId;
    if (!targetId) return json({ error: "Conta profissional do Instagram não identificada" }, 409);

    const subscribedFields = channel.channel_type === "instagram"
      ? automationType === "auto_reply_comment"
        ? ["comments"]
        : automationType === "dm_welcome"
          ? ["messages"]
          : ["comments", "messages"]
      : channel.channel_type === "messenger"
        ? ["messages", "messaging_postbacks"]
        : ["feed"];

    const params = new URLSearchParams({ subscribed_fields: subscribedFields.join(",") });
    const subscriptionToken = channel.channel_type === "instagram" ? userToken : page.access_token;
    const subscription = await graph(
      `${encodeURIComponent(targetId)}/subscribed_apps?${params.toString()}`,
      subscriptionToken,
      version,
      { method: "POST" },
    );

    return json({
      success: subscription?.success === true,
      channel_id: channel.id,
      channel_type: channel.channel_type,
      subscribed_fields: subscribedFields,
    });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : "Não foi possível assinar os eventos da Meta",
    }, 500);
  }
}
