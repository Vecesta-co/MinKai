import { Download, LayoutGrid, Trash2 } from 'lucide-react';
import type { AppSummary } from '@minkai/shared';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@minkai/ui';

export function AppCard({
  app,
  onOpen,
  onExport,
  onDelete,
}: {
  app: AppSummary;
  onOpen: () => void;
  onExport: () => void;
  onDelete: () => void;
}) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle>{app.name}</CardTitle>
          <Badge variant="secondary">{app.source}</Badge>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <p className="flex-1 text-sm text-muted-foreground">{app.description}</p>
        <div className="flex flex-wrap gap-1">
          <Badge variant="outline">
            <LayoutGrid aria-hidden /> {app.fieldCount} fields
          </Badge>
          {app.tags.map((tag) => (
            <Badge key={tag} variant="outline">
              {tag}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={onOpen}>
            Open App
          </Button>
          <Button size="sm" variant="outline" aria-label={`Export ${app.name}`} onClick={onExport}>
            <Download aria-hidden /> Export
          </Button>
          {app.source !== 'builtin' ? (
            <Button size="sm" variant="ghost" aria-label={`Delete ${app.name}`} onClick={onDelete}>
              <Trash2 aria-hidden /> Delete
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
