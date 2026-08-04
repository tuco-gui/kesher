import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export default async function (req: Request) {
  if (req.method === "GET") return json({ ok: true, service: "chatwoot-webhook" });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = process.env.CHATWOOT_API_TOKEN || "";
  const url = new URL(req.url);
  if (token && url.searchParams.get("token") !== token) return json({ error: "token inválido" }, 401);

  const chatwootUrl = (process.env.CHATWOOT_URL || "").replace(/\/$/, "");
  const accountId = process.env.CHATWOOT_ACCOUNT_ID || "";
  if (!chatwootUrl || !token || !accountId) return json({ error: "Chatwoot não configurado" }, 503);

  const body = await req.json().catch(() => null);
  if (!body) return json({ error: "Payload inválido" }, 400);

  const eventType = body?.event_type;
  const data = body?.event_data || {};
  const inboxId = String(data.inbox_id || data?.inbox?.id || "");
  if (!inboxId) return json({ ok: true, ignored: true, reason: "no_inbox" });

  const base44 = createClientFromRequest(req);
  const channels = await base44.asServiceRole.entities.Channel.list("-created_date", 500);
  const channel = (channels || []).find(
    (c: any) => c.status === "ativo" && c.channel_type === "whatsapp" && String(c?.config?.chatwoot_inbox_id) === inboxId
  );
  if (!channel) return json({ ok: true, ignored: true, reason: "inbox_not_linked" });

  const clientId = channel.client_id;
  const convId = String(data.conversation_id || data?.id || "");
  const sender = data.sender || data?.contact || data?.conversation?.contact || {};
  const senderName =
    sender.name || sender.display_name || data?.conversation?.messages?.[0]?.sender?.name || "Contato WhatsApp";
  const phone = sender.phone_number || sender.identifier || "";
  const content = data.content || data?.message?.content || data?.content_attributes?.body || "";
  const msgType = data.message_type; // 0 = incoming, 1 = outgoing, "outgoing"
  const occurredAt = data.created_at
    ? new Date(typeof data.created_at === "number" ? data.created_at * 1000 : data.created_at).toISOString()
    : new Date().toISOString();
  const externalConvId = `chatwoot:${convId}`;

  if (String(eventType).startsWith("conversation_")) {
    const existing = await base44.asServiceRole.entities.MetaConversation.filter({
      channel_id: channel.id,
      external_conversation_id: externalConvId,
    });
    const convData = {
      client_id: clientId,
      channel_id: channel.id,
      provider: "whatsapp",
      external_conversation_id: externalConvId,
      participant_id: String(sender.id || phone || convId),
      participant_name: senderName,
      status: data.status === "open" ? "open" : "closed",
      unread_count: Number(data.unread_count || 0),
      last_message_text: content || "",
      last_message_at: occurredAt,
    };
    if (existing?.length) await base44.asServiceRole.entities.MetaConversation.update(existing[0].id, convData);
    else await base44.asServiceRole.entities.MetaConversation.create(convData);
    return json({ ok: true, synced: true });
  }

  if (eventType === "message_created" || eventType === "message_updated") {
    if (!convId || !data.id) return json({ ok: true, ignored: true });
    const msgExternalId = `chatwoot:${data.id}`;
    const direction = msgType === 1 || msgType === "outgoing" ? "outbound" : "inbound";
    const dup = await base44.asServiceRole.entities.MetaMessage.filter({
      channel_id: channel.id,
      external_message_id: msgExternalId,
    });
    if (dup?.length) return json({ ok: true, duplicate: true });

    const convs = await base44.asServiceRole.entities.MetaConversation.filter({
      channel_id: channel.id,
      external_conversation_id: externalConvId,
    });
    let conversationId = convs?.[0]?.id;
    if (!conversationId) {
      const created = await base44.asServiceRole.entities.MetaConversation.create({
        client_id: clientId,
        channel_id: channel.id,
        provider: "whatsapp",
        external_conversation_id: externalConvId,
        participant_id: String(sender.id || phone || convId),
        participant_name: senderName,
        status: "open",
        unread_count: direction === "inbound" ? 1 : 0,
        last_message_text: content,
        last_message_at: occurredAt,
      });
      conversationId = created.id;
    } else {
      await base44.asServiceRole.entities.MetaConversation.update(conversationId, {
        last_message_text: content || convs[0].last_message_text,
        last_message_at: occurredAt,
        unread_count: direction === "inbound" ? Number(convs[0].unread_count || 0) + 1 : convs[0].unread_count,
      });
    }

    await base44.asServiceRole.entities.MetaMessage.create({
      client_id: clientId,
      channel_id: channel.id,
      conversation_id: conversationId,
      external_message_id: msgExternalId,
      direction,
      sender_id: String(sender.id || ""),
      recipient_id: "",
      text: content,
      status: "received",
      occurred_at: occurredAt,
    });
    return json({ ok: true, stored: true });
  }

  return json({ ok: true, ignored: true, event: eventType });
}