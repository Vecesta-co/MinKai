import type { ProviderVerification } from '@minkai/shared';
import { Badge } from '@minkai/ui';

const LABELS: Record<ProviderVerification, string> = {
  mock: 'Demo',
  contract: 'Contract-tested',
  live: 'Live',
};

const TITLES: Record<ProviderVerification, string> = {
  mock: 'Deterministic mock provider — no keys, GPU, or network needed.',
  contract: 'Passed the mocked HTTP contract suite; not yet run against the live API.',
  live: 'Verified against the live provider API.',
};

export function VerificationBadge({ verification }: { verification: ProviderVerification }) {
  const variant =
    verification === 'live' ? 'default' : verification === 'contract' ? 'outline' : 'secondary';
  return (
    <Badge variant={variant} title={TITLES[verification]}>
      {LABELS[verification]}
    </Badge>
  );
}
