import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { PitchRequest, PitchResponse } from "@/lib/types";

function buildTemplatePitch(req: PitchRequest): PitchResponse {
  const { job, candidateBackground, candidateName, channel, recipientName } = req;
  const sender = candidateName?.trim() || "Alex";
  const recipientFirst = recipientName?.trim()
    ? recipientName.trim().split(" ")[0]
    : job.decisionMaker.nameHint
      ? job.decisionMaker.nameHint.split(" ")[0]
      : "there";
  const proofPoint =
    candidateBackground.trim() ||
    `I've spent the last few years shipping high-impact work directly aligned with ${job.title} at fast-moving US startups.`;
  const shortProof =
    proofPoint.length > 220 ? `${proofPoint.slice(0, 217).trim()}...` : proofPoint;

  const freshnessPhrase =
    job.hoursAgo <= 24
      ? `just saw the ${job.title} role go live on your ${job.startup.atsType === "ashby" ? "Ashby" : "career"} board`
      : `noticed you're actively hiring a ${job.title}`;

  if (channel === "linkedin") {
    return {
      body: `Hi ${recipientFirst} — congrats on ${job.startup.name}'s ${job.startup.fundingAmount} round (${job.startup.leadInvestors}). I ${freshnessPhrase} and wanted to reach out directly before the ATS pile grows.\n\nQuick context on me: ${shortProof}\n\nOpen to a 10-min chat this week to see if I can help accelerate your post-${job.startup.stage} push?`,
      source: "template",
      hookUsed: `${job.startup.fundingAmount} round + direct ${job.startup.atsType.toUpperCase()} detection`,
    };
  }

  return {
    subject: `${job.title} — saw your ${job.startup.fundingAmount} round`,
    body: `Hi ${recipientFirst},\n\nCongrats on ${job.startup.name}'s ${job.startup.fundingAmount} round backed by ${job.startup.leadInvestors}. I ${freshnessPhrase} and wanted to skip the ATS queue and send a quick note directly.\n\nWhy I'm reaching out: ${shortProof}\n\nGiven you're ${job.startup.fundingSummary.charAt(0).toLowerCase()}${job.startup.fundingSummary.slice(1)} I'd love to share 2 quick ideas relevant to the ${job.title} seat—open to a brief 10-min call this week?\n\nBest,\n${sender}`,
    source: "template",
    hookUsed: `${job.startup.fundingAmount} round + ${job.startup.leadInvestors} + ATS speed`,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as PitchRequest;
    if (!body?.job?.startup || !body?.job?.title) {
      return NextResponse.json({ error: "Missing job context" }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(buildTemplatePitch(body));
    }

    const ai = new GoogleGenAI({ apiKey });
    const recipient =
      body.recipientName || body.job.decisionMaker.nameHint || body.job.decisionMaker.targetRole;
    const prompt = `You are an elite US startup career strategist writing a high-converting direct cold ${
      body.channel === "linkedin" ? "LinkedIn DM (max 95 words)" : "cold email (max 115 words)"
    } to bypass the ATS.

Startup: ${body.job.startup.name} (${body.job.startup.stage}, raised ${body.job.startup.fundingAmount} from ${body.job.startup.leadInvestors})
What they are scaling: ${body.job.startup.fundingSummary}
Role just opened on ${body.job.startup.atsType}: ${body.job.title} (${body.job.location})
Recipient: ${recipient}
Candidate Name: ${body.candidateName || "Alex"}
Candidate Background: ${body.candidateBackground || "Strong startup operator with proven track record in this exact function."}

Rules:
- Zero fluff, zero "I hope this finds you well", zero robotic AI clichés ("delve", "thrilled", "passionate").
- Hook line 1 directly to their ${body.job.startup.fundingAmount} funding news + the newly opened ${body.job.title} role.
- Line 2-3: connect ONE concrete proof point from the candidate's background to what ${body.job.startup.name} is scaling.
- Close with a low-friction 10-minute ask.
${
  body.channel === "email"
    ? 'Return valid JSON only: {"subject": "...", "body": "..."}'
    : 'Return valid JSON only: {"body": "..."}'
}`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const parsed = JSON.parse(response.text || "{}");
    const result: PitchResponse = {
      subject: parsed.subject,
      body: parsed.body || buildTemplatePitch(body).body,
      source: "gemini",
      hookUsed: `${body.job.startup.fundingAmount} + personalized direct pitch`,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error("Pitch API fallback:", err);
    try {
      const body = (await req.clone().json()) as PitchRequest;
      return NextResponse.json(buildTemplatePitch(body));
    } catch {
      return NextResponse.json({ error: "Failed to generate pitch" }, { status: 500 });
    }
  }
}
