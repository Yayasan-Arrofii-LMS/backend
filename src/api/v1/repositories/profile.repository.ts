import prisma from "../../../database";

const profileSelect = {
    id: true,
    email: true,
    username: true,
    name: true,
    password: true,
    authProvider: true,
    profileImage: true,
    createdAt: true,
    updatedAt: true,
    role: {
        select: {
            id: true,
            name: true,
        },
    },
};

class ProfileRepository {
    async getUserProfile(userId: string) {
        return await prisma.user.findUnique({
            where: { id: userId },
            select: profileSelect,
        });
    }

    async updateProfile(userId: string, data: {
        name?: string;
        username?: string;
        profileImage?: string;
    }) {
        const cleanData: Record<string, string> = {};
        if (data.name !== undefined) cleanData.name = data.name;
        if (data.username !== undefined) cleanData.username = data.username;
        if (data.profileImage !== undefined) cleanData.profileImage = data.profileImage;

        return await prisma.user.update({
            where: { id: userId },
            data: cleanData,
            select: profileSelect,
        });
    }

    async deleteProfile(userId: string) {
        return await prisma.user.delete({
            where: { id: userId },
        });
    }

    async checkUsernameExists(username: string, excludeUserId?: string) {
        return await prisma.user.findFirst({
            where: {
                username,
                ...(excludeUserId && { id: { not: excludeUserId } }),
            },
        });
    }
}

export default new ProfileRepository();
