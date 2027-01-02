import { describe, expect, it } from "@rbxts/jest-globals";

import { createEntry, createPressedEntry } from "#test/helpers/unit/entry";
import type { ActionEntry } from "./capture-rules";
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

const HOLDER = {};

function createCapturedEntry(fields: Partial<ActionEntry>): ActionEntry {
	return createEntry({ captures: [HOLDER], ...fields });
}

describe("entry-reads", () => {
	describe("claimEntry", () => {
		it("should claim an entry one time", () => {
			expect.assertions(3);

			const entry = createEntry();

			expect(claimEntry(entry)).toBeTrue();
			expect(entry.claimed).toBeTrue();
			expect(claimEntry(entry)).toBeFalse();
		});
	});

	describe("value reads", () => {
		it("should give the value to the holder and the neutral value to others", () => {
			expect.assertions(2);

			const entry = createCapturedEntry({ value: true });

			expect(readValue(entry, HOLDER)).toBeTrue();
			expect(readValue(entry)).toBeFalse();
		});

		it("should read each value type", () => {
			expect.assertions(4);

			const axis = createCapturedEntry({ kind: "Direction1D", value: 0.5 });
			const move = createCapturedEntry({ kind: "Direction2D", value: new Vector2(1, 0) });
			const fly = createCapturedEntry({ kind: "Direction3D", value: new Vector3(1, 0, 0) });
			const aim = createCapturedEntry({ kind: "ViewportPosition", value: new Vector2(4, 3) });

			expect(readAxis1d(axis, HOLDER)).toBe(0.5);
			expect(readDirection2d(move, HOLDER)).toStrictEqual(new Vector2(1, 0));
			expect(readAxis3d(fly, HOLDER)).toStrictEqual(new Vector3(1, 0, 0));
			expect(readPosition2d(aim, HOLDER)).toStrictEqual(new Vector2(4, 3));
		});

		it("should reject a read of another value type", () => {
			expect.assertions(4);

			const entry = createEntry();

			expect(() => readAxis1d(entry)).toThrow("axis1d read must be a number");
			expect(() => readAxis3d(entry)).toThrow("axis3d read must be a Vector3");
			expect(() => readDirection2d(entry)).toThrow("direction2d read must be a Vector2");
			expect(() => readPosition2d(entry)).toThrow("position2d read must be a Vector2");
		});
	});

	describe("axis edge reads", () => {
		it("should see a value leave zero", () => {
			expect.assertions(4);

			const started = createCapturedEntry({ previousValue: 0, value: -0.5 });
			const held = createEntry({ previousValue: 0.2, value: 0.5 });
			const resting = createEntry({ previousValue: 0, value: 0 });

			expect(readAxisBecameActive(started, HOLDER)).toBeTrue();
			expect(readAxisBecameActive(started)).toBeFalse();
			expect(readAxisBecameActive(held)).toBeFalse();
			expect(readAxisBecameActive(resting)).toBeFalse();
		});

		it("should see a value return to zero", () => {
			expect.assertions(4);

			const stopped = createCapturedEntry({ previousValue: -0.5, value: 0 });
			const held = createEntry({ previousValue: 0.2, value: 0.5 });
			const resting = createEntry({ previousValue: 0, value: 0 });

			expect(readAxisBecameInactive(stopped, HOLDER)).toBeTrue();
			expect(readAxisBecameInactive(stopped)).toBeFalse();
			expect(readAxisBecameInactive(held)).toBeFalse();
			expect(readAxisBecameInactive(resting)).toBeFalse();
		});
	});

	describe("trigger reads", () => {
		it("should read a press only while the trigger fires", () => {
			expect.assertions(3);

			expect(readTriggered(createPressedEntry())).toBeTrue();
			expect(readTriggered(createEntry({ triggerState: "ongoing" }))).toBeFalse();
			expect(readTriggered(createCapturedEntry({ triggerState: "triggered" }))).toBeFalse();
		});

		it("should read the first frame of a press", () => {
			expect.assertions(3);

			const held = createEntry({
				previousTriggerState: "triggered",
				triggerState: "triggered",
			});

			expect(readJustPressed(createPressedEntry())).toBeTrue();
			expect(readJustPressed(held)).toBeFalse();
			expect(readJustPressed(createEntry())).toBeFalse();
		});

		it("should read the first frame after a press", () => {
			expect.assertions(4);

			const released = createCapturedEntry({ previousTriggerState: "triggered" });
			const held = createEntry({
				previousTriggerState: "triggered",
				triggerState: "triggered",
			});

			expect(readJustReleased(released, HOLDER)).toBeTrue();
			expect(readJustReleased(released)).toBeFalse();
			expect(readJustReleased(held)).toBeFalse();
			expect(readJustReleased(createEntry())).toBeFalse();
		});

		it("should read an ongoing trigger", () => {
			expect.assertions(3);

			const entry = createCapturedEntry({ triggerState: "ongoing" });

			expect(readOngoing(entry, HOLDER)).toBeTrue();
			expect(readOngoing(entry)).toBeFalse();
			expect(readOngoing(createPressedEntry())).toBeFalse();
		});
	});

	describe("duration reads", () => {
		it("should give the durations to the holder and zero to others", () => {
			expect.assertions(4);

			const entry = createCapturedEntry({ duration: 2, previousDuration: 3 });

			expect(readCurrentDuration(entry, HOLDER)).toBe(2);
			expect(readPreviousDuration(entry, HOLDER)).toBe(3);
			expect(readCurrentDuration(entry)).toBe(0);
			expect(readPreviousDuration(entry)).toBe(0);
		});
	});
});
