import nodemailer from 'nodemailer';
import { getEnv } from '../config/env.js';
import { getLogger } from '../config/logger.js';

export async function sendMail({ to, subject, text, html }) {
  const env = getEnv();
  const logger = getLogger();

  if (!env.SMTP_HOST || !env.SMTP_FROM) {
    // When SMTP is not configured, log delivery notice without exposing secrets in production
    if (env.NODE_ENV !== 'production') {
      logger.info({ to, subject }, 'SMTP not configured; local dev mail delivery simulated');
    } else {
      logger.warn({ to, subject }, 'SMTP not configured; administrator-assisted recovery required');
    }
    return { delivered: false, mode: 'ADMIN_ASSISTED' };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to,
    subject,
    text,
    html,
  });

  return { delivered: true, mode: 'SMTP' };
}
