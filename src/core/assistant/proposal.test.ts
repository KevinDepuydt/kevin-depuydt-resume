import { describe, expect, it } from 'vitest';
import type { Cv, Library, TextFields, Variant } from 'core/model';
import {
  applyProposal,
  fingerprintsFor,
  staleKeys,
  validateProposal,
  type AssistantState,
  type Proposal,
  type ProposalBody,
  type ProposalPart,
} from 'core/assistant/proposal';
import { hashString, variantHash } from 'core/patch';

const text = (description: string): { fr: TextFields; en: TextFields } => ({
  fr: { description: `${description} (fr)` },
  en: { description: `${description} (en)` },
});

const variant = (id: string, over: Partial<Variant> = {}): Variant => ({
  id,
  name: id,
  content: text(id),
  ...over,
});

const library: Library = {
  profile: {
    name: 'N',
    contact: { email: 'e', phone: 'p', linkedin: 'l', github: 'g' },
    headlines: [
      {
        id: 'headline-default',
        name: 'Défaut',
        content: { fr: { title: 'Dev', introduction: 'Intro' }, en: { title: 'Dev', introduction: 'Intro' } },
      },
    ],
  },
  entries: [
    { id: 'exp-0', kind: 'experience', facts: {}, dossier: '## Contexte\nA\n', variants: [variant('exp-0-default'), variant('exp-0-short')] },
    { id: 'exp-1', kind: 'experience', facts: {}, variants: [variant('exp-1-default')] },
    { id: 'skill-0', kind: 'skill', facts: {}, variants: [variant('skill-0-default')] },
    { id: 'edu-0', kind: 'education', facts: {}, variants: [variant('edu-0-default')] },
  ],
};

const makeCv = (id: string, name: string): Cv => ({
  id,
  name,
  lang: 'fr',
  theme: 'default',
  template: 'modern',
  showPhoto: false,
  headlineVariantId: 'headline-default',
  sections: [{ kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'exp-0-default' }] }],
  updatedAt: '2026-01-01',
});

const baseState = (): AssistantState => structuredClone({ library, cvs: [makeCv('cv1', 'CV 1'), makeCv('cv2', 'CV 2')] });

const ids = (...list: string[]) => {
  const queue = [...list];
  return () => {
    const id = queue.shift();
    if (!id) throw new Error('no more ids');
    return id;
  };
};

const opts = (...list: string[]) => ({ newId: ids(...list), today: '2026-12-09' });

const proposal = (body: ProposalBody, state: AssistantState, over: Partial<Proposal> = {}): Proposal => {
  const cvId = over.cvId ?? 'cv1';
  const cv = state.cvs.find((c) => c.id === cvId)!;
  return {
    id: 'p',
    cvId,
    createdAt: '2026-12-09T10:00:00Z',
    rationale: 'Parce que.',
    usesChatFacts: false,
    body,
    fingerprints: fingerprintsFor(body, cv, state),
    ...over,
  };
};

const entryVariant = (description: string, entryId = 'exp-0', position?: number): ProposalPart => ({
  type: 'entryVariant',
  entryId,
  content: text(description),
  ...(position === undefined ? {} : { position }),
});

const cv = (state: AssistantState, id: string) => state.cvs.find((c) => c.id === id)!;
const entry = (state: AssistantState, id: string) => state.library.entries.find((e) => e.id === id)!;

