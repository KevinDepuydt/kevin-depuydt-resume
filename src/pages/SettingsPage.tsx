import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { format } from 'date-fns';
import { DEFAULT_MODEL } from 'core/ats/extract';
import { ExchangeError } from 'core/exchange';
import { exportAll, getSetting, importAll, setSetting } from 'db/repository';
import { ErrorMessage, Field, Group, Section, SuccessMessage } from 'pages/SettingsPage.styled';

function downloadJson(filename: string, json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** API settings and full-data export/import. */
export default function SettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [error, setError] = useState<string>();
  const [success, setSuccess] = useState<string>();
  const [loaded, setLoaded] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  // Last values read from or written to the db, and fields the user typed in before loading finished.
  const stored = useRef({ apiKey: '', model: DEFAULT_MODEL });
  const touched = useRef({ apiKey: false, model: false });

  useEffect(() => {
    let active = true;
    Promise.all([getSetting<string>('anthropicApiKey'), getSetting<string>('anthropicModel')])
      .then(([storedKey, storedModel]) => {
        if (!active) return;
        stored.current = { apiKey: storedKey ?? '', model: storedModel || DEFAULT_MODEL };
        if (!touched.current.apiKey) setApiKey(stored.current.apiKey);
        if (!touched.current.model) setModel(stored.current.model);
        setLoaded(true);
      })
      .catch(() => active && setError('Impossible de lire les réglages'));
    return () => {
      active = false;
    };
  }, []);

  const saveOnBlur = (field: 'apiKey' | 'model', key: string, value: string) => {
    if (!loaded || value === stored.current[field]) return;
    stored.current = { ...stored.current, [field]: value };
    setSetting(key, value);
  };

  const handleExport = async () => {
    setError(undefined);
    setSuccess(undefined);
    try {
      downloadJson(`cv-factory-${format(new Date(), 'yyyy-MM-dd')}.json`, await exportAll());
    } catch {
      setError('Échec de l’export');
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setError(undefined);
    setSuccess(undefined);
    if (!file) return;
    if (!window.confirm('Remplacer toutes les données par le contenu du fichier ?')) return;
    try {
      await importAll(await file.text());
      setSuccess('Import terminé');
    } catch (e) {
      setError(e instanceof ExchangeError ? e.message : 'Échec de l’import');
    }
  };

  return (
    <Section aria-busy={!loaded}>
      <h1>Réglages</h1>
      <Field>
        Clé API Anthropic
        <input
          type="password"
          value={apiKey}
          autoComplete="off"
          onChange={(e) => {
            touched.current.apiKey = true;
            setApiKey(e.target.value);
          }}
          onBlur={() => saveOnBlur('apiKey', 'anthropicApiKey', apiKey)}
        />
      </Field>
      <Field>
        Modèle
        <input
          type="text"
          value={model}
          onChange={(e) => {
            touched.current.model = true;
            setModel(e.target.value);
          }}
          onBlur={() => saveOnBlur('model', 'anthropicModel', model)}
        />
      </Field>
      <Group>
        <button type="button" onClick={handleExport}>Exporter</button>
        <button type="button" onClick={() => fileInput.current?.click()}>Importer</button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json"
          hidden
          data-testid="import-input"
          onChange={handleImport}
        />
      </Group>
      {error && <ErrorMessage role="alert">{error}</ErrorMessage>}
      {success && <SuccessMessage role="status">{success}</SuccessMessage>}
    </Section>
  );
}
