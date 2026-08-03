import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

const encoder = new TextEncoder();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function verifySignature(rawBody: string, signatureHeader: string, secret: string) {
  if (!signatureHeader.startsWith("sha256=")) return false;
  const signature = signatureHeader.slice(7);
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature.match(/.{1,2}/g) || [], (value) => parseInt(value, 16));
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(rawBody));
}

async function graph(path: string, token: string, method = "GET", body?: unknown, version = "v23.0") {
  const response = await fetch(`https://graph.facebook.com/${version}/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json();
  if (!response.ok) {
    const metaError = payload?.error || {};
    const code = metaError.code ? ` (#${metaError.code})` : "";
    if (Number(metaError.code) === 3) {
      throw new Error(
        `A Meta recusou esta ação${code}: o aplicativo não possui a capacidade necessária para enviar esta resposta. ` +
        "Para Direct do Instagram, confirme instagram_manage_messages com Acesso Avançado no aplicativo Meta e reautorize o canal."
      );
    }
    throw new Error(`${metaError.message || "Falha ao comunicar com a Meta."}${code}`);
  }
  return payload;
}

async function getPageToken(base44: any, clientId: string, pageId: string) {
  const integrations = await base44.asServiceRole.entities.Integration.filter({
    client_id: clientId,
    integration_type: "meta",
    status: "conectado",
  });
  const integration = integrations?.[0];
  const userToken = integration?.credentials?.meta_user_access_token;
  if (!userToken) throw new Error("Integração Meta desconectada.");
  const version = integration?.credentials?.graph_version || Deno.env.get("META_GRAPH_VERSION") || "v23.0";
  const accounts = await graph("me/accounts?fields=id,access_token", userToken, "GET", undefined, version);
  const page = (accounts?.data || []).find((item: any) => String(item.id) === String(pageId));
  if (!page?.access_token) throw new Error("Página não autorizada.");
  return { token: page.access_token, version };
}

function interpolate(template: string, context: Record<string, string>) {
  return Object.entries(context).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value || ""),
    template,
  );
}

async function createResponse(base44: any, automation: any, input: string, context: any) {
  const config = automation?.config || {};
  if (config.mode === "ia") {
    const tone = config.response_tone || "profissional";
    const prompt = [
      "Você responde em português brasileiro em nome de uma empresa.",
      "Crie uma resposta curta, humana, útil e sem promessas inventadas.",
      `Tom: ${tone}.`,
      `Canal: ${context.channelType}.`,
      `Nome da empresa: ${context.businessName || "empresa"}.`,
      `Mensagem ou comentário recebido: ${input || "(sem texto)"}.`,
      "Responda somente com o texto final, sem aspas e sem explicações.",
    ].join("\n");
    const result = await base44.integrations.Core.InvokeLLM({ prompt });
    const text = typeof result === "string"
      ? result
      : result?.response || result?.text || result?.output || "";
    if (!String(text).trim()) throw new Error("A IA não retornou uma resposta.");
    return String(text).trim();
  }

  const templates = Array.isArray(config.message_templates) ? config.message_templates.filter(Boolean) : [];
  if (!templates.length) throw new Error("Nenhuma resposta predefinida configurada.");
  const index = Math.abs(Number(config.last_used_index || 0)) % templates.length;
  const nextIndex = (index + 1) % templates.length;
  await base44.asServiceRole.entities.Automation.update(automation.id, {
    config: { ...config, last_used_index: nextIndex },
  });
  return interpolate(templates[index], {
    nome: context.authorName || "",
    empresa: context.businessName || "",
    mensagem: input || "",
  });
}

async function findAutomation(base44: any, channelId: string, eventType: string, text: string) {
  const automations = await base44.asServiceRole.entities.Automation.filter({
    channel_id: channelId,
    status: "ativa",
  });
  const executableAutomations = (automations || []).filter((item: any) => {
    const config = item?.config || {};
    return config.execution_enabled === true && config.editor_mode === "published";
  });

  const normalized = String(text || "").trim().toLowerCase();
  const keywordMatch = executableAutomations.find((item: any) => {
    if (item.automation_type !== "keyword_trigger") return false;
    const triggerEvent = String(item?.config?.trigger_event || "comment");
    if (triggerEvent !== eventType) return false;
    const keywords = Array.isArray(item?.config?.keywords) ? item.config.keywords : [];
    return keywords.some((keyword: string) => {
      const candidate = String(keyword || "").trim().toLowerCase();
      return candidate && normalized.includes(candidate);
    });
  });
  if (keywordMatch) return keywordMatch;

  const preferredType = eventType === "comment" ? "auto_reply_comment" : "dm_welcome";
  return executableAutomations.find((item: any) => item.automation_type === preferredType) || null;
}

function safePayload(value: any) {
  return JSON.parse(JSON.stringify(value, (key, item) => {
    if (["access_token", "token", "secret"].some((term) => key.toLowerCase().includes(term))) return "[REDACTED]";
    return item;
  }));
}

