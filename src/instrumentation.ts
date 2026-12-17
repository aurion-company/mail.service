export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startEmailQueueWorker } = await import("@/lib/queue-worker");
    startEmailQueueWorker();
  }
}
