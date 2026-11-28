import bcrypt from 'bcrypt';

// 8-128 caracteres con al menos una minúscula, una mayúscula y un número (misma regla que el repo del profesor)
export const PASSWORD_PATTERN = /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z]).{8,128}$/;

function saltRounds(): number {
  const configured = Number(process.env.BCRYPT_SALT_ROUNDS || 10);
  return Number.isInteger(configured) && configured >= 10 && configured <= 15 ? configured : 10;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, saltRounds());
}

export async function comparePassword(password: string, hashedPassword: string): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword);
}
