import { Queue } from "bullmq";
import IORedis from "ioredis";

export interface OutgoingEmailJob {
  logId: string;
  from: string;
  to: string | string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  systemName: string;
}

let connection: IORedis | null = null;
let emailQueue: Queue<OutgoingEmailJob> | null = null;

export function getRedisConnection(): IORedis | null {
  if (!process.env.REDIS_URL) return null;
  if (!connection) {
    connection = new IORedis(process.env.REDIS_URL, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      retryStrategy: (times) => (times > 2 ? null : Math.min(times * 200, 1000)),
    });
    connection.on("error", () => {
      // Silencia erros de conexão em modo offline/demo sem Redis rodando
    });
  }
  return connection;
}

export async function enqueueEmail(job: OutgoingEmailJob): Promise<{ queued: boolean; jobId?: string }> {
  try {
    const conn = getRedisConnection();
    if (!conn) return { queued: false };
    if (conn.status === "wait") {
      await conn.connect();
    }
    if (!emailQueue) {
      emailQueue = new Queue<OutgoingEmailJob>("outgoing-emails", {
        connection: conn,
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: 500,
          removeOnFail: 1000,
        },
      });
    }
    const added = await emailQueue.add("send-email", job, { jobId: job.logId });
    return { queued: true, jobId: added.id };
  } catch {
    return { queued: false };
  }
}
