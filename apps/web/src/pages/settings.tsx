import { Sparkles } from 'lucide-react';
import {
  AccentPicker,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  ModeToggle,
} from '@minkai/ui';
import { replayOnboarding } from '@/lib/onboarding';

export function SettingsPage() {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <Card>
        <CardHeader>
          <h2 className="font-semibold leading-none">Appearance</h2>
          <CardDescription>
            Theme preferences are saved on this machine and applied before the app paints.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Color mode</span>
            <ModeToggle className="self-start" />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Accent theme</span>
            <AccentPicker />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h2 className="font-semibold leading-none">Getting started</h2>
          <CardDescription>
            Replay the welcome tour to scan your hardware, pick a provider path, or run the demo
            again.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={replayOnboarding}>
            <Sparkles aria-hidden /> Replay welcome tour
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
