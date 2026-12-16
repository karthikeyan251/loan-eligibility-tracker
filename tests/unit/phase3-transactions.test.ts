import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  Category,
  PaymentMethod,
  Role,
  TransactionSource,
  TransactionType,
} from "@/generated/prisma/enums";
import {
  buildTransactionWhere,
  escapeCsvCell,
} from "@/lib/transactions/filters";
import {
  computeTransactionSummary,
  validatePatchForSource,
} from "@/lib/transactions/service";

const mockGetSessionUser = vi.fn();
const mockPrismaTransaction = {
  findFirst: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  deleteMany: vi.fn(),
};

vi.mock("@/lib/auth/session", () => ({
  getSessionUser: () => mockGetSessionUser(),
}));

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    transaction: mockPrismaTransaction,
  },
}));

describe("Transaction service & filter helpers", () => {
  it("allows full edits on MANUAL transactions", () => {
    const res = validatePatchForSource(TransactionSource.MANUAL, {
      amount: "1250.50",
      category: Category.FOOD,
      description: "Dinner with team",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.amount).toBe("1250.50");
      expect(res.data.category).toBe(Category.FOOD);
      expect(res.data.description).toBe("Dinner with team");
    }
  });

  it("restricts IMPORT and AGGREGATOR_DEMO transactions to category-only edits", () => {
    const blocked = validatePatchForSource(TransactionSource.IMPORT, {
      amount: "999.00",
      category: Category.TRAVEL,
    });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.code).toBe("IMPORT_CATEGORY_ONLY");
      expect(blocked.status).toBe(400);
    }

    const demoBlocked = validatePatchForSource(
      TransactionSource.AGGREGATOR_DEMO,
      { description: "Tampered" }
    );
    expect(demoBlocked.ok).toBe(false);

    const allowed = validatePatchForSource(TransactionSource.IMPORT, {
      category: Category.ELECTRICITY_BILLS,
    });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.data).toEqual({ category: Category.ELECTRICITY_BILLS });
    }
  });

  it("computes exact Decimal totals and excludes own-account transfers", () => {
    const summary = computeTransactionSummary(
      [
        {
          amount: "0.10",
          transactionType: TransactionType.INCOME,
          isOwnAccountTransfer: false,
        },
        {
          amount: "0.20",
          transactionType: TransactionType.INCOME,
          isOwnAccountTransfer: false,
        },
        {
          amount: "0.05",
          transactionType: TransactionType.EXPENSE,
          isOwnAccountTransfer: false,
        },
        {
          amount: "50000.00",
          transactionType: TransactionType.EXPENSE,
          isOwnAccountTransfer: true,
        },
      ],
      4
    );

    expect(summary.totalCount).toBe(4);
    expect(summary.incomeTotal).toBe("0.30");
    expect(summary.expenseTotal).toBe("0.05");
    expect(summary.netCashFlow).toBe("0.25");
  });

  it("always scopes transaction queries to userId and neutralizes CSV formulas", () => {
    const where = buildTransactionWhere("user-a", {
      page: 1,
      pageSize: 25,
      sortBy: "transactionDate",
      sortOrder: "desc",
      category: Category.FOOD,
      search: "Swiggy",
    });

    expect(where.userId).toBe("user-a");
    expect(where.category).toBe(Category.FOOD);
    expect(escapeCsvCell("=CMD()")).toBe("'=CMD()");
    expect(escapeCsvCell("Swiggy, Lunch")).toBe('"Swiggy, Lunch"');
  });
});

