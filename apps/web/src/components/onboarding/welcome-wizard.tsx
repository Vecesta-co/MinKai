import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { AlertTriangle, ArrowRight, Cloud, Cpu, HardDrive, Sparkles, Wand2, X } from 'lucide-react';
import { Badge, Button, Skeleton, cn } from '@minkai/ui';
import { formatGb, TIER_LABELS } from '@/lib/hardware';
import { useHardwareProfile } from '@/lib/use-hardware-profile';
import { trapDialogFocus } from '@/lib/focus-trap';
import { DemoStep } from './demo-step';

function HardwareSummary() {
  const { state } = useHardwareProfile();

  if (state.kind === 'loading') {
    return (
      <div
        className="flex items-center gap-3 rounded-xl border bg-secondary/40 p-4"
        role="status"
        aria-label="Scanning hardware"
      >
        <Cpu aria-hidden className="size-5 shrink-0 animate-pulse text-primary" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-56" />
        </div>
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="flex items-start gap-3 rounded-xl border bg-secondary/40 p-4 text-sm text-muted-foreground">
        <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-accent-foreground" />
        <span>
          Couldn’t read your hardware. You can still try the demo or connect a hosted provider.
        </span>
      </div>
    );
  }

  const profile = state.profile;
  const gpu = profile.gpus[0];
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-secondary/40 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Cpu aria-hidden className="size-4 text-primary" />
        <span className="text-sm font-medium">Detected tier</span>
        <Badge>{TIER_LABELS[profile.tier]}</Badge>
        <span className="ml-auto text-xs text-muted-foreground">
          {formatGb(profile.memory.totalGb)} RAM
        </span>
      </div>
      <p className="text-sm text-muted-foreground">
        {gpu
          ? `${gpu.name} · ${formatGb(gpu.vramTotalGb)} VRAM`
          : 'No discrete GPU detected — local models will run on CPU.'}
      </p>
      {profile.warnings.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {profile.warnings.slice(0, 2).map((warning) => (
            <li key={warning} className="flex items-start gap-2 text-xs text-accent-foreground">
              <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              <span>{warning}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PathButton({
  icon,
  title,
  description,
  onClick,
  primary = false,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex items-center gap-3 rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring',
        primary
          ? 'border-primary/50 bg-primary/5 hover:bg-primary/10'
          : 'bg-background hover:border-primary/40 hover:bg-secondary/60',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-lg',
          primary ? 'bg-primary text-primary-foreground' : 'bg-secondary text-secondary-foreground',
        )}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-semibold">{title}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </span>
      <ArrowRight
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
      />
    </button>
  );
}

export function WelcomeWizard({ onFinish }: { onFinish: () => void }) {
  const navigate = useNavigate();
  const [step, setStep] = useState<'welcome' | 'demo'>('welcome');
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = document.activeElement;
    const returnFocus = active instanceof HTMLElement && active !== document.body ? active : null;
    dialogRef.current?.focus();
    return () => {
      if (returnFocus?.isConnected) returnFocus.focus();
    };
  }, []);

  useEffect(() => {
    dialogRef.current?.focus();
  }, [step]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') onFinish();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onFinish]);

  function go(path: string): void {
    navigate(path);
    onFinish();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div aria-hidden className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-title"
        tabIndex={-1}
        onKeyDown={trapDialogFocus}
        className="studio-scroll relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border bg-background shadow-2xl focus:outline-none"
      >
        <div className="studio-hero relative overflow-hidden rounded-t-2xl border-b p-6">
          <div aria-hidden className="studio-aurora pointer-events-none absolute inset-0" />
          <div className="relative z-10 flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Sparkles aria-hidden className="size-5" />
            </span>
            <div className="flex flex-col gap-1">
              <h2 id="welcome-title" className="text-xl font-bold tracking-tight">
                {step === 'welcome' ? 'Welcome to MinKai' : 'Your first generation'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {step === 'welcome'
                  ? 'Create images and video with hosted or local models. Let’s get you set up.'
                  : 'Three clicks from here to a finished image — no account required.'}
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto size-8"
              aria-label="Skip setup"
              onClick={onFinish}
            >
              <X aria-hidden />
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-5 p-6">
          {step === 'welcome' ? (
            <>
              <HardwareSummary />
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Choose how to start
                </span>
                <PathButton
                  primary
                  icon={<Wand2 aria-hidden className="size-5" />}
                  title="Try a demo"
                  description="Generate now with zero setup — runs on the local Mock provider."
                  onClick={() => setStep('demo')}
                />
                <PathButton
                  icon={<Cloud aria-hidden className="size-5" />}
                  title="Connect a hosted provider"
                  description="fal, Replicate, or Higgsfield — bring an API key."
                  onClick={() => go('/providers')}
                />
                <PathButton
                  icon={<HardDrive aria-hidden className="size-5" />}
                  title="Set up local ComfyUI"
                  description="Run models on your own GPU. Check hardware and fit first."
                  onClick={() => go('/system')}
                />
              </div>
              <Button variant="ghost" size="sm" className="self-center" onClick={onFinish}>
                Skip for now
              </Button>
            </>
          ) : (
            <DemoStep
              onFinish={onFinish}
              onBack={() => setStep('welcome')}
              onFixKey={() => go('/providers')}
            />
          )}
        </div>
      </div>
    </div>
  );
}
