import { Queue } from 'bullmq';

const redisUrl = process.env.REDIS_URL ?? 'redis://127.0.0.1:6379';

export const redisConnection = {
  url: redisUrl,
};

export interface AnalysisJobData {
  ticketId: string;
  userId: string;
  content: string;
}

export const analysisQueue = new Queue<AnalysisJobData>('analysis', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 1000,
    },
    removeOnComplete: true,
  },
});

export async function addAnalysisJob(data: AnalysisJobData) {
  return analysisQueue.add('analyze-ticket', data);
}