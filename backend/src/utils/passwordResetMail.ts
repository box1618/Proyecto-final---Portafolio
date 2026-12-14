import nodemailer from 'nodemailer';
import type { getPasswordResetConfig } from '../conf/env';

type Configuration = NonNullable<ReturnType<typeof getPasswordResetConfig>>;

//esta funcion manda el correo con el enlace para recuperar la contraseña
export async function sendPasswordResetMail(config: Configuration, to: string, link: URL) {
  const message = {
    from: config.from,
    to,
    subject: 'Restablece tu contraseña de Artfolio',
    text: `Abre este enlace para restablecer tu contraseña de Artfolio. Vence en 30 minutos y solo se puede usar una vez.\n\n${link.href}\n\nSi no solicitaste el cambio, ignora este correo.`
  };

  if (config.provider === 'smtp') {
    const { smtp } = config;
    const secure = smtp.protocol === 'smtps:';
    const host = smtp.hostname.replace(/^\[|\]$/g, '');
    const localDevelopment = process.env.NODE_ENV !== 'production' && ['127.0.0.1', 'localhost', '::1'].includes(host);
    const transport = nodemailer.createTransport({
      host,
      port: smtp.port ? Number(smtp.port) : secure ? 465 : 587,
      secure,
      requireTLS: !secure && !localDevelopment,
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 10000,
      ...(smtp.username ? { auth: { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } } : {})
    });
    await transport.sendMail(message);
    return;
  }

  const delivery = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...message, to: [to] }),
    signal: AbortSignal.timeout(7500)
  });
  if (!delivery.ok) throw new Error(`El servicio de correo devolvió HTTP ${delivery.status}.`);
}
