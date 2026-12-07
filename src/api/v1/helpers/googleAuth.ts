import { OAuth2Client } from "google-auth-library";

export interface GoogleTokenPayload {
    googleId: string;
    email: string;
    name: string;
    picture?: string;
    emailVerified: boolean;
}

export async function verifyGoogleIdToken(idToken: string): Promise<GoogleTokenPayload> {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
        throw new Error("Konfigurasi GOOGLE_CLIENT_ID belum diatur di server");
    }

    const client = new OAuth2Client(clientId);
    let ticket;
    try {
        ticket = await client.verifyIdToken({
            idToken,
            audience: clientId,
        });
    } catch {
        throw new Error("Token Google tidak valid atau sudah kedaluwarsa");
    }

    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
        throw new Error("Payload akun Google tidak lengkap");
    }

    if (!payload.email_verified) {
        throw new Error("Email akun Google belum terverifikasi");
    }

    return {
        googleId: payload.sub,
        email: payload.email.toLowerCase().trim(),
        name: payload.name?.trim() || payload.email.split("@")[0],
        picture: payload.picture,
        emailVerified: Boolean(payload.email_verified),
    };
}
