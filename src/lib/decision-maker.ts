import { DecisionMaker, StartupProfile } from "./types";

export function inferDecisionMaker(
  title: string,
  department: string,
  startup: StartupProfile
): DecisionMaker {
  const combined = `${title} ${department}`.toLowerCase();
  const isEarlyStage = startup.stage === "Seed" || startup.stage === "Series A";
  const founderFirst = startup.founderName.split(" ")[0].toLowerCase();

  let targetRole = isEarlyStage ? startup.founderRole : "Hiring Manager";
  let nameHint: string | undefined = isEarlyStage ? startup.founderName : undefined;
  let searchQuery = `${startup.name} ${targetRole}`;
  let outreachAngle = `Reference their ${startup.fundingAmount} round and ask to share a 2-minute teardown relevant to ${title}.`;

  if (
    combined.includes("account executive") ||
    combined.includes("sales") ||
    combined.includes("sdr") ||
    combined.includes("bdr") ||
    combined.includes("revenue") ||
    combined.includes("gtm") ||
    combined.includes("business development")
  ) {
    targetRole = isEarlyStage ? `${startup.founderRole} / Head of Sales` : "VP of Sales / CRO";
    searchQuery = `${startup.name} "VP of Sales" OR "Head of Sales" OR "CRO"`;
    outreachAngle = `Pitch like a top rep: tie their ${startup.fundingAmount} round to pipeline velocity and share 1 specific quota/deal proof point.`;
  } else if (
    combined.includes("engineer") ||
    combined.includes("developer") ||
    combined.includes("infra") ||
    combined.includes("ml ") ||
    combined.includes("ai ") ||
    combined.includes("research") ||
    combined.includes("architect") ||
    combined.includes("security")
  ) {
    targetRole = isEarlyStage ? `CTO / ${startup.founderRole}` : "VP of Engineering / Engineering Manager";
    searchQuery = `${startup.name} "VP of Engineering" OR "Head of Engineering" OR "CTO"`;
    outreachAngle = `Lead with a concrete technical artifact or shipped system directly relevant to ${startup.name}'s stack—skip generic cover-letter fluff.`;
  } else if (
    combined.includes("product") ||
    combined.includes("pm") ||
    combined.includes("design")
  ) {
    targetRole = isEarlyStage ? `${startup.founderRole} / Head of Product` : "VP of Product / Head of Design";
    searchQuery = `${startup.name} "Head of Product" OR "VP of Product" OR "Head of Design"`;
    outreachAngle = `Send a crisp 3-bullet product observation about ${startup.name} tied to their post-${startup.stage} roadmap.`;
  } else if (
    combined.includes("marketing") ||
    combined.includes("growth") ||
    combined.includes("content")
  ) {
    targetRole = isEarlyStage ? `${startup.founderRole} / Head of Growth` : "VP of Marketing / Head of Growth";
    searchQuery = `${startup.name} "Head of Growth" OR "VP of Marketing" OR "CMO"`;
    outreachAngle = `Share 1 immediate growth/distribution idea they can run right after their ${startup.fundingAmount} announcement.`;
  }

  const linkedinSearchUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    searchQuery
  )}`;

  const emailPattern = nameHint
    ? `${founderFirst}@${startup.domain}`
    : `first@${startup.domain}`;

  return {
    targetRole,
    nameHint,
    linkedinSearchUrl,
    emailPattern,
    outreachAngle,
  };
}