describe('applyProposal — entryVariant', () => {
  it('creates a variant dedicated to the CV and selects it', () => {
    const state = baseState();
    const before = structuredClone(state);
    const { state: next, replaced } = applyProposal(state, proposal(entryVariant('new'), state), opts('n1'));

    const created = entry(next, 'exp-0').variants.find((v) => v.id === 'n1');
    expect(created).toEqual({ id: 'n1', name: 'CV 1 · 2026-12-09', cvId: 'cv1', content: text('new') });
    expect(cv(next, 'cv1').sections[0].items).toEqual([{ entryId: 'exp-0', variantId: 'n1' }]);
    expect(cv(next, 'cv2')).toEqual(cv(state, 'cv2'));
    expect(entry(next, 'exp-0').variants.find((v) => v.id === 'exp-0-default')).toEqual(variant('exp-0-default'));
    expect(replaced).toEqual([]);
    expect(state).toEqual(before);
  });

  it('updates the dedicated, unshared variant in place', () => {
    const s0 = baseState();
    const s1 = applyProposal(s0, proposal(entryVariant('first'), s0), opts('n1')).state;
    const previous = entry(s1, 'exp-0').variants.find((v) => v.id === 'n1')!;
    const { state: s2, replaced } = applyProposal(s1, proposal(entryVariant('second'), s1), opts('n2'));

    expect(entry(s2, 'exp-0').variants.map((v) => v.id)).toEqual(['exp-0-default', 'exp-0-short', 'n1']);
    expect(entry(s2, 'exp-0').variants[2]).toEqual({ ...previous, content: text('second') });
    expect(cv(s2, 'cv1').sections[0].items[0].variantId).toBe('n1');
    expect(replaced).toEqual([{ key: 'exp-0/n1', previous }]);
  });

  it('creates a new variant when the dedicated one is also selected by another CV', () => {
    const s0 = baseState();
    const s1 = applyProposal(s0, proposal(entryVariant('first'), s0), opts('n1')).state;
    cv(s1, 'cv2').sections[0].items[0].variantId = 'n1';
    const n1 = entry(s1, 'exp-0').variants.find((v) => v.id === 'n1')!;
    const { state: s2, replaced } = applyProposal(s1, proposal(entryVariant('second'), s1), opts('n2'));

    expect(entry(s2, 'exp-0').variants.find((v) => v.id === 'n1')).toEqual(n1);
    expect(entry(s2, 'exp-0').variants.find((v) => v.id === 'n2')).toMatchObject({ cvId: 'cv1', content: text('second') });
    expect(cv(s2, 'cv1').sections[0].items[0].variantId).toBe('n2');
    expect(cv(s2, 'cv2').sections[0].items[0].variantId).toBe('n1');
    expect(replaced).toEqual([]);
  });

  it('adds an entry missing from the CV to its section, at position or at the end', () => {
    const s0 = baseState();
    const atStart = applyProposal(s0, proposal(entryVariant('x', 'exp-1', 0), s0), opts('n1')).state;
    expect(cv(atStart, 'cv1').sections[0].items).toEqual([
      { entryId: 'exp-1', variantId: 'n1' },
      { entryId: 'exp-0', variantId: 'exp-0-default' },
    ]);
    const atEnd = applyProposal(s0, proposal(entryVariant('x', 'exp-1'), s0), opts('n1')).state;
    expect(cv(atEnd, 'cv1').sections[0].items.map((i) => i.entryId)).toEqual(['exp-0', 'exp-1']);
  });

  it('creates the section at the end of cv.sections when absent', () => {
    const s0 = baseState();
    const next = applyProposal(s0, proposal(entryVariant('x', 'skill-0'), s0), opts('n1')).state;
    expect(cv(next, 'cv1').sections).toEqual([
      { kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'exp-0-default' }] },
      { kind: 'skill', items: [{ entryId: 'skill-0', variantId: 'n1' }] },
    ]);
  });
});

describe('applyProposal — headline', () => {
  const headline = (title: string): ProposalBody => ({
    type: 'headline',
    content: { fr: { title, introduction: 'I' }, en: { title, introduction: 'I' } },
  });

  it('creates, then updates in place, then forks when shared', () => {
    const s0 = baseState();
    const r1 = applyProposal(s0, proposal(headline('A'), s0), opts('h1'));
    expect(r1.state.library.profile.headlines.find((v) => v.id === 'h1')).toEqual({
      id: 'h1',
      name: 'CV 1 · 2026-12-09',
      cvId: 'cv1',
      content: { fr: { title: 'A', introduction: 'I' }, en: { title: 'A', introduction: 'I' } },
    });
    expect(cv(r1.state, 'cv1').headlineVariantId).toBe('h1');
    expect(cv(r1.state, 'cv2').headlineVariantId).toBe('headline-default');
    expect(r1.replaced).toEqual([]);

    const previous = r1.state.library.profile.headlines.find((v) => v.id === 'h1')!;
    const r2 = applyProposal(r1.state, proposal(headline('B'), r1.state), opts('h2'));
    expect(r2.state.library.profile.headlines.map((v) => v.id)).toEqual(['headline-default', 'h1']);
    expect(r2.state.library.profile.headlines[1].content.fr.title).toBe('B');
    expect(r2.replaced).toEqual([{ key: 'headline/h1', previous }]);

    cv(r2.state, 'cv2').headlineVariantId = 'h1';
    const r3 = applyProposal(r2.state, proposal(headline('C'), r2.state), opts('h3'));
    expect(r3.state.library.profile.headlines.find((v) => v.id === 'h1')!.content.fr.title).toBe('B');
    expect(cv(r3.state, 'cv1').headlineVariantId).toBe('h3');
    expect(r3.replaced).toEqual([]);
  });
});

