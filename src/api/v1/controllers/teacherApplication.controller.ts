import { Request, Response } from "express";
import { sendResponse } from "../helpers/baseResponse";
import { NotFoundError } from "../errors/notfound.error";
import teacherApplicationService, {
    AppHttpError,
} from "../services/teacherApplication.service";
import {
    CreateTeacherApplicationDTO,
    RejectTeacherApplicationDTO,
} from "../schemas/teacherApplication.schema";

class TeacherApplicationController {
    submitApplication = async (req: Request, res: Response) => {
        try {
            const payload = req.body as CreateTeacherApplicationDTO;
            const created = await teacherApplicationService.submitApplication(payload);

            return sendResponse({
                res,
                statusCode: 201,
                success: true,
                message: "Pengajuan menjadi guru berhasil dikirim dan menunggu peninjauan Admin",
                data: created,
            });
        } catch (error) {
            if (error instanceof AppHttpError) {
                return sendResponse({
                    res,
                    statusCode: error.statusCode,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            console.error("Error submitting teacher application:", error);
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: "Terjadi kesalahan saat mengirim pengajuan guru",
                data: null,
            });
        }
    };

    getApplications = async (req: Request, res: Response) => {
        try {
            const page = Number(req.query.page ?? 1);
            const limit = Number(req.query.limit ?? 10);
            const search = req.query.search !== undefined ? String(req.query.search) : "";
            const status = req.query.status !== undefined ? String(req.query.status) : undefined;

            if (!Number.isInteger(page) || !Number.isInteger(limit) || page < 1 || limit < 1) {
                return sendResponse({
                    res,
                    statusCode: 400,
                    success: false,
                    message: "Parameter halaman tidak valid",
                    data: null,
                });
            }

            const { applications, meta } = await teacherApplicationService.getApplications({
                page,
                limit,
                search,
                status,
            });

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: "Daftar pengajuan guru berhasil diambil",
                data: applications,
                meta,
            });
        } catch (error) {
            if (error instanceof AppHttpError) {
                return sendResponse({
                    res,
                    statusCode: error.statusCode,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            console.error("Error fetching teacher applications:", error);
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: "Terjadi kesalahan saat mengambil daftar pengajuan guru",
                data: null,
            });
        }
    };

    getApplicationById = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id < 1) {
                return sendResponse({
                    res,
                    statusCode: 400,
                    success: false,
                    message: "ID pengajuan tidak valid",
                    data: null,
                });
            }

            const application = await teacherApplicationService.getApplicationById(id);
            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: "Detail pengajuan guru berhasil diambil",
                data: application,
            });
        } catch (error) {
            if (error instanceof NotFoundError) {
                return sendResponse({
                    res,
                    statusCode: 404,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            console.error("Error fetching teacher application detail:", error);
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: "Terjadi kesalahan saat mengambil detail pengajuan guru",
                data: null,
            });
        }
    };

    approveApplication = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id < 1) {
                return sendResponse({
                    res,
                    statusCode: 400,
                    success: false,
                    message: "ID pengajuan tidak valid",
                    data: null,
                });
            }

            const reviewerId = req.user?.id;
            if (!reviewerId) {
                return sendResponse({
                    res,
                    statusCode: 401,
                    success: false,
                    message: "Unauthorized",
                    data: null,
                });
            }

            const result = await teacherApplicationService.approveApplication(id, reviewerId);

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: result.emailSent
                    ? "Pengajuan guru disetujui dan email aktivasi telah dikirim"
                    : "Pengajuan guru disetujui (email aktivasi gagal dikirim)",
                data: result,
            });
        } catch (error) {
            if (error instanceof NotFoundError) {
                return sendResponse({
                    res,
                    statusCode: 404,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            if (error instanceof AppHttpError) {
                return sendResponse({
                    res,
                    statusCode: error.statusCode,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            console.error("Error approving teacher application:", error);
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: "Terjadi kesalahan saat menyetujui pengajuan guru",
                data: null,
            });
        }
    };

    resendActivation = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id < 1) {
                return sendResponse({
                    res,
                    statusCode: 400,
                    success: false,
                    message: "ID pengajuan tidak valid",
                    data: null,
                });
            }

            const result = await teacherApplicationService.resendActivation(id);

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: "Tautan aktivasi akun guru berhasil dikirim ulang",
                data: result,
            });
        } catch (error) {
            if (error instanceof NotFoundError) {
                return sendResponse({
                    res,
                    statusCode: 404,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            if (error instanceof AppHttpError) {
                return sendResponse({
                    res,
                    statusCode: error.statusCode,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            console.error("Error resending teacher activation:", error);
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: "Terjadi kesalahan saat mengirim ulang tautan aktivasi",
                data: null,
            });
        }
    };

    rejectApplication = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id) || id < 1) {
                return sendResponse({
                    res,
                    statusCode: 400,
                    success: false,
                    message: "ID pengajuan tidak valid",
                    data: null,
                });
            }

            const reviewerId = req.user?.id;
            if (!reviewerId) {
                return sendResponse({
                    res,
                    statusCode: 401,
                    success: false,
                    message: "Unauthorized",
                    data: null,
                });
            }

            const body = req.body as RejectTeacherApplicationDTO;
            const reason = body.rejectionReason ?? body.reason ?? null;

            const result = await teacherApplicationService.rejectApplication(
                id,
                reviewerId,
                reason
            );

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: result.emailSent
                    ? "Pengajuan guru telah ditolak dan email pemberitahuan dikirim"
                    : "Pengajuan guru telah ditolak (email pemberitahuan gagal dikirim)",
                data: result,
            });
        } catch (error) {
            if (error instanceof NotFoundError) {
                return sendResponse({
                    res,
                    statusCode: 404,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            if (error instanceof AppHttpError) {
                return sendResponse({
                    res,
                    statusCode: error.statusCode,
                    success: false,
                    message: error.message,
                    data: null,
                });
            }
            console.error("Error rejecting teacher application:", error);
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: "Terjadi kesalahan saat menolak pengajuan guru",
                data: null,
            });
        }
    };
}

export default new TeacherApplicationController();
