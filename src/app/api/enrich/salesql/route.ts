import { NextRequest, NextResponse } from "next/server";
import { findDecisionMakersWithSalesql, listSalesqlTools } from "@/lib/salesql";

export async function GET(req: NextRequest) {
  const token =
    req.headers.get("x-salesql-token")?.trim() ||
    process.env.SALESQL_MCP_TOKEN?.trim() ||
    "";

  if (!token) {
    return NextResponse.json({
      connected: false,
      endpoint: process.env.SALESQL_MCP_URL || "https://mcp.salesql.com/mcp",
      message:
        "Add SALESQL_MCP_TOKEN in .env.local or Integrations to unlock live LinkedIn & email lookup.",
    });
  }

  const res = await listSalesqlTools(token);
  return NextResponse.json({
    connected: res.ok,
    endpoint: process.env.SALESQL_MCP_URL || "https://mcp.salesql.com/mcp",
    tools: res.tools.map((t) => ({ name: t.name, description: t.description })),
    error: res.error,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const domain = String(body.domain || "").trim();
    const companyName = String(body.companyName || "").trim();
    const jobTitle = String(body.jobTitle || "").trim();
    const department = String(body.department || "").trim();
    const founderName = body.founderName ? String(body.founderName).trim() : undefined;

    const token =
      req.headers.get("x-salesql-token")?.trim() ||
      process.env.SALESQL_MCP_TOKEN?.trim() ||
      "";

    if (!token) {
      return NextResponse.json(
        {
          contacts: [],
          requiresToken: true,
          error:
            "SalesQL MCP (https://mcp.salesql.com/mcp) requires a Bearer token. Add it in Integrations or set SALESQL_MCP_TOKEN in .env.local.",
        },
        { status: 200 }
      );
    }

    if (!domain && !companyName) {
      return NextResponse.json({ error: "Missing startup domain or name" }, { status: 400 });
    }

    const result = await findDecisionMakersWithSalesql({
      companyName: companyName || domain,
      domain,
      jobTitle,
      department,
      founderName,
      token,
    });

    return NextResponse.json({
      contacts: result.contacts,
      toolUsed: result.toolUsed,
      error: result.error,
      requiresToken: false,
    });
  } catch (err) {
    console.error("Error in /api/enrich/salesql:", err);
    return NextResponse.json({ error: "SalesQL MCP enrichment failed" }, { status: 500 });
  }
}
