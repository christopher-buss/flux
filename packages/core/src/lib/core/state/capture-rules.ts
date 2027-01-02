import type { ActionType } from "../../actions/action-types";
import type { TriggerState } from "../../triggers/trigger-types";
import type { DebugCapture } from "./action-state-types";
import type { ActionValueType } from "./value";
import { getMagnitude } from "./value";

export interface CaptureViewer {
	readonly label?: string | undefined;
	readonly traceback?: string | undefined;
}

export interface ActionEntry {
	boundaryCancel: BoundaryCancel | undefined;
	readonly captures: Array<CaptureViewer>;
	claimed: boolean;
	duration: number;
	enabled: boolean;
	readonly kind: ActionType;
	previousDuration: number;
	previousTriggerState: TriggerState;
	previousValue: ActionValueType;
	triggerState: TriggerState;
	value: ActionValueType;
}

interface BoundaryCancel {
	isSeen: boolean;
	readonly viewer: CaptureViewer;
}

const DRAIN_HOLDER: CaptureViewer = {};
const GAMEPLAY_READER: CaptureViewer = {};

export function acquireCapture(entry: ActionEntry, viewer: CaptureViewer): void {
	const displaced = getTopHolder(entry);
	if (displaced === DRAIN_HOLDER) {
		entry.captures.pop();
	} else if (isInFlight(entry)) {
		entry.boundaryCancel = { isSeen: false, viewer: displaced ?? GAMEPLAY_READER };
	}

	entry.captures.push(viewer);
}

export function releaseCapture(entry: ActionEntry, viewer: CaptureViewer): void {
	const index = entry.captures.indexOf(viewer);
	if (index === -1) {
		return;
	}

	const didHoldTop = getTopHolder(entry) === viewer;
	entry.captures.remove(index);

	if (didHoldTop && isInFlight(entry)) {
		entry.boundaryCancel = { isSeen: false, viewer };
		entry.captures.push(DRAIN_HOLDER);
	}
}

export function endCaptureFrame(entry: ActionEntry): void {
	const { boundaryCancel } = entry;
	if (boundaryCancel !== undefined) {
		if (entry.claimed || boundaryCancel.isSeen) {
			entry.boundaryCancel = undefined;
		} else {
			boundaryCancel.isSeen = true;
		}
	}

	entry.claimed = false;

	if (getTopHolder(entry) === DRAIN_HOLDER && !isInFlight(entry)) {
		entry.captures.pop();
	}
}

export function listDebugCaptures({ captures }: ActionEntry): Array<DebugCapture> {
	const holders = new Array<DebugCapture>();
	for (const holder of captures) {
		if (holder === DRAIN_HOLDER) {
			continue;
		}

		const { label, traceback = "" } = holder;
		holders.push(label === undefined ? { traceback } : { label, traceback });
	}

	return holders;
}

export function isSuppressed(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	const topHolder = getTopHolder(entry);
	return entry.claimed || (topHolder !== undefined && topHolder !== viewer);
}

export function readCanceled(entry: ActionEntry, viewer?: CaptureViewer): boolean {
	const { boundaryCancel } = entry;
	if (!entry.claimed && boundaryCancel?.viewer === (viewer ?? GAMEPLAY_READER)) {
		boundaryCancel.isSeen = true;
		return true;
	}

	return !isSuppressed(entry, viewer) && entry.triggerState === "canceled";
}

function getTopHolder(entry: ActionEntry): CaptureViewer | undefined {
	return entry.captures[entry.captures.size() - 1];
}

function isInFlight(entry: ActionEntry): boolean {
	return entry.kind !== "ViewportPosition" && getMagnitude(entry.value) > 0;
}
