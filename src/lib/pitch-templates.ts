import {
  JobOpportunity,
  PitchRequest,
  PitchResponse,
  PitchTemplateId,
} from "./types";

export interface PitchTemplateMeta {
  id: PitchTemplateId;
  label: string;
  audienceTag: string;
  description: string;
}

export const PITCH_TEMPLATES: PitchTemplateMeta[] = [
  {
    id: "operator",
    label: "Direct Operator",
    audienceTag: "All Roles",
    description: "Funding hook + 1-line proof point + 10-min chat.",
  },
  {
    id: "student",
    label: "College Student / Intern",
    audienceTag: "Students & Interns",
    description: "Funding hook + campus/project hustle + immediate intern impact.",
  },
  {
    id: "new-grad",
    label: "New Grad",
    audienceTag: "Class of '25–'27",
    description: "Funding hook + fast-ramp new-grad proof + 10-min chat.",
  },
  {
    id: "opt-h1b",
    label: "F-1 OPT / H-1B",
    audienceTag: "International Talent",
    description: "Funding hook + clear US work authorization readiness.",
  },
  {
    id: "teardown",
    label: "2-Min Teardown",
    audienceTag: "High-Reply Cold Hook",
    description: "Funding hook + specific 2-minute product/GTM observation offer.",
  },
];

export function suggestDefaultTemplate(
  job: JobOpportunity,
  background: string
): PitchTemplateId {
  const bg = background.toLowerCase();
  if (/\b(opt|cpt|f1|f-1|h1b|h-1b|visa|sponsorship)\b/i.test(bg)) {
    return "opt-h1b";
  }
  if (job.isInternship) {
    return "student";
  }
  if (job.isNewGrad) {
    return "new-grad";
  }
  return "operator";
}

function getTemplateLabel(templateId: PitchTemplateId): string {
  return (
    PITCH_TEMPLATES.find((t) => t.id === templateId)?.label || "Direct Operator"
  );
}

function lowercaseFirst(str: string): string {
  if (!str) return str;
  return `${str.charAt(0).toLowerCase()}${str.slice(1)}`;
}

