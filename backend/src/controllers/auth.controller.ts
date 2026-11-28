import type { Request, Response } from 'express';
import { LoginUserDto } from '../dtos/auth/LoginUserDto';
import { RegisterUserDto } from '../dtos/auth/RegisterUserDto';
import { ResponseUserDto } from '../dtos/users/ResponseUserDto';
import { ValidationError } from '../errors/ValidationError';
import { UserModel } from '../models';
import { createAuthToken } from '../utils/jwt.util';
import { comparePassword, hashPassword } from '../utils/password.util';

// Nota: los métodos no usan `this`, porque las rutas los pasan sueltos (authController.login),
// igual que en el repo del profesor.
export class AuthController {
  public async register(req: Request, res: Response) {
    try {
      const dto = RegisterUserDto.create(req.body);

      const existingUser = await UserModel.exists({ email: dto.email });
      if (existingUser) {
        return res.status(409).json({ error: 'El correo electrónico ya está registrado.' });
      }

      const passwordHash = await hashPassword(dto.password);
      const user = await UserModel.create({
        name: dto.name,
        email: dto.email,
        passwordHash,
        birthDate: dto.birthDate,
        role: 'client'
      });

      return res.status(201).json({
        message: 'Usuario registrado exitosamente.',
        user: ResponseUserDto.create(user),
        token: createAuthToken(user.id)
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message });
      }
      if (isDuplicateKeyError(error)) {
        return res.status(409).json({ error: 'El correo electrónico ya está registrado.' });
      }
      console.error('Error al registrar usuario:', error);
      return res.status(500).json({ error: 'Error en el servidor al registrar el usuario.' });
    }
  }

  public async login(req: Request, res: Response) {
    try {
      const dto = LoginUserDto.create(req.body);

      const user = await UserModel.findOne({ email: dto.email }).select('+passwordHash');
      if (!user || !(await comparePassword(dto.password, user.passwordHash))) {
        return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
      }

      return res.status(200).json({
        message: 'Inicio de sesión exitoso.',
        user: ResponseUserDto.create(user),
        token: createAuthToken(user.id)
      });
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({ error: error.message });
      }
      console.error('Error al iniciar sesión:', error);
      return res.status(500).json({ error: 'Error en el servidor al iniciar sesión.' });
    }
  }

  // Requiere AuthMiddleware.requireAuth antes
  public async me(_req: Request, res: Response) {
    try {
      const user = await UserModel.findById(res.locals.userId);
      if (!user) {
        return res.status(404).json({ error: 'No se encontró la cuenta.' });
      }
      return res.status(200).json({ user: ResponseUserDto.create(user) });
    } catch (error) {
      console.error('Error al obtener la sesión:', error);
      return res.status(500).json({ error: 'No se pudo obtener la sesión.' });
    }
  }
}

function isDuplicateKeyError(error: unknown): boolean {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 11000);
}
