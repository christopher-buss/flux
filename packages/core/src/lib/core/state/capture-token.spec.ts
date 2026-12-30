import { describe, expect, it } from "@rbxts/jest-globals";

import { createEntry, createPressedEntry } from "#test/helpers/unit/entry";
import { EntryCaptureToken } from "./capture-token";

const INERT_FLAGS = {
	axisBecameActive: false,
	axisBecameInactive: false,
	canceled: false,
	justPressed: false,
	justReleased: false,
	ongoing: false,
	pressed: false,
	triggered: false,
};

function readFlags(token: EntryCaptureToken): typeof INERT_FLAGS {
	return {
		axisBecameActive: token.axisBecameActive(),
		axisBecameInactive: token.axisBecameInactive(),
		canceled: token.canceled(),
		justPressed: token.justPressed(),
		justReleased: token.justReleased(),
		ongoing: token.ongoing(),
		pressed: token.pressed(),
		triggered: token.triggered(),
	};
}

describe("capture-token", () => {
	describe("capture token", () => {
		it("should capture the entry until it is released", () => {
			expect.assertions(2);

			const viewer = {};
			const entry = createEntry();
			const token = new EntryCaptureToken(entry, viewer);

			expect(entry.captures[0]).toBe(viewer);

			token.release();

			expect(entry.captures.isEmpty()).toBeTrue();
		});

		it("should read a press", () => {
			expect.assertions(2);

			const token = new EntryCaptureToken(createPressedEntry(), {});

			expect(token.getValue()).toBeTrue();
			expect(readFlags(token)).toStrictEqual({
				...INERT_FLAGS,
				axisBecameActive: true,
				justPressed: true,
				pressed: true,
				triggered: true,
			});
		});

		it("should read a release", () => {
			expect.assertions(1);

			const entry = createEntry({ previousTriggerState: "triggered", previousValue: true });

			expect(readFlags(new EntryCaptureToken(entry, {}))).toStrictEqual({
				...INERT_FLAGS,
				axisBecameInactive: true,
				justReleased: true,
			});
		});

		it("should read an ongoing trigger and its durations", () => {
			expect.assertions(3);

			const entry = createEntry({
				duration: 2,
				previousDuration: 3,
				triggerState: "ongoing",
			});
			const token = new EntryCaptureToken(entry, {});

			expect(token.ongoing()).toBeTrue();
			expect(token.currentDuration()).toBe(2);
			expect(token.previousDuration()).toBe(3);
		});

		it("should read each value type", () => {
			expect.assertions(4);

			const throttle = new EntryCaptureToken(
				createEntry({ kind: "Direction1D", value: 0.5 }),
				{},
			);
			const move = new EntryCaptureToken(
				createEntry({ kind: "Direction2D", value: new Vector2(1, 0) }),
				{},
			);
			const fly = new EntryCaptureToken(
				createEntry({ kind: "Direction3D", value: new Vector3(1, 0, 0) }),
				{},
			);
			const aim = new EntryCaptureToken(
				createEntry({ kind: "ViewportPosition", value: new Vector2(4, 3) }),
				{},
			);

			expect(throttle.axis1d()).toBe(0.5);
			expect(move.direction2d()).toStrictEqual(new Vector2(1, 0));
			expect(fly.axis3d()).toStrictEqual(new Vector3(1, 0, 0));
			expect(aim.position2d()).toStrictEqual(new Vector2(4, 3));
		});

		it("should claim the entry", () => {
			expect.assertions(2);

			const entry = createEntry();
			const token = new EntryCaptureToken(entry, {});

			expect(token.claim()).toBeTrue();
			expect(entry.claimed).toBeTrue();
		});

		it("should read the cancel when it is released during a press", () => {
			expect.assertions(1);

			const token = new EntryCaptureToken(createPressedEntry(), {});
			token.release();

			expect(token.canceled()).toBeTrue();
		});
	});

	describe("capture token below another capture", () => {
		it("should read a press as inert", () => {
			expect.assertions(4);

			const entry = createEntry({
				duration: 2,
				kind: "Direction1D",
				previousDuration: 3,
				previousValue: 0,
				value: 0,
			});
			const token = new EntryCaptureToken(entry, {});
			entry.captures.push({});
			entry.triggerState = "triggered";
			entry.value = 0.5;

			expect(readFlags(token)).toStrictEqual(INERT_FLAGS);
			expect(token.axis1d()).toBe(0);
			expect(token.currentDuration()).toBe(0);
			expect(token.previousDuration()).toBe(0);
		});

		it.each<["canceled" | "none" | "ongoing"]>([["none"], ["ongoing"], ["canceled"]])(
			"should read a release to %s as inert",
			(triggerState) => {
				expect.assertions(1);

				const entry = createEntry({
					previousTriggerState: "triggered",
					previousValue: true,
					triggerState,
				});
				const token = new EntryCaptureToken(entry, {});
				entry.captures.push({});

				expect(readFlags(token)).toStrictEqual(INERT_FLAGS);
			},
		);
	});
});
