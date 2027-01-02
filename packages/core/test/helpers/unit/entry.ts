import type { ActionEntry } from "#src/lib/core/state/capture-rules";

export function createEntry(fields: Partial<ActionEntry> = {}): ActionEntry {
	return {
		boundaryCancel: undefined,
		captures: [],
		claimed: false,
		duration: 0,
		enabled: true,
		kind: "Bool",
		previousDuration: 0,
		previousTriggerState: "none",
		previousValue: false,
		triggerState: "none",
		value: false,
		...fields,
	};
}

export function createPressedEntry(): ActionEntry {
	return createEntry({ triggerState: "triggered", value: true });
}
