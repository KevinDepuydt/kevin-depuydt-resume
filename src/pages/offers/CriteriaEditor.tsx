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
        <table aria-label="Critères" className="w-full table-fixed text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-[24%] pb-1 pr-2 font-medium">Libellé</th>
              <th className="pb-1 pr-2 font-medium">Synonymes (séparés par des virgules)</th>
              <th className="w-[18%] pb-1 pr-2 font-medium">Catégorie</th>
              <th className="w-[12%] pb-1 pr-2 font-medium">Importance</th>
              <th className="w-10 pb-1">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {criteria.map((criterion, index) => (
              <tr key={criterion.id} className="align-top">
                <td className="py-1 pr-2">
                  <DraftField
                    label=""
                    ariaLabel={`Libellé du critère ${index + 1}`}
                    value={criterion.label}
                    onCommit={(label) => update(criterion.id, { label })}
                  />
                </td>
                <td className="py-1 pr-2">
                  <DraftField
                    label=""
                    ariaLabel={`Synonymes du critère ${index + 1}`}
                    value={criterion.synonyms.join(', ')}
                    onCommit={(value) => update(criterion.id, { synonyms: parseSynonyms(value) })}
                  />
                </td>
                <td className="py-1 pr-2">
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
                </td>
                <td className="py-1 pr-2">
                  <NativeSelect
                    aria-label={`Importance du critère ${index + 1}`}
                    value={criterion.importance}
                    onChange={(e) =>
                      update(criterion.id, { importance: e.target.value as AtsCriterion['importance'] })
                    }
                  >
                    {Object.entries(IMPORTANCE_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </NativeSelect>
                </td>
                <td className="py-1">
                  <IconAction
                    label={`Supprimer le critère ${index + 1}`}
                    icon={Trash2}
                    onClick={() => onChange((current) => current.filter((c) => c.id !== criterion.id))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Button type="button" variant="outline" className="self-start" onClick={add}>
        <Plus />
        Ajouter un critère
      </Button>
    </section>
  );
}
