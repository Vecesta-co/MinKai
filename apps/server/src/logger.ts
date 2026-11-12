import { pino, type DestinationStream, type Logger } from 'pino';

export const redactPaths = [
  'req.headers["x-session-token"]',
  'req.headers.authorization',
  'req.headers.cookie',
  'token',
  'apiKey',
  '*.token',
  '*.apiKey',
  'sessionToken',
];

export function createLogger(level: string, destination?: DestinationStream): Logger {
  return pino(
    { level, redact: { paths: redactPaths, censor: '[redacted]' } },
    destination ?? pino.destination(1),
  );
}
