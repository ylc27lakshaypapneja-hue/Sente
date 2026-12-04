import { JobOpportunity } from "./types";
import { inferDecisionMaker } from "./decision-maker";

const DEFAULT_PRAXY_URL = process.env.PRAXY_MCP_URL || "https://mcp.praxy.me/mcp";

interface McpRpcResponse {
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

async function callPraxyRpc(
  method: string,
  params: Record<string, unknown>,
  token: string,
  sessionId?: string
): Promise<{ data: McpRpcResponse; sessionId?: string; status: number }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
    Authorization: `Bearer ${token}`,
  };
  if (sessionId) {
    headers["mcp-session-id"] = sessionId;
  }

  const res = await fetch(DEFAULT_PRAXY_URL, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method,
      params,
    }),
  });

  const nextSession = res.headers.get("mcp-session-id") || sessionId;
  const contentType = res.headers.get("content-type") || "";
  const rawText = await res.text();

  if (contentType.includes("text/event-stream")) {
    // Parse SSE data line containing JSON-RPC payload
    const dataLine = rawText
      .split("\n")
      .find((line) => line.startsWith("data: "));
    if (dataLine) {
      return {
        data: JSON.parse(dataLine.slice(6)) as McpRpcResponse,
        sessionId: nextSession,
        status: res.status,
      };
    }
  }

  try {
    return {
      data: JSON.parse(rawText) as McpRpcResponse,
      sessionId: nextSession,
      status: res.status,
    };
  } catch {
    return {
      data: { error: { code: res.status, message: rawText.slice(0, 200) } },
      sessionId: nextSession,
      status: res.status,
    };
  }
}

export async function listPraxyTools(token: string): Promise<{
  ok: boolean;
  tools: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }>;
  sessionId?: string;
  error?: string;
}> {
  const init = await callPraxyRpc(
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "sente-radar", version: "1.0.0" },
    },
    token
  );

  if (init.status === 401 || init.status === 403) {
    return {
      ok: false,
      tools: [],
      error: "Praxy MCP rejected the Bearer token (401 Unauthorized).",
    };
  }
  if (init.data.error) {
    return { ok: false, tools: [], error: init.data.error.message };
  }

  const list = await callPraxyRpc("tools/list", {}, token, init.sessionId);
  if (list.data.error) {
    return { ok: false, tools: [], error: list.data.error.message };
  }

  const tools = Array.isArray(list.data.result?.tools)
    ? (list.data.result?.tools as Array<{
        name: string;
        description?: string;
        inputSchema?: Record<string, unknown>;
      }>)
    : [];

  return { ok: true, tools, sessionId: list.sessionId };
}

export async function scrapeJobsWithPraxy(params: {
  url: string;
  startupName: string;
  domain: string;
  stage?: "Seed" | "Series A" | "Series B" | "Series C+";
  sector?: string;
  fundingAmount?: string;
  token: string;
}): Promise<{ jobs: JobOpportunity[]; rawPreview?: string; toolUsed?: string; error?: string }> {
  const discovery = await listPraxyTools(params.token);
  if (!discovery.ok) {
    return { jobs: [], error: discovery.error };
  }

  // Pick the most relevant scraping/fetch/browse tool exposed by Praxy MCP
  const preferredTool =
    discovery.tools.find((t) => /scrape|crawl|extract|fetch|browse|web|search/i.test(t.name)) ||
    discovery.tools[0];

  if (!preferredTool) {
    return { jobs: [], error: "No tools returned by Praxy MCP server." };
  }

  // Infer the primary URL/query argument name from the tool's inputSchema
  const props =
    (preferredTool.inputSchema?.properties as Record<string, unknown> | undefined) || {};
  const argKey =
    ["url", "target_url", "uri", "link", "query", "prompt"].find((k) => k in props) || "url";

  const call = await callPraxyRpc(
    "tools/call",
    {
      name: preferredTool.name,
      arguments: { [argKey]: params.url },
    },
    params.token,
    discovery.sessionId
  );

  if (call.data.error) {
    return { jobs: [], toolUsed: preferredTool.name, error: call.data.error.message };
  }

  const contentItems = Array.isArray(call.data.result?.content)
    ? (call.data.result?.content as Array<{ text?: string }>)
    : [];
  const rawText = contentItems.map((c) => c.text || "").join("\n");

  // Extract likely job title lines from scraped markdown/text
  const roleRegex =
    /(?:^|\n)[\s#*\-•]*(?:\[)?([A-Z][A-Za-z0-9 /&,+()-]{4,70}(?:Engineer|Developer|Account Executive|SDR|BDR|Manager|Designer|Researcher|Scientist|Lead|Director|Head of [A-Za-z ]+|VP [A-Za-z ]+|Architect|Analyst))(?:\]\((https?:\/\/[^\s)]+)\))?/g;

  const startupProfile = {
    slug: params.startupName.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name: params.startupName,
    domain: params.domain,
    atsType: "praxy" as const,
    atsSlug: params.url,
    stage: params.stage || ("Series A" as const),
    sector: params.sector || "AI",
    fundingAmount: params.fundingAmount || "Recently Funded",
    fundingDate: "Recent",
    leadInvestors: "VC-Backed",
    fundingSummary: `Live scraped via Praxy MCP from ${params.url}`,
    hq: "United States",
    h1bVerified: false,
    h1bApprovalsRecent: 0,
    founderName: `${params.startupName} Founder`,
    founderRole: "Founder / CEO",
  };

  const seen = new Set<string>();
  const jobs: JobOpportunity[] = [];
  let match: RegExpExecArray | null;

  while ((match = roleRegex.exec(rawText)) !== null && jobs.length < 25) {
    const title = match[1].trim();
    const link = match[2] || params.url;
    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    jobs.push({
      id: `praxy:${startupProfile.slug}:${jobs.length + 1}`,
      title,
      department: "GTM & Operations",
      roleFunction: "Sales & GTM",
      location: "United States",
      workMode: /remote/i.test(rawText) ? "Remote" : "Hybrid",
      applyUrl: link,
      sourceName: "Praxy MCP Scrape",
      sourceBoardUrl: params.url,
      postedAt: new Date().toISOString(),
      hoursAgo: 0.5,
      isFresh24h: true,
      startup: startupProfile,
      decisionMaker: inferDecisionMaker(title, "General", startupProfile),
    });
  }

  return {
    jobs,
    toolUsed: preferredTool.name,
    rawPreview: rawText.slice(0, 400),
  };
}
