import { Prisma, Reset_Token } from "@prisma/client";
import prisma from "../../../database";


class TokenRepository {
    async createToken(
        userId: string,
        resetToken: string,
        expiresAt?: Date,
        tx?: Prisma.TransactionClient
    ) {
        const db = tx ?? prisma;
        const token = await db.reset_Token.create({
            data: {
                userId,
                token: resetToken,
                ...(expiresAt ? { expiresAt } : {}),
            },
        });
        return token;
    }

    async findToken(token: string): Promise<null | Reset_Token> {
        const foundToken = await prisma.reset_Token.findUnique({ where: { token } });
        return foundToken;
    }

    async deleteToken(token: string) {
        await prisma.reset_Token.deleteMany({ where: { token } });
    }

    async deleteTokensByUserId(userId: string, tx?: Prisma.TransactionClient) {
        const db = tx ?? prisma;
        await db.reset_Token.deleteMany({ where: { userId } });
    }
}

export default new TokenRepository();
