import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { addAnalysisJob } from '../../jobs/queue.js';
import { sendNotification } from '../../lib/notifications.js';
import {
  enqueueTicket,
  releaseTicketFromAgent,
  type TicketPriority,
} from './agentQueue.service.js';

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export interface TicketMessage {
  id: string;
  senderId: string;
  senderRole: 'user' | 'agent';
  body: string;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userEmail?: string;
  subject: string;
  description: string;
  priority: TicketPriority;
  status: TicketStatus;
  assignedAgentId?: string;
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
}

export const createTicketSchema = z.object({
  userId: z.string().min(1),
  userEmail: z.string().email().optional(),
  subject: z.string().min(3),
  description: z.string().min(5),
  priority: z.enum(['normal', 'urgent']).optional(),
});

export const addMessageSchema = z.object({
  senderId: z.string().min(1),
  senderRole: z.enum(['user', 'agent']),
  body: z.string().min(1),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type AddMessageInput = z.infer<typeof addMessageSchema>;

const tickets = new Map<string, SupportTicket>();

export async function createTicket(rawInput: CreateTicketInput) {
  const input = createTicketSchema.parse(rawInput);
  const now = new Date().toISOString();
  const ticketId = randomUUID();

  const detectedPriority: TicketPriority =
    input.priority ??
    (input.description.toLowerCase().includes('acil') ? 'urgent' : 'normal');

  const ticket: SupportTicket = {
    id: ticketId,
    userId: input.userId,
    ...(input.userEmail !== undefined ? { userEmail: input.userEmail } : {}),
    subject: input.subject,
    description: input.description,
    priority: detectedPriority,
    status: 'open',
    messages: [
      {
        id: randomUUID(),
        senderId: input.userId,
        senderRole: 'user',
        body: input.description,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  tickets.set(ticket.id, ticket);

  // 1. Arka plan içerik analizi için BullMQ kuyruğuna ekle
  await addAnalysisJob({
    ticketId: ticket.id,
    userId: ticket.userId,
    content: `${ticket.subject} - ${ticket.description}`,
  });

  // 2. Uzman atama kuyruğuna al
  const queueResult = await enqueueTicket({
    ticketId: ticket.id,
    userId: ticket.userId,
    priority: ticket.priority,
  });

  if (queueResult.assignment.assigned && queueResult.assignment.agentId) {
    ticket.assignedAgentId = queueResult.assignment.agentId;
    ticket.status = 'in_progress';
    ticket.updatedAt = new Date().toISOString();
  }

  // 3. Kullanıcıya push ve (varsa) e-posta bildirimi gönder
  await sendNotification({
    userId: ticket.userId,
    title: 'Destek Talebiniz Oluşturuldu',
    message: `#${ticket.id} numaralı talebiniz sisteme alındı.`,
    type: 'push',
  });

  if (ticket.userEmail) {
    await sendNotification({
      userId: ticket.userId,
      email: ticket.userEmail,
      title: `Destek Talebi Alındı (#${ticket.id})`,
      message: `"${ticket.subject}" konulu talebiniz kayda alındı.`,
      type: 'email',
    });
  }

  return {
    ticket,
    queue: queueResult,
  };
}

export function getTicketById(ticketId: string): SupportTicket | null {
  return tickets.get(ticketId) ?? null;
}

export function listUserTickets(userId: string): SupportTicket[] {
  return Array.from(tickets.values()).filter((t) => t.userId === userId);
}

export async function addTicketMessage(ticketId: string, rawInput: AddMessageInput) {
  const ticket = tickets.get(ticketId);
  if (!ticket) {
    throw new Error(`Talep bulunamadı: ${ticketId}`);
  }

  const input = addMessageSchema.parse(rawInput);
  const message: TicketMessage = {
    id: randomUUID(),
    senderId: input.senderId,
    senderRole: input.senderRole,
    body: input.body,
    createdAt: new Date().toISOString(),
  };

  ticket.messages.push(message);
  ticket.updatedAt = message.createdAt;

  // Uzman yanıt verdiyse kullanıcıya bildirim gönder
  if (input.senderRole === 'agent') {
    await sendNotification({
      userId: ticket.userId,
      title: 'Destek Talebinize Yanıt Geldi',
      message: `#${ticket.id} numaralı talebinize uzman yanıtı eklendi.`,
      type: 'push',
    });
  }

  return { ticket, message };
}

export async function updateTicketStatus(ticketId: string, status: TicketStatus) {
  const ticket = tickets.get(ticketId);
  if (!ticket) {
    throw new Error(`Talep bulunamadı: ${ticketId}`);
  }

  ticket.status = status;
  ticket.updatedAt = new Date().toISOString();

  if ((status === 'resolved' || status === 'closed') && ticket.assignedAgentId) {
    await releaseTicketFromAgent(ticket.assignedAgentId);
  }

  await sendNotification({
    userId: ticket.userId,
    title: 'Talep Durumu Güncellendi',
    message: `#${ticket.id} numaralı talebinizin durumu "${status}" olarak güncellendi.`,
    type: 'push',
  });

  return ticket;
}