import type { ActionEntry, CaptureViewer } from "./capture-rules";
import { acquireCapture, readCanceled, releaseCapture } from "./capture-rules";
import {
	claimEntry,
	readAxis1d,
	readAxis3d,
	readAxisBecameActive,
	readAxisBecameInactive,
	readCurrentDuration,
	readDirection2d,
	readJustPressed,
	readJustReleased,
	readOngoing,
	readPosition2d,
	readPreviousDuration,
	readTriggered,
	readValue,
} from "./entry-reads";
import type { ActionValueType } from "./value";

export class EntryCaptureToken {
	constructor(
		private readonly entry: ActionEntry,
		private readonly viewer: CaptureViewer,
	) {
		acquireCapture(entry, viewer);
	}

	public axis1d(): number {
		return readAxis1d(this.entry, this.viewer);
	}

	public axis3d(): Vector3 {
		return readAxis3d(this.entry, this.viewer);
	}

	public axisBecameActive(): boolean {
		return readAxisBecameActive(this.entry, this.viewer);
	}

	public axisBecameInactive(): boolean {
		return readAxisBecameInactive(this.entry, this.viewer);
	}

	public canceled(): boolean {
		return readCanceled(this.entry, this.viewer);
	}

	public claim(): boolean {
		return claimEntry(this.entry);
	}

	public currentDuration(): number {
		return readCurrentDuration(this.entry, this.viewer);
	}

	public direction2d(): Vector2 {
		return readDirection2d(this.entry, this.viewer);
	}

	public getValue(): ActionValueType {
		return readValue(this.entry, this.viewer);
	}

	public justPressed(): boolean {
		return readJustPressed(this.entry, this.viewer);
	}

	public justReleased(): boolean {
		return readJustReleased(this.entry, this.viewer);
	}

	public ongoing(): boolean {
		return readOngoing(this.entry, this.viewer);
	}

	public position2d(): Vector2 {
		return readPosition2d(this.entry, this.viewer);
	}

	public pressed(): boolean {
		return readTriggered(this.entry, this.viewer);
	}

	public previousDuration(): number {
		return readPreviousDuration(this.entry, this.viewer);
	}

	public release(): void {
		releaseCapture(this.entry, this.viewer);
	}

	public triggered(): boolean {
		return readTriggered(this.entry, this.viewer);
	}
}
