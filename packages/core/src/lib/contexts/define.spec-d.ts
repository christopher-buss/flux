import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { ContextConfig } from "./define";
import { defineContexts } from "./define";

describe("defineContexts", () => {
	it("should preserve literal context names", () => {
		const contexts = defineContexts({
			gameplay: { bindings: {}, priority: 0 },
			ui: { bindings: {}, priority: 10, sink: true },
		});

		expectTypeOf(contexts).toHaveProperty("gameplay");
		expectTypeOf(contexts).toHaveProperty("ui");
	});

	it("should preserve ContextConfig shape", () => {
		const contexts = defineContexts({
			gameplay: {
				bindings: {
					jump: [Enum.KeyCode.Space],
				},
				priority: 0,
			},
		});

		expectTypeOf(contexts.gameplay).toExtend<ContextConfig>();
	});

	it("should accept context config without priority", () => {
		expectTypeOf(defineContexts).toBeCallableWith({ gameplay: { bindings: {} } });
	});

	it("should reject invalid binding values", () => {
		expectTypeOf<Array<string>>().not.toExtend<ContextConfig["bindings"][string]>();
	});
});
