import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isAuthorized(user: any, clientId: string) {
  const role = String(user?.app_role || user?.role || "").toLowerCase();
  if (["admin", "owner", "superadmin", "super_admin"].includes(role)) return true;
  const permissions = user?.permissions || {};
  if (permissions.all === true || permissions.manage_channels === true || permissions.edit_settings === true) return true;
  const ids = Array.isArray(user?.client_ids) ? user.client_ids : [];
  const companyIds = Array.isArray(user?.company_ids) ? user.company_ids : [];
  return ids.includes(clientId) || companyIds.includes(clientId);
}

async function graph(path: string, token: string, version: string) {
  const response = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await response.json();
  if (!response.ok) {
    const error = new Error(payload?.error?.message || "A Meta não autorizou esta consulta.");
    (error as any).code = payload?.error?.code;
    throw error;
  }
  return payload;
}

function sum(items: any[], field: string) {
  return items.reduce((total, item) => total + Number(item?.[field] || 0), 0);
}

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return json({ error: "Não autenticado" }, 401);

    const body = await req.json();
    const channelId = String(body?.channel_id || "");
    if (!channelId) return json({ error: "channel_id é obrigatório" }, 400);

    const channel = await base44.asServiceRole.entities.Channel.get(channelId);
    if (!channel) return json({ error: "Canal não encontrado" }, 404);
    const email = String(user.email || "").trim().toLowerCase();
    const userRows = email
      ? await base44.asServiceRole.entities.User.filter({ email }, "-created_date", 20)
      : [];
    const appUser = (userRows || []).find((row: any) => row.active !== false) || null;
    const role = String(user.role || appUser?.account_role || "").toLowerCase();
    const companyIds = Array.isArray(appUser?.company_ids) ? appUser.company_ids : [];
    const permissions = appUser?.permissions || {};
    const authorized = role === "admin" || role === "agency_owner" || companyIds.includes(channel.client_id) || permissions.all === true || permissions.manage_channels === true || permissions.edit_settings === true;
    if (!authorized) return json({ error: "Sem permissão para este canal" }, 403);
    if (!["facebook_page", "instagram", "messenger"].includes(channel.channel_type)) {
      return json({ error: "Este relatório é exclusivo para canais Meta" }, 400);
    }

    const integrations = await base44.asServiceRole.entities.Integration.filter({
      client_id: channel.client_id,
      integration_type: "meta",
      status: "conectado",
    });
    const integration = integrations?.[0];
    const userToken = integration?.credentials?.meta_user_access_token;
    if (!userToken) return json({ error: "Reconecte a integração Meta para atualizar o relatório." }, 409);

    const version = integration?.credentials?.graph_version || Deno.env.get("META_GRAPH_VERSION") || "v23.0";
    const pageId = channel?.config?.page_id;
    if (!pageId) return json({ error: "Página Meta não identificada neste canal." }, 409);

    const accounts = await graph("me/accounts?fields=id,name,access_token", userToken, version);
    const page = (accounts?.data || []).find((item: any) => String(item.id) === String(pageId));
    if (!page?.access_token) return json({ error: "A Página não está mais autorizada. Reconecte a Meta." }, 409);
    const pageToken = page.access_token;

    if (channel.channel_type === "facebook_page") {
      const postsPayload = await graph(
        `${pageId}/posts?fields=id,message,created_time,comments.limit(0).summary(true),reactions.limit(0).summary(true)&limit=25`,
        pageToken,
        version,
      );
      const posts = postsPayload?.data || [];
      return json({
        success: true,
        channel_type: channel.channel_type,
        metrics: {
          posts: posts.length,
          comments: posts.reduce((total: number, post: any) => total + Number(post?.comments?.summary?.total_count || 0), 0),
          engagement: posts.reduce((total: number, post: any) => total + Number(post?.reactions?.summary?.total_count || 0) + Number(post?.comments?.summary?.total_count || 0), 0),
          conversations: null,
        },
        items: posts.map((post: any) => ({
          id: post.id,
          text: post.message || "Publicação sem texto",
          occurred_at: post.created_time,
          comments: Number(post?.comments?.summary?.total_count || 0),
          reactions: Number(post?.reactions?.summary?.total_count || 0),
        })),
        notices: [],
        period_label: "25 publicações mais recentes",
      });
    }

    if (channel.channel_type === "instagram") {
      const instagramId = channel?.config?.instagram_user_id;
      if (!instagramId) return json({ error: "Conta profissional do Instagram não identificada." }, 409);
      const profile = await graph(
        `${instagramId}?fields=id,username,followers_count,media_count,media.limit(25){id,caption,media_type,timestamp,like_count,comments_count}`,
        pageToken,
        version,
      );
      const media = profile?.media?.data || [];
      let conversations: any[] = [];
      const notices: string[] = [];
      try {
        const conversationPayload = await graph(
          `${pageId}/conversations?platform=instagram&fields=id,updated_time,message_count&limit=25`,
          pageToken,
          version,
        );
        conversations = conversationPayload?.data || [];
      } catch {
        notices.push("Mensagens do Direct indisponíveis. Revise a permissão instagram_manage_messages e a configuração de webhooks.");
      }
      return json({
        success: true,
        channel_type: channel.channel_type,
        metrics: {
          posts: Number(profile?.media_count || media.length),
          followers: Number(profile?.followers_count || 0),
          comments: sum(media, "comments_count"),
          engagement: sum(media, "like_count") + sum(media, "comments_count"),
          conversations: conversations.length,
          messages: sum(conversations, "message_count"),
        },
        items: media.map((item: any) => ({
          id: item.id,
          text: item.caption || item.media_type || "Publicação do Instagram",
          occurred_at: item.timestamp,
          comments: Number(item.comments_count || 0),
          reactions: Number(item.like_count || 0),
        })),
        notices,
        period_label: "totais do perfil e até 25 publicações/conversas recentes",
      });
    }

    const conversationPayload = await graph(
      `${pageId}/conversations?platform=messenger&fields=id,updated_time,message_count&limit=25`,
      pageToken,
      version,
    );
    const conversations = conversationPayload?.data || [];
    return json({
      success: true,
      channel_type: channel.channel_type,
      metrics: {
        conversations: conversations.length,
        messages: sum(conversations, "message_count"),
        posts: null,
        comments: null,
        engagement: null,
      },
      items: conversations.map((item: any) => ({
        id: item.id,
        text: "Conversa do Messenger",
        occurred_at: item.updated_time,
        messages: Number(item.message_count || 0),
      })),
      notices: [],
      period_label: "até 25 conversas recentes",
    });
  } catch (error) {
    return json({
      error: error instanceof Error ? error.message : "Não foi possível carregar o relatório Meta.",
    }, 500);
  }
}
