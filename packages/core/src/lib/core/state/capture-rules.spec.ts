import { describe, expect, it } from "@rbxts/jest-globals";

import { createEntry, createPressedEntry } from "#test/helpers/unit/entry";
import {
	acquireCapture,
	endCaptureFrame,
	isSuppressed,
	listDebugCaptures,
	readCanceled,
	releaseCapture,
} from "./capture-rules";

describe("capture-rules", () => {
	describe("isSuppressed", () => {
		it("should let every reader see an entry with no claim and no capture", () => {
			expect.assertions(2);

			const entry = createEntry();

			expect(isSuppressed(entry)).toBeFalse();
			expect(isSuppressed(entry, {})).toBeFalse();
		});

		it("should hide a claimed entry from the capture holder too", () => {
			expect.assertions(2);

			const holder = { label: "holder" };
			const entry = createEntry({ captures: [holder], claimed: true });

			expect(isSuppressed(entry, holder)).toBeTrue();
			expect(isSuppressed(entry)).toBeTrue();
		});

		it("should show a captured entry only to the newest holder", () => {
			expect.assertions(3);

			const older = { label: "older" };
			const newer = {};
			const entry = createEntry();
			acquireCapture(entry, older);
			acquireCapture(entry, newer);

			expect(isSuppressed(entry, newer)).toBeFalse();
			expect(isSuppressed(entry, older)).toBeTrue();
			expect(isSuppressed(entry)).toBeTrue();
		});
	});

	describe("releaseCapture", () => {
		it("should give a flat entry back to the holder below", () => {
			expect.assertions(2);

			const older = { label: "older" };
			const newer = {};
			const entry = createEntry({ captures: [older, newer] });
			releaseCapture(entry, newer);

			expect(isSuppressed(entry, older)).toBeFalse();
			expect(isSuppressed(entry)).toBeTrue();
		});

		it("should ignore a viewer that holds nothing", () => {
			expect.assertions(2);

			const holder = { label: "holder" };
			const entry = createEntry({ captures: [holder], value: true });
			releaseCapture(entry, {});

			expect(entry.captures).toStrictEqual([holder]);
			expect(isSuppressed(entry, holder)).toBeFalse();
		});

		it("should remove a shadowed holder without a drain", () => {
			expect.assertions(3);

			const older = { label: "older" };
			const newer = {};
			const entry = createPressedEntry();
			entry.captures.push(older, newer);
			releaseCapture(entry, older);

			expect(isSuppressed(entry, newer)).toBeFalse();
			expect(readCanceled(entry, older)).toBeFalse();
			expect(entry.captures.size()).toBe(1);
		});
	});

	describe("listDebugCaptures", () => {
		it("should list the holders with their label and traceback, newest last", () => {
			expect.assertions(1);

			const entry = createEntry({
				captures: [{ traceback: "first" }, { label: "menu", traceback: "second" }],
			});

			expect(listDebugCaptures(entry)).toStrictEqual([
				{ traceback: "first" },
				{ label: "menu", traceback: "second" },
			]);
		});
	});

	describe("drain", () => {
		it("should hide a press in flight from everyone after a release", () => {
			expect.assertions(4);

			const older = { label: "older" };
			const newer = {};
			const entry = createPressedEntry();
			entry.captures.push(older, newer);
			releaseCapture(entry, newer);

			expect(isSuppressed(entry)).toBeTrue();
			expect(isSuppressed(entry, older)).toBeTrue();
			expect(isSuppressed(entry, newer)).toBeTrue();
			expect(listDebugCaptures(entry)).toStrictEqual([{ label: "older", traceback: "" }]);
		});

		it("should end at the frame boundary after the value reaches zero", () => {
			expect.assertions(3);

			const holder = { label: "holder" };
			const entry = createPressedEntry();
			entry.captures.push(holder);
			releaseCapture(entry, holder);
			endCaptureFrame(entry);

			expect(isSuppressed(entry)).toBeTrue();

			entry.value = false;

			expect(isSuppressed(entry)).toBeTrue();

			endCaptureFrame(entry);

			expect(isSuppressed(entry)).toBeFalse();
		});

		it("should keep a real holder of a flat entry at the frame boundary", () => {
			expect.assertions(1);

			const holder = { label: "holder" };
			const entry = createEntry({ captures: [holder] });
			endCaptureFrame(entry);

			expect(entry.captures).toStrictEqual([holder]);
		});

		it("should give way to a new capture and cancel nobody", () => {
			expect.assertions(4);

			const first = {};
			const second = {};
			const entry = createPressedEntry();
			entry.captures.push(first);
			releaseCapture(entry, first);
			acquireCapture(entry, second);

			expect(isSuppressed(entry, second)).toBeFalse();
			expect(entry.captures.size()).toBe(1);
			expect(readCanceled(entry)).toBeFalse();
			expect(readCanceled(entry, first)).toBeTrue();
		});

		it("should not start for a position", () => {
			expect.assertions(2);

			const holder = { label: "holder" };
			const entry = createEntry({
				captures: [holder],
				kind: "ViewportPosition",
				value: new Vector2(4, 3),
			});
			releaseCapture(entry, holder);

			expect(isSuppressed(entry)).toBeFalse();
			expect(readCanceled(entry, holder)).toBeFalse();
		});
	});

	describe("readCanceled", () => {
		it("should show a canceled trigger to readers that are not suppressed", () => {
			expect.assertions(3);

			const holder = { label: "holder" };
			const entry = createEntry({ captures: [holder], triggerState: "canceled" });

			expect(readCanceled(entry, holder)).toBeTrue();
			expect(readCanceled(entry)).toBeFalse();
			expect(readCanceled(createEntry())).toBeFalse();
		});

		it("should cancel the reader that a capture displaces", () => {
			expect.assertions(3);

			const first = {};
			const second = {};
			const entry = createPressedEntry();
			acquireCapture(entry, first);

			expect(readCanceled(entry)).toBeTrue();

			acquireCapture(entry, second);

			expect(readCanceled(entry, first)).toBeTrue();
			expect(readCanceled(entry)).toBeFalse();
		});

		it("should cancel nobody when the entry is flat", () => {
			expect.assertions(1);

			const entry = createEntry();
			acquireCapture(entry, {});

			expect(readCanceled(entry)).toBeFalse();
		});

		it("should carry an unread cancel across one frame boundary", () => {
			expect.assertions(2);

			const entry = createPressedEntry();
			acquireCapture(entry, {});
			endCaptureFrame(entry);

			expect(readCanceled(entry)).toBeTrue();

			endCaptureFrame(entry);

			expect(readCanceled(entry)).toBeFalse();
		});

		it("should carry the cancel of a release across one frame boundary", () => {
			expect.assertions(1);

			const holder = {};
			const entry = createPressedEntry();
			entry.captures.push(holder);
			releaseCapture(entry, holder);
			endCaptureFrame(entry);

			expect(readCanceled(entry, holder)).toBeTrue();
		});

		it("should drop a cancel after its reader sees it", () => {
			expect.assertions(1);

			const entry = createPressedEntry();
			acquireCapture(entry, {});
			readCanceled(entry);
			endCaptureFrame(entry);

			expect(readCanceled(entry)).toBeFalse();
		});

		it("should drop a cancel that a claim hides", () => {
			expect.assertions(3);

			const entry = createPressedEntry();
			acquireCapture(entry, {});
			entry.claimed = true;

			expect(readCanceled(entry)).toBeFalse();

			endCaptureFrame(entry);

			expect(entry.claimed).toBeFalse();
			expect(readCanceled(entry)).toBeFalse();
		});
	});
});
