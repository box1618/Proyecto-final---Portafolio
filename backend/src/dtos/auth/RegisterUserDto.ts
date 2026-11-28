import { ValidationError } from '../../errors/ValidationError';
import { isValidEmail, parseAdultBirthDate } from '../../utils/authValidation';
import { PASSWORD_PATTERN } from '../../utils/password.util';

// Datos de registro ya validados y normalizados. El rol nunca se toma del cliente.
export class RegisterUserDto {
  private constructor(
    public readonly name: string,
    public readonly email: string,
    public readonly password: string,
    public readonly birthDate: Date
  ) {}

  public static create(obj: unknown): RegisterUserDto {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new ValidationError('Los datos de registro no son válidos.');
    }
    const { name, email, password, repeatPassword, birthDate } = obj as Record<string, unknown>;

    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (!cleanName || cleanName.length > 50) {
      throw new ValidationError('El nombre es obligatorio y debe tener máximo 50 caracteres.');
    }

    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!isValidEmail(cleanEmail)) {
      throw new ValidationError('Ingresa un correo electrónico válido.');
    }

    if (typeof password !== 'string' || !PASSWORD_PATTERN.test(password)) {
      throw new ValidationError('La contraseña debe tener entre 8 y 128 caracteres, una mayúscula, una minúscula y un número.');
    }
    if (password !== repeatPassword) {
      throw new ValidationError('Las contraseñas no coinciden.');
    }

    const parsedBirthDate = parseAdultBirthDate(birthDate);
    if (!parsedBirthDate) {
      throw new ValidationError('Debes indicar una fecha válida y ser mayor de 18 años.');
    }

    return new RegisterUserDto(cleanName, cleanEmail, password, parsedBirthDate);
  }
}
