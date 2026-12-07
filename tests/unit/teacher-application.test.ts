import "dotenv/config";
import request from "supertest";
import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import app from "../../src/index";
import prisma from "../../src/database";
import * as emailHelper from "../../src/api/v1/helpers/email";

describe("Teacher Application & Admin Approval Flow", () => {
    let adminId: string;
    let studentId: string;
    let adminToken: string;
    let studentToken: string;

    const existingStudentEmail = "ta_test_existing_student@sekolahalam.co";
    const applicantEmail = "ab@sekolahalam.co"; // short prefix (2 chars) to also test >=4 char username generation

    let approvalEmailSpy: jest.SpyInstance;
    let rejectionEmailSpy: jest.SpyInstance;

    beforeAll(async () => {
        const [adminRole, teacherRole, studentRole] = await Promise.all([
            prisma.role.upsert({ where: { name: "Admin" }, update: {}, create: { name: "Admin" } }),
            prisma.role.upsert({ where: { name: "Teacher" }, update: {}, create: { name: "Teacher" } }),
            prisma.role.upsert({ where: { name: "Student" }, update: {}, create: { name: "Student" } }),
        ]);
        void teacherRole;

        // Clean up any leftover test data
        await prisma.teacherApplication.deleteMany({
            where: { email: { in: [existingStudentEmail, applicantEmail] } },
        });
        await prisma.user.deleteMany({
            where: {
                email: {
                    in: [
                        "ta_test_admin@sekolahalam.co",
                        existingStudentEmail,
                        applicantEmail,
                    ],
                },
            },
        });

        const hashedPassword = await bcrypt.hash("AdminPass123!", 10);

        const adminUser = await prisma.user.create({
            data: {
                email: "ta_test_admin@sekolahalam.co",
                username: "ta_test_admin",
                name: "Admin Penguji",
                password: hashedPassword,
                profileImage: "https://ui-avatars.com/api/?name=Admin",
                roleId: adminRole.id,
                verified_at: new Date(),
            },
        });

        const studentUser = await prisma.user.create({
            data: {
                email: existingStudentEmail,
                username: "ta_test_student",
                name: "Siswa Terdaftar",
                password: hashedPassword,
                profileImage: "https://ui-avatars.com/api/?name=Siswa",
                roleId: studentRole.id,
                verified_at: new Date(),
            },
        });

        adminId = adminUser.id;
        studentId = studentUser.id;
        adminToken = jwt.sign({ user_id: adminId }, process.env.JWT_SECRET ?? "", { expiresIn: "1h" });
        studentToken = jwt.sign({ user_id: studentId }, process.env.JWT_SECRET ?? "", { expiresIn: "1h" });

        approvalEmailSpy = jest
            .spyOn(emailHelper, "sendTeacherApprovalEmail")
            .mockResolvedValue(undefined);
        rejectionEmailSpy = jest
            .spyOn(emailHelper, "sendTeacherRejectionEmail")
            .mockResolvedValue(undefined);
    });

    afterAll(async () => {
        approvalEmailSpy.mockRestore();
        rejectionEmailSpy.mockRestore();

        await prisma.teacherApplication.deleteMany({
            where: { email: { in: [existingStudentEmail, applicantEmail] } },
        });
        await prisma.user.deleteMany({
            where: {
                email: {
                    in: [
                        "ta_test_admin@sekolahalam.co",
                        existingStudentEmail,
                        applicantEmail,
                    ],
                },
            },
        });
    });

    it("validates form fields on POST /api/v1/public/teacher-applications", async () => {
        const res = await request(app)
            .post("/api/v1/public/teacher-applications")
            .send({
                name: "A",
                email: "bukan-email",
                phone: "123",
                expertise: "",
                motivation: "pendek",
            });

        expect(res.status).toBe(400);
        expect(res.body.success).toBe(false);
        expect(res.body.errors).toBeDefined();
    });

    it("rejects submission if email already belongs to an existing User", async () => {
        const res = await request(app)
            .post("/api/v1/public/teacher-applications")
            .send({
                name: "Calon Guru Bentrok",
                email: existingStudentEmail,
                phone: "081234567890",
                expertise: "Pertanian Organik",
                motivation: "Saya ingin berbagi ilmu pertanian organik kepada siswa Sekolah Alam.",
            });

        expect(res.status).toBe(409);
        expect(res.body.success).toBe(false);
    });

    let firstApplicationId: number;

    it("creates PENDING application and blocks duplicate PENDING submission", async () => {
        const payload = {
            name: "Budi Santoso",
            email: applicantEmail,
            phone: "+62 812-3456-7890",
            expertise: "Sains Alam & Ekologi",
            motivation: "Saya berpengalaman 5 tahun mengajar sains berbasis proyek di alam terbuka.",
        };

        const createRes = await request(app)
            .post("/api/v1/public/teacher-applications")
            .send(payload);

        expect(createRes.status).toBe(201);
        expect(createRes.body.success).toBe(true);
        expect(createRes.body.data.status).toBe("PENDING");
        firstApplicationId = createRes.body.data.id;

        const duplicateRes = await request(app)
            .post("/api/v1/public/teacher-applications")
            .send(payload);

        expect(duplicateRes.status).toBe(409);
        expect(duplicateRes.body.success).toBe(false);
    });

    it("enforces Admin role on /api/v1/teachers/applications endpoints", async () => {
        const unauthRes = await request(app).get("/api/v1/teachers/applications");
        expect(unauthRes.status).toBe(401);

        const studentRes = await request(app)
            .get("/api/v1/teachers/applications")
            .set("Authorization", `Bearer ${studentToken}`);
        expect(studentRes.status).toBe(404); // verifyRole returns 404 for unauthorized roles

        const adminListRes = await request(app)
            .get("/api/v1/teachers/applications?status=PENDING&search=Budi")
            .set("Authorization", `Bearer ${adminToken}`);
        expect(adminListRes.status).toBe(200);
        expect(adminListRes.body.success).toBe(true);
        expect(Array.isArray(adminListRes.body.data)).toBe(true);
        expect(adminListRes.body.data.some((item: { id: number }) => item.id === firstApplicationId)).toBe(true);

        const detailRes = await request(app)
            .get(`/api/v1/teachers/applications/${firstApplicationId}`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(detailRes.status).toBe(200);
        expect(detailRes.body.data.email).toBe(applicantEmail);
    });

    let secondApplicationId: number;

    it("allows Admin to REJECT an application and lets the applicant re-apply afterwards", async () => {
        rejectionEmailSpy.mockClear();

        const rejectRes = await request(app)
            .patch(`/api/v1/teachers/applications/${firstApplicationId}/reject`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({
                rejectionReason: "Mohon sertakan pengalaman mengajar yang lebih spesifik.",
            });

        expect(rejectRes.status).toBe(200);
        expect(rejectRes.body.data.application.status).toBe("REJECTED");
        expect(rejectRes.body.data.application.rejectionReason).toBe(
            "Mohon sertakan pengalaman mengajar yang lebih spesifik."
        );
        expect(rejectionEmailSpy).toHaveBeenCalledTimes(1);
        expect(rejectionEmailSpy).toHaveBeenCalledWith({
            email: applicantEmail,
            name: "Budi Santoso",
            rejectionReason: "Mohon sertakan pengalaman mengajar yang lebih spesifik.",
        });

        // Re-apply with the same email after REJECTED
        const reapplyRes = await request(app)
            .post("/api/v1/public/teacher-applications")
            .send({
                name: "Budi Santoso",
                email: applicantEmail,
                phone: "081234567890",
                expertise: "Sains Alam, Ekologi, dan Konservasi Air",
                motivation:
                    "Saya telah membimbing klub ekologi selama 5 tahun dan menyusun modul praktikum lapangan.",
            });

        expect(reapplyRes.status).toBe(201);
        expect(reapplyRes.body.data.status).toBe("PENDING");
        secondApplicationId = reapplyRes.body.data.id;
        expect(secondApplicationId).not.toBe(firstApplicationId);
    });

    it("allows Admin to APPROVE an application, creates Teacher + 7-day set-password link, and completes password setup", async () => {
        approvalEmailSpy.mockClear();

        const approveRes = await request(app)
            .patch(`/api/v1/teachers/applications/${secondApplicationId}/approve`)
            .set("Authorization", `Bearer ${adminToken}`);

        expect(approveRes.status).toBe(200);
        expect(approveRes.body.success).toBe(true);
        expect(approveRes.body.data.application.status).toBe("APPROVED");
        expect(approveRes.body.data.application.createdUser).toBeDefined();

        const createdTeacher = approveRes.body.data.application.createdUser;
        expect(createdTeacher.email).toBe(applicantEmail);
        expect(createdTeacher.username.length).toBeGreaterThanOrEqual(4);

        // Check email spy & extract activation token from URL
        expect(approvalEmailSpy).toHaveBeenCalledTimes(1);
        const emailArgs = approvalEmailSpy.mock.calls[0][0] as {
            email: string;
            name: string;
            username: string;
            setPasswordUrl: string;
        };
        expect(emailArgs.email).toBe(applicantEmail);
        expect(emailArgs.setPasswordUrl).toContain("/reset-password?token=");

        const parsedUrl = new URL(emailArgs.setPasswordUrl);
        const activationToken = parsedUrl.searchParams.get("token");
        expect(activationToken).toBeTruthy();

        // Verify token TTL in DB is ~7 days (> 6 days from now)
        const tokenRecord = await prisma.reset_Token.findUnique({
            where: { token: activationToken! },
        });
        expect(tokenRecord).not.toBeNull();
        expect(tokenRecord!.expiresAt).not.toBeNull();
        const sixDaysFromNow = Date.now() + 6 * 24 * 60 * 60 * 1000;
        expect(tokenRecord!.expiresAt!.getTime()).toBeGreaterThan(sixDaysFromNow);

        // Teacher sets password using the link token
        const newTeacherPassword = "GuruBaruPassword123!";
        const setPwRes = await request(app)
            .patch("/api/v1/reset-password")
            .send({
                reset_token: activationToken,
                newPassword: newTeacherPassword,
                confirmPassword: newTeacherPassword,
            });
        expect(setPwRes.status).toBe(200);
        expect(setPwRes.body.success).toBe(true);

        // Token should be single-use (consumed after reset)
        const replayRes = await request(app)
            .patch("/api/v1/reset-password")
            .send({
                reset_token: activationToken,
                newPassword: "AnotherPassword123!",
                confirmPassword: "AnotherPassword123!",
            });
        expect(replayRes.status).toBe(400);

        // Teacher can now log in with their new password and generated username
        const loginRes = await request(app)
            .post("/api/v1/login")
            .send({
                usernameoremail: createdTeacher.username,
                password: newTeacherPassword,
            });
        expect(loginRes.status).toBe(200);
        expect(loginRes.body.data.role).toBe("Teacher");
        expect(loginRes.body.data.token).toBeTruthy();
    });

    it("resends activation link for APPROVED applications, invalidating previous tokens", async () => {
        // REJECTED application cannot be resent
        const rejectedRes = await request(app)
            .post(`/api/v1/teachers/applications/${firstApplicationId}/resend-activation`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(rejectedRes.status).toBe(400);

        // Non-admin is blocked
        const studentRes = await request(app)
            .post(`/api/v1/teachers/applications/${secondApplicationId}/resend-activation`)
            .set("Authorization", `Bearer ${studentToken}`);
        expect(studentRes.status).toBe(404);

        const getTokenFromLastEmail = () => {
            const calls = approvalEmailSpy.mock.calls;
            const args = calls[calls.length - 1][0] as { setPasswordUrl: string; isResend?: boolean };
            return {
                token: new URL(args.setPasswordUrl).searchParams.get("token")!,
                isResend: args.isResend,
            };
        };

        // First resend
        approvalEmailSpy.mockClear();
        const firstResend = await request(app)
            .post(`/api/v1/teachers/applications/${secondApplicationId}/resend-activation`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(firstResend.status).toBe(200);
        expect(firstResend.body.success).toBe(true);
        expect(approvalEmailSpy).toHaveBeenCalledTimes(1);
        const first = getTokenFromLastEmail();
        expect(first.isResend).toBe(true);

        // Second resend invalidates the first token
        const secondResend = await request(app)
            .post(`/api/v1/teachers/applications/${secondApplicationId}/resend-activation`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(secondResend.status).toBe(200);
        const second = getTokenFromLastEmail();
        expect(second.token).not.toBe(first.token);

        const oldTokenRecord = await prisma.reset_Token.findUnique({ where: { token: first.token } });
        expect(oldTokenRecord).toBeNull();

        const oldTokenRes = await request(app)
            .patch("/api/v1/reset-password")
            .send({
                reset_token: first.token,
                newPassword: "ResentPassword123!",
                confirmPassword: "ResentPassword123!",
            });
        expect(oldTokenRes.status).toBe(400);

        const newTokenRes = await request(app)
            .patch("/api/v1/reset-password")
            .send({
                reset_token: second.token,
                newPassword: "ResentPassword123!",
                confirmPassword: "ResentPassword123!",
            });
        expect(newTokenRes.status).toBe(200);
    });

    it("returns 502 when SMTP fails during resend", async () => {
        approvalEmailSpy.mockRejectedValueOnce(new Error("SMTP down"));
        const res = await request(app)
            .post(`/api/v1/teachers/applications/${secondApplicationId}/resend-activation`)
            .set("Authorization", `Bearer ${adminToken}`);
        expect(res.status).toBe(502);
        expect(res.body.success).toBe(false);
    });

    it("escapes HTML special characters in email content", () => {
        expect(emailHelper.escapeHtml(`<script>alert("x")</script> & 'y'`)).toBe(
            "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;y&#39;"
        );
        expect(emailHelper.escapeHtml(null)).toBe("");
        expect(emailHelper.escapeHtml(undefined)).toBe("");
    });
});
