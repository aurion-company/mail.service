import { Worker } from "bullmq";
import IORedis from "ioredis";
import nodemailer from "nodemailer";
import { PrismaClient } from "@prisma/client";
import type { OutgoingEmailJob } from "../lib/queue";

const prisma = new PrismaClient();

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const connection = new IORedis(redisUrl, {
  maxRetriesPerRequest: null,
});

const transporter = nodemailer.createTransport({
  host: process.env.STALWART_HOST || "127.0.0.1",
  port: Number(process.env.STALWART_SMTP_PORT || 587),
  secure: Number(process.env.STALWART_SMTP_PORT) === 465,
  auth:
    process.env.STALWART_SMTP_USER && process.env.STALWART_SMTP_PASS
      ? {
          user: process.env.STALWART_SMTP_USER,
          pass: process.env.STALWART_SMTP_PASS,
        }
      : undefined,
  tls: {
    rejectUnauthorized: false,
  },
});

const worker = new Worker<OutgoingEmailJob>(
  "outgoing-emails",
  async (job) => {
    const { logId, from, to, cc, bcc, subject, html, text, replyTo } = job.data;

    try {
      const info = await transporter.sendMail({
        from,
        to,
        cc,
        bcc,
        replyTo,
        subject,
        html,
        text,
      });

      await prisma.emailLog.update({
        where: { id: logId },
        data: {
          status: "SENT",
          messageId: info.messageId,
          attempts: job.attemptsMade + 1,
          errorMsg: null,
        },
      });

      return { messageId: info.messageId };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro desconhecido no envio SMTP";
      const isFinalAttempt = job.attemptsMade + 1 >= (job.opts.attempts || 3);

      await prisma.emailLog.update({
        where: { id: logId },
        data: {
          status: isFinalAttempt ? "FAILED" : "QUEUED",
          attempts: job.attemptsMade + 1,
          errorMsg: message,
        },
      });

      throw err;
    }
  },
  {
    connection,
    concurrency: 5,
    limiter: {
      max: 20,
      duration: 1000, // máximo 20 e-mails/segundo para proteger reputação do IP
    },
  }
);

worker.on("completed", (job) => {
  console.log(`[MailHub Worker] Job ${job.id} enviado com sucesso.`);
});

worker.on("failed", (job, err) => {
  console.error(`[MailHub Worker] Job ${job?.id} falhou:`, err.message);
});

console.log("[MailHub Worker] Iniciado e aguardando fila 'outgoing-emails'...");
