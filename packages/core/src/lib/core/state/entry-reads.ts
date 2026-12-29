import type { ActionEntry, CaptureViewer } from "./capture-rules";
import { isSuppressed } from "./capture-rules";
import type { ActionValueType } from "./value";
import { getMagnitude, getNeutralValue } from "./value";

export function claimEntry(entry: ActionEntry): boolean {
	if (entry.claimed) {
		return false;
	}

	entry.claimed = true;
	return true;
}

export function readValue(entry: ActionEntry, viewer?: CaptureViewer): ActionValueType {
	return isSuppressed(entry, viewer) ? getNeutralValue(entry.kind) : entry.value;
}

export function readAxis1d(entry: ActionEntry, viewer?: CaptureViewer): number {
	const value = readValue(entry, viewer);
	assert(typeIs(value, "number"), "axis1d read must be a number");
	return value;
}

export function readAxis3d(entry: ActionEntry, viewer?: CaptureViewer): Vector3 {
	const value = readValue(entry, viewer);
	assert(typeIs(value, "Vector3"), "axis3d read must be a Vector3");
	return value;
}

export function readDirection2d(entry: ActionEntry, viewer?: CaptureViewer): Vector2 {
	const value = readValue(entry, viewer);
	assert(typeIs(value, "Vector2"), "direction2d read must be a Vector2");
	return value;
}

export function readPosition2d(entry: ActionEntry, viewer?: CaptureViewer): Vector2 {
	const value = readValue(entry, viewer);
	assert(typeIs(value, "Vector2"), "position2d read must be a Vector2");
	return value;
}

export function readAxisBecameActive(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	return (
		!isSuppressed(entry, viewer) &&
		getMagnitude(entry.previousValue) === 0 &&
		getMagnitude(entry.value) > 0
	);
}

export function readAxisBecameInactive(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	return (
		!isSuppressed(entry, viewer) &&
		getMagnitude(entry.previousValue) > 0 &&
		getMagnitude(entry.value) === 0
	);
}

export function readTriggered(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	return !isSuppressed(entry, viewer) && entry.triggerState === "triggered";
}

export function readJustPressed(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	return readTriggered(entry, viewer) && entry.previousTriggerState !== "triggered";
}

export function readJustReleased(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	return (
		!isSuppressed(entry, viewer) &&
		entry.previousTriggerState === "triggered" &&
		entry.triggerState !== "triggered"
	);
}

export function readOngoing(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	return !isSuppressed(entry, viewer) && entry.triggerState === "ongoing";
}

export function readCurrentDuration(entry: ActionEntry, viewer?: CaptureViewer): number {
	return isSuppressed(entry, viewer) ? 0 : entry.duration;
}

export function readPreviousDuration(entry: ActionEntry, viewer?: CaptureViewer): number {
	return isSuppressed(entry, viewer) ? 0 : entry.previousDuration;
}