describe("Transaction API authorization & ownership", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated on GET/POST/DELETE", async () => {
    mockGetSessionUser.mockResolvedValue(null);

    const { GET } = await import("@/app/api/transactions/route");
    const { DELETE } = await import("@/app/api/transactions/[id]/route");

    const listRes = await GET(
      new NextRequest("http://localhost:3000/api/transactions")
    );
    expect(listRes.status).toBe(401);

    const delRes = await DELETE(
      new NextRequest("http://localhost:3000/api/transactions/txn-1", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "txn-1" }) }
    );
    expect(delRes.status).toBe(401);
  });

  it("returns 404 when User A tries to read, patch, or delete User B's transaction", async () => {
    mockGetSessionUser.mockResolvedValue({
      id: "user-a",
      name: "User A",
      email: "a@loanwise.demo",
      role: Role.USER,
    });
    // Ownership-scoped findFirst({ where: { id, userId: "user-a" } }) finds nothing
    mockPrismaTransaction.findFirst.mockResolvedValue(null);

    const { GET, PATCH, DELETE } = await import(
      "@/app/api/transactions/[id]/route"
    );

    const getRes = await GET(
      new NextRequest("http://localhost:3000/api/transactions/txn-user-b"),
      { params: Promise.resolve({ id: "txn-user-b" }) }
    );
    expect(getRes.status).toBe(404);
    expect(mockPrismaTransaction.findFirst).toHaveBeenCalledWith({
      where: { id: "txn-user-b", userId: "user-a" },
    });

    const patchRes = await PATCH(
      new NextRequest("http://localhost:3000/api/transactions/txn-user-b", {
        method: "PATCH",
        body: JSON.stringify({ category: Category.FOOD }),
      }),
      { params: Promise.resolve({ id: "txn-user-b" }) }
    );
    expect(patchRes.status).toBe(404);

    const delRes = await DELETE(
      new NextRequest("http://localhost:3000/api/transactions/txn-user-b", {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: "txn-user-b" }) }
    );
    expect(delRes.status).toBe(404);
    expect(mockPrismaTransaction.delete).not.toHaveBeenCalled();
  });

  it("enforces category-only edits on IMPORT rows at the PATCH route level", async () => {
    mockGetSessionUser.mockResolvedValue({
      id: "user-a",
      name: "User A",
      email: "a@loanwise.demo",
      role: Role.USER,
    });

    const fakeDecimal = { toFixed: () => "500.00" };
    mockPrismaTransaction.findFirst.mockResolvedValue({
      id: "txn-import-1",
      userId: "user-a",
      amount: fakeDecimal,
      transactionType: TransactionType.EXPENSE,
      category: Category.OTHER,
      paymentMethod: PaymentMethod.UPI,
      source: TransactionSource.IMPORT,
      description: "BESCOM Bill",
      transactionDate: new Date("2026-12-01T12:00:00Z"),
      isOwnAccountTransfer: false,
      importId: "imp-1",
      createdAt: new Date("2026-12-01T12:00:00Z"),
      updatedAt: new Date("2026-12-01T12:00:00Z"),
    });

    const { PATCH } = await import("@/app/api/transactions/[id]/route");

    const blockedRes = await PATCH(
      new NextRequest("http://localhost:3000/api/transactions/txn-import-1", {
        method: "PATCH",
        body: JSON.stringify({ amount: 9999 }),
      }),
      { params: Promise.resolve({ id: "txn-import-1" }) }
    );
    expect(blockedRes.status).toBe(400);
    expect(mockPrismaTransaction.update).not.toHaveBeenCalled();

    mockPrismaTransaction.update.mockResolvedValue({
      id: "txn-import-1",
      userId: "user-a",
      amount: fakeDecimal,
      transactionType: TransactionType.EXPENSE,
      category: Category.ELECTRICITY_BILLS,
      paymentMethod: PaymentMethod.UPI,
      source: TransactionSource.IMPORT,
      description: "BESCOM Bill",
      transactionDate: new Date("2026-12-01T12:00:00Z"),
      isOwnAccountTransfer: false,
      importId: "imp-1",
      createdAt: new Date("2026-12-01T12:00:00Z"),
      updatedAt: new Date("2026-12-02T12:00:00Z"),
    });

    const okRes = await PATCH(
      new NextRequest("http://localhost:3000/api/transactions/txn-import-1", {
        method: "PATCH",
        body: JSON.stringify({ category: Category.ELECTRICITY_BILLS }),
      }),
      { params: Promise.resolve({ id: "txn-import-1" }) }
    );
    expect(okRes.status).toBe(200);
    expect(mockPrismaTransaction.update).toHaveBeenCalledWith({
      where: { id: "txn-import-1" },
      data: { category: Category.ELECTRICITY_BILLS },
    });
  });

  it("scopes bulk-delete strictly to the authenticated user", async () => {
    mockGetSessionUser.mockResolvedValue({
      id: "user-a",
      name: "User A",
      email: "a@loanwise.demo",
      role: Role.USER,
    });
    mockPrismaTransaction.deleteMany.mockResolvedValue({ count: 1 });

    const { POST } = await import(
      "@/app/api/transactions/bulk-delete/route"
    );

    const res = await POST(
      new NextRequest("http://localhost:3000/api/transactions/bulk-delete", {
        method: "POST",
        body: JSON.stringify({ ids: ["txn-a-1", "txn-b-1"] }),
      })
    );
    expect(res.status).toBe(200);
    expect(mockPrismaTransaction.deleteMany).toHaveBeenCalledWith({
      where: {
        id: { in: ["txn-a-1", "txn-b-1"] },
        userId: "user-a",
      },
    });
  });
});
