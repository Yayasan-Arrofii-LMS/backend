import { env } from "process";
import { NotFoundError } from "../errors/notfound.error";
import profileRepository from "../repositories/profile.repository";

interface UpdateProfileData {
    name?: string;
    username?: string;
    telp?: string;
    bio?: string;
    profileImage?: string;
    specialization?: string;
}

function formatProfileImageUrl(imagePath: string): string {
    if (!imagePath) return "";
    if (imagePath.startsWith("http://") || imagePath.startsWith("https://")) {
        return imagePath;
    }
    return `${env.APP_URL}/${imagePath.replace(/^\/+/, "")}`;
}

class ProfileService {
    async getProfile(userId: string) {
        const user = await profileRepository.getUserProfile(userId);
        if (!user) {
            throw new NotFoundError("User not found");
        }

        const profile: Record<string, unknown> = {
            id: user.id,
            email: user.email,
            username: user.username,
            name: user.name,
            profileImage: formatProfileImageUrl(user.profileImage),
            role: user.role.name,
            authProvider: user.authProvider,
            hasPassword: Boolean(user.password),
            createdAt: user.createdAt,
            updatedAt: user.updatedAt,
        };
        return profile;
    }

    async updateProfile(userId: string, data: UpdateProfileData) {
        const existingUser = await profileRepository.getUserProfile(userId);
        if (!existingUser) {
            throw new NotFoundError("User not found");
        }

        if (data.username && data.username !== existingUser.username) {
            const usernameExists = await profileRepository.checkUsernameExists(data.username, userId);
            if (usernameExists) {
                throw new Error("Username already taken");
            }
        }

        const updatedUser = await profileRepository.updateProfile(userId, {
            name: data.name,
            username: data.username,
            profileImage: data.profileImage,
        });

        const profile: Record<string, unknown> = {
            id: updatedUser.id,
            email: updatedUser.email,
            username: updatedUser.username,
            name: updatedUser.name,
            profileImage: formatProfileImageUrl(updatedUser.profileImage),
            role: updatedUser.role.name,
            authProvider: updatedUser.authProvider,
            hasPassword: Boolean(updatedUser.password),
            createdAt: updatedUser.createdAt,
            updatedAt: updatedUser.updatedAt,
        };
        return profile;
    }

    async deleteProfile(userId: string) {
        const user = await profileRepository.getUserProfile(userId);
        if (!user) {
            throw new NotFoundError("User not found");
        }

        await profileRepository.deleteProfile(userId);
        return { message: "Profile deleted successfully" };
    }
}

export default new ProfileService();
