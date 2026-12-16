import { describe, expect, it } from "vitest";
import { canReviewDocuments, reviewTransitions } from "@/lib/admin/review";
import { foreignMutation } from "@/lib/auth/request-origin";
import { credentialVersion } from "@/lib/auth/password";

describe("admin review and request guards", () => {
  it("requires a submitted application to enter review before a decision", () => {
    expect(reviewTransitions.DRAFT).toEqual([]);
    expect(reviewTransitions.SUBMITTED).toEqual(["UNDER_REVIEW"]);
    expect(reviewTransitions.UNDER_REVIEW).toContain("ADDITIONAL_DOCUMENTS_REQUIRED");
    expect(reviewTransitions.ADDITIONAL_DOCUMENTS_REQUIRED).toEqual(["UNDER_REVIEW"]);
    expect(reviewTransitions.APPROVED).toEqual(["CLOSED"]);
    expect(reviewTransitions.CLOSED).toEqual([]);
    expect(canReviewDocuments("APPROVED")).toBe(false);
    expect(canReviewDocuments("UNDER_REVIEW")).toBe(true);
  });

  it("rejects cross-origin writes and supports the canonical public origin", () => {
    const request = (method: string, origin?: string, fetchSite?: string) => new Request("http://internal:3000/api/account", {
      method,
      headers: { ...(origin && { Origin: origin }), ...(fetchSite && { "Sec-Fetch-Site": fetchSite }) },
    });
    const canonical = "https://loanwise.example";
    expect(foreignMutation(request("PATCH", canonical), canonical)).toBe(false);
    expect(foreignMutation(request("DELETE", "https://other.example"), canonical)).toBe(true);
    expect(foreignMutation(request("POST", undefined, "cross-site"), canonical)).toBe(true);
    expect(foreignMutation(request("GET", "https://other.example"), canonical)).toBe(false);
  });

  it("ties a credential fingerprint to the stored password hash", () => {
    expect(credentialVersion("first-encoded-hash")).toBe(credentialVersion("first-encoded-hash"));
    expect(credentialVersion("first-encoded-hash")).not.toBe(credentialVersion("second-encoded-hash"));
    expect(credentialVersion("first-encoded-hash")).not.toContain("first-encoded-hash");
  });
});
