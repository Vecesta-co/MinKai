// Every provider/API failure becomes a plain-language message plus one concrete
// action (fix key, retry, switch model). Codes come from the provider taxonomy
// (persisted on the job as errorCode) or the API client's ApiClientError.code.
// Raw provider text is shown only as a trimmed detail line — never a stack.

export type ErrorAction = 'fix-key' | 'retry' | 'switch-model' | 'none';

export interface ErrorGuidance {
  title: string;
  message: string;
  action: ErrorAction;
  actionLabel: string | null;
  detail: string | null;
}

function cleanDetail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const firstLine = raw.split('\n')[0]?.trim() ?? '';
  if (firstLine.length === 0) return null;
  return firstLine.length > 240 ? `${firstLine.slice(0, 239)}…` : firstLine;
}

const ACTION_LABELS: Record<Exclude<ErrorAction, 'none'>, string> = {
  'fix-key': 'Fix API key',
  retry: 'Retry',
  'switch-model': 'Switch model',
};

function guidance(
  title: string,
  message: string,
  action: ErrorAction,
  detail: string | null,
): ErrorGuidance {
  return {
    title,
    message,
    action,
    actionLabel: action === 'none' ? null : ACTION_LABELS[action],
    detail,
  };
}

export function describeError(
  code: string | null | undefined,
  rawMessage?: string | null,
): ErrorGuidance {
  const detail = cleanDetail(rawMessage);
  switch (code) {
    case 'auth':
      return guidance(
        'API key needed',
        'This provider rejected the credentials. Add or fix its API key, then generate again.',
        'fix-key',
        detail,
      );
    case 'rate-limit':
      return guidance(
        'Rate limited',
        'The provider is throttling requests. Wait a few seconds and retry.',
        'retry',
        detail,
      );
    case 'timeout':
      return guidance(
        'Timed out',
        'The provider took too long to respond. Retry, or try a faster model.',
        'retry',
        detail,
      );
    case 'provider-down':
      return guidance(
        'Provider unavailable',
        'The provider could not be reached. Check your connection and retry.',
        'retry',
        detail,
      );
    case 'invalid-input':
    case 'VALIDATION_ERROR':
      return guidance(
        'Settings rejected',
        'The prompt or parameters are not valid for this model. Adjust them and retry.',
        'retry',
        detail,
      );
    case 'unsupported':
    case 'UNSUPPORTED_CAPABILITY':
    case 'MODEL_NOT_SERVED':
    case 'UNKNOWN_PROVIDER':
      return guidance(
        'Model can’t do that',
        'This model does not support the selected mode. Switch to a model that does.',
        'switch-model',
        detail,
      );
    case 'REFERENCE_TOO_LARGE':
    case 'INVALID_IMAGE':
    case 'EMPTY_ASSET':
      return guidance(
        'Reference rejected',
        'That reference image could not be used. Choose a smaller PNG, JPEG, or WebP.',
        'retry',
        detail,
      );
    case 'canceled':
      return guidance('Canceled', 'This generation was canceled.', 'none', detail);
    default:
      return guidance(
        'Generation failed',
        'Something went wrong while generating. Retry, or switch to another model.',
        'retry',
        detail,
      );
  }
}
