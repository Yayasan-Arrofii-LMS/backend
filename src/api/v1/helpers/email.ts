import nodemailer from 'nodemailer';

const createMailTransporter = () => {
    return nodemailer.createTransport({
        host: process.env.EMAIL_HOST,
        port: Number(process.env.EMAIL_PORT),
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
        },
    });
};

/**
 * Escape karakter spesial HTML agar input pengguna (nama, alasan, dll.)
 * tidak dapat menyisipkan markup/script ke dalam isi email.
 */
export const escapeHtml = (value: string | null | undefined): string => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

export const sendOTPEmail = async (email: string, otp: string, message: string): Promise<void> => {
    const transporter = createMailTransporter();
    const safeMessage = escapeHtml(message);
    const safeOtp = escapeHtml(otp);

    const htmlContent = `
        <div style="
            font-family: 'Segoe UI', Arial, sans-serif;
            background-color: #f7f7f7;
            padding: 30px;
            text-align: center;
        ">
            <div style="
                background-color: #ffffff;
                border-radius: 12px;
                max-width: 400px;
                margin: auto;
                padding: 20px 30px;
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            ">
                <h2 style="color: #333;">🔐 Verifikasi Akun Anda</h2>
                <p style="color: #555; font-size: 15px;">
                    ${safeMessage}
                </p>
                <div style="
                    font-size: 28px;
                    letter-spacing: 6px;
                    font-weight: bold;
                    color: #2a9d8f;
                    background-color: #e9f7f5;
                    padding: 12px 0;
                    border-radius: 8px;
                    margin: 20px 0;
                ">
                    ${safeOtp}
                </div>
                <p style="font-size: 13px; color: #777;">
                    Kode ini berlaku selama <b>5 menit</b>. Jangan bagikan kode ini kepada siapa pun.
                </p>
            </div>
            <p style="margin-top: 20px; font-size: 12px; color: #aaa;">
                © ${new Date().getFullYear()} Sekolah Alam. All rights reserved.
            </p>
        </div>
    `;

    await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: email,
        subject: '🔑 Kode OTP Anda',
        text: `${message}: ${otp}`, // fallback text jika email tidak mendukung HTML
        html: htmlContent,
    });
};

export const sendTeacherApprovalEmail = async (params: {
    email: string;
    name: string;
    username: string;
    setPasswordUrl: string;
    isResend?: boolean;
}): Promise<void> => {
    const { email, name, username, setPasswordUrl, isResend = false } = params;
    const transporter = createMailTransporter();

    const safeEmail = escapeHtml(email);
    const safeName = escapeHtml(name);
    const safeUsername = escapeHtml(username);
    const safeUrl = escapeHtml(setPasswordUrl);

    const introParagraph = isResend
        ? `Berikut kami kirimkan kembali tautan untuk mengatur kata sandi akun Guru Anda di <b>LMS Sekolah Alam</b>. Tautan yang dikirim sebelumnya sudah tidak berlaku lagi.`
        : `Pengajuan Anda untuk menjadi Guru di <b>LMS Sekolah Alam</b> telah <b>disetujui</b> oleh Admin. Akun Guru Anda kini sudah aktif dengan rincian berikut:`;

    const htmlContent = `
        <div style="
            font-family: 'Segoe UI', Arial, sans-serif;
            background-color: #f7f7f7;
            padding: 30px;
        ">
            <div style="
                background-color: #ffffff;
                border-radius: 12px;
                max-width: 520px;
                margin: auto;
                padding: 28px 32px;
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                color: #333;
            ">
                <h2 style="color: #2a9d8f; margin-top: 0;">${isResend ? 'Tautan Aktivasi Akun Guru' : 'Selamat Bergabung sebagai Guru!'}</h2>
                <p style="font-size: 15px; line-height: 1.6;">
                    Halo <b>${safeName}</b>,
                </p>
                <p style="font-size: 15px; line-height: 1.6;">
                    ${introParagraph}
                </p>
                <div style="
                    background-color: #e9f7f5;
                    border-radius: 8px;
                    padding: 14px 18px;
                    margin: 18px 0;
                    font-size: 14px;
                    line-height: 1.7;
                ">
                    <div><b>Email:</b> ${safeEmail}</div>
                    <div><b>Username:</b> ${safeUsername}</div>
                    <div><b>Role:</b> Teacher (Guru)</div>
                </div>
                <p style="font-size: 15px; line-height: 1.6;">
                    Silakan klik tombol di bawah ini untuk mengatur kata sandi akun Anda:
                </p>
                <div style="text-align: center; margin: 24px 0;">
                    <a href="${safeUrl}" style="
                        display: inline-block;
                        background-color: #2a9d8f;
                        color: #ffffff;
                        text-decoration: none;
                        font-weight: 600;
                        padding: 12px 24px;
                        border-radius: 8px;
                        font-size: 15px;
                    ">Atur Kata Sandi Akun</a>
                </div>
                <p style="font-size: 13px; color: #666; line-height: 1.5;">
                    Tautan di atas berlaku selama <b>7 hari</b> dan hanya dapat digunakan satu kali. Jika Anda menggunakan akun Google dengan alamat email ini, Anda juga dapat langsung masuk melalui tombol <b>Masuk dengan Google</b> pada halaman login.
                </p>
                <p style="font-size: 12px; color: #888; word-break: break-all;">
                    Jika tombol tidak berfungsi, salin tautan berikut ke browser Anda:<br/>
                    ${safeUrl}
                </p>
            </div>
            <p style="margin-top: 20px; text-align: center; font-size: 12px; color: #aaa;">
                © ${new Date().getFullYear()} Sekolah Alam. All rights reserved.
            </p>
        </div>
    `;

    const textContent = isResend
        ? `Halo ${name},\n\nBerikut tautan baru untuk mengatur kata sandi akun Guru Anda di LMS Sekolah Alam (berlaku 7 hari, sekali pakai):\n${setPasswordUrl}\n\nEmail: ${email}\nUsername: ${username}\n\nTautan sebelumnya sudah tidak berlaku.`
        : `Halo ${name},\n\nPengajuan Anda sebagai Guru di LMS Sekolah Alam telah disetujui.\nEmail: ${email}\nUsername: ${username}\n\nSilakan atur kata sandi Anda melalui tautan berikut (berlaku 7 hari):\n${setPasswordUrl}\n\nJika Anda menggunakan akun Google dengan email ini, Anda juga dapat langsung masuk dengan tombol Masuk dengan Google.`;

    await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: email,
        subject: isResend
            ? 'Tautan Aktivasi Akun Guru - LMS Sekolah Alam'
            : 'Pengajuan Guru Disetujui - LMS Sekolah Alam',
        text: textContent,
        html: htmlContent,
    });
};

