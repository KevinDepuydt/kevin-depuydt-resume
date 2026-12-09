import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, ChevronDown, Link2, Printer, SlidersHorizontal } from 'lucide-react';
import type { Cv, EntryKind, JobOffer, Library } from 'core/model';
import type { AssistantState } from 'core/assistant/proposal';
import { resolveCv } from 'core/resolve';
import { useCv, useCvs, useLibrary, useOffer, useOffers } from 'db/hooks';
import { updateCv } from 'db/repository';
import { getDeveloperActivityYears } from 'helpers/dates';
import IconAction from 'components/page/IconAction';
import { AssistantBridgeContext } from 'pages/assistant/AssistantBridge';
import AssistantPanel from 'pages/assistant/AssistantPanel';
import useEvaluation from 'pages/assistant/useEvaluation';
import AtsPanel from 'pages/ats/AtsPanel';
import { moveSection } from 'pages/compose/compose';
import CvSettingsBar, { OFFER_SELECT_ID } from 'pages/compose/CvSettingsBar';
import usePreviewScale from 'pages/compose/usePreviewScale';
import CvNotFound from 'pages/CvNotFound';
import SectionPanel from 'pages/compose/SectionPanel';
import { KIND_TABS } from 'pages/library/fields';
import CvDocument from 'templates/CvDocument';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

const KIND_TITLES = Object.fromEntries(KIND_TABS.map(({ kind, label }) => [kind, label])) as Record<EntryKind, string>;

/** A4 width at 96 dpi (210mm). */
const PAGE_WIDTH_PX = 794;

/** Kinds in CV section order first (so ▲/▼ is reflected), then the remaining kinds in library order. */
function panelKinds(cv: Cv): EntryKind[] {
  const inCv = cv.sections.map((s) => s.kind);
  return [...inCv, ...KIND_TABS.map((t) => t.kind).filter((k) => !inCv.includes(k))];
}

/** Composes a CV from the library with a live preview. */
export default function ComposePage() {
  const { id = '' } = useParams();
  const cv = useCv(id);
  const library = useLibrary();
  const cvs = useCvs();
  const offers = useOffers();
  const offer = useOffer(cv?.offerId ?? '');

  if (cv === null) return <CvNotFound />;
  if (!cv || !library || !cvs) return <p>Chargement…</p>;
  // Keyed so per-CV state (tab, running evaluation) does not carry over to another CV.
  return <Workspace key={cv.id} cv={cv} library={library} cvs={cvs} offers={offers ?? []} offer={offer} />;
}

interface WorkspaceProps {
  cv: Cv;
  library: Library;
  /** Every CV, for the assistant (proposals may touch variants dedicated to other CVs). */
  cvs: Cv[];
  offers: JobOffer[];
  offer: JobOffer | null | undefined;
}

