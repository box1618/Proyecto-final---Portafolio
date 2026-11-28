// Forma pública de un usuario en las respuestas de autenticación. Nunca incluye passwordHash.
export class ResponseUserDto {
  private constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly email: string,
    public readonly role: string
  ) {}

  public static create(obj: unknown): ResponseUserDto {
    if (!obj || typeof obj !== 'object') {
      throw new Error('user data is required');
    }
    // En Mongoose el id es un string (ObjectId), no un número como en Sequelize
    const { id, name, email, role } = obj as Record<string, unknown>;
    if (typeof id !== 'string' || !id) throw new Error('id is required');
    if (typeof name !== 'string' || !name) throw new Error('name is required');
    if (typeof email !== 'string' || !email) throw new Error('email is required');
    if (typeof role !== 'string' || !role) throw new Error('role is required');

    return new ResponseUserDto(id, name, email, role);
  }
}
