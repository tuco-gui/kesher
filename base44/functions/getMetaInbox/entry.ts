import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

export default async function(req: Request) {
  try {
    const base44 = createClientFromRequest(req);
    const authUser = await base44.auth.me();
    if (!authUser?.email) return Response.json({ error: "Não autenticado" }, { status: 401 });

    const body = await req.json();
    const channelId = String(body?.channel_id || "");
    if (!channelId) return Response.json({ error: "channel_id é obrigatório" }, { status: 400 });

    const channel = await base44.asServiceRole.entities.Channel.get(channelId);
    if (!channel) return Response.json({ error: "Canal não encontrado" }, { status: 404 });

    const email = String(authUser.email).trim().toLowerCase();
    const userRows = await base44.asServiceRole.entities.User.filter({ email }, "-created_date", 20);
    const appUser = (userRows || []).find((row: any) => row.active !== false) || null;
    const companyIds = Array.isArray(appUser?.company_ids) ? appUser.company_ids : [];
    const permissions = appUser?.permissions || {};
    const authorized = authUser.role === "admin" || companyIds.includes(channel.client_id) || permissions.all === true || permissions.manage_channels === true || permissions.edit_settings === true;
    if (!authorized) return Response.json({ error: "Sem permissão para este canal" }, { status: 403 });

    const [comments, messages, conversations, events] = await Promise.all([
      base44.asServiceRole.entities.MetaComment.filter({ channel_id: channelId }, "-occurred_at", 100),
      base44.asServiceRole.entities.MetaMessage.filter({ channel_id: channelId }, "-occurred_at", 200),
      base44.asServiceRole.entities.MetaConversation.filter({ channel_id: channelId }, "-last_message_at", 100),
      base44.asServiceRole.entities.MetaEvent.filter({ channel_id: channelId }, "-received_at", 200),
    ]);

    return Response.json({
      success: true,
      comments: (comments || []).map((item: any) => ({
        id: item.id,
        external_comment_id: item.external_comment_id,
        author_name: item.author_name || "Usuário",
        text: item.text || "",
        status: item.status,
        reply_text: item.reply_text || "",
        occurred_at: item.occurred_at,
        replied_at: item.replied_at,
        error: item.error || "",
        automation_id: item.automation_id || "",
      })),
      messages: (messages || []).map((item: any) => ({
        id: item.id,
        conversation_id: item.conversation_id,
        direction: item.direction,
        text: item.text || "",
        status: item.status,
        occurred_at: item.occurred_at,
        sent_at: item.sent_at,
        error: item.error || "",
        automation_id: item.automation_id || "",
      })),
      events: (events || []).map((item: any) => ({
        id: item.id,
        provider_event_id: item.provider_event_id,
        event_type: item.event_type,
        status: item.status,
        automation_id: item.automation_id || "",
        received_at: item.received_at,
        processed_at: item.processed_at,
        error: item.error || "",
      })),
      conversations: (conversations || []).map((item: any) => ({
        id: item.id,
        participant_name: item.participant_name || "Usuário",
        participant_id: item.participant_id,
        unread_count: item.unread_count || 0,
        last_message_text: item.last_message_text || "",
        last_message_at: item.last_message_at,
        status: item.status,
      })),
    });
  } catch (error) {
    return Response.json({
      error: error instanceof Error ? error.message : "Não foi possível carregar a caixa de entrada.",
    }, { status: 500 });
  }
}
