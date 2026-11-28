import { body } from 'express-validator';
import { PASSWORD_PATTERN } from '../utils/password.util';

export const registerValidator = [
  body('name').isString().trim().notEmpty().isLength({ max: 50 })
    .withMessage('El nombre es obligatorio y debe tener máximo 50 caracteres.'),
  body('email').isString().trim().isEmail().isLength({ max: 254 })
    .withMessage('Ingresa un correo electrónico válido.'),
  body('password').isString().matches(PASSWORD_PATTERN)
    .withMessage('La contraseña debe tener entre 8 y 128 caracteres, una mayúscula, una minúscula y un número.'),
  body('repeatPassword').custom((value, { req }) => value === req.body.password)
    .withMessage('Las contraseñas no coinciden.'),
  body('birthDate').isString().matches(/^\d{4}-\d{2}-\d{2}$/)
    .withMessage('Debes indicar una fecha válida y ser mayor de 18 años.')
];

export const loginValidator = [
  body('email').isString().trim().isEmail().withMessage('Ingresa un correo y contraseña válidos.'),
  body('password').isString().notEmpty().withMessage('Ingresa un correo y contraseña válidos.')
];
