import { Prisma, Reset_Token } from "@prisma/client";
import { generateResetToken } from "../helpers/token";
import tokenRepository from "../repositories/token.repository";
import userService from "./user.service";

const DEFAULT_RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const TEACHER_ACTIVATION_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

class TokenService {
    async generateToken(data: {
        userId: string;
        expiresInMs?: number;
        tx?: Prisma.TransactionClient;
    }) {
        const { userId, expiresInMs = DEFAULT_RESET_TOKEN_TTL_MS, tx } = data;

        if (!tx) {
            const user = await userService.getUserById(userId);
            if (!user) {
                throw new Error("User not found");
            }
        }

        const resetToken = await generateResetToken();
        const expiresAt = new Date(Date.now() + expiresInMs);
        const token = await tokenRepository.createToken(userId, resetToken, expiresAt, tx);

        return token;
    }

    private isExpired(foundToken: Reset_Token): boolean {
        const expiresAtMs = foundToken.expiresAt
            ? foundToken.expiresAt.getTime()
            : foundToken.createdAt.getTime() + DEFAULT_RESET_TOKEN_TTL_MS;
        return expiresAtMs < Date.now();
    }

    async verifyToken(token: string) {
        const foundToken: Reset_Token | null = await tokenRepository.findToken(token);

        if (!foundToken || this.isExpired(foundToken)) {
            throw new Error("Invalid or expired token");
        }

        return true;
    }

    async findUserByToken(reset_token: string) {
        const foundToken: Reset_Token | null = await tokenRepository.findToken(reset_token);

        if (!foundToken || this.isExpired(foundToken)) {
            return null;
        }

        const user = await userService.getUserById(foundToken.userId);
        return user;
    }

    async consumeToken(reset_token: string) {
        await tokenRepository.deleteToken(reset_token);
    }
}

export default new TokenService();
