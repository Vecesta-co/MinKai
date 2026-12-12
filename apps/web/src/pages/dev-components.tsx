import { Inbox } from 'lucide-react';
import { useState } from 'react';
import {
  AccentPicker,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Kbd,
  Label,
  ModeToggle,
  Skeleton,
  Switch,
  accentThemes,
  toast,
} from '@minkai/ui';

function GallerySection({ mode, accent }: { mode: 'light' | 'dark'; accent: string }) {
  const [switchOn, setSwitchOn] = useState(true);
  return (
    <section
      aria-label={`${accent} accent, ${mode} mode`}
      data-mode={mode}
      data-accent={accent}
      className="rounded-xl border bg-background p-6 text-foreground"
    >
      <h2 className="mb-4 text-sm font-semibold capitalize">
        {accent} · {mode}
      </h2>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button size="sm">Small</Button>
          <Button disabled>Disabled</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>Default</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="accent">Accent</Badge>
          <Badge variant="outline">Outline</Badge>
          <Badge variant="destructive">Destructive</Badge>
          <Kbd>Ctrl K</Kbd>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Card title</CardTitle>
              <CardDescription>Supporting description text.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`gallery-input-${accent}-${mode}`}>Prompt</Label>
                <Input
                  id={`gallery-input-${accent}-${mode}`}
                  placeholder="A quiet harbor at dawn…"
                />
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  checked={switchOn}
                  onCheckedChange={setSwitchOn}
                  label={`Example switch (${accent}, ${mode})`}
                />
                <span className="text-sm text-muted-foreground">
                  Switch is {switchOn ? 'on' : 'off'}
                </span>
              </div>
            </CardContent>
            <CardFooter className="gap-2">
              <Button size="sm">Save</Button>
              <Button size="sm" variant="ghost">
                Cancel
              </Button>
            </CardFooter>
          </Card>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2" aria-label="Skeleton loader example" role="img">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-20 w-full" />
            </div>
            <EmptyState
              icon={Inbox}
              title="Nothing here yet"
              description="Empty states explain what will appear and what to do next."
              className="py-8"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <ModeToggle />
          <AccentPicker />
          <Button
            variant="outline"
            size="sm"
            onClick={() => toast(`Hello from ${accent} in ${mode} mode.`)}
          >
            Show a toast
          </Button>
        </div>
        <div className="flex gap-2" aria-label="Chart color swatches">
          {[1, 2, 3, 4, 5].map((index) => (
            <span
              key={index}
              className="h-6 flex-1 rounded"
              style={{ backgroundColor: `var(--chart-${index})` }}
              title={`chart-${index}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export function DevComponentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Every shared component rendered in all {accentThemes.length} accents × both modes. Press{' '}
        <Kbd>Ctrl K</Kbd> anywhere for the command palette. Theme controls below act on the whole
        app; each section previews its own combination.
      </p>
      {(['light', 'dark'] as const).map((mode) =>
        accentThemes.map((theme) => (
          <GallerySection key={`${theme.id}-${mode}`} mode={mode} accent={theme.id} />
        )),
      )}
    </div>
  );
}
