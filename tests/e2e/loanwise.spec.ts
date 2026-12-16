import { test, expect, type APIRequestContext, type APIResponse } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";

async function data(response: APIResponse, status = 200) {
  expect(response.status(), response.url() + " returned " + (await response.text()).slice(0, 240)).toBe(status);
  return (await response.json()).data;
}

async function signIn(api: APIRequestContext, email: string, password: string) {
  const token = await api.get("/api/auth/csrf");
  expect(token.ok()).toBe(true);
  const { csrfToken } = await token.json();
  const callback = await api.post("/api/auth/callback/credentials", {
    headers: { "X-Auth-Return-Redirect": "1" },
    form: { csrfToken, email, password, callbackUrl: "/dashboard" },
  });
  expect(callback.status()).toBe(200);
  expect((await (await api.get("/api/auth/session")).json()).user.email).toBe(email);
}

test("applicant, private documents, admin review and account cleanup", async ({ browser, baseURL }) => {
  const applicant = await browser.newContext({ baseURL });
  const second = await browser.newContext({ baseURL });
  const admin = await browser.newContext({ baseURL });
  const suffix = randomUUID();
  const email = "e2e-" + suffix + "@loanwise.test";
  const password = "FictionalTest123!";
  const lender = "Fictional Lender " + suffix.slice(0, 8);
  const owner = applicant.request;

  try {
    await data(await owner.post("/api/auth/register", { data: {
      name: "Fictional LoanWise Applicant", email, password, confirmPassword: password, acceptTerms: true,
    } }), 201);
    await signIn(owner, email, password);
    await signIn(second.request, "priya@loanwise.demo", "UserDemo123!");
    await signIn(admin.request, "admin@loanwise.demo", "AdminDemo123!");

    expect((await owner.get("/api/admin/stats")).status()).toBe(403);
    expect((await owner.get("/api/admin/applications")).status()).toBe(403);
    expect((await owner.post("/api/loans/emi", {
      headers: { Origin: "https://external.example" }, data: { principal: 1000, annualRate: 10, tenureMonths: 12 },
    })).status()).toBe(403);

    const transaction = await data(await owner.post("/api/transactions", { data: {
      amount: "1000", transactionType: "INCOME", category: "SALARY", paymentMethod: "BANK_TRANSFER",
      description: "Fictional payroll", transactionDate: new Date().toISOString().slice(0, 10), isOwnAccountTransfer: false,
    } }), 201);
    expect((await second.request.get("/api/transactions/" + transaction.id)).status()).toBe(404);
    expect((await second.request.patch("/api/transactions/" + transaction.id, {
      data: { description: "Wrong owner" },
    })).status()).toBe(404);
    expect((await second.request.delete("/api/transactions/" + transaction.id)).status()).toBe(404);
    const uploaded = await data(await owner.post("/api/imports", { multipart: {
      sourcePlatform: "GOOGLE_PAY",
      file: { name: "fictional.csv", mimeType: "text/csv",
        buffer: Buffer.from("Date,Description,Amount\n2026-01-03,Fictional grocery,-25.30\n") },
    } }), 201);
    const importPath = "/api/imports/" + uploaded.importId;
    await data(await owner.patch(importPath + "/mapping", { data: {
      dateColumn: "Date", descriptionColumn: "Description", amountColumn: "Amount", amountStyle: "single_signed", dateFormat: "YYYY-MM-DD",
    } }));
    const preview = await data(await owner.get(importPath + "/preview"));
    expect(preview.rows).toHaveLength(1);
    const committed = await data(await owner.post(importPath + "/commit", { data: { rows: [] } }));
    expect(committed.importedRows).toBe(1);
    expect((await owner.delete(importPath + "?deleteTransactions=flase")).status()).toBe(400);
    expect((await owner.get(importPath)).status()).toBe(200);

    const terms = {
      monthlyIncome: 50000, existingMonthlyEmi: 10000, otherMonthlyObligations: 5000,
      desiredAmount: 60000, annualRate: 0, tenureMonths: 12, confirmIncome: true, confirmEmi: true,
    };
    const estimate = await data(await owner.post("/api/loans/eligibility", { data: terms }));
    expect(estimate.emiToIncomeRatio).toBe("40.00");
    const draft = await data(await owner.post("/api/loans/draft", { data: { ...terms, lenderName: lender, loanType: "PERSONAL" } }), 201);
    const appPath = "/api/applications/" + draft.id;
    await data(await owner.patch(appPath, { data: { applicationReference: "TEST-PHASE8" } }));
    expect((await owner.patch(appPath, { data: { status: "APPROVED" } })).status()).toBe(400);

    const page = await applicant.newPage();
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Access forbidden" })).toBeVisible({ timeout: 40_000 });
    await page.goto("/applications/" + draft.id);
    await expect(page.getByText(lender, { exact: true })).toBeVisible({ timeout: 40_000 });
    await page.keyboard.press("Tab");
    await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await page.getByRole("button", { name: "Upload identity proof" }).click();
    await page.getByLabel("Document file").setInputFiles(resolve("samples/bank-sample.pdf"));
    await page.getByRole("button", { name: "Upload file", exact: true }).click();
    await expect(page.getByRole("link", { name: "Preview", exact: true })).toBeVisible({ timeout: 40_000 });
    const documents = await data(await owner.get(appPath + "/documents"));
    expect(documents).toHaveLength(1);
    expect(documents[0]).not.toHaveProperty("storageKey");
    const doc = documents[0];
    const signed = await data(await owner.get("/api/documents/" + doc.id + "/download"));
    const bytes = await owner.get(signed.url);
    expect(bytes.status()).toBe(200);
    expect((await bytes.body()).subarray(0, 5).toString()).toBe("%PDF-");
    for (const path of [appPath, appPath + "/documents", appPath + "/history", "/api/documents/" + doc.id + "/download", signed.url]) {
      expect((await second.request.get(path)).status()).toBe(404);
    }
    expect((await second.request.patch(appPath, { data: { lenderName: "Wrong owner" } })).status()).toBe(404);
    expect((await second.request.delete("/api/documents/" + doc.id)).status()).toBe(404);
    await page.getByRole("button", { name: "Submit application", exact: true }).click();
    await page.getByRole("button", { name: "Submit with missing documents", exact: true }).click();
    await expect(page.getByText("From Draft", { exact: false })).toBeVisible({ timeout: 40_000 });

    const reviewPath = "/api/admin/applications/" + draft.id;
    for (const path of [reviewPath, "/api/admin/documents/" + doc.id + "/download"]) {
      expect((await owner.get(path)).status()).toBe(403);
    }
    expect((await owner.patch("/api/admin/documents/" + doc.id + "/verify", {
      data: { status: "VERIFIED" },
    })).status()).toBe(403);
    const report = await data(await admin.request.get("/api/admin/stats"));
    expect(report.distribution.length).toBeGreaterThan(0);
    expect((await owner.patch(reviewPath + "/status", { data: { status: "UNDER_REVIEW", comment: "Wrong role" } })).status()).toBe(403);
    expect((await admin.request.patch(reviewPath + "/status", { data: { status: "APPROVED", comment: "Invalid transition" } })).status()).toBe(409);
    await data(await admin.request.patch(reviewPath + "/status", { data: { status: "UNDER_REVIEW", comment: "Review started" } }));
    const adminPreview = await admin.request.get("/api/admin/documents/" + doc.id + "/download");
    expect(adminPreview.status()).toBe(200);
    expect((await adminPreview.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await data(await admin.request.patch("/api/admin/documents/" + doc.id + "/verify", { data: { status: "VERIFIED" } }));
    await data(await admin.request.patch(reviewPath + "/status", { data: { status: "APPROVED", comment: "Test review complete" } }));
    await page.reload();
    await expect(page.getByText("Test review complete", { exact: true }).first()).toBeVisible({ timeout: 40_000 });
    const notices = await data(await owner.get("/api/notifications"));
    expect(notices.unread).toBe(3);
    await data(await owner.post("/api/notifications/read-all"));
    expect((await data(await owner.get("/api/notifications"))).unread).toBe(0);

    await page.setViewportSize({ width: 320, height: 720 });
    await expect(page.getByRole("navigation", { name: "Mobile bottom navigation" })).toBeVisible();
    const menu = page.getByRole("button", { name: "Open navigation menu" });
    await menu.click();
    await expect(page.getByRole("navigation", { name: "Mobile navigation", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();

    const exported = await owner.post("/api/account/export");
    expect(exported.status()).toBe(200);
    expect((await exported.json()).data.applications[0].id).toBe(draft.id);
    const changedPassword = "FictionalChanged123!";
    await data(await owner.patch("/api/account/password", { data: { password, newPassword: changedPassword, confirmPassword: changedPassword } }));
    expect((await owner.get("/api/transactions")).status()).toBe(401);
    await signIn(owner, email, changedPassword);
    expect((await owner.delete("/api/account", { data: { password: changedPassword, confirmation: "WRONG" } })).status()).toBe(400);
    await data(await owner.delete("/api/account", { data: { password: changedPassword, confirmation: "DELETE" } }));
    expect((await owner.get(appPath)).status()).toBe(401);
    expect((await admin.request.get(reviewPath)).status()).toBe(404);
  } finally {
    await Promise.all([applicant.close(), second.close(), admin.close()]);
  }
});
