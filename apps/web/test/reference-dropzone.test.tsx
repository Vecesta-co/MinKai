// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '@minkai/shared';
import { toast } from '@minkai/ui';
import { ReferenceDropzone } from '../src/components/studio/reference-dropzone';
import { stubDomApis } from './dom-setup';

stubDomApis();

const REFERENCE: Asset = {
  id: 'reference-1',
  projectId: null,
  jobId: 'job-1',
  kind: 'image',
  mimeType: 'image/png',
  path: 'assets/ab/reference.png',
  bytes: 100,
  width: 640,
  height: 480,
  durationMs: null,
  favorite: false,
  createdAt: '2026-11-28T00:00:00.000Z',
};

function setup(reference: Asset | null = null, needsReference = false, uploading = false) {
  const onUpload = vi.fn();
  const onClear = vi.fn();
  render(
    <ReferenceDropzone
      reference={reference}
      uploading={uploading}
      needsReference={needsReference}
      onUpload={onUpload}
      onClear={onClear}
    />,
  );
  return { onUpload, onClear };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ReferenceDropzone', () => {
  it('opens the file picker and labels a required reference', () => {
    setup(null, true);
    const input = screen.getByLabelText('Upload reference image') as HTMLInputElement;
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    expect(screen.getByText('(required)')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: /Drag & drop or click to upload/ }));
    expect(click).toHaveBeenCalledOnce();
  });

  it('accepts supported images from the file picker', () => {
    const { onUpload } = setup();
    const file = new File(['png'], 'reference.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Upload reference image'), {
      target: { files: [file] },
    });
    expect(onUpload).toHaveBeenCalledWith(file);
  });

  it('rejects unsupported MIME types without uploading', () => {
    const error = vi.spyOn(toast, 'error').mockReturnValue('toast-id');
    const { onUpload } = setup();
    const file = new File(['svg'], 'reference.svg', { type: 'image/svg+xml' });
    fireEvent.change(screen.getByLabelText('Upload reference image'), {
      target: { files: [file] },
    });
    expect(onUpload).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith('Use a PNG, JPEG, or WebP image.');
  });

  it('ignores an empty file selection', () => {
    const { onUpload } = setup();
    fireEvent.change(screen.getByLabelText('Upload reference image'), { target: { files: [] } });
    expect(onUpload).not.toHaveBeenCalled();
  });

  it('shows drag state and accepts a dropped image', () => {
    const { onUpload } = setup();
    const button = screen.getByRole('button', { name: /Drag & drop or click to upload/ });
    const file = new File(['jpeg'], 'reference.jpg', { type: 'image/jpeg' });
    fireEvent.dragOver(button);
    expect(button.className).toContain('border-primary');
    fireEvent.dragLeave(button);
    expect(button.classList.contains('border-primary')).toBe(false);
    fireEvent.drop(button, { dataTransfer: { files: [file] } });
    expect(onUpload).toHaveBeenCalledWith(file);
  });

  it('shows upload progress', () => {
    setup(null, false, true);
    expect(screen.getByText('Uploading…')).toBeDefined();
    expect(screen.getByRole('button', { name: /Uploading…/ })).toBeDefined();
  });

  it('shows an attached reference and removes it on request', () => {
    const { onClear } = setup(REFERENCE, true);
    expect(screen.getByText('Reference attached')).toBeDefined();
    expect(screen.getByText('640×480 · drives image-to-video')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Remove reference' }));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('omits unknown dimensions from the reference summary', () => {
    setup({ ...REFERENCE, width: null, height: null });
    expect(screen.getByText('drives image-to-image')).toBeDefined();
  });
});