describe('applyProposal — layout', () => {
  it('applies remove / add / moveItem / moveSection in order', () => {
    const s0 = baseState();
    cv(s0, 'cv1').sections.push({ kind: 'skill', items: [{ entryId: 'skill-0', variantId: 'skill-0-default' }] });
    const body: ProposalBody = {
      type: 'layout',
      ops: [
        { op: 'add', entryId: 'exp-1', variantId: 'exp-1-default' },
        { op: 'remove', entryId: 'skill-0' },
        { op: 'add', entryId: 'edu-0', variantId: 'edu-0-default' },
        { op: 'moveItem', entryId: 'exp-1', toIndex: 0 },
        { op: 'moveSection', kind: 'education', toIndex: 0 },
      ],
    };
    const next = applyProposal(s0, proposal(body, s0), opts()).state;
    expect(cv(next, 'cv1').sections).toEqual([
      { kind: 'education', items: [{ entryId: 'edu-0', variantId: 'edu-0-default' }] },
      {
        kind: 'experience',
        items: [
          { entryId: 'exp-1', variantId: 'exp-1-default' },
          { entryId: 'exp-0', variantId: 'exp-0-default' },
        ],
      },
      { kind: 'skill', items: [] },
    ]);
  });

  it('adds at the given position', () => {
    const s0 = baseState();
    const body: ProposalBody = { type: 'layout', ops: [{ op: 'add', entryId: 'exp-1', variantId: 'exp-1-default', position: 0 }] };
    const next = applyProposal(s0, proposal(body, s0), opts()).state;
    expect(cv(next, 'cv1').sections[0].items.map((i) => i.entryId)).toEqual(['exp-1', 'exp-0']);
  });
});

describe('applyProposal — group', () => {
  it('applies every part on the same state', () => {
    const s0 = baseState();
    const body: ProposalBody = {
      type: 'group',
      parts: [
        entryVariant('git'),
        { type: 'dossier', entryId: 'exp-0', section: 'Technologies et méthodes', text: '- Git.' },
      ],
    };
    const next = applyProposal(s0, proposal(body, s0, { usesChatFacts: true }), opts('n1')).state;
    expect(cv(next, 'cv1').sections[0].items[0].variantId).toBe('n1');
    expect(entry(next, 'exp-0').dossier).toBe('## Contexte\nA\n\n## Technologies et méthodes\n- Git.\n');
    expect(entry(s0, 'exp-0').dossier).toBe('## Contexte\nA\n');
  });
});

describe('validateProposal', () => {
  const valid = (body: ProposalBody, over: Partial<Proposal> = {}) => {
    const s = baseState();
    const { fingerprints: _f, ...rest } = proposal(body, s, over);
    return validateProposal(rest, s);
  };

  it('accepts a valid proposal', () => {
    expect(valid(entryVariant('x'))).toEqual([]);
    expect(
      valid(
        {
          type: 'group',
          parts: [
            entryVariant('x'),
            { type: 'dossier', entryId: 'exp-0', section: 'Projets', text: 'P' },
          ],
        },
        { usesChatFacts: true },
      ),
    ).toEqual([]);
  });

  it('rejects an unknown CV', () => {
    const s = baseState();
    const { fingerprints: _f, ...rest } = proposal(entryVariant('x'), s);
    expect(validateProposal({ ...rest, cvId: 'nope' }, s)).toEqual(['CV inconnu : nope']);
  });

  it('rejects an unknown entry', () => {
    expect(valid(entryVariant('x', 'nope'))).toEqual(['Entrée inconnue : nope']);
  });

  it('rejects a dossier on an entry that is not an experience or education', () => {
    expect(valid({ type: 'dossier', entryId: 'skill-0', section: 'Contexte', text: 'x' })).toHaveLength(1);
  });

  it('rejects FR and EN with different keys, or empty texts', () => {
    expect(
      valid({ type: 'entryVariant', entryId: 'exp-0', content: { fr: { description: 'a' }, en: { context: 'a' } } }),
    ).toHaveLength(1);
    expect(
      valid({ type: 'entryVariant', entryId: 'exp-0', content: { fr: { description: ' ' }, en: { description: '' } } }),
    ).toHaveLength(1);
    expect(
      valid({ type: 'headline', content: { fr: { title: '', introduction: '' }, en: { title: '', introduction: '' } } }),
    ).toHaveLength(1);
  });

  it('rejects a layout add of a variant that belongs to another entry', () => {
    expect(valid({ type: 'layout', ops: [{ op: 'add', entryId: 'exp-1', variantId: 'exp-0-default' }] })).toHaveLength(1);
  });

  it('requires a dossier part when the proposal uses chat facts', () => {
    expect(valid(entryVariant('x'), { usesChatFacts: true })).toEqual([
      'Un fait donné dans la discussion doit être consigné dans le dossier (proposition groupée)',
    ]);
  });
});

