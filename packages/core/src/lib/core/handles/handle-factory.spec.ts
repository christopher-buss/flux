import { fromAny } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import { createHandleFactory } from "./handle-factory";

describe("createHandleFactory", () => {
	it("should start at 0", () => {
		expect.assertions(1);

		const factory = createHandleFactory();
		const handle = factory.allocate();

		expect(handle).toBe(0);
	});

	it("should allocate sequential handles", () => {
		expect.assertions(1);

		const factory = createHandleFactory();
		const first = factory.allocate();
		const second = factory.allocate();

		expect(second).toBe(first + 1);
	});

	it("should allocate unique handles", () => {
		expect.assertions(1);

		const factory = createHandleFactory();
		const first = factory.allocate();
		const second = factory.allocate();

		expect(first).never.toBe(second);
	});

	it("should know only the handles that it gave", () => {
		expect.assertions(3);

		const factory = createHandleFactory();
		const first = factory.allocate();
		const second = factory.allocate();

		expect(factory.hasIssued(first)).toBeTrue();
		expect(factory.hasIssued(second)).toBeTrue();
		expect(factory.hasIssued(fromAny(second + 1))).toBeFalse();
	});
});
