import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function normalizePhone(value: unknown) {
  return String(value || "").replace(/\D/g, "");
}

// Compara pelos últimos 8 dígitos para tolerar DDI/DDD digitados de forma diferente
// entre o cadastro do lead no CRM e o número real do WhatsApp.
async function findContactIdByPhone(base44: any, clientId: string, phone: string) {
  const suffix = normalizePhone(phone).slice(-8);
  if (!suffix) return null;
  const contacts = await base44.asServiceRole.entities.Contact.filter({ client_id: clientId });
  const match = (contacts || []).find((c: any) => normalizePhone(c.phone).slice(-8) === suffix);
  return match?.id || null;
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

  // Payload real do Chatwoot: campos no topo do objeto, evento em `event`
  // (não `event_type`/`event_data` — o webhook_data do Chatwoot faz merge direto).
  const eventType = body?.event;
  const isConversationEvent = String(eventType).startsWith("conversation_");
  const inboxId = String(body?.inbox?.id ?? body?.inbox_id ?? body?.conversation?.inbox_id ?? "");
  if (!inboxId) return json({ ok: true, ignored: true, reason: "no_inbox" });

  const base44 = createClientFromRequest(req);
  const channels = await base44.asServiceRole.entities.Channel.list("-created_date", 500);
  const channel = (channels || []).find(
    (c: any) => c.status === "ativo" && c.channel_type === "whatsapp" && String(c?.config?.chatwoot_inbox_id) === inboxId
  );
  if (!channel) return json({ ok: true, ignored: true, reason: "inbox_not_linked" });

  const clientId = channel.client_id;
  const convId = String(isConversationEvent ? body?.id ?? "" : body?.conversation?.id ?? "");
  const sender = body?.sender ?? body?.meta?.sender ?? body?.conversation?.meta?.sender ?? {};
  const senderName = sender.name || sender.available_name || "Contato WhatsApp";
  const phone = sender.phone_number || sender.identifier || "";
  const participantId = String(phone || sender.id || convId);
  const content = body?.content ?? body?.messages?.[0]?.content ?? "";
  const msgType = body?.message_type; // 0 = incoming, 1 = outgoing (inteiro, cru do banco)
  const occurredAt = body?.created_at
    ? new Date(typeof body.created_at === "number" ? body.created_at * 1000 : body.created_at).toISOString()
    : new Date().toISOString();
  const externalConvId = `chatwoot:${convId}`;

  if (String(eventType).startsWith("conversation_")) {
    const existing = await base44.asServiceRole.entities.MetaConversation.filter({
      channel_id: channel.id,
      external_conversation_id: externalConvId,
    });
    const convData: Record<string, unknown> = {
      client_id: clientId,
      channel_id: channel.id,
      provider: "whatsapp",
      external_conversation_id: externalConvId,
      participant_id: participantId,
      participant_name: senderName,
      status: body?.status === "open" ? "open" : "closed",
      unread_count: Number(body?.unread_count || 0),
      last_message_text: content || "",
      last_message_at: occurredAt,
    };
    if (existing?.length) {
      if (!existing[0].contact_id) convData.contact_id = await findContactIdByPhone(base44, clientId, phone);
      await base44.asServiceRole.entities.MetaConversation.update(existing[0].id, convData);
    } else {
      convData.contact_id = await findContactIdByPhone(base44, clientId, phone);
      await base44.asServiceRole.entities.MetaConversation.create(convData);
    }
    return json({ ok: true, synced: true });
  }

  if (eventType === "message_created" || eventType === "message_updated") {
    if (!convId || !body?.id) return json({ ok: true, ignored: true });
    const msgExternalId = `chatwoot:${body.id}`;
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
        participant_id: participantId,
        participant_name: senderName,
        status: "open",
        unread_count: direction === "inbound" ? 1 : 0,
        last_message_text: content,
        last_message_at: occurredAt,
        contact_id: await findContactIdByPhone(base44, clientId, phone),
      });
      conversationId = created.id;
    } else {
      const update: Record<string, unknown> = {
        last_message_text: content || convs[0].last_message_text,
        last_message_at: occurredAt,
        unread_count: direction === "inbound" ? Number(convs[0].unread_count || 0) + 1 : convs[0].unread_count,
      };
      if (!convs[0].contact_id) update.contact_id = await findContactIdByPhone(base44, clientId, phone);
      await base44.asServiceRole.entities.MetaConversation.update(conversationId, update);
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