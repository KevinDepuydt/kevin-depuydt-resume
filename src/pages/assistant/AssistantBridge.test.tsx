import { describe, expect, it } from 'vitest';
import { improveMessage } from 'pages/assistant/AssistantBridge';

describe('improveMessage', () => {
  it('builds the request for a target', () => {
    expect(improveMessage("l'accroche")).toBe("Améliore l'accroche pour l'offre.");
    expect(improveMessage('« Dev - Acme »')).toBe("Améliore « Dev - Acme » pour l'offre.");
  });
});
