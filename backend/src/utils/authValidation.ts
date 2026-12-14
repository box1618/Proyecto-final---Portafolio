export const PASSWORD_PATTERN = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,128}$/;
export const PASSWORD_REQUIREMENTS = 'La contraseña debe tener al menos 8 caracteres, máximo 72 bytes, una mayúscula, una minúscula y un número.';

//esta funcion revisa que la contraseña sea segura y no pase de 72 bytes (limite de bcrypt)
export function isValidNewPassword(password: string): boolean {
  return Buffer.byteLength(password, 'utf8') <= 72 && PASSWORD_PATTERN.test(password);
}

//esta funcion revisa que el correo tenga un formato valido
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

//esta funcion convierte la fecha de nacimiento y revisa que sea real y de alguien mayor de 18
export function parseAdultBirthDate(value: unknown, now = new Date()): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }

  const birthDate = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== value) {
    return null;
  }

  const latestAdultBirthDate = new Date(Date.UTC(
    now.getUTCFullYear() - 18,
    now.getUTCMonth(),
    now.getUTCDate()
  ));
  return birthDate <= latestAdultBirthDate ? birthDate : null;
}
