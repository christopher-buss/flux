import type {
	ActionConfig,
	ActionMap,
	AllActions,
	AxisActions,
	BoolActions,
	Direction1dActions,
	Direction2dActions,
	Direction3dActions,
	ViewportPositionActions,
} from "../../actions/action-types";
import type { TriggerState } from "../../triggers/trigger-types";
import type { ActionState, CaptureOptions, CaptureToken, DebugCapture } from "./action-state-types";
import type { ActionEntry } from "./capture-rules";
import { endCaptureFrame, listDebugCaptures, readCanceled } from "./capture-rules";
import { EntryCaptureToken } from "./capture-token";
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
import type { ActionValue, ActionValueType } from "./value";
import { getNeutralValue, isValueOfKind } from "./value";

export interface UpdateActionOptions {
	readonly action: string;
	readonly deltaTime: number;
	readonly triggerState: TriggerState;
	readonly value: ActionValueType;
}

export interface ActionStateOptions {
	readonly debug?: boolean;
}

export interface InternalActionState {
	endFrame(): void;
	setEnabled(action: string, enabled: boolean): void;
	updateAction(options: UpdateActionOptions): void;
}

type EntryMap = ReadonlyMap<string, ActionEntry>;

class EntryActionState<T extends ActionMap> implements ActionState<T> {
	constructor(
		private readonly entries: EntryMap,
		private readonly isDebug: boolean,
	) {}

	public axis1d(action: Direction1dActions<T>): number {
		return readAxis1d(getEntry(this.entries, action));
	}

	public axis3d(action: Direction3dActions<T>): Vector3 {
		return readAxis3d(getEntry(this.entries, action));
	}

	public axisBecameActive(action: AxisActions<T>): boolean {
		return readAxisBecameActive(getEntry(this.entries, action));
	}

	public axisBecameInactive(action: AxisActions<T>): boolean {
		return readAxisBecameInactive(getEntry(this.entries, action));
	}

	public canceled(action: AllActions<T>): boolean {
		return readCanceled(getEntry(this.entries, action));
	}

	public capture<A extends AllActions<T>>(
		action: A,
		{ debugLabel }: CaptureOptions = {},
	): CaptureToken<T, A> {
		const viewer =
			this.isDebug && _G.__DEV__ ? { label: debugLabel, traceback: debug.traceback() } : {};

		const token = new EntryCaptureToken(getEntry(this.entries, action), viewer);
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the token has the reads of every action type
		return token as unknown as CaptureToken<T, A>;
	}

	public claim(action: AllActions<T>): boolean {
		return claimEntry(getEntry(this.entries, action));
	}

	public currentDuration(action: AllActions<T>): number {
		return readCurrentDuration(getEntry(this.entries, action));
	}

	public debugCaptures(action: AllActions<T>): ReadonlyArray<DebugCapture> {
		if (!this.isDebug || !_G.__DEV__) {
			return [];
		}

		return listDebugCaptures(getEntry(this.entries, action));
	}

	public direction2d(action: Direction2dActions<T>): Vector2 {
		return readDirection2d(getEntry(this.entries, action));
	}

	public getValue<A extends AllActions<T>>(action: A): ActionValue<T, A> {
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- updateAction rejects a value of another type
		return readValue(getEntry(this.entries, action)) as ActionValue<T, A>;
	}

	public isAvailable(action: AllActions<T>): boolean {
		const entry = getEntry(this.entries, action);
		return entry.enabled && !entry.claimed;
	}

	public isClaimed(action: AllActions<T>): boolean {
		return getEntry(this.entries, action).claimed;
	}

	public isEnabled(action: AllActions<T>): boolean {
		return getEntry(this.entries, action).enabled;
	}

	public justPressed(action: BoolActions<T>): boolean {
		return readJustPressed(getEntry(this.entries, action));
	}

	public justReleased(action: BoolActions<T>): boolean {
		return readJustReleased(getEntry(this.entries, action));
	}

	public ongoing(action: AllActions<T>): boolean {
		return readOngoing(getEntry(this.entries, action));
	}

	public position2d(action: ViewportPositionActions<T>): Vector2 {
		return readPosition2d(getEntry(this.entries, action));
	}

	public pressed(action: BoolActions<T>): boolean {
		return readTriggered(getEntry(this.entries, action));
	}

	public previousDuration(action: AllActions<T>): number {
		return readPreviousDuration(getEntry(this.entries, action));
	}

	public rawJustPressed(action: BoolActions<T>): boolean {
		const { previousValue, value } = getEntry(this.entries, action);
		return value === true && previousValue === false;
	}

	public rawPressed(action: BoolActions<T>): boolean {
		return getEntry(this.entries, action).value === true;
	}

	public triggered(action: AllActions<T>): boolean {
		return readTriggered(getEntry(this.entries, action));
	}
}

export function createActionState<T extends ActionMap>(
	actions: T,
	options?: ActionStateOptions,
): [ActionState<T>, InternalActionState] {
	const entries = new Map<string, ActionEntry>();
	for (const [name, config] of pairs(actions as ActionMap)) {
		entries.set(name, createEntry(config));
	}

	return [
		new EntryActionState<T>(entries, options?.debug === true),
		createInternalState(entries),
	];
}

export function createInertState<T extends ActionMap>(actions: T): ActionState<T> {
	const [state, internal] = createActionState(actions);
	for (const [name] of pairs(actions as ActionMap)) {
		internal.setEnabled(name, false);
	}

	return state;
}

function getEntry(entries: EntryMap, action: string): ActionEntry {
	const entry = entries.get(action);
	assert(entry, `unknown action: ${action}`);
	return entry;
}

function createEntry({ enabled = true, type: kind }: ActionConfig): ActionEntry {
	const neutralValue = getNeutralValue(kind);

	return {
		boundaryCancel: undefined,
		captures: [],
		claimed: false,
		duration: 0,
		enabled,
		kind,
		previousDuration: 0,
		previousTriggerState: "none",
		previousValue: neutralValue,
		triggerState: "none",
		value: neutralValue,
	};
}

function updateEntry(
	entries: EntryMap,
	{ action, deltaTime, triggerState, value }: UpdateActionOptions,
): void {
	const entry = getEntry(entries, action);
	assert(
		isValueOfKind(entry.kind, value),
		`value written to "${action}" does not match its action type "${entry.kind}"`,
	);
	entry.value = value;

	if (triggerState !== entry.triggerState) {
		entry.previousDuration = entry.duration;
		entry.duration = 0;
		entry.triggerState = triggerState;
	}

	if (triggerState !== "none") {
		entry.duration += deltaTime;
	}
}

function createInternalState(entries: EntryMap): InternalActionState {
	return {
		endFrame() {
			for (const [, entry] of entries) {
				entry.previousValue = entry.value;
				entry.previousTriggerState = entry.triggerState;
				endCaptureFrame(entry);
			}
		},
		setEnabled(action, enabled) {
			getEntry(entries, action).enabled = enabled;
		},
		updateAction(options) {
			updateEntry(entries, options);
		},
	};
}
