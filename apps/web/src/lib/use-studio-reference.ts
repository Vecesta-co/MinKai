import { useCallback, useEffect, useState } from 'react';
import type { Asset } from '@minkai/shared';
import { createApiClient } from './api-client';

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

export function useStudioReference(
  referenceId: string | null,
  assets: Asset[],
  update: (patch: { referenceAssetId: string | null }) => void,
  reportError: (error: unknown) => void,
): {
  reference: Asset | null;
  uploading: boolean;
  uploadReference: (file: File) => Promise<void>;
  clearReference: () => void;
} {
  const [reference, setReference] = useState<Asset | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (referenceId === null) {
      setReference(null);
      return;
    }
    if (reference?.id === referenceId) return;
    const known = assets.find((asset) => asset.id === referenceId);
    if (known) {
      setReference(known);
      return;
    }
    let cancelled = false;
    createApiClient()
      .getAsset(referenceId)
      .then((asset) => {
        if (!cancelled) setReference(asset);
      })
      .catch(() => {
        if (!cancelled) setReference(null);
      });
    return () => {
      cancelled = true;
    };
  }, [referenceId, reference?.id, assets]);

  const uploadReference = useCallback(
    async (file: File): Promise<void> => {
      setUploading(true);
      try {
        const dataBase64 = await fileToBase64(file);
        const asset = await createApiClient().uploadAsset(file.type, dataBase64);
        setReference(asset);
        update({ referenceAssetId: asset.id });
      } catch (error) {
        reportError(error);
      } finally {
        setUploading(false);
      }
    },
    [reportError, update],
  );

  const clearReference = useCallback((): void => {
    setReference(null);
    update({ referenceAssetId: null });
  }, [update]);

  return { reference, uploading, uploadReference, clearReference };
}
