import { useEffect, useState } from 'react';
import { Field } from 'pages/library/library.styled';

interface DraftFieldProps {
  label: string;
  ariaLabel?: string;
  value: string;
  multiline?: boolean;
  onCommit: (value: string) => void;
}

/** Keeps a local draft while typing and commits it when the input loses focus. */
export default function DraftField({ label, ariaLabel, value, multiline, onCommit }: DraftFieldProps) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = () => {
    if (draft !== value) onCommit(draft);
  };

  return (
    <Field>
      {label}
      {multiline ? (
        <textarea
          aria-label={ariaLabel ?? label}
          rows={4}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <input
          aria-label={ariaLabel ?? label}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      )}
    </Field>
  );
}
