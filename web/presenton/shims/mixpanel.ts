// Ersatz für Presentons utils/mixpanel: keine Telemetrie.
export const MixpanelEvent: Record<string, string> = new Proxy({}, { get: (_t, k) => String(k) });
export type MixpanelProps = Record<string, unknown>;
export function initMixpanel(): void {}
export function track(): void {}
export function trackEvent(_e?: unknown, _p?: unknown): void {}
export async function trackEventImmediately(): Promise<void> {}
export function getDistinctId(): string | undefined { return undefined; }
export function identifyAnonymous(): void {}
export function resetTelemetryCache(): void {}
export function setTelemetryEnabled(): void {}
export default { track, trackEvent };
