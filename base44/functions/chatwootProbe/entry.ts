import { createClientFromRequest } from "npm:@base44/sdk@0.8.41";

export default async function (req: Request) {
  const chatwootUrl = (process.env.CHATWOOT_URL || "").replace(/\/$/, "");
  const token = process.env.CHATWOOT_API_TOKEN || "";
  const accountId = process.env.CHATWOOT_ACCOUNT_ID || "";

  async function probe(path: string) {
    try {
      const r = await fetch(`${chatwootUrl}${path}`, { headers: { api_access_token: token } });
      const text = await r.text();
      return { path, status: r.status, ctype: r.headers.get("content-type"), body: text.slice(0, 120) };
    } catch (e) {
      return { path, err: String(e).slice(0, 160) };
    }
  }

  const results = await Promise.all([
    probe("/api/v1/profile"),
    probe(`/api/v1/accounts/${accountId}/inboxes`),
    probe("/api/v1/accounts"),
  ]);

  return Response.json({ chatwootUrl, accountId, tokenLen: token.length, results });
}