import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { format } from 'date-fns';
import { Download, Eye, EyeOff, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import useConfirm from 'components/confirm/useConfirm';
import IconAction from 'components/page/IconAction';
import PageHeader from 'components/page/PageHeader';
import { DEFAULT_MODEL } from 'core/ats/extract';
import { ExchangeError } from 'core/exchange';
import { exportAll, getSetting, importAll, setSetting } from 'db/repository';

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
  const [showKey, setShowKey] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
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
    try {
      downloadJson(`cv-factory-${format(new Date(), 'yyyy-MM-dd')}.json`, await exportAll());
      toast.success('Données exportées');
    } catch {
      setError('Échec de l’export');
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setError(undefined);
    if (!file) return;
    const confirmed = await confirm({
      title: 'Remplacer toutes les données ?',
      description:
        'Le contenu du fichier remplacera la bibliothèque, les CV et les offres actuels. Pensez à exporter avant.',
      confirmLabel: 'Remplacer',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await importAll(await file.text());
      toast.success('Données importées');
    } catch (e) {
      setError(e instanceof ExchangeError ? e.message : 'Échec de l’import');
    }
  };

  return (
    <div aria-busy={!loaded}>
      <PageHeader title="Réglages" />
      <div className="flex max-w-xl flex-col gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Claude API</CardTitle>
            <CardDescription>La clé et le modèle sont stockés uniquement dans ce navigateur.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="settings-api-key">Clé API Anthropic</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="settings-api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  autoComplete="off"
                  onChange={(e) => {
                    touched.current.apiKey = true;
                    setApiKey(e.target.value);
                  }}
                  onBlur={() => saveOnBlur('apiKey', 'anthropicApiKey', apiKey)}
                />
                <IconAction
                  label={showKey ? 'Masquer la clé' : 'Afficher la clé'}
                  icon={showKey ? EyeOff : Eye}
                  onClick={() => setShowKey((v) => !v)}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="settings-model">Modèle</Label>
              <Input
                id="settings-model"
                type="text"
                value={model}
                onChange={(e) => {
                  touched.current.model = true;
                  setModel(e.target.value);
                }}
                onBlur={() => saveOnBlur('model', 'anthropicModel', model)}
              />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Données</CardTitle>
            <CardDescription>
              Tout est stocké dans ce navigateur : exportez régulièrement une sauvegarde JSON.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={handleExport}>
                <Download />
                Exporter
              </Button>
              <Button type="button" variant="outline" onClick={() => fileInput.current?.click()}>
                <Upload />
                Importer
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept="application/json"
                hidden
                data-testid="import-input"
                onChange={handleImport}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      {confirmDialog}
    </div>
  );
}
