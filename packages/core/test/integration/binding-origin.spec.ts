import { fromAny } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import { bool, defineActions, defineContexts, direction2d, FluxCore, position2d } from "#src/index";

const ACTIONS = defineActions({ aim: position2d(), jump: bool(), move: direction2d() });

const CONTEXTS = defineContexts({
	gameplay: {
		bindings: {
			aim: [{ pointerIndex: 1 }],
			jump: [Enum.KeyCode.Space, Enum.KeyCode.ButtonA],
			move: [
				{
					down: Enum.KeyCode.S,
					left: Enum.KeyCode.A,
					right: Enum.KeyCode.D,
					up: Enum.KeyCode.W,
				},
			],
		},
		priority: 0,
	},
	ui: {
		bindings: { jump: [Enum.KeyCode.Return] },
		priority: 10,
	},
});

function register(context: keyof typeof CONTEXTS, ...others: ReadonlyArray<"ui">) {
	const core = new FluxCore({ actions: ACTIONS, contexts: CONTEXTS });
	return {
		core,
		handle: core.register({ contexts: [context, ...others], parent: new Instance("Folder") }),
	};
}

describe("binding-origin", () => {
	describe("getBindingOrigin", () => {
		it("should report a declared action with no override as a default", () => {
			expect.assertions(2);

			const { core, handle } = register("gameplay");

			expect(
				core.getBindingOrigin({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toBe("default");
			expect(
				core.getBindingOrigin({
					action: "aim",
					context: "gameplay",
					handle,
					platform: "touch",
				}),
			).toBe("default");
		});

		it("should report different origins for two platforms on the same action", () => {
			expect.assertions(2);

			const { core, handle } = register("gameplay");
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle,
				platform: "gamepad",
			});

			expect(
				core.getBindingOrigin({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "gamepad",
				}),
			).toBe("override");
			expect(
				core.getBindingOrigin({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toBe("default");
		});

		it("should report a deliberately unbound platform as an override", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");
			core.rebindForPlatform({ action: "jump", bindings: [], handle, platform: "keyboard" });

			expect(
				core.getBindingOrigin({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toBe("override");
		});

		it("should report an action the context does not declare as undeclared", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay", "ui");

			expect(
				core.getBindingOrigin({
					action: "move",
					context: "ui",
					handle,
					platform: "keyboard",
				}),
			).toBe("undeclared");
		});

		it("should let a context declaration outrank an override when scoped", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay", "ui");
			core.rebindForPlatform({
				action: "move",
				bindings: [Enum.KeyCode.Up],
				handle,
				platform: "keyboard",
			});

			expect(
				core.getBindingOrigin({
					action: "move",
					context: "ui",
					handle,
					platform: "keyboard",
				}),
			).toBe("undeclared");
		});

		it("should let an override win when the read names no context", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay", "ui");
			core.rebindForPlatform({
				action: "move",
				bindings: [Enum.KeyCode.Up],
				handle,
				platform: "keyboard",
			});

			expect(core.getBindingOrigin({ action: "move", handle, platform: "keyboard" })).toBe(
				"override",
			);
		});

		it("should let an override win when no active context declares the action", () => {
			expect.assertions(1);

			const { core, handle } = register("ui");
			core.rebindForPlatform({
				action: "move",
				bindings: [Enum.KeyCode.Up],
				handle,
				platform: "keyboard",
			});

			expect(core.getBindingOrigin({ action: "move", handle, platform: "keyboard" })).toBe(
				"override",
			);
		});

		it("should report an action missing from the action map as undeclared", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");

			expect(
				core.getBindingOrigin({
					action: fromAny("removed"),
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toBe("undeclared");
		});

		it("should report touch as an override after a whole-action rebind", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");
			core.rebind({ action: "aim", bindings: [{ pointerIndex: 2 }], handle });

			expect(
				core.getBindingOrigin({
					action: "aim",
					context: "gameplay",
					handle,
					platform: "touch",
				}),
			).toBe("override");
		});

		it("should return to a default after the platform is reset", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle,
				platform: "gamepad",
			});
			core.resetBindingsForPlatform({ action: "jump", handle, platform: "gamepad" });

			expect(
				core.getBindingOrigin({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "gamepad",
				}),
			).toBe("default");
		});

		it("should consult every active context when no context is given", () => {
			expect.assertions(2);

			const { core, handle } = register("gameplay", "ui");
			const { core: menuCore, handle: menuHandle } = register("ui");

			expect(core.getBindingOrigin({ action: "move", handle, platform: "keyboard" })).toBe(
				"default",
			);
			expect(
				menuCore.getBindingOrigin({
					action: "move",
					handle: menuHandle,
					platform: "keyboard",
				}),
			).toBe("undeclared");
		});

		it("should reject an unknown context name", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");

			expect(() => {
				core.getBindingOrigin({
					action: "jump",
					context: fromAny("nonexistent"),
					handle,
					platform: "keyboard",
				});
			}).toThrow("unknown context");
		});
	});

	describe("getBindingsForPlatform", () => {
		it("should return the declared bindings that target the platform", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");

			expect(
				core.getBindingsForPlatform({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should return the override bucket and leave the other platform on its default", () => {
			expect.assertions(2);

			const { core, handle } = register("gameplay");
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle,
				platform: "gamepad",
			});

			expect(
				core.getBindingsForPlatform({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "gamepad",
				}),
			).toStrictEqual([Enum.KeyCode.ButtonY]);
			expect(
				core.getBindingsForPlatform({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should return a bucket's contents even when they classify elsewhere", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");
			core.rebindForPlatform({
				action: "jump",
				bindings: [Enum.KeyCode.ButtonY],
				handle,
				platform: "keyboard",
			});

			expect(
				core.getBindingsForPlatform({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toStrictEqual([Enum.KeyCode.ButtonY]);
		});

		it("should return an empty list for a deliberately unbound platform", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");
			core.rebindForPlatform({ action: "jump", bindings: [], handle, platform: "keyboard" });

			expect(
				core.getBindingsForPlatform({
					action: "jump",
					context: "gameplay",
					handle,
					platform: "keyboard",
				}),
			).toHaveLength(0);
		});

		it("should merge across active contexts when no context is given", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay", "ui");

			expect(
				core.getBindingsForPlatform({ action: "jump", handle, platform: "keyboard" }),
			).toStrictEqual([Enum.KeyCode.Space, Enum.KeyCode.Return]);
		});

		it("should return an empty list for an undeclared action", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay", "ui");

			expect(
				core.getBindingsForPlatform({
					action: "move",
					context: "ui",
					handle,
					platform: "keyboard",
				}),
			).toHaveLength(0);
		});

		it("should reject an unknown context name", () => {
			expect.assertions(1);

			const { core, handle } = register("gameplay");

			expect(() => {
				core.getBindingsForPlatform({
					action: "jump",
					context: fromAny("nonexistent"),
					handle,
					platform: "keyboard",
				});
			}).toThrow("unknown context");
		});
	});
});