export function buildDirectPitchTemplate(
  req: PitchRequest & { templateId?: PitchTemplateId }
): PitchResponse {
  const { job, candidateBackground, candidateName, channel, recipientName } = req;
  const templateId: PitchTemplateId =
    req.templateId || suggestDefaultTemplate(job, candidateBackground || "");
  const templateLabel = getTemplateLabel(templateId);

  const sender = candidateName?.trim() || "Alex";
  const trimmedHint = job.decisionMaker.nameHint?.trim() || "";
  const recipientFirst = recipientName?.trim()
    ? recipientName.trim().split(/\s+/)[0]
    : trimmedHint
      ? trimmedHint.split(/\s+/)[0]
      : "there";

  const rawBackground = candidateBackground?.trim() || "";
  const shortBackground =
    rawBackground.length > 220
      ? `${rawBackground.slice(0, 217).trim()}...`
      : rawBackground;

  const atsLabel =
    job.startup.atsType === "ashby"
      ? "Ashby"
      : job.startup.atsType === "greenhouse"
        ? "Greenhouse"
        : job.startup.atsType === "lever"
          ? "Lever"
          : "career";

  const freshnessPhrase =
    job.hoursAgo <= 24
      ? `just saw the ${job.title} role go live on your ${atsLabel} board`
      : `noticed you're actively hiring a ${job.title}`;

  const scalingClause = lowercaseFirst(job.startup.fundingSummary);

  if (templateId === "student") {
    const proof =
      shortBackground ||
      `I'm a US college student who has shipped real ${job.roleFunction.toLowerCase()} projects on campus and in fast-moving startup environments, and I can ramp up in days rather than weeks.`;

    if (channel === "linkedin") {
      return {
        body: `Hi ${recipientFirst} — congrats on ${job.startup.name}'s ${job.startup.fundingAmount} round (${job.startup.leadInvestors}). I ${freshnessPhrase} and wanted to reach out directly before the campus pile grows.\n\nQuick context: ${proof}\n\nWould love to share how I could contribute to ${job.startup.name} right away—open to a quick 10-min chat this week?`,
        source: "template",
        templateId,
        templateLabel,
        hookUsed: `${job.startup.fundingAmount} round + high-agency student pitch`,
      };
    }

    return {
      subject: `${job.title} — college builder reaching out after your ${job.startup.fundingAmount} round`,
      body: `Hi ${recipientFirst},\n\nCongrats on ${job.startup.name}'s ${job.startup.fundingAmount} round backed by ${job.startup.leadInvestors}. I ${freshnessPhrase} and wanted to skip the ATS pile and reach out directly.\n\nWhy I'm reaching out: ${proof}\n\nGiven you're ${scalingClause} I'd love to bring high-agency execution to your ${job.title} seat. Open to a brief 10-min call this week?\n\nBest,\n${sender}`,
      source: "template",
      templateId,
      templateLabel,
      hookUsed: `${job.startup.fundingAmount} round + student direct outreach`,
    };
  }

  if (templateId === "new-grad") {
    const proof =
      shortBackground ||
      `I'm a recent/upcoming US grad with hands-on internship and operator experience in ${job.roleFunction.toLowerCase()}, ready to own outcomes from week one without heavy hand-holding.`;

    if (channel === "linkedin") {
      return {
        body: `Hi ${recipientFirst} — congrats on ${job.startup.name}'s ${job.startup.fundingAmount} round (${job.startup.leadInvestors}). I ${freshnessPhrase} and wanted to send a direct note as a new grad.\n\nQuick proof: ${proof}\n\nOpen to a 10-min chat this week to see if I can help drive your post-${job.startup.stage} push?`,
        source: "template",
        templateId,
        templateLabel,
        hookUsed: `${job.startup.fundingAmount} round + fast-ramp new-grad pitch`,
      };
    }

    return {
      subject: `${job.title} — new grad who can ramp fast after your ${job.startup.fundingAmount}`,
      body: `Hi ${recipientFirst},\n\nCongrats on ${job.startup.name}'s ${job.startup.fundingAmount} round backed by ${job.startup.leadInvestors}. I ${freshnessPhrase} and wanted to reach out directly instead of disappearing into the ATS queue.\n\nQuick context on me: ${proof}\n\nSince ${job.startup.name} is ${scalingClause} I'd love to bring fast-ramp energy to the ${job.title} team—open to a 10-min chat this week?\n\nBest,\n${sender}`,
      source: "template",
      templateId,
      templateLabel,
      hookUsed: `${job.startup.fundingAmount} round + new-grad direct outreach`,
    };
  }

  if (templateId === "opt-h1b") {
    const proof =
      shortBackground ||
      `I bring strong ${job.roleFunction.toLowerCase()} execution in the US startup ecosystem and am ready to deliver measurable impact immediately.`;

    const visaClarity = job.startup.h1bVerified
      ? job.startup.h1bApprovalsRecent > 0
        ? `I also noticed ${job.startup.name}'s verified H-1B sponsorship track record (${job.startup.h1bApprovalsRecent} recent approvals). I'm authorized to work in the US on F-1 OPT right away with zero friction to start.`
        : `I also noticed ${job.startup.name}'s verified H-1B sponsorship track record. I'm authorized to work in the US on F-1 OPT right away with zero friction to start.`
      : `For clarity on logistics: I have immediate US work authorization on F-1 OPT/STEM-OPT so I can start right away with zero immediate sponsorship friction.`;

    if (channel === "linkedin") {
      return {
        body: `Hi ${recipientFirst} — congrats on ${job.startup.name}'s ${job.startup.fundingAmount} round (${job.startup.leadInvestors}). I ${freshnessPhrase} and wanted to reach out directly.\n\nContext: ${proof} ${visaClarity}\n\nOpen to a 10-min chat this week?`,
        source: "template",
        templateId,
        templateLabel,
        hookUsed: job.startup.h1bVerified
          ? `${job.startup.fundingAmount} round + verified H-1B & OPT readiness`
          : `${job.startup.fundingAmount} round + immediate F-1 OPT readiness`,
      };
    }

    return {
      subject: `${job.title} — ${job.startup.fundingAmount} growth + immediate US work authorization`,
      body: `Hi ${recipientFirst},\n\nCongrats on ${job.startup.name}'s ${job.startup.fundingAmount} round backed by ${job.startup.leadInvestors}. I ${freshnessPhrase} and wanted to send a direct note.\n\nWhy I'm reaching out: ${proof}\n\n${visaClarity}\n\nGiven you're ${scalingClause} I'd love 10 minutes this week to discuss how I can contribute to the ${job.title} seat.\n\nBest,\n${sender}`,
      source: "template",
      templateId,
      templateLabel,
      hookUsed: job.startup.h1bVerified
        ? `${job.startup.fundingAmount} round + verified H-1B & OPT readiness`
        : `${job.startup.fundingAmount} round + immediate F-1 OPT readiness`,
    };
  }

  if (templateId === "teardown") {
    const proof =
      shortBackground ||
      `I work across ${job.roleFunction.toLowerCase()} for high-growth B2B startups and put together 2 concrete observations on ${job.startup.name}'s ${job.startup.sector} motion.`;

    if (channel === "linkedin") {
      return {
        body: `Hi ${recipientFirst} — congrats on ${job.startup.name}'s ${job.startup.fundingAmount} round. Saw the ${job.title} role go live and jotted down a 2-min teardown on a quick win for your post-${job.startup.stage} ${job.roleFunction.toLowerCase()} push.\n\nContext: ${proof}\n\nWant me to send the 3-bullet note over?`,
        source: "template",
        templateId,
        templateLabel,
        hookUsed: `${job.startup.fundingAmount} round + 2-min teardown hook`,
      };
    }

    return {
      subject: `2-min idea for ${job.startup.name}'s ${job.title} push`,
      body: `Hi ${recipientFirst},\n\nCongrats on ${job.startup.name}'s ${job.startup.fundingAmount} round backed by ${job.startup.leadInvestors}. I ${freshnessPhrase} and put together a quick 2-minute teardown around how you're ${scalingClause}\n\nFor context: ${proof}\n\nHappy to share the 3-bullet breakdown by email or walk through it in a 10-min chat this week—worth sending over?\n\nBest,\n${sender}`,
      source: "template",
      templateId,
      templateLabel,
      hookUsed: `${job.startup.fundingAmount} round + 2-min teardown hook`,
    };
  }

  // Default: "operator"
  const proofPoint =
    shortBackground ||
    `I've spent the last few years shipping high-impact work directly aligned with ${job.title} at fast-moving US startups.`;

  if (channel === "linkedin") {
    return {
      body: `Hi ${recipientFirst} — congrats on ${job.startup.name}'s ${job.startup.fundingAmount} round (${job.startup.leadInvestors}). I ${freshnessPhrase} and wanted to reach out directly before the ATS pile grows.\n\nQuick context on me: ${proofPoint}\n\nOpen to a 10-min chat this week to see if I can help accelerate your post-${job.startup.stage} push?`,
      source: "template",
      templateId: "operator",
      templateLabel,
      hookUsed: `${job.startup.fundingAmount} round + direct ${job.startup.atsType.toUpperCase()} detection`,
    };
  }

  return {
    subject: `${job.title} — saw your ${job.startup.fundingAmount} round`,
    body: `Hi ${recipientFirst},\n\nCongrats on ${job.startup.name}'s ${job.startup.fundingAmount} round backed by ${job.startup.leadInvestors}. I ${freshnessPhrase} and wanted to skip the ATS queue and send a quick note directly.\n\nWhy I'm reaching out: ${proofPoint}\n\nGiven you're ${scalingClause} I'd love to share 2 quick ideas relevant to the ${job.title} seat—open to a brief 10-min call this week?\n\nBest,\n${sender}`,
    source: "template",
    templateId: "operator",
    templateLabel,
    hookUsed: `${job.startup.fundingAmount} round + ${job.startup.leadInvestors} + ATS speed`,
  };
}
