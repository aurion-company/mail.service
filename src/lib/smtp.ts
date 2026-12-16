import nodemailer from "nodemailer";

export interface SendMailInput {
  from: string;
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  replyTo?: string;
  subject: string;
  html?: string;
  text?: string;
}

export async function sendViaStalwartSmtp(input: SendMailInput): Promise<{
  sent: boolean;
  messageId?: string;
  error?: string;
}> {
  const host = (process.env.STALWART_HOST || "").trim();
  const port = Number(process.env.STALWART_SMTP_PORT || 465);
  const user = (process.env.STALWART_SMTP_USER || "").trim();
  const pass = (process.env.STALWART_SMTP_PASS || "").trim();

  if (!host || !user || !pass || pass === "change_me") {
    return {
      sent: false,
      error: "Credenciais SMTP do Stalwart não configuradas no ambiente.",
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
      tls: {
        rejectUnauthorized: false,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
    });

    const info = await transporter.sendMail({
      from: input.from,
      to: input.to,
      cc: input.cc,
      bcc: input.bcc,
      replyTo: input.replyTo,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });

    return {
      sent: true,
      messageId: info.messageId,
    };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Erro ao enviar via SMTP Stalwart",
    };
  }
}
