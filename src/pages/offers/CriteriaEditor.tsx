import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import IconAction from 'components/page/IconAction';
import { newId } from 'core/ids';
import type { AtsCriterion } from 'core/model';
import DraftField from 'pages/library/DraftField';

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
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Critères ({criteria.length})</h2>
      {criteria.length > 0 && (
        <ul aria-label="Critères" className="flex flex-col divide-y">
          {criteria.map((criterion, index) => (
            <li key={criterion.id} className="flex flex-col gap-2 py-3 first:pt-0">
              <div className="grid grid-cols-[minmax(200px,1fr)_14rem_8rem_2.25rem] items-center gap-2">
                <DraftField
                  label=""
                  ariaLabel={`Libellé du critère ${index + 1}`}
                  placeholder="Libellé"
                  value={criterion.label}
                  onCommit={(label) => update(criterion.id, { label })}
                />
                <NativeSelect
                  aria-label={`Catégorie du critère ${index + 1}`}
                  value={criterion.category}
                  onChange={(e) => update(criterion.id, { category: e.target.value as AtsCriterion['category'] })}
                >
                  {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
                <NativeSelect
                  aria-label={`Importance du critère ${index + 1}`}
                  value={criterion.importance}
                  onChange={(e) => update(criterion.id, { importance: e.target.value as AtsCriterion['importance'] })}
                >
                  {Object.entries(IMPORTANCE_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
                <IconAction
                  label={`Supprimer le critère ${index + 1}`}
                  icon={Trash2}
                  onClick={() => onChange((current) => current.filter((c) => c.id !== criterion.id))}
                />
              </div>
              <DraftField
                label=""
                ariaLabel={`Synonymes du critère ${index + 1}`}
                placeholder="Synonymes, séparés par des virgules"
                value={criterion.synonyms.join(', ')}
                onCommit={(value) => update(criterion.id, { synonyms: parseSynonyms(value) })}
              />
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="outline" className="self-start" onClick={add}>
        <Plus />
        Ajouter un critère
      </Button>
    </section>
  );
}
