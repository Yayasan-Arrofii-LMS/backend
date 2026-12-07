import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { AuthService } from '../services/auth.service';
import { sendResponse } from '../helpers/baseResponse';
import { JwtPayload } from '../types/auth.type';
import { registerUserDto } from '../schemas/auth.schema';
import roleRepository from '../repositories/role.repository';
import tokenService from '../services/token.service';

export class AuthController {
    private authService: AuthService;

    constructor() {
        this.authService = new AuthService();
    }

    login = async (req: Request, res: Response) => {
        try {
            const { usernameoremail, password } = req.body;
            const { user, isSameCredentials } = await this.authService.login(usernameoremail, password);


            const payload: JwtPayload = { user_id: user.id };
            const token = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: '24h' });
            const role = await roleRepository.findRoleById(user.roleId);
            if (isSameCredentials) {
                const resetToken = (await tokenService.generateToken({ userId: user.id })).token;

                return sendResponse({
                    res,
                    statusCode: 200,
                    success: true,
                    message: 'Login successful, please update your password',
                    data: { resetToken },
                });
            }

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'Login successful',
                data: {
                    token,
                    role: role?.name || null,
                    username: user.username,
                    email: user.email,
                    name: user.name,
                },
            });
        } catch (error: any) {
            console.log(error)
            return sendResponse({
                res,
                statusCode: 401,
                success: false,
                message: error.message || 'Invalid credentials',
                data: null,
            });
        }
    };

    googleLogin = async (req: Request, res: Response) => {
        try {
            const rawToken = req.body.idToken || req.body.credential;
            const { user, role, isNewUser } = await this.authService.loginWithGoogle(rawToken);

            const payload: JwtPayload = { user_id: user.id };
            const token = jwt.sign(payload, process.env.JWT_SECRET!, { expiresIn: '24h' });

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: isNewUser
                    ? 'Akun berhasil dibuat dan masuk dengan Google'
                    : 'Berhasil masuk dengan Google',
                data: {
                    token,
                    role,
                    username: user.username,
                    email: user.email,
                    name: user.name,
                    isNewUser,
                },
            });
        } catch (error: any) {
            const message = error.message || 'Gagal masuk dengan Google';
            const statusCode = message.includes('GOOGLE_CLIENT_ID') ? 500 : 401;

            return sendResponse({
                res,
                statusCode,
                success: false,
                message,
                data: null,
            });
        }
    };

    forgotPassword = async (req: Request, res: Response) => {
        try {
            const { email } = req.body;
            const isSent = await this.authService.forgotPassword(email);
            if (!isSent) {
                return sendResponse({
                    res,
                    statusCode: 404,
                    success: false,
                    message: 'Invalid credentials',
                    data: null,
                });
            }

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'Password reset OTP sent',
                data: null,
            });
        } catch (error: any) {
            console.log(error)
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: 'Server error',
                data: null,

            });
        }
    };

    verifyOTP = async (req: Request, res: Response) => {
        try {
            const { email, code } = req.body;
            const token = await this.authService.verifyOTP(email, code);

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'OTP verified successfully',
                data: token ? { reset_token: token } : null,
            });
        } catch (error: any) {
            return sendResponse({
                res,
                statusCode: 400,
                success: false,
                message: error.message || 'Invalid or expired OTP',
                data: null,
            });
        }
    };

    resetPassword = async (req: Request, res: Response) => {
        try {
            const { reset_token, newPassword } = req.body;
            await this.authService.resetPassword(reset_token, newPassword);
            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'Password reset successful',
                data: null,
            });
        } catch (error: any) {
            return sendResponse({
                res,
                statusCode: 400,
                success: false,
                message: error.message || 'Invalid or expired token',
                data: null,
            });
        }
    };

    changePassword = async (req: Request, res: Response) => {
        try {
            const userId = req.user?.id;
            if (!userId) {
                return sendResponse({
                    res,
                    statusCode: 401,
                    success: false,
                    message: 'Unauthorized',
                    data: null,
                });
            }

            const { currentPassword, newPassword } = req.body;
            await this.authService.changePassword(userId, newPassword, currentPassword);

            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'Kata sandi berhasil diperbarui',
                data: null,
            });
        } catch (error: any) {
            const statusCode = error.message === 'User tidak ditemukan' ? 404 : 400;
            return sendResponse({
                res,
                statusCode,
                success: false,
                message: error.message || 'Gagal memperbarui kata sandi',
                data: null,
            });
        }
    };


    register = async (req: Request, res: Response) => {
        try {
            const user = await this.authService.register(req.body as registerUserDto);
            return sendResponse({
                res,
                statusCode: 201,
                success: true,
                message: 'User registered successfully',
                data: user,
            });
        } catch (error: any) {
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: error.message || 'Server error',
                data: null,
            });
        }
    }

    resendOTP = async (req: Request, res: Response) => {
        try {
            const { email } = req.body;
            await this.authService.resendOTP(email);
            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'OTP resent successfully',
                data: null,
            });
        } catch (error: any) {
            return sendResponse({
                res,
                statusCode: 400,
                success: false,
                message: error.message || 'User not found',
                data: null,
            });
        }
    };

    checkRole = async (req: Request, res: Response) => {
        try {
            const role = req.role;
            return sendResponse({
                res,
                statusCode: 200,
                success: true,
                message: 'User role fetched successfully',
                data: { role: role || null },
            });
        }
        catch (error: any) {
            return sendResponse({
                res,
                statusCode: 500,
                success: false,
                message: 'Server error',
                data: null,
            });
        }
    }
}
