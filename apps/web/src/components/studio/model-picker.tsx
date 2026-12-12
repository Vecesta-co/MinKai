import { KeyRound } from 'lucide-react';
import type { HardwareProfile, ModelInfo, ProviderInfo } from '@minkai/shared';
import { Badge } from '@minkai/ui';
import { Field, Select } from './controls';
import { FitBadge } from './fit-badge';
import { VerificationBadge } from './verification-badge';

export function ModelPicker({
  models,
  selectedId,
  selected,
  profile,
  provider,
  modelAvailable,
  onSelect,
  onFixKey,
}: {
  models: ModelInfo[];
  selectedId: string;
  selected: ModelInfo | null;
  profile: HardwareProfile | null;
  provider: ProviderInfo | undefined;
  modelAvailable: (model: ModelInfo) => boolean;
  onSelect: (id: string) => void;
  onFixKey: () => void;
}) {
  const available = selected ? modelAvailable(selected) : true;
  return (
    <Field label="Model" htmlFor="studio-model">
      <Select
        id="studio-model"
        value={selectedId}
        onChange={(event) => onSelect(event.target.value)}
      >
        {models.map((model) => (
          <option key={model.id} value={model.id}>
            {model.name}
            {modelAvailable(model) ? '' : ' · needs key'}
          </option>
        ))}
      </Select>
      {selected ? (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {provider ? <Badge variant="outline">{provider.displayName}</Badge> : null}
          {provider ? <VerificationBadge verification={provider.verification} /> : null}
          <FitBadge model={selected} profile={profile} />
          {!available ? (
            <Badge variant="accent">
              <KeyRound aria-hidden /> Needs key
            </Badge>
          ) : null}
        </div>
      ) : null}
      {!available ? (
        <button
          type="button"
          onClick={onFixKey}
          className="self-start text-xs font-medium text-primary underline-offset-2 hover:underline"
        >
          Add an API key to use this model →
        </button>
      ) : null}
    </Field>
  );
}
