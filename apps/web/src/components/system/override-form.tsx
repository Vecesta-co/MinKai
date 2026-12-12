import { useEffect, useState, type FormEvent } from 'react';
import { hardwareOverrideSchema, type HardwareOverride, type Tier } from '@minkai/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  toast,
} from '@minkai/ui';
import { createApiClient } from '@/lib/api-client';
import { TIER_LABELS } from '@/lib/hardware';

const TIERS: Tier[] = ['cpu-only', 'entry', 'mid', 'high', 'workstation'];

export function OverrideForm({ onSaved }: { onSaved: () => Promise<void> }) {
  const [tier, setTier] = useState('');
  const [ram, setRam] = useState('');
  const [vram, setVram] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    createApiClient()
      .hardwareOverride()
      .then((override) => {
        if (cancelled) return;
        setTier(override.tier ?? '');
        setRam(override.memoryTotalGb !== undefined ? String(override.memoryTotalGb) : '');
        setVram(override.primaryVramGb !== undefined ? String(override.primaryVramGb) : '');
      })
      .catch(() => {
        // A failed load just leaves the form empty; saving still works.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (override: HardwareOverride): Promise<void> => {
    setSaving(true);
    try {
      await createApiClient().saveHardwareOverride(override);
      toast.success('Hardware override saved');
      await onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save the override');
    } finally {
      setSaving(false);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const candidate = {
      tier: tier === '' ? undefined : tier,
      memoryTotalGb: ram === '' ? undefined : Number(ram),
      primaryVramGb: vram === '' ? undefined : Number(vram),
    };
    const parsed = hardwareOverrideSchema.safeParse(candidate);
    if (!parsed.success) {
      toast.error('Override values are invalid: RAM must be positive, VRAM zero or more.');
      return;
    }
    void save(parsed.data);
  };

  const clear = (): void => {
    setTier('');
    setRam('');
    setVram('');
    void save({});
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manual hardware override</CardTitle>
        <CardDescription>
          Detection wrong? Correct the tier, total RAM, or the primary GPU&apos;s VRAM. Stored in
          local settings and applied on every detection.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="override-tier">Tier</Label>
              <select
                id="override-tier"
                value={tier}
                onChange={(event) => setTier(event.target.value)}
                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
              >
                <option value="">Auto-detect</option>
                {TIERS.map((value) => (
                  <option key={value} value={value}>
                    {TIER_LABELS[value]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="override-ram">Total RAM (GB)</Label>
              <Input
                id="override-ram"
                type="number"
                min="0.1"
                step="0.1"
                placeholder="Auto"
                value={ram}
                onChange={(event) => setRam(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="override-vram">Primary GPU VRAM (GB)</Label>
              <Input
                id="override-vram"
                type="number"
                min="0"
                step="0.1"
                placeholder="Auto"
                value={vram}
                onChange={(event) => setVram(event.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save override'}
            </Button>
            <Button type="button" variant="outline" disabled={saving} onClick={clear}>
              Clear
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
