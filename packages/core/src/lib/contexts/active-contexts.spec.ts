import { describe, expect, it } from "@rbxts/jest-globals";

import { ActiveContexts } from "./active-contexts";

const CONTEXTS = {
	defaulted: { bindings: {} },
	gameplay: { bindings: {}, priority: 0 },
	menu: { bindings: {}, priority: 10, sink: true },
	overlay: { bindings: {}, priority: 20, sink: false },
	vehicle: { bindings: {}, priority: 0 },
};

type Name = keyof typeof CONTEXTS;

function createActive(...names: ReadonlyArray<Name>): ActiveContexts<Name> {
	return new ActiveContexts<Name>(CONTEXTS, names);
}

describe("active-contexts", () => {
	describe("active contexts", () => {
		it("should list the contexts in activation order", () => {
			expect.assertions(1);

			expect(createActive("menu", "gameplay").list()).toStrictEqual(["menu", "gameplay"]);
		});

		it("should activate a repeated context once and keep its position", () => {
			expect.assertions(2);

			const active = createActive("gameplay", "vehicle", "gameplay");

			expect(active.list()).toStrictEqual(["gameplay", "vehicle"]);
			expect(active.getResolutionOrder()).toStrictEqual(["vehicle", "gameplay"]);
		});

		it("should give a list that later changes do not affect", () => {
			expect.assertions(1);

			const active = createActive("gameplay", "vehicle");
			const listed = active.list();
			active.remove("gameplay");

			expect(listed).toStrictEqual(["gameplay", "vehicle"]);
		});

		it("should report which contexts are active", () => {
			expect.assertions(2);

			const active = createActive("gameplay");

			expect(active.has("gameplay")).toBeTrue();
			expect(active.has("menu")).toBeFalse();
		});

		it("should reject the end of a context that is not active", () => {
			expect.assertions(1);

			const active = createActive("gameplay");

			expect(() => {
				active.remove("menu");
			}).toThrow("context not active: menu");
		});
	});

	describe("resolution order", () => {
		it("should be empty with no active context", () => {
			expect.assertions(1);

			expect(createActive().getResolutionOrder()).toBeEmpty();
		});

		it("should put the higher priority first", () => {
			expect.assertions(2);

			expect(createActive("gameplay", "overlay").getResolutionOrder()).toStrictEqual([
				"overlay",
				"gameplay",
			]);
			expect(createActive("overlay", "gameplay").getResolutionOrder()).toStrictEqual([
				"overlay",
				"gameplay",
			]);
		});

		it("should use the engine default for a context with no priority", () => {
			expect.assertions(1);

			expect(createActive("defaulted", "overlay").getResolutionOrder()).toStrictEqual([
				"defaulted",
				"overlay",
			]);
		});

		it("should put the most recently activated context first on a tie", () => {
			expect.assertions(2);

			const active = createActive("gameplay", "vehicle");

			expect(active.getResolutionOrder()).toStrictEqual(["vehicle", "gameplay"]);

			active.remove("gameplay");
			active.add("gameplay");

			expect(active.getResolutionOrder()).toStrictEqual(["gameplay", "vehicle"]);
		});

		it("should stop below a sink until the sink ends", () => {
			expect.assertions(2);

			const active = createActive("gameplay", "menu", "overlay");

			expect(active.getResolutionOrder()).toStrictEqual(["overlay", "menu"]);

			active.remove("menu");

			expect(active.getResolutionOrder()).toStrictEqual(["overlay", "gameplay"]);
		});
	});
});