describe('fingerprintsFor', () => {
  it('covers only what the body reads or modifies', () => {
    const s = baseState();
    const c = cv(s, 'cv1');
    expect(fingerprintsFor(entryVariant('x'), c, s)).toEqual({
      'exp-0/exp-0-default': variantHash(entry(s, 'exp-0').variants[0]),
    });
    expect(fingerprintsFor({ type: 'dossier', entryId: 'exp-0', section: 'Contexte', text: 'x' }, c, s)).toEqual({
      'dossier/exp-0': hashString('## Contexte\nA\n'),
    });
    expect(fingerprintsFor({ type: 'layout', ops: [{ op: 'remove', entryId: 'exp-0' }] }, c, s)).toEqual({
      'layout/cv1': hashString(JSON.stringify(c.sections)),
    });
    expect(Object.keys(fingerprintsFor({ type: 'headline', content: { fr: { title: 'a', introduction: '' }, en: { title: 'a', introduction: '' } } }, c, s))).toEqual(['headline/headline-default']);
  });
});

describe('staleKeys', () => {
  it('flags only the data read by the proposal', () => {
    const s0 = baseState();
    const onExp = proposal(entryVariant('later'), s0);
    const onHeadline = proposal(
      { type: 'headline', content: { fr: { title: 'T', introduction: 'I' }, en: { title: 'T', introduction: 'I' } } },
      s0,
    );
    expect(staleKeys(onExp, s0)).toEqual([]);

    const s1 = applyProposal(s0, proposal(entryVariant('first'), s0), opts('n1')).state;
    expect(staleKeys(onExp, s1)).toEqual(['exp-0/exp-0-default']);
    expect(staleKeys(onHeadline, s1)).toEqual([]);
  });

  it('flags a proposal on an entry absent from the CV once another one added it', () => {
    const s0 = baseState();
    const a = proposal(entryVariant('A', 'exp-1'), s0, { id: 'a' });
    const b = proposal(entryVariant('B', 'exp-1'), s0, { id: 'b' });
    expect(b.fingerprints).toEqual({ 'exp-1/': 'absent' });
    expect(staleKeys(b, s0)).toEqual([]);

    const s1 = applyProposal(s0, a, opts('n1')).state;
    expect(staleKeys(b, s1)).toEqual(['exp-1/']);
  });

  it('flags a headline proposal made when the CV headline did not resolve', () => {
    const s0 = baseState();
    cv(s0, 'cv1').headlineVariantId = 'gone';
    const body: ProposalBody = {
      type: 'headline',
      content: { fr: { title: 'T', introduction: 'I' }, en: { title: 'T', introduction: 'I' } },
    };
    const a = proposal(body, s0, { id: 'a' });
    const b = proposal(body, s0, { id: 'b' });
    expect(b.fingerprints).toEqual({ 'headline/': 'absent' });

    const s1 = applyProposal(s0, a, opts('h1')).state;
    expect(staleKeys(b, s1)).toEqual(['headline/']);
  });

  it('flags a changed dossier', () => {
    const s0 = baseState();
    const p = proposal({ type: 'dossier', entryId: 'exp-0', section: 'Contexte', text: 'B' }, s0);
    const s1 = applyProposal(s0, p, opts()).state;
    expect(staleKeys(p, s1)).toEqual(['dossier/exp-0']);
  });
});

