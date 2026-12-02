import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Cv, EntryKind } from 'core/model';
import { resolveCv } from 'core/resolve';
import { useCv, useLibrary, useOffer, useOffers } from 'db/hooks';
import { updateCv } from 'db/repository';
import { getDeveloperActivityYears } from 'helpers/dates';
import AtsPanel from 'pages/ats/AtsPanel';
import { moveSection } from 'pages/compose/compose';
import CvSettingsBar from 'pages/compose/CvSettingsBar';
import CvNotFound from 'pages/CvNotFound';
import SectionPanel from 'pages/compose/SectionPanel';
import { KIND_TABS } from 'pages/library/fields';
import {
  Controls,
  Layout,
  PreviewColumn,
  PreviewFrame,
  PreviewScaler,
  Toolbar,
} from 'pages/ComposePage.styled';
import CvDocument from 'templates/CvDocument';

const KIND_TITLES = Object.fromEntries(KIND_TABS.map(({ kind, label }) => [kind, label])) as Record<EntryKind, string>;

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
  const offers = useOffers();
  const offer = useOffer(cv?.offerId ?? '');
  const [overflows, setOverflows] = useState(false);

  const resolved = useMemo(
    () => (cv && library ? resolveCv(cv, library, { years: getDeveloperActivityYears() }) : undefined),
    [cv, library],
  );

  if (cv === null) return <CvNotFound />;
  if (!cv || !library || !resolved) return <p>Chargement…</p>;

  const save = (fn: (current: Cv) => Cv) => updateCv(cv.id, fn);
  const moveTo = (kind: EntryKind, delta: number) =>
    save((current) => {
      const from = current.sections.findIndex((s) => s.kind === kind);
      return from === -1 ? current : moveSection(current, from, from + delta);
    });

  return (
    <Layout>
      <Controls>
        <Toolbar>
          <h1>{cv.name}</h1>
          <Link to={`/cv/${cv.id}/print`} target="_blank" rel="noopener">
            Imprimer
          </Link>
        </Toolbar>
        {resolved.warnings.length > 0 && (
          <section aria-labelledby="missing-translations">
            <h2 id="missing-translations">Traductions manquantes</h2>
            <ul aria-labelledby="missing-translations">
              {resolved.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </section>
        )}
        <CvSettingsBar cv={cv} library={library} offers={offers ?? []} onChange={save} />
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
              onMoveDown={
                inCv && index < cv.sections.length - 1 ? () => moveTo(kind, 1) : undefined
              }
              showMoveButtons={inCv}
            />
          );
        })}
      </Controls>
      <PreviewColumn>
        <PreviewFrame aria-label="Aperçu">
          <PreviewScaler>
            <CvDocument cv={resolved} onOverflowChange={setOverflows} />
          </PreviewScaler>
        </PreviewFrame>
        {overflows && <p role="status">Le CV dépasse une page</p>}
        <aside data-ats-panel>
          {cv.offerId && (
            <AtsPanel cv={cv} library={library} offer={offer} overflowsOnePage={overflows} onChange={save} />
          )}
        </aside>
      </PreviewColumn>
    </Layout>
  );
}
