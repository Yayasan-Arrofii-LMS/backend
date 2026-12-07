import { z } from "zod";

const phoneRegex = /^[0-9+\-\s()]{8,20}$/;

export const createTeacherApplicationSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Nama lengkap minimal 2 karakter")
        .max(100, "Nama lengkap maksimal 100 karakter"),
    email: z
        .string()
        .trim()
        .email("Format email tidak valid")
        .transform((val) => val.toLowerCase()),
    phone: z
        .string()
        .trim()
        .min(1, "Nomor telepon/WhatsApp wajib diisi")
        .refine(
            (val) => {
                const digitsOnly = val.replace(/\D/g, "");
                return phoneRegex.test(val) && digitsOnly.length >= 8 && digitsOnly.length <= 16;
            },
            { message: "Nomor telepon tidak valid. Masukkan 8-16 digit nomor telepon yang benar" }
        ),
    expertise: z
        .string()
        .trim()
        .min(2, "Keahlian yang akan diajarkan wajib diisi")
        .max(255, "Keahlian maksimal 255 karakter"),
    motivation: z
        .string()
        .trim()
        .min(10, "Alasan mengajukan diri minimal 10 karakter")
        .max(3000, "Alasan mengajukan diri maksimal 3000 karakter"),
});

export const rejectTeacherApplicationSchema = z.object({
    reason: z
        .string()
        .trim()
        .max(500, "Alasan penolakan maksimal 500 karakter")
        .nullable()
        .optional(),
    rejectionReason: z
        .string()
        .trim()
        .max(500, "Alasan penolakan maksimal 500 karakter")
        .nullable()
        .optional(),
});

export type CreateTeacherApplicationDTO = z.infer<typeof createTeacherApplicationSchema>;
export type RejectTeacherApplicationDTO = z.infer<typeof rejectTeacherApplicationSchema>;
