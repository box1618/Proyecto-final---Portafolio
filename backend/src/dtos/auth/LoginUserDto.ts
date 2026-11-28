import { ValidationError } from '../../errors/ValidationError';
import { isValidEmail } from '../../utils/authValidation';

export class LoginUserDto {
  private constructor(
    public readonly email: string,
    public readonly password: string
  ) {}

  public static create(obj: unknown): LoginUserDto {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new ValidationError('Los datos de inicio de sesión no son válidos.');
    }
    const { email, password } = obj as Record<string, unknown>;

    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!isValidEmail(cleanEmail) || typeof password !== 'string' || !password) {
      throw new ValidationError('Ingresa un correo y contraseña válidos.');
    }

    return new LoginUserDto(cleanEmail, password);
  }
}
