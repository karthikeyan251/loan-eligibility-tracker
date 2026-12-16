import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { TransactionSource } from "@/generated/prisma/enums";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import {
  buildTransactionOrderBy,
  buildTransactionWhere,
  escapeCsvCell,
} from "@/lib/transactions/filters";
import { buildTransactionFingerprint } from "@/lib/transactions/fingerprint";
import {
  computeTransactionSummary,
  serializeTransaction,
} from "@/lib/transactions/service";
import {
  transactionCreateSchema,
  transactionQuerySchema,
} from "@/lib/validators/transaction";

export async function GET(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const parsedQuery = transactionQuerySchema.safeParse(rawParams);
    if (!parsedQuery.success) {
      return zodErrorResponse(parsedQuery.error);
    }

    const query = parsedQuery.data;
    const where = buildTransactionWhere(sessionUser.id, query);
    const orderBy = buildTransactionOrderBy(query);

    if (query.export === "csv") {
      const exportRows = await prisma.transaction.findMany({
        where,
        orderBy,
        take: 10_000,
      });

      const header = [
        "Date",
        "Type",
        "Category",
        "Payment Method",
        "Source",
        "Description",
        "Amount (INR)",
        "Own Account Transfer",
      ].join(",");

      const lines = exportRows.map((row) =>
        [
          escapeCsvCell(row.transactionDate.toISOString().slice(0, 10)),
          escapeCsvCell(row.transactionType),
          escapeCsvCell(row.category),
          escapeCsvCell(row.paymentMethod),
          escapeCsvCell(row.source),
          escapeCsvCell(row.description),
          escapeCsvCell(row.amount.toFixed(2)),
          escapeCsvCell(row.isOwnAccountTransfer ? "Yes" : "No"),
        ].join(",")
      );

      const csv = [header, ...lines].join("\r\n");
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="loanwise-transactions.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    const skip = (query.page - 1) * query.pageSize;

    const [totalCount, pageRows, summaryRows] = await Promise.all([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
        orderBy,
        skip,
        take: query.pageSize,
      }),
      prisma.transaction.findMany({
        where,
        select: {
          amount: true,
          transactionType: true,
          isOwnAccountTransfer: true,
        },
      }),
    ]);

    const totalPages = Math.max(1, Math.ceil(totalCount / query.pageSize));
    const items = pageRows.map(serializeTransaction);
    const summary = computeTransactionSummary(summaryRows, totalCount);

    return ok({
      items,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        totalCount,
        totalPages,
      },
      summary,
    });
  } catch {
    console.error("[GET /api/transactions] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to fetch transactions.", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const body: unknown = await request.json().catch(() => null);
    if (!body) {
      return fail("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsed = transactionCreateSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const data = parsed.data;
    const dateIso = data.transactionDate.slice(0, 10);
    const amountFixed = data.amount.toFixed(2);
    const fingerprint = buildTransactionFingerprint({
      userId: sessionUser.id,
      dateIso,
      amount: amountFixed,
      type: data.transactionType,
      description: data.description,
      salt: randomUUID(),
    });

    const created = await prisma.transaction.create({
      data: {
        userId: sessionUser.id,
        amount: new Prisma.Decimal(amountFixed),
        transactionType: data.transactionType,
        category: data.category,
        paymentMethod: data.paymentMethod,
        source: TransactionSource.MANUAL,
        description: data.description,
        transactionDate: new Date(`${dateIso}T12:00:00.000Z`),
        isOwnAccountTransfer: data.isOwnAccountTransfer,
        fingerprint,
      },
    });

    return ok(serializeTransaction(created), 201);
  } catch {
    console.error("[POST /api/transactions] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to create transaction.", 500);
  }
}
