interface ValidationIssue {
  path: PropertyKey[];
  message: string;
}

export function validationErrorDetails(error: unknown): string | null {
  if (!(error instanceof Error) || !('issues' in error)) return null;
  const issues = (error as Error & { issues: ValidationIssue[] }).issues;
  const details = issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.map(String).join('.') : 'file';
    return `${path}: ${issue.message}`;
  });
  return details.length > 0 ? details.join(' ') : null;
}
