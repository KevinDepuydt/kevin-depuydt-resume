import { describe, expect, it } from 'vitest';
import type { Cv, JobOffer, Library, TextFields } from 'core/model';
import { previewProposal } from 'core/assistant/preview';
import type { AssistantState, Proposal, ProposalBody } from 'core/assistant/proposal';
import { scoreCv } from 'core/ats/score';
import { countPrintedWords } from 'core/ats/text';

const loc = <T extends TextFields>(fr: T, en: T) => ({ fr, en });

const library: Library = {
  profile: {
    name: 'N',
    contact: { email: 'e', phone: 'p', linkedin: 'l', github: 'g' },
    headlines: [
      {
        id: 'h1',
        name: 'Défaut',
        cvId: 'cv1',
        content: loc({ title: 'Dev', introduction: 'Intro fr' }, { title: 'Dev', introduction: 'Intro en' }),
      },
    ],
  },
  entries: [
    {
      id: 'exp-0',
      kind: 'experience',
      facts: { company: 'Acme' },
      dossier: '## Contexte\nA\n\n## Projets\nP\n',
      variants: [
        { id: 'v0', name: 'v0', cvId: 'cv1', content: loc({ title: 'Dev web', description: 'Travail' }, { title: 'Web dev', description: 'Work' }) },
      ],
    },
  ],
};

const cv: Cv = {
  id: 'cv1',
  name: 'CV 1',
  lang: 'fr',
  theme: 'default',
  template: 'modern',
  showPhoto: false,
  headlineVariantId: 'h1',
  sections: [{ kind: 'experience', items: [{ entryId: 'exp-0', variantId: 'v0' }] }],
  updatedAt: '2026-01-01',
};

const state = (): AssistantState => structuredClone({ library, cvs: [cv] });

const offer: JobOffer = {
  id: 'o1',
  title: 'Dev',
  rawText: '',
  lang: 'fr',
  criteria: [{ id: 'c1', label: 'Kafka', synonyms: [], category: 'hardSkill', importance: 'required' }],
};

const now = new Date('2026-12-09T10:00:00Z');
const make = (body: ProposalBody): Proposal => ({
  id: 'p', cvId: 'cv1', createdAt: '', rationale: '', usesChatFacts: false, body, fingerprints: {},
});

