import { Images } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button, EmptyState } from '@minkai/ui';

export function LibraryPage() {
  const navigate = useNavigate();
  return (
    <EmptyState
      icon={Images}
      title="Your library is empty"
      description="Every image and video you generate lands here, stored locally on your machine. Browse, re-run, and organize your outputs without anything leaving your device."
      action={<Button onClick={() => navigate('/')}>Make something in Studio</Button>}
    />
  );
}