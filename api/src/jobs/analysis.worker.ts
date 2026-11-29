import { Worker } from 'bullmq';
import { redisConnection, type AnalysisJobData } from './queue.js';
import { sendNotification } from '../lib/notifications.js';

export const analysisWorker = new Worker<AnalysisJobData>(
  'analysis',
  async (job) => {
    const { ticketId, userId, content } = job.data;
    console.log('Analiz basladi:', { jobId: job.id, ticketId, userId });

    const isUrgent = content.toLowerCase().includes('acil');

    await sendNotification({
      userId,
      title: isUrgent ? 'Acil Destek Talebi Alındı' : 'Talebiniz İnceleniyor',
      message: `Talep (#${ticketId}) ön analizi tamamlandı.`,
      type: 'push',
    });

    return {
      ticketId,
      urgent: isUrgent,
      charCount: content.length,
    };
  },
  {
    connection: redisConnection,
  }
);

analysisWorker.on('failed', (job, err) => {
  console.error(`Analiz isi basarisiz (jobId: ${job?.id}):`, err.message);
});