describe('previewProposal', () => {
  it('diffs a headline in both languages and scores before/after', () => {
    const s = state();
    const content = loc({ title: 'Dev', introduction: 'Kafka fr' }, { title: 'Dev', introduction: 'Kafka en' });
    const p = previewProposal(make({ type: 'headline', content }), s, offer, {}, now);
    expect(p.target).toBe('Accroche');
    expect(p.diffs).toEqual([
      { label: 'Introduction', lang: 'fr', before: 'Intro fr', after: 'Kafka fr' },
      { label: 'Introduction', lang: 'en', before: 'Intro en', after: 'Kafka en' },
    ]);
    const before = scoreCv({ cv, library, offer, vars: {}, overflowsOnePage: false, now }).score;
    const after = scoreCv({ cv, library: { ...library, profile: { ...library.profile, headlines: [{ ...library.profile.headlines[0], content }] } }, offer, vars: {}, overflowsOnePage: false, now }).score;
    expect(p.score).toMatchObject({ before, after });
    expect(after).toBeGreaterThan(before);
    expect(p.wordsBefore).toBe(countPrintedWords(cv, library, {}));
    expect(p.wordsAfter).toBeGreaterThan(0);
  });

  it('flags keyword stuffing introduced by the proposal', () => {
    const t = 'Kafka Kafka Kafka Kafka';
    const p = previewProposal(
      make({ type: 'headline', content: loc({ title: 'Dev', introduction: t }, { title: 'Dev', introduction: t }) }),
      state(), offer, {}, now,
    );
    expect(p.score?.addedIssues).toContain('keywordStuffing');
  });

  it('has no score without an offer', () => {
    const p = previewProposal(
      make({ type: 'headline', content: loc({ title: 'Dev', introduction: 'x' }, { title: 'Dev', introduction: 'y' }) }),
      state(), undefined, {}, now,
    );
    expect(p.score).toBeUndefined();
  });

  it('diffs every part of a group, dossier by section', () => {
    const p = previewProposal(
      make({
        type: 'group',
        parts: [
          { type: 'entryVariant', entryId: 'exp-0', content: loc({ title: 'Dev web', description: 'Nouveau' }, { title: 'Web dev', description: 'New' }) },
          { type: 'dossier', entryId: 'exp-0', section: 'Projets', text: 'Q' },
        ],
      }),
      state(), undefined, {}, now,
    );
    expect(p.target).toBe('Expérience · Dev web — Acme');
    expect(p.diffs).toContainEqual({ label: 'Description', lang: 'fr', before: 'Travail', after: 'Nouveau' });
    expect(p.diffs).toContainEqual({ label: 'Description', lang: 'en', before: 'Work', after: 'New' });
    expect(p.diffs).toContainEqual({ label: 'Projets', lang: 'fr', before: 'P', after: 'P\nQ' });
    expect(p.diffs).toHaveLength(3);
  });

  it('labels dossier and layout proposals', () => {
    const d = previewProposal(make({ type: 'dossier', entryId: 'exp-0', section: 'Contexte', text: 'B' }), state(), undefined, {}, now);
    expect(d.target).toBe('Dossier · Acme');
    const l = previewProposal(make({ type: 'layout', ops: [{ op: 'remove', entryId: 'exp-0' }] }), state(), undefined, {}, now);
    expect(l.target).toBe('Disposition');
    expect(l.diffs).toHaveLength(1);
    expect(l.diffs[0].label).toBe('Disposition');
  });

  it('labels a new entry variant with the added variant, not the entry id', () => {
    const s = state();
    s.library.entries.push({
      id: 'exp-1',
      kind: 'experience',
      facts: { company: 'Beta' },
      variants: [{ id: 'old', name: 'old', content: loc({ title: 'Ancien' }, { title: 'Old' }) }],
    });
    const p = previewProposal(
      make({ type: 'entryVariant', entryId: 'exp-1', content: loc({ title: 'Lead dev', description: 'X' }, { title: 'Lead dev', description: 'X' }) }),
      s, undefined, {}, now,
    );
    expect(p.target).toBe('Expérience · Lead dev — Beta');
  });
});

describe('previewProposal — newEntry', () => {
  it('labels the new entry and diffs from empty', () => {
    const p = previewProposal(
      make({ type: 'newEntry', kind: 'softSkill', facts: {}, content: loc({ label: 'Autonomie' }, { label: 'Autonomy' }), addToCv: true }),
      state(), offer, {}, now,
    );
    expect(p.target).toBe('Nouvelle entrée · Soft skill · Autonomie');
    expect(p.diffs).toEqual([
      { label: 'Libellé', lang: 'fr', before: '', after: 'Autonomie' },
      { label: 'Libellé', lang: 'en', before: '', after: 'Autonomy' },
    ]);
    expect(p.wordsAfter).toBeGreaterThan(p.wordsBefore);
  });

  it('labels a new experience / education with its company / school and diffs its dossier', () => {
    const exp = previewProposal(
      make({
        type: 'newEntry',
        kind: 'experience',
        facts: { company: 'Globex' },
        content: loc({ title: 'Lead dev', date: '2023' }, { title: 'Lead dev', date: '2023' }),
        addToCv: true,
        dossier: '## Projets\n- Refonte.\n',
      }),
      state(), undefined, {}, now,
    );
    expect(exp.target).toBe('Nouvelle entrée · Expérience · Lead dev — Globex');
    expect(exp.diffs).toContainEqual({ label: 'Dossier', lang: 'fr', before: '', after: '## Projets\n- Refonte.' });
    const edu = previewProposal(
      make({ type: 'newEntry', kind: 'education', facts: { school: 'Université A' }, content: loc({ diploma: 'Master' }, { diploma: 'Master' }), addToCv: false }),
      state(), undefined, {}, now,
    );
    expect(edu.target).toBe('Nouvelle entrée · Formation · Master — Université A');
  });

  it('labels a new reference with its name', () => {
    const p = previewProposal(
      make({ type: 'newEntry', kind: 'reference', facts: { name: 'Jane Doe' }, content: loc({ job: 'CTO' }, { job: 'CTO' }), addToCv: false }),
      state(), undefined, {}, now,
    );
    expect(p.target).toBe('Nouvelle entrée · Référence · Jane Doe');
  });
});
