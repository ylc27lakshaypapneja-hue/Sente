import { NextRequest, NextResponse } from "next/server";
import { listPraxyTools, scrapeJobsWithPraxy } from "@/lib/praxy";

export async function GET(req: NextRequest) {
  const token =
    req.headers.get("x-praxy-token")?.trim() ||
    process.env.PRAXY_MCP_TOKEN?.trim() ||
    "";

  if (!token) {
    return NextResponse.json({
      connected: false,
      endpoint: process.env.PRAXY_MCP_URL || "https://mcp.praxy.me/mcp",
      message: "Add PRAXY_MCP_TOKEN in .env.local or Integrations to enable live Praxy MCP scraping.",
    });
  }

  const res = await listPraxyTools(token);
  return NextResponse.json({
    connected: res.ok,
    endpoint: process.env.PRAXY_MCP_URL || "https://mcp.praxy.me/mcp",
    tools: res.tools.map((t) => ({ name: t.name, description: t.description })),
    error: res.error,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = String(body.url || "").trim();
    const startupName = String(body.startupName || "Custom Startup").trim();
    const domain =
      String(body.domain || "").trim() ||
      (() => {
        try {
          return new URL(url).hostname.replace(/^www\./, "");
        } catch {
          return "startup.com";
        }
      })();

    const token =
      req.headers.get("x-praxy-token")?.trim() ||
      process.env.PRAXY_MCP_TOKEN?.trim() ||
      "";

    if (!token) {
      return NextResponse.json(
        {
          jobs: [],
          requiresToken: true,
          error:
            "Praxy MCP (https://mcp.praxy.me/mcp) requires a Bearer token. Add it in Integrations or set PRAXY_MCP_TOKEN in .env.local.",
        },
        { status: 200 }
      );
    }

    if (!url.startsWith("http")) {
      return NextResponse.json({ error: "Please provide a valid http(s) career page URL." }, { status: 400 });
    }

    const result = await scrapeJobsWithPraxy({
      url,
      startupName,
      domain,
      stage: body.stage,
      sector: body.sector,
      fundingAmount: body.fundingAmount,
      token,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Error in /api/praxy/scrape:", err);
    return NextResponse.json({ error: "Praxy MCP scrape failed" }, { status: 500 });
  }
}
