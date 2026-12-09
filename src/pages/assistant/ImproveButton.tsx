import { Sparkles } from 'lucide-react';
import IconAction from 'components/page/IconAction';
import { improveMessage, useAssistantBridge } from 'pages/assistant/AssistantBridge';

/** Asks the assistant to improve `target` for the linked offer. */
export default function ImproveButton({ target }: { target: string }) {
  const { canAsk, ask } = useAssistantBridge();
  return (
    <IconAction
      label="Améliorer pour l'offre"
      tooltip={canAsk ? undefined : 'Liez une offre pour améliorer'}
      icon={Sparkles}
      disabled={!canAsk}
      onClick={() => ask(improveMessage(target))}
    />
  );
}
