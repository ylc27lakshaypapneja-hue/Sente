import { EnrichedContact } from "./types";

const DEFAULT_SALESQL_URL =
  process.env.SALESQL_MCP_URL || "https://mcp.salesql.com/mcp";

interface McpRpcResponse {
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
}

async function callSalesqlRpc(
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

  const res = await fetch(DEFAULT_SALESQL_URL, {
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

export async function listSalesqlTools(token: string): Promise<{
  ok: boolean;
  tools: Array<{
    name: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
  }>;
  sessionId?: string;
  error?: string;
}> {
  const init = await callSalesqlRpc(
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
      error: "SalesQL MCP rejected the Bearer token (401 Unauthorized).",
    };
  }
  if (init.data.error) {
    return { ok: false, tools: [], error: init.data.error.message };
  }

  const list = await callSalesqlRpc("tools/list", {}, token, init.sessionId);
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

function getTargetTitlesForRole(jobTitle: string, department: string): string[] {
  const combined = `${jobTitle} ${department}`.toLowerCase();

  if (
    combined.includes("sales") ||
    combined.includes("account executive") ||
    combined.includes("sdr") ||
    combined.includes("bdr") ||
    combined.includes("revenue") ||
    combined.includes("gtm")
  ) {
    return ["VP of Sales", "Head of Sales", "Chief Revenue Officer", "Founder", "CEO"];
  }
  if (
    combined.includes("engineer") ||
    combined.includes("developer") ||
    combined.includes("ml") ||
    combined.includes("ai ") ||
    combined.includes("infra") ||
    combined.includes("security")
  ) {
    return ["VP of Engineering", "Head of Engineering", "CTO", "Engineering Manager"];
  }
  if (combined.includes("product") || combined.includes("pm")) {
    return ["VP of Product", "Head of Product", "CPO", "Founder"];
  }
  if (combined.includes("design")) {
    return ["Head of Design", "VP of Design", "Founder"];
  }
  return ["CEO", "Founder", "Co-Founder", "Head of Talent"];
}

function parseContactsFromText(rawText: string, fallbackOrg: string): EnrichedContact[] {
  // 1) Try JSON parsing first (most MCP servers return JSON in text content)
  try {
    const parsed = JSON.parse(rawText);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.people)
        ? parsed.people
        : Array.isArray(parsed.contacts)
          ? parsed.contacts
          : Array.isArray(parsed.results)
            ? parsed.results
            : parsed.name || parsed.full_name || parsed.first_name
              ? [parsed]
              : [];

    if (list.length > 0) {
      return list.slice(0, 6).map((item: Record<string, unknown>, idx: number) => {
        const emails = Array.isArray(item.emails) ? item.emails : [];
        const phones = Array.isArray(item.phones) ? item.phones : [];
        const firstEmail =
          typeof item.email === "string"
            ? item.email
            : typeof (emails[0] as Record<string, unknown> | undefined)?.email === "string"
              ? String((emails[0] as Record<string, unknown>).email)
              : typeof emails[0] === "string"
                ? emails[0]
                : undefined;
        const firstPhone =
          typeof item.phone === "string"
            ? item.phone
            : typeof (phones[0] as Record<string, unknown> | undefined)?.phone === "string"
              ? String((phones[0] as Record<string, unknown>).phone)
              : typeof phones[0] === "string"
                ? phones[0]
                : undefined;

        return {
          id: String(item.id || `salesql-${idx}`),
          name:
            String(
              item.full_name ||
                item.name ||
                `${item.first_name || ""} ${item.last_name || ""}`
            ).trim() || "Decision Maker",
          title: String(item.headline || item.title || item.role || "Leadership"),
          linkedinUrl:
            item.linkedin_url || item.linkedin || item.profile_url
              ? String(item.linkedin_url || item.linkedin || item.profile_url)
              : undefined,
          email: firstEmail,
          phone: firstPhone,
          city: item.city || item.location ? String(item.city || item.location) : undefined,
          organization: String(item.company || item.organization || fallbackOrg),
        };
      });
    }
  } catch {
    // Fall through to regex extraction from markdown/plain text
  }

  // 2) Fallback: extract LinkedIn URLs and emails from plain text response
  const linkedinMatches = Array.from(
    new Set(rawText.match(/https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9\-_%]+/g) || [])
  );
  const emailMatches = Array.from(
    new Set(rawText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || [])
  );

  return linkedinMatches.slice(0, 5).map((url, idx) => {
    const slug = url.split("/in/")[1]?.replace(/\/$/, "") || "Leader";
    const guessName = slug
      .replace(/-[a-f0-9]{6,}$/i, "")
      .split("-")
      .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ""))
      .join(" ");
    return {
      id: `salesql-li-${idx}`,
      name: guessName || "Decision Maker",
      title: `Leadership @ ${fallbackOrg}`,
      linkedinUrl: url,
      email: emailMatches[idx],
      organization: fallbackOrg,
    };
  });
}

export async function findDecisionMakersWithSalesql(params: {
  companyName: string;
  domain: string;
  jobTitle: string;
  department: string;
  founderName?: string;
  token: string;
}): Promise<{ contacts: EnrichedContact[]; toolUsed?: string; error?: string }> {
  const discovery = await listSalesqlTools(params.token);
  if (!discovery.ok) {
    return { contacts: [], error: discovery.error };
  }

  const preferredTool =
    discovery.tools.find((t) => /search|find|person|people|enrich|contact/i.test(t.name)) ||
    discovery.tools[0];

  if (!preferredTool) {
    return { contacts: [], error: "No tools returned by SalesQL MCP server." };
  }

  const titles = getTargetTitlesForRole(params.jobTitle, params.department);
  const props =
    (preferredTool.inputSchema?.properties as Record<string, unknown> | undefined) || {};

  // Build schema-aware arguments for SalesQL MCP's tool
  const args: Record<string, unknown> = {};
  if ("domain" in props) args.domain = params.domain;
  if ("company_domain" in props) args.company_domain = params.domain;
  if ("organization_domain" in props) args.organization_domain = params.domain;
  if ("company" in props) args.company = params.companyName;
  if ("company_name" in props) args.company_name = params.companyName;
  if ("organization" in props) args.organization = params.companyName;
  if ("title" in props) args.title = titles[0];
  if ("job_title" in props) args.job_title = titles[0];
  if ("titles" in props) args.titles = titles;
  if ("person_titles" in props) args.person_titles = titles;
  if ("name" in props && params.founderName) args.name = params.founderName;
  if ("full_name" in props && params.founderName) args.full_name = params.founderName;
  if ("query" in props) args.query = `${params.companyName} ${titles[0]}`;
  if ("limit" in props) args.limit = 5;

  if (Object.keys(args).length === 0) {
    args.company = params.companyName;
    args.domain = params.domain;
    args.title = titles[0];
  }

  const call = await callSalesqlRpc(
    "tools/call",
    {
      name: preferredTool.name,
      arguments: args,
    },
    params.token,
    discovery.sessionId
  );

  if (call.data.error) {
    return {
      contacts: [],
      toolUsed: preferredTool.name,
      error: call.data.error.message,
    };
  }

  const contentItems = Array.isArray(call.data.result?.content)
    ? (call.data.result?.content as Array<{ text?: string }>)
    : [];
  const rawText = contentItems.map((c) => c.text || "").join("\n");
  const contacts = parseContactsFromText(rawText, params.companyName);

  return { contacts, toolUsed: preferredTool.name };
}