describe('newEntry', () => {
  const withRigueur = (): AssistantState => {
    const s = baseState();
    s.library.entries.push({
      id: 'soft-0',
      kind: 'softSkill',
      facts: {},
      variants: [{ id: 'soft-0-default', name: 'Défaut', content: { fr: { label: 'Rigueur' }, en: { label: 'Rigor' } } }],
    });
    return s;
  };
  type NewEntry = Extract<ProposalPart, { type: 'newEntry' }>;
  const newSoft = (label: string, over: Partial<NewEntry> = {}): ProposalPart => ({
    type: 'newEntry',
    kind: 'softSkill',
    facts: {},
    content: { fr: { label }, en: { label: `${label} (en)` } },
    addToCv: true,
    ...over,
  });
  const valid = (body: ProposalBody, s = withRigueur(), over: Partial<Proposal> = {}) => {
    const { fingerprints: _f, ...rest } = proposal(body, s, over);
    return validateProposal(rest, s);
  };

  it('creates the entry with a dedicated variant and adds it to the CV at position', () => {
    const s0 = withRigueur();
    cv(s0, 'cv1').sections.push({ kind: 'softSkill', items: [{ entryId: 'soft-0', variantId: 'soft-0-default' }] });
    const before = structuredClone(s0);
    const next = applyProposal(s0, proposal(newSoft('Autonomie', { position: 0 }), s0), opts('e1', 'v1')).state;

    expect(entry(next, 'e1')).toEqual({
      id: 'e1',
      kind: 'softSkill',
      facts: {},
      variants: [
        { id: 'v1', name: 'CV 1 · 2026-12-09', cvId: 'cv1', content: { fr: { label: 'Autonomie' }, en: { label: 'Autonomie (en)' } } },
      ],
    });
    expect(cv(next, 'cv1').sections[1].items).toEqual([
      { entryId: 'e1', variantId: 'v1' },
      { entryId: 'soft-0', variantId: 'soft-0-default' },
    ]);
    expect(cv(next, 'cv2')).toEqual(cv(s0, 'cv2'));
    expect(s0).toEqual(before);
  });

  it('creates the section at the end when absent', () => {
    const s0 = withRigueur();
    const next = applyProposal(s0, proposal(newSoft('Autonomie'), s0), opts('e1', 'v1')).state;
    expect(cv(next, 'cv1').sections.at(-1)).toEqual({ kind: 'softSkill', items: [{ entryId: 'e1', variantId: 'v1' }] });
  });

  it('addToCv false adds nothing to the CV', () => {
    const s0 = withRigueur();
    const next = applyProposal(s0, proposal(newSoft('Autonomie', { addToCv: false }), s0), opts('e1', 'v1')).state;
    expect(entry(next, 'e1').variants).toHaveLength(1);
    expect(cv(next, 'cv1')).toEqual(cv(s0, 'cv1'));
  });

  it('accepts a valid new entry', () => {
    expect(valid(newSoft('Autonomie'))).toEqual([]);
    expect(
      valid({
        type: 'newEntry',
        kind: 'reference',
        facts: { name: 'Jane Doe' },
        content: { fr: { job: 'CTO' }, en: { job: 'CTO' } },
        addToCv: false,
      }),
    ).toEqual([]);
  });

  it('rejects a duplicate of an existing entry of the same kind (normalized FR label)', () => {
    expect(valid(newSoft(' rigueur '))).toEqual(['Cette entrée existe déjà (soft-0) : proposez une variante ou un ajout au CV']);
    expect(valid(newSoft('Rigueur', { kind: 'hobby' }))).toEqual([]);
  });

  it('rejects two identical new entries in the same group', () => {
    expect(valid({ type: 'group', parts: [newSoft('Autonomie'), newSoft('autonomie')] })).toHaveLength(1);
  });

  it('rejects a missing required field, an unknown kind or empty content', () => {
    expect(valid(newSoft(''))).toHaveLength(1);
    expect(
      valid({
        type: 'newEntry',
        kind: 'experience',
        facts: { company: 'X' },
        content: { fr: { title: 'Dev' }, en: { title: 'Dev' } },
        addToCv: true,
      }),
    ).toEqual(['Nouvelle entrée (experience) : champ obligatoire manquant : date']);
    expect(
      valid({ type: 'newEntry', kind: 'reference', facts: {}, content: { fr: { job: 'CTO' }, en: { job: 'CTO' } }, addToCv: true }),
    ).toEqual(['Nouvelle entrée (reference) : champ obligatoire manquant : facts.name']);
    expect(valid(newSoft('X', { kind: 'nope' as never }))).toEqual(['Type d\'entrée inconnu : nope']);
    expect(
      valid({ type: 'newEntry', kind: 'softSkill', facts: {}, content: { fr: { label: 'A' }, en: { label: ' ' } }, addToCv: true }),
    ).not.toEqual([]);
  });

  it('rejects a dossier part on an entry created in the same group', () => {
    expect(
      valid(
        { type: 'group', parts: [newSoft('Autonomie'), { type: 'dossier', entryId: 'new', section: 'Projets', text: 'P' }] },
        withRigueur(),
        { usesChatFacts: true },
      ),
    ).toEqual(['Entrée inconnue : new (un ajout au dossier doit viser une entrée existante)']);
  });

  const withExperience = (): AssistantState => {
    const s = baseState();
    s.library.entries.push(
      {
        id: 'exp-web',
        kind: 'experience',
        facts: { company: 'Acme' },
        variants: [{ id: 'exp-web-default', name: 'Défaut', content: { fr: { title: 'Développeur web', date: '2020 - 2022' }, en: { title: 'Web developer', date: '2020 - 2022' } } }],
      },
      {
        id: 'edu-m',
        kind: 'education',
        facts: { school: 'Université A' },
        variants: [{ id: 'edu-m-default', name: 'Défaut', content: { fr: { diploma: 'Master' }, en: { diploma: 'Master' } } }],
      },
    );
    return s;
  };
  const newExp = (company: string, date = '2020 - 2022', over: Partial<NewEntry> = {}): ProposalPart => ({
    type: 'newEntry',
    kind: 'experience',
    facts: { company },
    content: { fr: { title: 'Développeur Web', date }, en: { title: 'Web developer', date } },
    addToCv: true,
    ...over,
  });
  const newEdu = (school: string): ProposalPart => ({
    type: 'newEntry',
    kind: 'education',
    facts: { school },
    content: { fr: { diploma: 'master' }, en: { diploma: 'Master' } },
    addToCv: false,
  });

  it('keys experiences on title + company + date and education on diploma + school', () => {
    const s = withExperience();
    expect(valid(newExp('Globex'), s)).toEqual([]);
    expect(valid(newExp('Acme', '2023 - 2024'), s)).toEqual([]);
    expect(valid(newExp('ACME'), s)).toEqual(['Cette entrée existe déjà (exp-web) : proposez une variante ou un ajout au CV']);
    expect(valid(newEdu('Université B'), s)).toEqual([]);
    expect(valid(newEdu('université a'), s)).toEqual(['Cette entrée existe déjà (edu-m) : proposez une variante ou un ajout au CV']);
    expect(valid({ type: 'group', parts: [newExp('Globex'), newExp('Initech')] }, s)).toEqual([]);
    expect(valid({ type: 'group', parts: [newExp('Globex'), newExp('globex')] }, s)).toHaveLength(1);
    const c = cv(s, 'cv1');
    expect(fingerprintsFor(newExp('Globex'), c, s)).toEqual({ 'new/experience/developpeur web|globex|2020 - 2022': 'absent' });
    expect(fingerprintsFor(newExp('Acme'), c, s)).toEqual({ 'new/experience/developpeur web|acme|2020 - 2022': 'exp-web' });
  });

  it('stores the dossier of a new experience, which records chat facts', () => {
    const s0 = withExperience();
    const part = newExp('Globex', '2020 - 2022', { dossier: '## Projets\n- Refonte.\n' });
    expect(valid(part, s0, { usesChatFacts: true })).toEqual([]);
    expect(valid({ type: 'group', parts: [part] }, s0, { usesChatFacts: true })).toEqual([]);
    expect(valid(newExp('Globex', '2020 - 2022', { dossier: ' ' }), s0, { usesChatFacts: true })).toEqual([
      'Un fait donné dans la discussion doit être consigné dans le dossier (proposition groupée)',
    ]);
    const next = applyProposal(s0, proposal(part, s0, { usesChatFacts: true }), opts('e1', 'v1')).state;
    expect(entry(next, 'e1').dossier).toBe('## Projets\n- Refonte.\n');
    expect(entry(applyProposal(s0, proposal(newExp('Globex'), s0), opts('e2', 'v2')).state, 'e2')).not.toHaveProperty('dossier');
  });

  it('refuses a dossier on a new entry that is not an experience or education', () => {
    expect(valid(newSoft('Autonomie', { dossier: 'x' }))).toEqual([
      "Un dossier n'est possible que pour une expérience ou une formation",
    ]);
  });

  it('is fingerprinted as absent and becomes stale once an identical entry exists', () => {
    const s0 = withRigueur();
    const a = proposal(newSoft('Autonomie'), s0, { id: 'a' });
    const b = proposal(newSoft('autonomie'), s0, { id: 'b' });
    expect(b.fingerprints).toEqual({ 'new/softSkill/autonomie': 'absent' });
    expect(staleKeys(b, s0)).toEqual([]);

    const s1 = applyProposal(s0, a, opts('e1', 'v1')).state;
    expect(staleKeys(b, s1)).toEqual(['new/softSkill/autonomie']);
  });
});