function Workspace({ cv, library, cvs, offers, offer }: WorkspaceProps) {
  const [overflows, setOverflows] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [warningsOpen, setWarningsOpen] = useState(true);
  const [focusOffer, setFocusOffer] = useState(false);
  const [tab, setTab] = useState<'ats' | 'assistant'>('ats');
  /** Targeted requests waiting for the assistant, sent one by one in order. */
  const [pendingAsks, setPendingAsks] = useState<string[]>([]);
  // The linked offer must exist: a CV can still point to a deleted one.
  const canAsk = Boolean(offer);
  const bridge = useMemo(
    () => ({
      canAsk,
      ask: (text: string) => {
        setTab('assistant');
        setPendingAsks((queue) => [...queue, text]);
      },
    }),
    [canAsk],
  );
  const consumeAsk = useCallback(() => setPendingAsks((queue) => queue.slice(1)), []);
  const state = useMemo<AssistantState>(() => ({ library, cvs }), [library, cvs]);
  const evaluation = useEvaluation(cv, state, offer ?? undefined);
  const previewAreaRef = useRef<HTMLDivElement>(null);
  const scale = usePreviewScale(previewAreaRef, PAGE_WIDTH_PX);

  const resolved = useMemo(
    () => resolveCv(cv, library, { years: getDeveloperActivityYears() }),
    [cv, library],
  );

  useEffect(() => {
    if (!focusOffer || !settingsOpen) return;
    document.getElementById(OFFER_SELECT_ID)?.focus();
    setFocusOffer(false);
  }, [focusOffer, settingsOpen]);

  const save = (fn: (current: Cv) => Cv) => updateCv(cv.id, fn);
  const moveTo = (kind: EntryKind, delta: number) =>
    save((current) => {
      const from = current.sections.findIndex((s) => s.kind === kind);
      return from === -1 ? current : moveSection(current, from, from + delta);
    });
  const linkOffer = () => {
    setSettingsOpen(true);
    setFocusOffer(true);
  };

  return (
    <AssistantBridgeContext.Provider value={bridge}>
      <div className="@container -mx-6 -mb-6 h-[calc(100svh-4.25rem)] border-t">
      <div className="grid h-full grid-cols-[400px_minmax(0,1fr)] @min-[1150px]:grid-cols-[400px_minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-3 overflow-y-auto border-r p-4">
          <Collapsible open={settingsOpen} onOpenChange={setSettingsOpen} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h1 className="truncate text-lg font-semibold tracking-tight">{cv.name}</h1>
              <div className="flex shrink-0 items-center">
                <IconAction label="Imprimer" icon={Printer} asChild>
                  <Link to={`/cv/${cv.id}/print`} target="_blank" rel="noopener" />
                </IconAction>
                <IconAction
                  label="Réglages du CV"
                  icon={SlidersHorizontal}
                  variant={settingsOpen ? 'secondary' : 'ghost'}
                  aria-expanded={settingsOpen}
                  aria-controls="cv-settings"
                  onClick={() => setSettingsOpen((open) => !open)}
                />
              </div>
            </div>
            <CollapsibleContent id="cv-settings">
              <CvSettingsBar cv={cv} library={library} offers={offers} onChange={save} />
            </CollapsibleContent>
          </Collapsible>
          {resolved.warnings.length > 0 && (
            <Collapsible
              open={warningsOpen}
              onOpenChange={setWarningsOpen}
              className="rounded-lg border border-amber-300 bg-amber-50 text-amber-950"
            >
              <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium">
                <AlertTriangle className="size-4 shrink-0" />
                <span id="missing-translations" className="flex-1">
                  Traductions manquantes
                </span>
                <span className="text-xs">({resolved.warnings.length})</span>
                <ChevronDown className={`size-4 shrink-0 transition-transform ${warningsOpen ? 'rotate-180' : ''}`} />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul
                  aria-labelledby="missing-translations"
                  className="max-h-40 list-disc space-y-1 overflow-y-auto px-3 pb-3 pl-7 text-xs"
                >
                  {resolved.warnings.map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )}
          {panelKinds(cv).map((kind) => {
            const index = cv.sections.findIndex((s) => s.kind === kind);
            const inCv = index !== -1;
            return (
              <SectionPanel
                key={kind}
                cv={cv}
                kind={kind}
                title={KIND_TITLES[kind]}
                entries={library.entries.filter((e) => e.kind === kind)}
                onChange={save}
                onMoveUp={inCv && index > 0 ? () => moveTo(kind, -1) : undefined}
                onMoveDown={inCv && index < cv.sections.length - 1 ? () => moveTo(kind, 1) : undefined}
                showMoveButtons={inCv}
              />
            );
          })}
        </div>
        <div className="overflow-y-auto bg-muted/40 @min-[1150px]:contents">
        <div className="p-4 @min-[1150px]:overflow-y-auto @min-[1150px]:bg-muted/40">
          <div ref={previewAreaRef} className="mx-auto flex max-w-[794px] flex-col items-center gap-3">
            {overflows && (
              <p
                role="status"
                className="flex items-center gap-2 self-stretch rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950"
              >
                <AlertTriangle className="size-4 shrink-0" />
                Le CV dépasse une page
              </p>
            )}
            <section
              aria-label="Aperçu"
              className="overflow-hidden bg-white shadow-lg ring-1 ring-black/10"
              style={{ width: `calc(210mm * ${scale})`, height: `calc(297mm * ${scale})` }}
            >
              <div style={{ width: '210mm', transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <CvDocument cv={resolved} onOverflowChange={setOverflows} />
              </div>
            </section>
          </div>
        </div>
        <aside
          data-ats-panel
          data-screen-only
          className="border-t bg-background p-4 @min-[1150px]:overflow-y-auto @min-[1150px]:border-t-0 @min-[1150px]:border-l"
        >
          <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
            <TabsList className="w-full">
              <TabsTrigger value="ats">Score ATS</TabsTrigger>
              <TabsTrigger value="assistant">Assistant</TabsTrigger>
            </TabsList>
            <TabsContent value="ats">
              {cv.offerId ? (
                <AtsPanel
                  cv={cv}
                  library={library}
                  offer={offer}
                  overflowsOnePage={overflows}
                  onChange={save}
                  evaluation={evaluation}
                />
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Link2 className="size-4" />
                      Lier une offre
                    </CardTitle>
                    <CardDescription>
                      Liez une offre d'emploi pour obtenir un score ATS et des suggestions d'amélioration.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button variant="outline" size="sm" onClick={linkOffer}>
                      Lier une offre
                    </Button>
                  </CardContent>
                </Card>
              )}
            </TabsContent>
            {/* Kept mounted so a turn in progress survives switching tabs. */}
            <TabsContent value="assistant" forceMount className="data-[state=inactive]:hidden">
              <AssistantPanel key={cv.id} cv={cv} library={library} cvs={cvs} offer={offer}
                evaluation={evaluation}
                pendingAsk={pendingAsks[0] ?? null}
                onAskConsumed={consumeAsk}
              />
            </TabsContent>
          </Tabs>
        </aside>
        </div>
      </div>
      </div>
      {evaluation.confirmDialog}
    </AssistantBridgeContext.Provider>
  );
}
