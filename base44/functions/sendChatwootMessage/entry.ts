import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

export default async function (req: Request) {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user?.email) return Response.json({ error: "Não autenticado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const conversationId = String(body?.conversation_id || "");
  const text = String(body?.text || "");
  if (!conversationId || !text) return Response.json({ error: "conversation_id e text obrigatórios" }, { status: 400 });

  const conv = await base44.asServiceRole.entities.MetaConversation.get(conversationId);
  if (!conv) return Response.json({ error: "Conversa não encontrada" }, { status: 404 });
  const channel = await base44.asServiceRole.entities.Channel.get(conv.channel_id);
  if (!channel || channel.channel_type !== "whatsapp" || !channel?.config?.chatwoot_inbox_id) {
    return Response.json({ error: "Conversa não é do Chatwoot/WhatsApp" }, { status: 400 });
  }

  const email = String(user.email).trim().toLowerCase();
  const userRows = await base44.asServiceRole.entities.User.filter({ email }, "-created_date", 20);
  const appUser = (userRows || []).find((r: any) => r.active !== false) || null;
  const companyIds = Array.isArray(appUser?.company_ids) ? appUser.company_ids : [];
  const authorized =
    user.role === "admin" || companyIds.includes(channel.client_id) || channel.assigned_user_id === appUser?.id;
  if (!authorized) return Response.json({ error: "Sem permissão" }, { status: 403 });

  const chatwootUrl = (process.env.CHATWOOT_URL || "").replace(/\/$/, "");
  const token = process.env.CHATWOOT_API_TOKEN || "";
  const accountId = process.env.CHATWOOT_ACCOUNT_ID || "";
  const chatwootConvId = String(conv.external_conversation_id).replace("chatwoot:", "");

  const r = await fetch(`${chatwootUrl}/api/v1/accounts/${accountId}/conversations/${chatwootConvId}/messages`, {
    method: "POST",
    headers: { api_access_token: token, "Content-Type": "application/json" },
    body: JSON.stringify({ content: text, message_type: "outgoing", private: false }),
  });
  const respText = await r.text();
  if (!r.ok) return Response.json({ error: `Chatwoot ${r.status}`, detail: respText.slice(0, 300) }, { status: 502 });
  let sent: any;
  try { sent = JSON.parse(respText); } catch { sent = {}; }

  await base44.asServiceRole.entities.MetaMessage.create({
    client_id: channel.client_id,
    channel_id: channel.id,
    conversation_id: conv.id,
    external_message_id: `chatwoot:${sent.id || Date.now()}`,
    direction: "outbound",
    text,
    status: "sent",
    occurred_at: new Date().toISOString(),
    sent_at: new Date().toISOString(),
  });
  await base44.asServiceRole.entities.MetaConversation.update(conv.id, {
    last_message_text: text,
    last_message_at: new Date().toISOString(),
    unread_count: 0,
  });
  return Response.json({ success: true, message_id: sent.id });
}