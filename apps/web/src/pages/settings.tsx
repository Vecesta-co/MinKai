import { AccentPicker, Card, CardContent, CardDescription, CardHeader, CardTitle, ModeToggle } from '@minkai/ui';

export function SettingsPage() {
  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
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
  );
}