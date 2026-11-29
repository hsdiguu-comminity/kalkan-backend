export type NotificationType = 'push' | 'email';

export interface NotificationPayload {
  userId: string;
  message: string;
  title?: string;
  email?: string;
  type?: NotificationType;
}

export async function sendPushNotification(payload: Omit<NotificationPayload, 'type' | 'email'>) {
  console.log('[Push Bildirimi]:', {
    to: payload.userId,
    title: payload.title ?? 'Kalkan Bildirim',
    message: payload.message,
  });

  return { sent: true, channel: 'push' as const };
}

export async function sendEmailNotification(payload: NotificationPayload) {
  console.log('[E-posta Bildirimi]:', {
    to: payload.email ?? payload.userId,
    subject: payload.title ?? 'Kalkan Bilgilendirme',
    message: payload.message,
  });

  return { sent: true, channel: 'email' as const };
}

export async function sendNotification(payload: NotificationPayload) {
  if (payload.type === 'email') {
    return sendEmailNotification(payload);
  }

  return sendPushNotification(payload);
}