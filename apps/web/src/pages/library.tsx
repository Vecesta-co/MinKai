import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import {
  Copy,
  Download,
  FolderOpen,
  Images,
  LayoutGrid,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppSummary, Asset, Job, Preset, ProjectDocument } from '@minkai/shared';
import { Badge, Button, Card, CardContent, Input, Skeleton, toast } from '@minkai/ui';
import { AssetSection } from '@/components/library/asset-section';
import { PresetSection } from '@/components/library/preset-section';
import { createApiClient } from '@/lib/api-client';
import { createProjectApiClient } from '@/lib/api-projects';
import { downloadFile } from '@/lib/download-file';
import { createPhase8ApiClient } from '@/lib/phase8-api';

interface LibraryData {
  apps: AppSummary[];
  presets: Preset[];
  projects: ProjectDocument[];
  assets: Asset[];
  jobs: Job[];
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function LibraryPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<LibraryData>({
    apps: [],
    presets: [],
    projects: [],
    assets: [],
    jobs: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [projectBusy, setProjectBusy] = useState<string | null>(null);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    const api = createApiClient();
    const phase8 = createPhase8ApiClient();
    try {
      const [apps, presets, projects, assets, jobs] = await Promise.all([
        phase8.apps(),
        phase8.presets(),
        createProjectApiClient().list(),
        api.assets(),
        api.jobs({ limit: 200 }),
      ]);
      setData({ apps, presets, projects, assets, jobs });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load your Library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const apps = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.apps.filter(
      (app) =>
        !needle ||
        [app.name, app.description, ...app.tags].some((value) =>
          value.toLowerCase().includes(needle),
        ),
    );
  }, [data.apps, query]);
  const projects = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.projects.filter(
      (project) => !needle || project.name.toLowerCase().includes(needle),
    );
  }, [data.projects, query]);

  async function duplicateProject(project: ProjectDocument): Promise<void> {
    setProjectBusy(project.id);
    try {
      await createProjectApiClient().duplicate(project.id);
      await load();
      toast.success('Project duplicated.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not duplicate this project.');
    } finally {
      setProjectBusy(null);
    }
  }

  async function deleteProject(project: ProjectDocument): Promise<void> {
    if (!window.confirm(`Delete “${project.name}”? This cannot be undone.`)) return;
    setProjectBusy(project.id);
    try {
      await createProjectApiClient().remove(project.id);
      setData((current) => ({
        ...current,
        projects: current.projects.filter((entry) => entry.id !== project.id),
      }));
      toast.success('Project deleted.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete this project.');
    } finally {
      setProjectBusy(null);
    }
  }

  async function exportProject(project: ProjectDocument): Promise<void> {
    setProjectBusy(project.id);
    try {
      const envelope = await createProjectApiClient().export(project.id);
      downloadFile(`${project.name}.minkai-project.json`, JSON.stringify(envelope, null, 2));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not export this project.');
    } finally {
      setProjectBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Library</h2>
          <p className="text-sm text-muted-foreground">
            Apps, presets, projects, and generated assets together on this machine.
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh Library"
          onClick={() => void load()}
        >
          <RefreshCw aria-hidden />
        </Button>
      </div>
      <div className="relative max-w-xl">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          aria-label="Search Library"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search everything…"
          className="pl-8"
        />
      </div>
      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}
      {loading ? (
        <div
          role="status"
          aria-label="Loading Library"
          className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
        >
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="h-40" />
          ))}
        </div>
      ) : (
        <>
          <section aria-label="Apps" className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Apps</h2>
              <Badge variant="secondary">{apps.length}</Badge>
              <Link className="ml-auto text-sm font-medium text-primary hover:underline" to="/apps">
                Manage Apps
              </Link>
            </div>
            {apps.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No Apps match.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {apps.map((app) => (
                  <Card key={app.id}>
                    <CardContent className="flex h-full flex-col gap-2 pt-6">
                      <div className="flex items-center gap-2">
                        <LayoutGrid aria-hidden className="size-4 text-primary" />
                        <h3 className="font-semibold">{app.name}</h3>
                      </div>
                      <p className="line-clamp-2 flex-1 text-sm text-muted-foreground">
                        {app.description}
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{app.category}</Badge>
                        <Badge variant="secondary">{app.fieldCount} fields</Badge>
                        <Link
                          className="ml-auto text-sm font-medium text-primary hover:underline"
                          to={`/apps?app=${encodeURIComponent(app.id)}`}
                        >
                          Open
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <PresetSection
            presets={data.presets}
            query={query}
            onUse={(preset) => navigate(`/?preset=${encodeURIComponent(preset.id)}`)}
            onChanged={(presets) => setData((current) => ({ ...current, presets }))}
          />

          <section aria-label="Projects" className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold">Projects</h2>
              <Badge variant="secondary">{projects.length}</Badge>
            </div>
            {projects.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                No projects match.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {projects.map((project) => (
                  <Card key={project.id}>
                    <CardContent className="flex h-full flex-col gap-3 pt-6">
                      <div className="flex items-center gap-3">
                        <FolderOpen aria-hidden className="size-5 text-primary" />
                        <div className="min-w-0">
                          <h3 className="truncate font-semibold">{project.name}</h3>
                          <p className="text-xs text-muted-foreground">
                            Updated {shortDate(project.updatedAt)} · revision {project.revision}
                          </p>
                        </div>
                      </div>
                      <div className="mt-auto flex flex-wrap items-center gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            navigate(`/canvas?project=${encodeURIComponent(project.id)}`)
                          }
                        >
                          <FolderOpen aria-hidden />
                          Open in Canvas
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Duplicate ${project.name}`}
                          disabled={projectBusy === project.id}
                          onClick={() => void duplicateProject(project)}
                        >
                          <Copy aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Export ${project.name}`}
                          disabled={projectBusy === project.id}
                          onClick={() => void exportProject(project)}
                        >
                          <Download aria-hidden />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${project.name}`}
                          disabled={projectBusy === project.id}
                          onClick={() => void deleteProject(project)}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>

          <AssetSection
            assets={data.assets}
            jobs={data.jobs}
            query={query}
            onChanged={(assets) => setData((current) => ({ ...current, assets }))}
          />
          {!query &&
          data.apps.length === 0 &&
          data.presets.length === 0 &&
          data.projects.length === 0 &&
          data.assets.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Images aria-hidden className="size-4" /> Your Library is empty. Generate something in
              Studio to get started.
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
