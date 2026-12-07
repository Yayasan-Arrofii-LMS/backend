import { Prisma, TeacherApplicationStatus } from "@prisma/client";
import prisma from "../../../database";
import { CreateTeacherApplicationDTO } from "../schemas/teacherApplication.schema";

const applicationInclude = {
    reviewedBy: {
        select: {
            id: true,
            name: true,
            email: true,
            username: true,
        },
    },
    createdUser: {
        select: {
            id: true,
            name: true,
            email: true,
            username: true,
            profileImage: true,
        },
    },
};

class TeacherApplicationRepository {
    async create(data: CreateTeacherApplicationDTO) {
        return await prisma.teacherApplication.create({
            data: {
                name: data.name,
                email: data.email,
                phone: data.phone,
                expertise: data.expertise,
                motivation: data.motivation,
                status: TeacherApplicationStatus.PENDING,
            },
        });
    }

    async findById(id: number) {
        return await prisma.teacherApplication.findUnique({
            where: { id },
            include: applicationInclude,
        });
    }

    async findPendingByEmail(email: string) {
        return await prisma.teacherApplication.findFirst({
            where: {
                email: email.toLowerCase().trim(),
                status: TeacherApplicationStatus.PENDING,
            },
        });
    }

    async findAll(params: {
        page: number;
        limit: number;
        search?: string;
        status?: TeacherApplicationStatus;
    }) {
        const { page, limit, search, status } = params;
        const where: Prisma.TeacherApplicationWhereInput = {
            ...(status ? { status } : {}),
            ...(search
                ? {
                      OR: [
                          { name: { contains: search } },
                          { email: { contains: search } },
                          { phone: { contains: search } },
                          { expertise: { contains: search } },
                      ],
                  }
                : {}),
        };

        const [items, total] = await Promise.all([
            prisma.teacherApplication.findMany({
                where,
                take: limit,
                skip: page > 0 ? (page - 1) * limit : 0,
                orderBy: { createdAt: "desc" },
                include: applicationInclude,
            }),
            prisma.teacherApplication.count({ where }),
        ]);

        return { items, total };
    }

    async update(
        id: number,
        data: Prisma.TeacherApplicationUncheckedUpdateInput,
        tx?: Prisma.TransactionClient
    ) {
        const db = tx ?? prisma;
        return await db.teacherApplication.update({
            where: { id },
            data,
            include: applicationInclude,
        });
    }
}

export default new TeacherApplicationRepository();
