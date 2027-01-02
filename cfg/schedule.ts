// When a backup is due. Pure.

const DAY = 24 * 60 * 60_000;
const HOUR = 60 * 60_000;

/** An hour of the day, "04:00", as its minutes. */
export function minutesOf(at: string): number | undefined {
	const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(at);
	return match === null ? undefined : Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Whether a backup is due at `now`: at once while none ever succeeded (then an hour after a try that failed), else when
 * the hour `at` of the machine's day came by since the last try.
 */
export function isDue(
	now: number,
	at: number,
	{ triedAt, succeeded }: { readonly triedAt: number; readonly succeeded: boolean },
): boolean {
	if (!succeeded) return now - triedAt >= HOUR;
	const today = new Date(now);
	today.setHours(0, at, 0, 0);
	const last = today.getTime() <= now ? today.getTime() : today.getTime() - DAY;
	return triedAt < last;
}
