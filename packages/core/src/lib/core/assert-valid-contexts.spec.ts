import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionMap } from "../actions/action-types";
import type { BindingLike } from "../bindings/binding-types";
import { assertValidContexts } from "./assert-valid-contexts";

const ACTIONS = {
	jump: { type: "Bool" },
	move: { type: "Direction2D" },
} satisfies ActionMap;

function check(menuBindings: Record<string, ReadonlyArray<BindingLike>>): () => void {
	return () => {
		assertValidContexts({
			actions: ACTIONS,
			contexts: {
				gameplay: { bindings: { jump: [Enum.KeyCode.Space], move: [Enum.KeyCode.W] } },
				menu: { bindings: menuBindings },
			},
		});
	};
}

describe("assertValidContexts", () => {
	it("should accept a context that binds only some of the actions", () => {
		expect.assertions(1);

		expect(check({ jump: [Enum.KeyCode.Return] })).never.toThrow();
	});

	it("should name the unknown action and its context", () => {
		expect.assertions(1);

		expect(check({ jump: [Enum.KeyCode.Return], removed: [] })).toThrow(
			"unknown action: removed in context menu",
		);
	});

	it("should refuse a declared binding that is not valid", () => {
		expect.assertions(1);

		expect(check({ jump: [Enum.KeyCode.Return, {}] })).toThrow(
			'Binding for action "jump" has no input source',
		);
	});
});
