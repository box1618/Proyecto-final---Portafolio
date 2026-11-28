import type { NextFunction, Request, Response } from 'express';
import { validationResult } from 'express-validator';

// Igual que el del profesor, pero también devuelve `error` con el primer mensaje,
// que es lo que muestra el frontend.
export const validate = (req: Request, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const list = errors.array();
    return res.status(400).json({ error: list[0]?.msg, errors: list });
  }
  next();
};