async function processComment(base44: any, channel: any, event: any, client: any) {
  const externalId = String(event.commentId);
  const authorId = String(event.authorId || "");
  const ownAccountIds = [
    channel?.config?.external_account_id,
    channel?.config?.instagram_user_id,
    channel?.config?.page_id,
  ].filter(Boolean).map(String);

  // Nunca responder ao próprio perfil nem a respostas encadeadas. Isso impede loops.
  if ((authorId && ownAccountIds.includes(authorId)) || event.parentId) {
    return { ignored: true, reason: event.parentId ? "nested_reply" : "self_comment" };
  }

  const existing = await base44.asServiceRole.entities.MetaComment.filter({
    channel_id: channel.id,
    external_comment_id: externalId,
  });
  if (existing?.length) return { duplicate: true };

  const comment = await base44.asServiceRole.entities.MetaComment.create({
    client_id: channel.client_id,
    channel_id: channel.id,
    external_comment_id: externalId,
    external_media_id: event.mediaId || "",
    author_id: event.authorId || "",
    author_name: event.authorName || "",
    text: event.text || "",
    status: "received",
    occurred_at: event.occurredAt || new Date().toISOString(),
  });

  const automation = await findAutomation(base44, channel.id, "comment", event.text || "");
  if (!automation) return { stored: true, automated: false };

  try {
    const reply = await createResponse(base44, automation, event.text || "", {
      authorName: event.authorName,
      businessName: client?.name,
      channelType: channel.channel_type,
    });
    const { token, version } = await getPageToken(base44, channel.client_id, channel.config?.page_id);
    if (channel.channel_type === "instagram" && automation.automation_type === "keyword_trigger") {
      const instagramId = String(channel?.config?.instagram_user_id || "");
      if (!instagramId) throw new Error("Conta profissional do Instagram não identificada.");
      await graph(`${instagramId}/messages`, token, "POST", {
        recipient: { comment_id: externalId },
        message: { text: reply },
      }, version);
    } else {
      await graph(`${externalId}/replies`, token, "POST", { message: reply }, version);
    }
    await base44.asServiceRole.entities.MetaComment.update(comment.id, {
      status: "replied",
      automation_id: automation.id,
      reply_text: reply,
      replied_at: new Date().toISOString(),
    });
    return { stored: true, automated: true, automation_id: automation.id };
  } catch (error) {
    await base44.asServiceRole.entities.MetaComment.update(comment.id, {
      status: "failed",
      automation_id: automation.id,
      error: error instanceof Error ? error.message : "Falha ao responder comentário",
    });
    return { stored: true, automated: false, error: true, automation_id: automation.id };
  }
}

async function processMessage(base44: any, channel: any, event: any, client: any) {
  const externalId = String(event.messageId);
  const existing = await base44.asServiceRole.entities.MetaMessage.filter({
    channel_id: channel.id,
    external_message_id: externalId,
  });
  if (existing?.length) return { duplicate: true };

  const conversationExternalId = `${channel.id}:${event.senderId}`;
  const conversations = await base44.asServiceRole.entities.MetaConversation.filter({
    channel_id: channel.id,
    external_conversation_id: conversationExternalId,
  });
  const conversationData = {
    client_id: channel.client_id,
    channel_id: channel.id,
    provider: channel.channel_type,
    external_conversation_id: conversationExternalId,
    participant_id: event.senderId || "",
    participant_name: event.senderName || "",
    status: "open",
    unread_count: Number(conversations?.[0]?.unread_count || 0) + 1,
    last_message_text: event.text || "",
    last_message_at: event.occurredAt || new Date().toISOString(),
  };
  const conversation = conversations?.length
    ? await base44.asServiceRole.entities.MetaConversation.update(conversations[0].id, conversationData)
    : await base44.asServiceRole.entities.MetaConversation.create(conversationData);

  const message = await base44.asServiceRole.entities.MetaMessage.create({
    client_id: channel.client_id,
    channel_id: channel.id,
    conversation_id: conversation.id,
    external_message_id: externalId,
    direction: "inbound",
    sender_id: event.senderId || "",
    recipient_id: event.recipientId || "",
    text: event.text || "",
    status: "received",
    occurred_at: event.occurredAt || new Date().toISOString(),
  });

  const automation = await findAutomation(base44, channel.id, "message", event.text || "");
  if (!automation || !event.text) return { stored: true, automated: false };

  try {
    const reply = await createResponse(base44, automation, event.text, {
      authorName: event.senderName,
      businessName: client?.name,
      channelType: channel.channel_type,
    });
    const { token, version } = await getPageToken(base44, channel.client_id, channel.config?.page_id);
    const sent = await graph(
      `${channel.config?.page_id}/messages`,
      token,
      "POST",
      { recipient: { id: event.senderId }, message: { text: reply } },
      version,
    );
    await base44.asServiceRole.entities.MetaMessage.create({
      client_id: channel.client_id,
      channel_id: channel.id,
      conversation_id: conversation.id,
      external_message_id: sent?.message_id || crypto.randomUUID(),
      direction: "outbound",
      sender_id: event.recipientId || "",
      recipient_id: event.senderId || "",
      text: reply,
      status: "sent",
      automation_id: automation.id,
      occurred_at: new Date().toISOString(),
      sent_at: new Date().toISOString(),
    });
    await base44.asServiceRole.entities.MetaMessage.update(message.id, { automation_id: automation.id });
    return { stored: true, automated: true, automation_id: automation.id };
  } catch (error) {
    await base44.asServiceRole.entities.MetaMessage.update(message.id, {
      status: "failed",
      automation_id: automation.id,
      error: error instanceof Error ? error.message : "Falha ao responder mensagem",
    });
    return { stored: true, automated: false, error: true, automation_id: automation.id };
  }
}

