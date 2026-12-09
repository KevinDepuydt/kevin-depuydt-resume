import type { Proposal, Replaced } from 'core/assistant/proposal';

export type ProposalStatus = 'pending' | 'applied' | 'ignored' | 'notChosen' | 'reverted';

export type ChatMessage =
  | { id: string; role: 'user' | 'assistant'; text: string; createdAt: string }
  | { id: string; role: 'proposal'; proposal: Proposal; status: ProposalStatus; replaced?: Replaced[]; createdAt: string }
  | { id: string; role: 'error'; text: string; createdAt: string };

export interface Conversation {
  id: string;
  cvId: string;
  createdAt: string;
  archivedAt?: string;
  messages: ChatMessage[];
}
