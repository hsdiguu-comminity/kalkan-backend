import { sendNotification } from '../../lib/notifications.js';

export type AgentStatus = 'online' | 'busy' | 'offline';
export type TicketPriority = 'normal' | 'urgent';

export interface SupportAgent {
  id: string;
  name: string;
  status: AgentStatus;
  activeTicketCount: number;
  maxConcurrentTickets: number;
}

export interface QueuedTicketItem {
  ticketId: string;
  userId: string;
  priority: TicketPriority;
  enqueuedAt: string;
}

const agents = new Map<string, SupportAgent>();
const waitingQueue: QueuedTicketItem[] = [];

export function registerAgent(
  agent: Omit<SupportAgent, 'activeTicketCount'> & { activeTicketCount?: number }
): SupportAgent {
  const record: SupportAgent = {
    ...agent,
    activeTicketCount: agent.activeTicketCount ?? 0,
  };
  agents.set(record.id, record);
  return record;
}

export function setAgentStatus(agentId: string, status: AgentStatus): SupportAgent | null {
  const agent = agents.get(agentId);
  if (!agent) return null;

  agent.status = status;
  if (status === 'online') {
    void assignNextTicket();
  }
  return agent;
}

function findAvailableAgent(): SupportAgent | null {
  let selected: SupportAgent | null = null;

  for (const agent of agents.values()) {
    if (agent.status !== 'online') continue;
    if (agent.activeTicketCount >= agent.maxConcurrentTickets) continue;

    if (!selected || agent.activeTicketCount < selected.activeTicketCount) {
      selected = agent;
    }
  }

  return selected;
}

export async function assignNextTicket(): Promise<{
  assigned: boolean;
  ticketId?: string;
  agentId?: string;
}> {
  if (waitingQueue.length === 0) {
    return { assigned: false };
  }

  const agent = findAvailableAgent();
  if (!agent) {
    return { assigned: false };
  }

  const nextItem = waitingQueue.shift();
  if (!nextItem) {
    return { assigned: false };
  }

  agent.activeTicketCount += 1;
  if (agent.activeTicketCount >= agent.maxConcurrentTickets) {
    agent.status = 'busy';
  }

  await sendNotification({
    userId: agent.id,
    title: 'Yeni Destek Talebi Atandı',
    message: `Talep #${nextItem.ticketId} size atandı (Öncelik: ${nextItem.priority}).`,
    type: 'push',
  });

  return {
    assigned: true,
    ticketId: nextItem.ticketId,
    agentId: agent.id,
  };
}

export async function enqueueTicket(item: Omit<QueuedTicketItem, 'enqueuedAt'>) {
  const entry: QueuedTicketItem = {
    ...item,
    enqueuedAt: new Date().toISOString(),
  };

  if (entry.priority === 'urgent') {
    const firstNormalIndex = waitingQueue.findIndex((q) => q.priority === 'normal');
    if (firstNormalIndex === -1) {
      waitingQueue.push(entry);
    } else {
      waitingQueue.splice(firstNormalIndex, 0, entry);
    }
  } else {
    waitingQueue.push(entry);
  }

  const immediateAssignment = await assignNextTicket();

  return {
    queued: !immediateAssignment.assigned,
    position: immediateAssignment.assigned
      ? 0
      : waitingQueue.findIndex((q) => q.ticketId === entry.ticketId) + 1,
    assignment: immediateAssignment,
  };
}

export async function releaseTicketFromAgent(agentId: string): Promise<void> {
  const agent = agents.get(agentId);
  if (!agent) return;

  agent.activeTicketCount = Math.max(0, agent.activeTicketCount - 1);
  if (agent.status === 'busy' && agent.activeTicketCount < agent.maxConcurrentTickets) {
    agent.status = 'online';
  }

  await assignNextTicket();
}

export function getAgentQueueSnapshot() {
  return {
    waitingCount: waitingQueue.length,
    waitingTickets: [...waitingQueue],
    agents: Array.from(agents.values()),
  };
}