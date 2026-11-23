/**
 * Tiny global load tracker for the intro loader.
 * Each heavy asset reports progress (0..1); the loader shows the weighted total and reveals the page only when
 * everything is downloaded AND pre-warmed on the GPU, so the first scroll is smooth.
 */
type Listener = () => void;

const WEIGHTS: Record<string, number> = {
  fonts: 0.05,
  globe: 0.15, // hero globe textures + shader compile
  gauntlet: 0.8, // 3D gauntlet + stones: download, decode, texture upload, shader warm-up
};

const progress = new Map<string, number>(Object.keys(WEIGHTS).map((k) => [k, 0]));
const listeners = new Set<Listener>();
let revealed = false;
const revealListeners = new Set<Listener>();

const emit = () => listeners.forEach((l) => l());

export const loading = {
  set(task: keyof typeof WEIGHTS | string, value: number) {
    const prev = progress.get(task) ?? 0;
    const next = Math.min(1, Math.max(prev, value)); // never goes backwards
    if (next === prev) return;
    progress.set(task, next);
    emit();
  },
  done(task: string) {
    loading.set(task, 1);
  },
  /** weighted overall progress 0..1 */
  total() {
    let t = 0;
    for (const [k, w] of Object.entries(WEIGHTS)) t += w * (progress.get(k) ?? 0);
    return t;
  },
  complete() {
    return [...progress.values()].every((v) => v >= 1);
  },
  subscribe(l: Listener) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** called by the loader once its exit animation starts: page becomes interactive */
  reveal() {
    if (revealed) return;
    revealed = true;
    revealListeners.forEach((l) => l());
  },
  isRevealed() {
    return revealed;
  },
  onReveal(l: Listener) {
    if (revealed) {
      l();
      return () => {};
    }
    revealListeners.add(l);
    return () => revealListeners.delete(l);
  },
};
