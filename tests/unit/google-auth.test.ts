import "dotenv/config";
import request from "supertest";
import bcrypt from "bcrypt";
import app from "../../src/index";
import prisma from "../../src/database";
import * as googleAuthHelper from "../../src/api/v1/helpers/googleAuth";

describe("Google OAuth Login & Auto-Registration (All Registered Roles + New Student)", () => {
    let verifyTokenSpy: jest.SpyInstance;

    const newGoogleStudentEmail = "gauth_test_newstudent@gmail.com";
    const existingStudentEmail = "gauth_test_existing_student@gmail.com";
    const existingTeacherEmail = "gauth_test_existing_teacher@gmail.com";
    const existingAdminEmail = "gauth_test_existing_admin@gmail.com";

    const testEmails = [
        newGoogleStudentEmail,
        existingStudentEmail,
        existingTeacherEmail,
        existingAdminEmail,
    ];

    beforeAll(async () => {
        const [adminRole, teacherRole, studentRole] = await Promise.all([
            prisma.role.upsert({ where: { name: "Admin" }, update: {}, create: { name: "Admin" } }),
            prisma.role.upsert({ where: { name: "Teacher" }, update: {}, create: { name: "Teacher" } }),
            prisma.role.upsert({ where: { name: "Student" }, update: {}, create: { name: "Student" } }),
        ]);

        await prisma.user.deleteMany({
            where: { email: { in: testEmails } },
        });

        const hashedPassword = await bcrypt.hash("ManualPass123!", 10);

        // 1. Existing Student (initially unverified OTP, local registration)
        await prisma.user.create({
            data: {
                email: existingStudentEmail,
                username: "gauth_existing_student",
                name: "Siswa Lama",
                password: hashedPassword,
                profileImage: "https://ui-avatars.com/api/?name=Siswa+Lama",
                roleId: studentRole.id,
                verified_at: null,
            },
        });

        // 2. Existing Teacher
        await prisma.user.create({
            data: {
                email: existingTeacherEmail,
                username: "gauth_existing_teacher",
                name: "Guru Terdaftar",
                password: hashedPassword,
                profileImage: "https://ui-avatars.com/api/?name=Guru+Terdaftar",
                roleId: teacherRole.id,
                verified_at: new Date(),
            },
        });

        // 3. Existing Admin
        await prisma.user.create({
            data: {
                email: existingAdminEmail,
                username: "gauth_existing_admin",
                name: "Admin Terdaftar",
                password: hashedPassword,
                profileImage: "https://ui-avatars.com/api/?name=Admin+Terdaftar",
                roleId: adminRole.id,
                verified_at: new Date(),
            },
        });

        verifyTokenSpy = jest.spyOn(googleAuthHelper, "verifyGoogleIdToken");
    });

    afterAll(async () => {
        verifyTokenSpy.mockRestore();
        await prisma.user.deleteMany({
            where: { email: { in: testEmails } },
        });
        await prisma.$disconnect();
    });

    it("validates payload and rejects invalid Google token", async () => {
        const emptyRes = await request(app).post("/api/v1/google").send({});
        expect(emptyRes.status).toBe(400);

        verifyTokenSpy.mockRejectedValueOnce(
            new Error("Token Google tidak valid atau sudah kedaluwarsa")
        );

        const invalidRes = await request(app)
            .post("/api/v1/google")
            .send({ idToken: "invalid-google-token" });
        expect(invalidRes.status).toBe(401);
        expect(invalidRes.body.success).toBe(false);
    });

    it("auto-registers a brand new Google user as Student and handles nullable password safely", async () => {
        verifyTokenSpy.mockResolvedValueOnce({
            googleId: "google-sub-new-student-001",
            email: newGoogleStudentEmail,
            name: "Siswa Baru Gmail",
            picture: "https://lh3.googleusercontent.com/a/test-avatar",
            emailVerified: true,
        });

        const loginRes = await request(app)
            .post("/api/v1/google")
            .send({ idToken: "valid-google-token-new-student" });

        expect(loginRes.status).toBe(200);
        expect(loginRes.body.success).toBe(true);
        expect(loginRes.body.data.role).toBe("Student");
        expect(loginRes.body.data.isNewUser).toBe(true);
        expect(loginRes.body.data.token).toBeTruthy();

        const jwtToken = loginRes.body.data.token as string;

        // Check /api/v1/profile external avatar URL & hasPassword: false
        const profileRes = await request(app)
            .get("/api/v1/profile")
            .set("Authorization", `Bearer ${jwtToken}`);

        expect(profileRes.status).toBe(200);
        expect(profileRes.body.data.profileImage).toBe(
            "https://lh3.googleusercontent.com/a/test-avatar"
        );
        expect(profileRes.body.data.authProvider).toBe("google");
        expect(profileRes.body.data.hasPassword).toBe(false);

        // Attempting manual password login while password is null returns informative 401 (no crash)
        const manualLoginAttempt = await request(app)
            .post("/api/v1/login")
            .send({
                usernameoremail: newGoogleStudentEmail,
                password: "SomePassword123!",
            });
        expect(manualLoginAttempt.status).toBe(401);
        expect(manualLoginAttempt.body.message).toContain("Google");

        // User can set a local password via /api/v1/profile/change-password and then login manually too
        const setPwRes = await request(app)
            .post("/api/v1/profile/change-password")
            .set("Authorization", `Bearer ${jwtToken}`)
            .send({
                newPassword: "MyLocalPassword123!",
                confirmPassword: "MyLocalPassword123!",
            });
        expect(setPwRes.status).toBe(200);

        const manualLoginSuccess = await request(app)
            .post("/api/v1/login")
            .send({
                usernameoremail: newGoogleStudentEmail,
                password: "MyLocalPassword123!",
            });
        expect(manualLoginSuccess.status).toBe(200);
        expect(manualLoginSuccess.body.data.role).toBe("Student");
    });

    it("auto-links and logs in existing Student, Teacher, and Admin accounts with their respective roles", async () => {
        // 1. Existing Student (also auto-verifies verified_at)
        verifyTokenSpy.mockResolvedValueOnce({
            googleId: "google-sub-existing-student-002",
            email: existingStudentEmail,
            name: "Siswa Lama",
            picture: "https://lh3.googleusercontent.com/a/student-pic",
            emailVerified: true,
        });

        const studentRes = await request(app)
            .post("/api/v1/google")
            .send({ credential: "google-credential-student" }); // tests `credential` alias

        expect(studentRes.status).toBe(200);
        expect(studentRes.body.data.role).toBe("Student");
        expect(studentRes.body.data.isNewUser).toBe(false);

        const updatedStudent = await prisma.user.findUnique({
            where: { email: existingStudentEmail },
        });
        expect(updatedStudent?.googleId).toBe("google-sub-existing-student-002");
        expect(updatedStudent?.verified_at).not.toBeNull();

        // 2. Existing Teacher (via /api/v1/auth/google alias)
        verifyTokenSpy.mockResolvedValueOnce({
            googleId: "google-sub-existing-teacher-003",
            email: existingTeacherEmail,
            name: "Guru Terdaftar",
            picture: "https://lh3.googleusercontent.com/a/teacher-pic",
            emailVerified: true,
        });

        const teacherRes = await request(app)
            .post("/api/v1/auth/google")
            .send({ idToken: "google-token-teacher" });

        expect(teacherRes.status).toBe(200);
        expect(teacherRes.body.data.role).toBe("Teacher");
        expect(teacherRes.body.data.isNewUser).toBe(false);

        // 3. Existing Admin
        verifyTokenSpy.mockResolvedValueOnce({
            googleId: "google-sub-existing-admin-004",
            email: existingAdminEmail,
            name: "Admin Terdaftar",
            picture: "https://lh3.googleusercontent.com/a/admin-pic",
            emailVerified: true,
        });

        const adminRes = await request(app)
            .post("/api/v1/google")
            .send({ idToken: "google-token-admin" });

        expect(adminRes.status).toBe(200);
        expect(adminRes.body.data.role).toBe("Admin");
        expect(adminRes.body.data.isNewUser).toBe(false);

        // 4. Rejects mismatched googleId on an already-linked email
        verifyTokenSpy.mockResolvedValueOnce({
            googleId: "different-google-sub-999",
            email: existingTeacherEmail,
            name: "Guru Terdaftar",
            emailVerified: true,
        });

        const mismatchRes = await request(app)
            .post("/api/v1/google")
            .send({ idToken: "mismatched-sub-token" });

        expect(mismatchRes.status).toBe(401);
    });
});