export const sendTeacherRejectionEmail = async (params: {
    email: string;
    name: string;
    rejectionReason?: string | null;
}): Promise<void> => {
    const { email, name, rejectionReason } = params;
    const transporter = createMailTransporter();

    const safeName = escapeHtml(name);
    // Escape lalu pertahankan baris baru agar format alasan tetap rapi
    const safeReason = escapeHtml(rejectionReason).replace(/\r?\n/g, '<br/>');

    const reasonSectionHtml = rejectionReason
        ? `
            <div style="
                background-color: #fff5f5;
                border-left: 4px solid #e63946;
                border-radius: 6px;
                padding: 12px 16px;
                margin: 18px 0;
                font-size: 14px;
                color: #444;
            ">
                <b>Catatan dari Admin:</b><br/>
                ${safeReason}
            </div>
        `
        : '';

    const htmlContent = `
        <div style="
            font-family: 'Segoe UI', Arial, sans-serif;
            background-color: #f7f7f7;
            padding: 30px;
        ">
            <div style="
                background-color: #ffffff;
                border-radius: 12px;
                max-width: 520px;
                margin: auto;
                padding: 28px 32px;
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
                color: #333;
            ">
                <h2 style="color: #333; margin-top: 0;">Pembaruan Status Pengajuan Guru</h2>
                <p style="font-size: 15px; line-height: 1.6;">
                    Halo <b>${safeName}</b>,
                </p>
                <p style="font-size: 15px; line-height: 1.6;">
                    Terima kasih atas minat dan antusiasme Anda untuk berkontribusi sebagai Guru di <b>LMS Sekolah Alam</b>. Setelah meninjau pengajuan Anda, mohon maaf saat ini kami belum dapat menyetujui pengajuan tersebut.
                </p>
                ${reasonSectionHtml}
                <p style="font-size: 14px; color: #555; line-height: 1.6;">
                    Anda tetap dapat mengajukan kembali pendaftaran di kesempatan berikutnya setelah melengkapi informasi yang diperlukan.
                </p>
            </div>
            <p style="margin-top: 20px; text-align: center; font-size: 12px; color: #aaa;">
                © ${new Date().getFullYear()} Sekolah Alam. All rights reserved.
            </p>
        </div>
    `;

    const textContent = `Halo ${name},\n\nTerima kasih atas pengajuan Anda untuk menjadi Guru di LMS Sekolah Alam. Mohon maaf, saat ini pengajuan Anda belum dapat disetujui.${rejectionReason ? `\n\nCatatan Admin: ${rejectionReason}` : ''}\n\nAnda dapat mengajukan kembali di kesempatan berikutnya.`;

    await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: email,
        subject: 'Status Pengajuan Guru - LMS Sekolah Alam',
        text: textContent,
        html: htmlContent,
    });
};
