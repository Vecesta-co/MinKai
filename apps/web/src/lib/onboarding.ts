// First-run state lives on this machine, like the theme and Studio settings.
// The welcome tour shows once; finishing or skipping it sets the flag so it
// never nags again. Settings can replay it by clearing the flag and firing the
// replay event the shell listens for.

const STORAGE_KEY = 'minkai:onboarding:v1';
const DONE = 'done';

export const REPLAY_ONBOARDING_EVENT = 'minkai:replay-onboarding';

export function isOnboarded(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === DONE;
  } catch {
    // Storage may be unavailable (private mode / quota); run the tour from memory.
    return false;
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(STORAGE_KEY, DONE);
  } catch {
    // Best-effort: without storage the tour simply reappears on the next load.
  }
}

export function resetOnboarding(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function replayOnboarding(): void {
  resetOnboarding();
  window.dispatchEvent(new Event(REPLAY_ONBOARDING_EVENT));
}
