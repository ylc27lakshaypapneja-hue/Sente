import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import {
  buildDirectPitchTemplate,
  PITCH_TEMPLATES,
  suggestDefaultTemplate,
} from "@/lib/pitch-templates";
import { PitchRequest, PitchResponse, PitchTemplateId } from "@/lib/types";

function getTemplateInstructions(
  templateId: PitchTemplateId,
  h1bVerified: boolean
): string {
  switch (templateId) {
    case "student":
      return "Audience framing: US college student / intern candidate. Emphasize high-agency campus/project hustle and immediate speed-to-impact rather than years of corporate experience.";
    case "new-grad":
      return "Audience framing: recent/upcoming new grad (Class of 2025–2027). Emphasize fast-ramp ownership, internship/project execution, and zero hand-holding needed.";
    case "opt-h1b":
      return h1bVerified
        ? "Audience framing: international F-1 OPT / H-1B talent. Reference their verified H-1B sponsorship track record naturally and state immediate F-1 OPT US work authorization with zero friction to start."
        : "Audience framing: international F-1 OPT / STEM-OPT talent. State immediate US work authorization on F-1 OPT/STEM-OPT with zero immediate sponsorship friction. IMPORTANT: Do NOT claim or imply the company has prior H-1B approvals or sponsorship history.";
    case "teardown":
      return "Audience framing: 2-minute teardown cold hook. Offer a crisp, specific 2-minute product/GTM/growth observation tailored to their sector and recent funding.";
    default:
      return "Audience framing: direct startup operator. Connect one concrete proof point from the candidate's background directly to what the startup is scaling.";
  }
}

export async function POST(req: NextRequest) {
  let parsedBody: PitchRequest | null = null;
  try {
    parsedBody = (await req.json()) as PitchRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    if (!parsedBody?.job?.startup || !parsedBody?.job?.title) {
      return NextResponse.json({ error: "Missing job context" }, { status: 400 });
    }

    const templateId: PitchTemplateId =
      parsedBody.templateId ||
      suggestDefaultTemplate(parsedBody.job, parsedBody.candidateBackground || "");
    const normalizedBody: PitchRequest = { ...parsedBody, templateId };
    const fallbackPitch = buildDirectPitchTemplate(normalizedBody);

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(fallbackPitch);
    }

    const ai = new GoogleGenAI({ apiKey });
    const recipient =
      normalizedBody.recipientName ||
      normalizedBody.job.decisionMaker.nameHint ||
      normalizedBody.job.decisionMaker.targetRole;
    const templateMeta = PITCH_TEMPLATES.find((t) => t.id === templateId);
    const framingInstruction = getTemplateInstructions(
      templateId,
      Boolean(normalizedBody.job.startup.h1bVerified)
    );

    const prompt = `You are an elite US startup career strategist writing a high-converting direct cold ${
      normalizedBody.channel === "linkedin"
        ? "LinkedIn DM (max 95 words)"
        : "cold email (max 115 words)"
    } to bypass the ATS.

Startup: ${normalizedBody.job.startup.name} (${normalizedBody.job.startup.stage}, raised ${normalizedBody.job.startup.fundingAmount} from ${normalizedBody.job.startup.leadInvestors})
What they are scaling: ${normalizedBody.job.startup.fundingSummary}
Role just opened on ${normalizedBody.job.startup.atsType}: ${normalizedBody.job.title} (${normalizedBody.job.location})
Recipient: ${recipient}
Candidate Name: ${normalizedBody.candidateName || "Alex"}
Candidate Background: ${normalizedBody.candidateBackground || "Strong startup operator with proven track record in this exact function."}
Selected Template Style: ${templateMeta?.label || "Direct Operator"}
${framingInstruction}

Rules:
- Zero fluff, zero "I hope this finds you well", zero robotic AI clichés ("delve", "thrilled", "passionate").
- Hook line 1 directly to their ${normalizedBody.job.startup.fundingAmount} funding news + the newly opened ${normalizedBody.job.title} role.
- Line 2-3: connect ONE concrete proof point from the candidate's background to what ${normalizedBody.job.startup.name} is scaling.
- Close with a low-friction 10-minute ask.
${
  normalizedBody.channel === "email"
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
      subject:
        normalizedBody.channel === "email"
          ? parsed.subject || fallbackPitch.subject
          : parsed.subject,
      body: parsed.body || fallbackPitch.body,
      source: "gemini",
      templateId,
      templateLabel: templateMeta?.label || fallbackPitch.templateLabel,
      hookUsed: `${normalizedBody.job.startup.fundingAmount} + personalized ${templateMeta?.label || "direct"} pitch`,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error("Pitch API fallback:", err);
    if (parsedBody?.job?.startup && parsedBody?.job?.title) {
      return NextResponse.json(buildDirectPitchTemplate(parsedBody));
    }
    return NextResponse.json({ error: "Failed to generate pitch" }, { status: 500 });
  }
}
