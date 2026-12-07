import bcrypt from "bcrypt";
import crypto from "crypto";
import { TeacherApplicationStatus } from "@prisma/client";
import prisma from "../../../database";
import { NotFoundError } from "../errors/notfound.error";
import { sendTeacherApprovalEmail, sendTeacherRejectionEmail } from "../helpers/email";
import { generateUniqueUsername } from "../helpers/username";
import teacherApplicationRepository from "../repositories/teacherApplication.repository";
import tokenRepository from "../repositories/token.repository";
import { userRepository } from "../repositories/user.repository";
import { CreateTeacherApplicationDTO } from "../schemas/teacherApplication.schema";
import tokenService, { TEACHER_ACTIVATION_TOKEN_TTL_MS } from "./token.service";
import { BaseResponse } from "../types/responseType";

export class AppHttpError extends Error {
    statusCode: number;

    constructor(message: string, statusCode: number = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}

const VALID_STATUSES = new Set<string>([
    TeacherApplicationStatus.PENDING,
    TeacherApplicationStatus.APPROVED,
    TeacherApplicationStatus.REJECTED,
]);

class TeacherApplicationService {
    async submitApplication(dto: CreateTeacherApplicationDTO) {
        const normalizedEmail = dto.email.toLowerCase().trim();

        const existingUser = await userRepository.getUser({ email: normalizedEmail });
        if (existingUser) {
            throw new AppHttpError(
                "Email sudah terdaftar pada akun pengguna di sistem",
                409
            );
        }

        const existingPending = await teacherApplicationRepository.findPendingByEmail(
            normalizedEmail
        );
        if (existingPending) {
            throw new AppHttpError(
                "Pengajuan dengan email ini masih menunggu peninjauan Admin",
                409
            );
        }

        return await teacherApplicationRepository.create({
            ...dto,
            email: normalizedEmail,
        });
    }

    async getApplications(params: {
        page?: number;
        limit?: number;
        search?: string;
        status?: string;
    }) {
        const page = params.page ?? 1;
        const limit = params.limit ?? 10;
        const search = params.search?.trim() || undefined;

        let statusFilter: TeacherApplicationStatus | undefined;
        if (params.status && params.status.trim() !== "") {
            const upper = params.status.trim().toUpperCase();
            if (!VALID_STATUSES.has(upper)) {
                throw new AppHttpError(
                    "Status filter tidak valid. Gunakan PENDING, APPROVED, atau REJECTED",
                    400
                );
            }
            statusFilter = upper as TeacherApplicationStatus;
        }

        const { items, total } = await teacherApplicationRepository.findAll({
            page,
            limit,
            search,
            status: statusFilter,
        });

        const meta: BaseResponse<unknown>["meta"] = {
            totalItems: total,
            itemsPerPage: limit,
            totalPages: limit > 0 ? Math.ceil(total / limit) : 1,
            currentPage: page,
        };

        return { applications: items, meta };
    }

    async getApplicationById(id: number) {
        const application = await teacherApplicationRepository.findById(id);
        if (!application) {
            throw new NotFoundError("Data pengajuan guru tidak ditemukan");
        }
        return application;
    }