function normalize(payload: any) {
  const normalized: any[] = [];
  for (const entry of payload?.entry || []) {
    for (const messaging of entry?.messaging || []) {
      if (!messaging?.message?.mid || messaging?.message?.is_echo) continue;
      normalized.push({
        kind: "message",
        object: payload.object,
        accountId: String(entry.id || messaging.recipient?.id || ""),
        messageId: String(messaging.message.mid),
        senderId: String(messaging.sender?.id || ""),
        recipientId: String(messaging.recipient?.id || ""),
        text: messaging.message?.text || "",
        occurredAt: messaging.timestamp ? new Date(messaging.timestamp).toISOString() : new Date().toISOString(),
      });
    }
    for (const change of entry?.changes || []) {
      const value = change?.value || {};
      const commentId = value.comment_id || value.id;
      if (!commentId || !["comments", "feed"].includes(change?.field)) continue;
      normalized.push({
        kind: "comment",
        object: payload.object,
        accountId: String(entry.id || value.page_id || ""),
        commentId: String(commentId),
        mediaId: String(value.media_id || value.post_id || ""),
        parentId: String(value.parent_id || ""),
        authorId: String(value.from?.id || value.user_id || ""),
        authorName: value.from?.name || value.username || "",
        text: value.message || value.text || "",
        occurredAt: value.created_time
          ? new Date(Number(value.created_time) * 1000).toISOString()
          : new Date().toISOString(),
      });
    }
  }
  return normalized;
}

export default async function(req: Request) {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    const expected = Deno.env.get("META_WEBHOOK_VERIFY_TOKEN") || Deno.env.get("META_APP_ID");
    if (mode === "subscribe" && expected && token === expected && challenge) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("Verification failed", { status: 403 });
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    const rawBody = await req.text();
    if (rawBody.length > 1_000_000) return json({ error: "Payload muito grande" }, 413);
    const appSecret = Deno.env.get("META_APP_SECRET");
    if (!appSecret) return json({ error: "META_APP_SECRET não configurado" }, 503);
    const signature = req.headers.get("x-hub-signature-256") || "";
    if (!(await verifySignature(rawBody, signature, appSecret))) return json({ error: "Assinatura inválida" }, 401);

    const payload = JSON.parse(rawBody);
    const base44 = createClientFromRequest(req);
    const channels = await base44.asServiceRole.entities.Channel.list("-created_date", 1000);
    const clients = await base44.asServiceRole.entities.Client.list("-created_date", 1000);
    const events = normalize(payload);
    const results = [];

    for (const event of events) {
      const expectedType = event.kind === "message"
        ? (event.object === "instagram" ? "instagram" : "messenger")
        : (event.object === "instagram" ? "instagram" : "facebook_page");
      const channel = (channels || []).find((item: any) =>
        item.status === "ativo" &&
        item.channel_type === expectedType &&
        [item?.config?.external_account_id, item?.config?.page_id, item?.config?.instagram_user_id]
          .map(String)
          .includes(String(event.accountId))
      );
      if (!channel) {
        results.push({ ignored: true, reason: "channel_not_found" });
        continue;
      }

      const providerEventId = event.kind === "message" ? event.messageId : event.commentId;
      const existingEvent = await base44.asServiceRole.entities.MetaEvent.filter({
        channel_id: channel.id,
        provider_event_id: providerEventId,
      });
      if (existingEvent?.length) {
        results.push({ duplicate: true });
        continue;
      }

      const storedEvent = await base44.asServiceRole.entities.MetaEvent.create({
        client_id: channel.client_id,
        channel_id: channel.id,
        provider_event_id: providerEventId,
        event_type: event.kind,
        external_account_id: event.accountId,
        status: "pending",
        payload: safePayload(event),
        received_at: new Date().toISOString(),
      });

      const client = (clients || []).find((item: any) => item.id === channel.client_id);
      const result = event.kind === "message"
        ? await processMessage(base44, channel, event, client)
        : await processComment(base44, channel, event, client);

      await base44.asServiceRole.entities.MetaEvent.update(storedEvent.id, {
        status: result.error ? "error" : result.duplicate ? "ignored" : "processed",
        automation_id: result.automation_id || "",
        error: result.error ? "Falha ao executar a automação. Consulte o comentário ou a mensagem vinculada." : "",
        processed_at: new Date().toISOString(),
      });
      results.push(result);
    }

    return json({ success: true, received: events.length, results });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Falha ao processar webhook" }, 500);
  }
}
