import { createContext, useContext } from 'react';

export interface AssistantBridgeValue {
  /** False until a linked offer is loaded (none linked, or deleted): the targeted actions are about the offer. */
  canAsk: boolean;
  /** Opens the assistant and sends the request (queued while a turn is running). */
  ask(text: string): void;
}

export const AssistantBridgeContext = createContext<AssistantBridgeValue>({ canAsk: false, ask: () => {} });

export function useAssistantBridge(): AssistantBridgeValue {
  return useContext(AssistantBridgeContext);
}

export function improveMessage(target: string): string {
  return `Améliore ${target} pour l'offre.`;
}
