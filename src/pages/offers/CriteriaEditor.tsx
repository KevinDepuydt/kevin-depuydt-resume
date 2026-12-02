import { newId } from 'core/ids';
import type { AtsCriterion } from 'core/model';
import DraftField from 'pages/library/DraftField';
import { CriteriaList, CriterionRow, Select } from 'pages/offers/offers.styled';

const CATEGORY_LABELS: Record<AtsCriterion['category'], string> = {
  hardSkill: 'Compétence technique',
  softSkill: 'Savoir-être',
  title: 'Intitulé de poste',
  domain: 'Domaine',
  language: 'Langue',
  education: 'Formation',
};

const IMPORTANCE_LABELS: Record<AtsCriterion['importance'], string> = {
  required: 'Requis',
  preferred: 'Souhaité',
};

interface CriteriaEditorProps {
  criteria: AtsCriterion[];
  /** Receives a mutator applied to the latest stored criteria. */
  onChange: (fn: (criteria: AtsCriterion[]) => AtsCriterion[]) => void;
}

function parseSynonyms(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Edits the ATS criteria of an offer; every change is committed through onChange. */
export default function CriteriaEditor({ criteria, onChange }: CriteriaEditorProps) {
  const update = (id: string, changes: Partial<AtsCriterion>) =>
    onChange((current) => current.map((c) => (c.id === id ? { ...c, ...changes } : c)));

  const add = () =>
    onChange((current) => [
      ...current,
      { id: newId(), label: '', synonyms: [], category: 'hardSkill', importance: 'preferred' },
    ]);

  return (
    <div>
      <h2>Critères ({criteria.length})</h2>
      <CriteriaList aria-label="Critères">
        {criteria.map((criterion, index) => (
          <CriterionRow key={criterion.id}>
            <DraftField
              label="Libellé"
              ariaLabel={`Libellé du critère ${index + 1}`}
              value={criterion.label}
              onCommit={(label) => update(criterion.id, { label })}
            />
            <DraftField
              label="Synonymes (séparés par des virgules)"
              ariaLabel={`Synonymes du critère ${index + 1}`}
              value={criterion.synonyms.join(', ')}
              onCommit={(value) => update(criterion.id, { synonyms: parseSynonyms(value) })}
            />
            <Select>
              Importance
              <select
                value={criterion.importance}
                onChange={(e) => update(criterion.id, { importance: e.target.value as AtsCriterion['importance'] })}
              >
                {Object.entries(IMPORTANCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Select>
            <Select>
              Catégorie
              <select
                value={criterion.category}
                onChange={(e) => update(criterion.id, { category: e.target.value as AtsCriterion['category'] })}
              >
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Select>
            <button
              type="button"
              aria-label={`Supprimer le critère ${index + 1}`}
              onClick={() => onChange((current) => current.filter((c) => c.id !== criterion.id))}
            >
              Supprimer
            </button>
          </CriterionRow>
        ))}
      </CriteriaList>
      <button type="button" onClick={add}>
        Ajouter un critère
      </button>
    </div>
  );
}
