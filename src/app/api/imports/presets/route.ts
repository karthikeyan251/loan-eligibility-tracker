import { connection, type NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { fail, ok, zodErrorResponse } from "@/lib/api/response";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { mappingPresetCreateSchema } from "@/lib/validators/import";

export async function GET() {
  await connection();
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const presets = await prisma.importMappingPreset.findMany({
      where: { userId: sessionUser.id },
      orderBy: { createdAt: "desc" },
    });

    return ok(
      presets.map((p) => ({
        id: p.id,
        name: p.name,
        sourcePlatform: p.sourcePlatform,
        mapping: p.mapping,
        createdAt: p.createdAt.toISOString(),
      }))
    );
  } catch {
    console.error("[GET /api/imports/presets] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to fetch mapping presets.", 500);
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

    const parsed = mappingPresetCreateSchema.safeParse(body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const created = await prisma.importMappingPreset.create({
      data: {
        userId: sessionUser.id,
        name: parsed.data.name,
        sourcePlatform: parsed.data.sourcePlatform,
        mapping: parsed.data.mapping as unknown as Prisma.InputJsonValue,
      },
    });

    return ok(
      {
        id: created.id,
        name: created.name,
        sourcePlatform: created.sourcePlatform,
        mapping: created.mapping,
        createdAt: created.createdAt.toISOString(),
      },
      201
    );
  } catch {
    console.error("[POST /api/imports/presets] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to save mapping preset.", 500);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return fail("UNAUTHORIZED", "Authentication required.", 401);
    }

    const id = request.nextUrl.searchParams.get("id");
    if (!id) {
      return fail("MISSING_ID", "Preset id query parameter is required.", 400);
    }

    const existing = await prisma.importMappingPreset.findFirst({
      where: { id, userId: sessionUser.id },
      select: { id: true },
    });

    if (!existing) {
      return fail("NOT_FOUND", "Mapping preset not found.", 404);
    }

    await prisma.importMappingPreset.delete({ where: { id: existing.id } });
    return ok({ deletedId: existing.id });
  } catch {
    console.error("[DELETE /api/imports/presets] Unexpected error");
    return fail("INTERNAL_ERROR", "Unable to delete mapping preset.", 500);
  }
}
