import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { checkRateLimit, resetRateLimit } from "@/lib/auth/rate-limit";
import { formatCompactInr, formatInr } from "@/lib/format/currency";
import { loginSchema, registerSchema } from "@/lib/validators/auth";

describe("Phase 1 auth validators", () => {
  it("accepts a valid registration payload", () => {
    const parsed = registerSchema.safeParse({
      name: "Aarav Sharma",
      email: "AARAV@Example.com",
      password: "Password123",
      confirmPassword: "Password123",
      acceptTerms: true,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("aarav@example.com");
    }
  });

  it("rejects weak passwords, mismatched confirmation, and missing consent", () => {
    const parsed = registerSchema.safeParse({
      name: "A",
      email: "bad-email",
      password: "weak",
      confirmPassword: "different",
      acceptTerms: false,
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const paths = parsed.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("name");
      expect(paths).toContain("email");
      expect(paths).toContain("password");
      expect(paths).toContain("confirmPassword");
      expect(paths).toContain("acceptTerms");
    }
  });

  it("validates login credentials shape", () => {
    expect(
      loginSchema.safeParse({ email: "user@loanwise.in", password: "secret" })
        .success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "" }).success
    ).toBe(false);
  });
});

describe("Phase 1 password hashing & rate limiter", () => {
  it("hashes and verifies password with bcrypt", async () => {
    const hash = await hashPassword("SecurePass123");
    expect(hash).not.toBe("SecurePass123");
    expect(await verifyPassword("SecurePass123", hash)).toBe(true);
    expect(await verifyPassword("WrongPass123", hash)).toBe(false);
  });

  it("enforces 5 attempts per window and resets properly", () => {
    const key = "test:user@example.com";
    resetRateLimit(key);
    for (let i = 0; i < 5; i += 1) {
      expect(checkRateLimit(key, 5, 60_000).allowed).toBe(true);
    }
    const blocked = checkRateLimit(key, 5, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    resetRateLimit(key);
    expect(checkRateLimit(key, 5, 60_000).allowed).toBe(true);
  });
});

describe("INR currency formatting", () => {
  it("formats Indian grouping and compact lakhs/crores", () => {
    expect(formatInr(125000)).toBe("₹1,25,000.00");
    expect(formatCompactInr(120000)).toBe("₹1.2L");
    expect(formatCompactInr(35000000)).toBe("₹3.5Cr");
  });
});

