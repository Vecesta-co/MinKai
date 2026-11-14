export type WorkflowErrorCode =
  | 'invalid-template'
  | 'unknown-node'
  | 'unknown-input'
  | 'unknown-param'
  | 'missing-param'
  | 'wrong-type'
  | 'out-of-range';

export class WorkflowError extends Error {
  readonly code: WorkflowErrorCode;
  readonly param?: string;

  constructor(code: WorkflowErrorCode, message: string, param?: string) {
    super(message);
    this.name = 'WorkflowError';
    this.code = code;
    this.param = param;
  }
}

export function isWorkflowError(value: unknown): value is WorkflowError {
  return value instanceof WorkflowError;
}