    async approveApplication(id: number, reviewerId: string) {
        const application = await teacherApplicationRepository.findById(id);
        if (!application) {
            throw new NotFoundError("Data pengajuan guru tidak ditemukan");
        }

        if (application.status !== TeacherApplicationStatus.PENDING) {
            throw new AppHttpError(
                "Hanya pengajuan berstatus PENDING yang dapat disetujui",
                400
            );
        }

        const existingUser = await userRepository.getUser({ email: application.email });
        if (existingUser) {
            throw new AppHttpError(
                "Email pelamar sudah terdaftar sebagai akun pengguna lain",
                409
            );
        }

        const randomSecret = crypto.randomBytes(24).toString("hex");
        const hashedPassword = await bcrypt.hash(randomSecret, 10);

        const { updatedApplication, resetToken, username } = await prisma.$transaction(
            async (tx) => {
                const teacherRole = await tx.role.findUnique({
                    where: { name: "Teacher" },
                });
                if (!teacherRole) {
                    throw new AppHttpError("Role Teacher belum tersedia di database", 500);
                }

                const generatedUsername = await generateUniqueUsername(application.email, tx);

                const newTeacher = await tx.user.create({
                    data: {
                        name: application.name,
                        email: application.email,
                        username: generatedUsername,
                        password: hashedPassword,
                        authProvider: "local",
                        profileImage:
                            "https://ui-avatars.com/api/?name=" +
                            encodeURIComponent(application.name) +
                            "&background=random",
                        roleId: teacherRole.id,
                        verified_at: new Date(),
                    },
                });

                const createdToken = await tokenService.generateToken({
                    userId: newTeacher.id,
                    expiresInMs: TEACHER_ACTIVATION_TOKEN_TTL_MS,
                    tx,
                });

                const updated = await teacherApplicationRepository.update(
                    id,
                    {
                        status: TeacherApplicationStatus.APPROVED,
                        reviewedById: reviewerId,
                        reviewedAt: new Date(),
                        createdUserId: newTeacher.id,
                        rejectionReason: null,
                    },
                    tx
                );

                return {
                    updatedApplication: updated,
                    resetToken: createdToken,
                    username: generatedUsername,
                };
            }
        );

        const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(
            /\/+$/,
            ""
        );
        const setPasswordUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(
            resetToken.token
        )}`;

        let emailSent = true;
        try {
            await sendTeacherApprovalEmail({
                email: application.email,
                name: application.name,
                username,
                setPasswordUrl,
            });
        } catch (err) {
            emailSent = false;
            console.error("Gagal mengirim email persetujuan guru:", err);
        }

        return {
            application: updatedApplication,
            emailSent,
        };
    }

    async rejectApplication(id: number, reviewerId: string, reason?: string | null) {
        const application = await teacherApplicationRepository.findById(id);
        if (!application) {
            throw new NotFoundError("Data pengajuan guru tidak ditemukan");
        }

        if (application.status !== TeacherApplicationStatus.PENDING) {
            throw new AppHttpError(
                "Hanya pengajuan berstatus PENDING yang dapat ditolak",
                400
            );
        }

        const cleanedReason = reason?.trim() ? reason.trim() : null;

        const updatedApplication = await teacherApplicationRepository.update(id, {
            status: TeacherApplicationStatus.REJECTED,
            rejectionReason: cleanedReason,
            reviewedById: reviewerId,
            reviewedAt: new Date(),
        });

        let emailSent = true;
        try {
            await sendTeacherRejectionEmail({
                email: application.email,
                name: application.name,
                rejectionReason: cleanedReason,
            });
        } catch (err) {
            emailSent = false;
            console.error("Gagal mengirim email penolakan guru:", err);
        }

        return {
            application: updatedApplication,
            emailSent,
        };
    }

    /**
     * Kirim ulang tautan aktivasi (set-password) untuk pengajuan yang sudah APPROVED.
     * Semua token lama milik user tersebut dihapus sehingga hanya tautan terbaru yang berlaku.
     */
    async resendActivation(id: number) {
        const application = await teacherApplicationRepository.findById(id);
        if (!application) {
            throw new NotFoundError("Data pengajuan guru tidak ditemukan");
        }

        if (application.status !== TeacherApplicationStatus.APPROVED) {
            throw new AppHttpError(
                "Tautan aktivasi hanya dapat dikirim ulang untuk pengajuan berstatus APPROVED",
                400
            );
        }

        if (!application.createdUserId || !application.createdUser) {
            throw new AppHttpError(
                "Akun guru untuk pengajuan ini tidak ditemukan (mungkin sudah dihapus)",
                404
            );
        }

        const teacher = application.createdUser;

        const resetToken = await prisma.$transaction(async (tx) => {
            await tokenRepository.deleteTokensByUserId(teacher.id, tx);
            return await tokenService.generateToken({
                userId: teacher.id,
                expiresInMs: TEACHER_ACTIVATION_TOKEN_TTL_MS,
                tx,
            });
        });

        const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:3000").replace(
            /\/+$/,
            ""
        );
        const setPasswordUrl = `${frontendUrl}/reset-password?token=${encodeURIComponent(
            resetToken.token
        )}`;

        try {
            await sendTeacherApprovalEmail({
                email: teacher.email,
                name: teacher.name,
                username: teacher.username,
                setPasswordUrl,
                isResend: true,
            });
        } catch (err) {
            console.error("Gagal mengirim ulang email aktivasi guru:", err);
            throw new AppHttpError(
                "Gagal mengirim email aktivasi. Periksa konfigurasi SMTP lalu coba lagi",
                502
            );
        }

        return {
            application,
            emailSent: true,
            expiresAt: resetToken.expiresAt,
        };
    }
}

export default new TeacherApplicationService();
