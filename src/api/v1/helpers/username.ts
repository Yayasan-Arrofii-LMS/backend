import { Prisma } from "@prisma/client";
import prisma from "../../../database";

export async function generateUniqueUsername(
    emailOrBase: string,
    tx?: Prisma.TransactionClient
): Promise<string> {
    const db = tx ?? prisma;
    const rawPrefix = emailOrBase.includes("@")
        ? emailOrBase.split("@")[0]
        : emailOrBase;

    let cleaned = rawPrefix
        .toLowerCase()
        .replace(/[^a-z0-9._]/g, "")
        .replace(/^[._]+|[._]+$/g, "");

    if (!cleaned) {
        cleaned = "user";
    }
    if (cleaned.length < 4) {
        cleaned = `${cleaned}user`;
    }
    if (cleaned.length > 40) {
        cleaned = cleaned.slice(0, 40);
    }

    let candidate = cleaned;
    let suffix = 1;

    while (true) {
        const existing = await db.user.findUnique({
            where: { username: candidate },
            select: { id: true },
        });
        if (!existing) {
            return candidate;
        }
        candidate = `${cleaned}${suffix}`;
        suffix += 1;
    }
}
