import type { HandleStatus } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";

import { enableDevelopmentMode } from "#test/helpers/probes";
import { hasInput } from "./has-input";

function readStatus(status: HandleStatus): () => boolean {
	const source = {
		getHandleStatus(): HandleStatus {
			return status;
		},
	};
	return () => hasInput(source, 7);
}

describe("hasInput", () => {
	it("should tell a registered handle from an ended one", () => {
		expect.assertions(2);

		enableDevelopmentMode();

		expect(readStatus("registered")()).toBeTrue();
		expect(readStatus("ended")()).toBeFalse();
	});

	it("should throw for an unknown handle in development", () => {
		expect.assertions(1);

		enableDevelopmentMode();

		expect(readStatus("unknown")).toThrow(
			"handle 7 was never registered with the core of this FluxProvider",
		);
	});

	it("should read an unknown handle as one with no input in production", () => {
		expect.assertions(1);

		expect(readStatus("unknown")()).toBeFalse();
	});
});
