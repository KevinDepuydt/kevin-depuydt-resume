import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

interface DraftFieldProps {
  label: string;
  ariaLabel?: string;
  placeholder?: string;
  value: string;
  multiline?: boolean;
  rows?: number;
  onCommit: (value: string) => void;
}

/** Keeps a local draft while typing and commits it when the input loses focus. */
export default function DraftField({ label, ariaLabel, placeholder, value, multiline, rows = 4, onCommit }: DraftFieldProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    if (draft !== value) onCommit(draft);
  };

  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {multiline ? (
        <Textarea
          aria-label={ariaLabel ?? label}
          placeholder={placeholder}
          rows={rows}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <Input
          aria-label={ariaLabel ?? label}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      )}
    </label>
  );
}
