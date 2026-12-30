import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionMap } from "../actions/action-types";
import {
	freezeContextBindings,
	getContextConfig,
	getContextPriority,
	listContextActions,
} from "./context-config";

describe("context-config", () => {
	describe("getContextConfig", () => {
		it("should return the config of a declared context", () => {
			expect.assertions(1);

			const gameplay = { bindings: {} };

			expect(getContextConfig({ gameplay }, "gameplay")).toBe(gameplay);
		});

		it("should name an unknown context in the error", () => {
			expect.assertions(1);

			expect(() => getContextConfig({}, "typo")).toThrow("unknown context: typo");
		});
	});

	describe("getContextPriority", () => {
		it("should return the configured priority", () => {
			expect.assertions(1);

			expect(getContextPriority({ bindings: {}, priority: 0 })).toBe(0);
		});

		it("should fall back to the engine default", () => {
			expect.assertions(1);

			expect(getContextPriority({ bindings: {} })).toBe(1000);
		});
	});

	describe("freezeContextBindings", () => {
		it("should freeze the bindings of every action in every context", () => {
			expect.assertions(3);

			const jump = [Enum.KeyCode.Space];
			const move = [Enum.KeyCode.W];
			const confirm = [Enum.KeyCode.Return];
			freezeContextBindings({
				gameplay: { bindings: { jump, move } },
				ui: { bindings: { confirm } },
			});

			expect(table.isfrozen(jump)).toBeTrue();
			expect(table.isfrozen(move)).toBeTrue();
			expect(table.isfrozen(confirm)).toBeTrue();
		});

		it("should accept bindings that are already frozen", () => {
			expect.assertions(1);

			const jump = table.freeze([Enum.KeyCode.Space]);

			expect(() => {
				freezeContextBindings({ gameplay: { bindings: { jump } } });
			}).never.toThrow();
		});
	});

	describe("listContextActions", () => {
		it("should list only the actions that the context binds", () => {
			expect.assertions(1);

			const actions = {
				crouch: { type: "Bool" },
				jump: { type: "Bool" },
			} satisfies ActionMap;

			expect(
				listContextActions(actions, { bindings: { jump: [Enum.KeyCode.Space] } }),
			).toStrictEqual(["jump"]);
		});
	});
});
