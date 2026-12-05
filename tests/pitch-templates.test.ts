import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PITCH_TEMPLATES,
  buildDirectPitchTemplate,
  suggestDefaultTemplate,
} from "@/lib/pitch-templates";
import type { JobOpportunity, PitchTemplateId, StartupProfile } from "@/lib/types";

function makeStartup(overrides: Partial<StartupProfile> = {}): StartupProfile {
  return {
    slug: "modal",
    name: "Modal",
    domain: "modal.com",
    atsType: "ashby",
    atsSlug: "modal",
    stage: "Series A",
    sector: "AI",
    fundingAmount: "$16M Series A",
    fundingDate: "Recent",
    leadInvestors: "Redpoint Ventures, Amplify",
    fundingSummary: "Scaling serverless GPU cloud infrastructure for AI inference.",
    hq: "New York, NY",
    h1bVerified: true,
    h1bApprovalsRecent: 9,
    founderName: "Erik Bernhardsson",
    founderRole: "CEO & Founder",
    ...overrides,
  };
}

function makeJob(overrides: Partial<JobOpportunity> = {}): JobOpportunity {
  const startup = overrides.startup ?? makeStartup();
  return {
    id: "ashby:modal:role-1",
    title: "Growth Marketing Manager",
    department: "Marketing",
    roleFunction: "Growth & Marketing",
    location: "New York, NY",
    workMode: "Hybrid",
    applyUrl: "https://jobs.ashbyhq.com/modal/role-1",
    sourceName: "Ashby ATS",
    sourceBoardUrl: "https://jobs.ashbyhq.com/modal",
    postedAt: new Date().toISOString(),
    hoursAgo: 6,
    isFresh24h: true,
    startup,
    decisionMaker: {
      targetRole: "Head of Growth",
      nameHint: "Sarah Chen",
      linkedinSearchUrl: "https://www.linkedin.com/search/results/people/",
      emailPattern: "first@modal.com",
      outreachAngle: "Post-Series A developer growth",
    },
    ...overrides,
  };
}

describe("Direct Pitch Templates: PITCH_TEMPLATES & buildDirectPitchTemplate", () => {
  it("exposes all 5 templates across operator, student, new-grad, opt-h1b, and teardown", () => {
    const ids = PITCH_TEMPLATES.map((t) => t.id);
    assert.deepEqual(ids, ["operator", "student", "new-grad", "opt-h1b", "teardown"]);
  });

  it("renders non-empty copy immediately across all 5 templates x 2 channels even with empty background/name", () => {
    const templateIds: PitchTemplateId[] = [
      "operator",
      "student",
      "new-grad",
      "opt-h1b",
      "teardown",
    ];
    const channels: Array<"email" | "linkedin"> = ["email", "linkedin"];
    const job = makeJob();

    for (const templateId of templateIds) {
      for (const channel of channels) {
        const res = buildDirectPitchTemplate({
          job,
          candidateBackground: "",
          candidateName: "",
          channel,
          templateId,
        });

        assert.equal(res.source, "template");
        assert.equal(res.templateId, templateId);
        assert.ok(res.templateLabel && res.templateLabel.trim().length > 0);
        assert.ok(res.hookUsed.trim().length > 0);
        assert.ok(res.body.trim().length > 20, `Expected non-empty body for ${templateId}/${channel}`);
        assert.ok(res.body.includes(job.startup.fundingAmount));
        assert.ok(res.body.includes(job.title));

        if (channel === "email") {
          assert.ok(res.subject && res.subject.trim().length > 0, `Expected subject for ${templateId}/email`);
        }
      }
    }
  });

  it("handles opt-h1b template truthfully when h1bVerified is true vs false", () => {
    const verifiedJob = makeJob({
      startup: makeStartup({ h1bVerified: true, h1bApprovalsRecent: 18 }),
    });
    const unverifiedJob = makeJob({
      startup: makeStartup({
        slug: "resend",
        name: "Resend",
        h1bVerified: false,
        h1bApprovalsRecent: 0,
      }),
    });

    const verifiedPitch = buildDirectPitchTemplate({
      job: verifiedJob,
      candidateBackground: "MS Business Analytics grad on F-1 OPT",
      candidateName: "Priya",
      channel: "email",
      templateId: "opt-h1b",
    });
    assert.ok(verifiedPitch.body.includes("18"), "Should reference recent H-1B approval count when verified");

    const unverifiedPitch = buildDirectPitchTemplate({
      job: unverifiedJob,
      candidateBackground: "MS Business Analytics grad on F-1 OPT",
      candidateName: "Priya",
      channel: "email",
      templateId: "opt-h1b",
    });
    assert.ok(unverifiedPitch.body.trim().length > 20);
    assert.ok(
      /opt/i.test(unverifiedPitch.body),
      "Should highlight F-1 OPT immediate work authorization when h1bVerified is false"
    );
    assert.equal(
      /0 recent|verified h-1b|h-1b approvals/i.test(unverifiedPitch.body),
      false,
      "Must never fabricate or claim H-1B sponsorship history when h1bVerified is false"
    );
  });

  it("falls back to 'Hi there' when decisionMaker.nameHint is whitespace-only", () => {
    const blankHintJob = makeJob({
      decisionMaker: {
        targetRole: "Head of Growth",
        nameHint: "   ",
        linkedinSearchUrl: "https://www.linkedin.com/search/results/people/",
        emailPattern: "first@modal.com",
        outreachAngle: "Growth",
      },
    });
    for (const channel of ["email", "linkedin"] as const) {
      const res = buildDirectPitchTemplate({
        job: blankHintJob,
        candidateBackground: "Product builder",
        candidateName: "Maya",
        recipientName: "",
        channel,
        templateId: "operator",
      });
      assert.ok(res.body.startsWith("Hi there"), `Expected 'Hi there' greeting for ${channel}, got: ${res.body.slice(0, 20)}`);
      assert.equal(/Hi\s+,/.test(res.body), false);
    }
  });
});

describe("Direct Pitch Templates: suggestDefaultTemplate", () => {
  it("picks student for internships, new-grad for new grad roles, opt-h1b for visa background, else operator", () => {
    const internJob = makeJob({ title: "Product Manager Intern", isInternship: true });
    assert.equal(suggestDefaultTemplate(internJob, ""), "student");

    const newGradJob = makeJob({ title: "Associate Product Manager", isNewGrad: true });
    assert.equal(suggestDefaultTemplate(newGradJob, ""), "new-grad");

    const standardJob = makeJob({ title: "Account Executive", isInternship: false, isNewGrad: false });
    assert.equal(
      suggestDefaultTemplate(standardJob, "International grad on F-1 OPT seeking H-1B sponsor"),
      "opt-h1b"
    );
    assert.equal(
      suggestDefaultTemplate(standardJob, "4 years in B2B SaaS outbound sales"),
      "operator"
    );
  });
});
