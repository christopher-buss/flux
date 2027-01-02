import { fromAny } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { ActionMap } from "../actions/action-types";
import type { PlatformBindings } from "./binding-overrides";
import { BindingOverrides } from "./binding-overrides";
import type { BindingLike } from "./binding-types";

type Actions = Record<"jump" | "move", ActionMap[string]>;

const TOUCH_BINDING = { pointerIndex: 1 } satisfies BindingLike;
const SOURCELESS_BINDING = { pressedThreshold: 0.5 } satisfies BindingLike;
const DEFAULTS: ReadonlyArray<BindingLike> = [Enum.KeyCode.Space, Enum.KeyCode.ButtonA];

function createOverrides(jump?: PlatformBindings): BindingOverrides<Actions> {
	const overrides = new BindingOverrides<Actions>();
	if (jump !== undefined) {
		overrides.set("jump", jump);
	}

	return overrides;
}

describe("binding-overrides", () => {
	describe("compose", () => {
		it("should put the platforms in a fixed order", () => {
			expect.assertions(1);

			const overrides = createOverrides({
				gamepad: [Enum.KeyCode.ButtonY],
				keyboard: [Enum.KeyCode.F],
				touch: [TOUCH_BINDING],
			});

			expect(overrides.compose("jump", [])).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonY,
				TOUCH_BINDING,
			]);
		});

		it("should return the declared defaults by identity when nothing is overridden", () => {
			expect.assertions(1);

			expect(createOverrides().compose("jump", DEFAULTS)).toBe(DEFAULTS);
		});

		it("should allocate a fresh list once any platform is overridden", () => {
			expect.assertions(2);

			const defaults = [Enum.KeyCode.Space];
			const result = createOverrides({ gamepad: [] }).compose("jump", defaults);

			expect(result).toStrictEqual(defaults);
			expect(result).never.toBe(defaults);
		});

		it("should keep the defaults for a platform with no bucket", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });

			expect(overrides.compose("jump", DEFAULTS)).toStrictEqual([
				Enum.KeyCode.Space,
				Enum.KeyCode.ButtonY,
			]);
		});

		it("should distinguish an emptied bucket from an absent one", () => {
			expect.assertions(2);

			const emptied = createOverrides({ gamepad: [] });
			const absent = createOverrides({ keyboard: [Enum.KeyCode.Space] });

			expect(emptied.compose("jump", DEFAULTS)).toStrictEqual([Enum.KeyCode.Space]);
			expect(absent.compose("jump", DEFAULTS)).toStrictEqual(DEFAULTS);
		});

		it("should keep source order within one platform", () => {
			expect.assertions(1);

			const overrides = createOverrides({ keyboard: [Enum.KeyCode.G, Enum.KeyCode.F] });

			expect(overrides.compose("jump", [])).toStrictEqual([Enum.KeyCode.G, Enum.KeyCode.F]);
		});

		it("should classify the defaults so each platform takes only its own", () => {
			expect.assertions(1);

			const overrides = createOverrides({ keyboard: [Enum.KeyCode.F] });

			expect(overrides.compose("jump", [...DEFAULTS, TOUCH_BINDING])).toStrictEqual([
				Enum.KeyCode.F,
				Enum.KeyCode.ButtonA,
				TOUCH_BINDING,
			]);
		});
	});

	describe("composePlatform", () => {
		it("should prefer the override bucket over the declared bindings", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });

			expect(
				overrides.composePlatform({ action: "jump", platform: "gamepad" }, DEFAULTS),
			).toStrictEqual([Enum.KeyCode.ButtonY]);
		});

		it("should treat an empty bucket as a deliberate unbind", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [] });

			expect(
				overrides.composePlatform({ action: "jump", platform: "gamepad" }, DEFAULTS),
			).toStrictEqual([]);
		});

		it("should fall through to the declared bindings when the bucket is absent", () => {
			expect.assertions(2);

			const overrides = createOverrides();

			expect(
				overrides.composePlatform({ action: "jump", platform: "keyboard" }, [
					...DEFAULTS,
					Enum.KeyCode.G,
				]),
			).toStrictEqual([Enum.KeyCode.Space, Enum.KeyCode.G]);
			expect(
				overrides.composePlatform({ action: "jump", platform: "touch" }, DEFAULTS),
			).toStrictEqual([]);
		});

		it("should put a config with no input source on the keyboard", () => {
			expect.assertions(1);

			expect(
				createOverrides().composePlatform({ action: "jump", platform: "keyboard" }, [
					SOURCELESS_BINDING,
				]),
			).toStrictEqual([SOURCELESS_BINDING]);
		});
	});

	describe("get", () => {
		it("should return undefined when the action has no overrides at all", () => {
			expect.assertions(1);

			expect(createOverrides().get({ action: "jump", platform: "keyboard" })).toBeUndefined();
		});

		it("should return undefined for a platform whose bucket is absent", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });

			expect(overrides.get({ action: "jump", platform: "keyboard" })).toBeUndefined();
		});

		it("should return an empty bucket rather than treating it as absent", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [] });

			expect(overrides.get({ action: "jump", platform: "gamepad" })).toStrictEqual([]);
		});
	});

	describe("set", () => {
		it("should replace every platform of the action", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });
			overrides.set("jump", { keyboard: [Enum.KeyCode.F] });

			expect(overrides.serialize()).toStrictEqual({ jump: { keyboard: [Enum.KeyCode.F] } });
		});

		it("should store nothing for a state with no platform", () => {
			expect.assertions(1);

			expect(createOverrides({}).has("jump")).toBeFalse();
		});
	});

	describe("setPlatform", () => {
		it("should keep the other platforms and actions", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });
			overrides.setPlatform({ action: "jump", platform: "keyboard" }, [Enum.KeyCode.F]);
			overrides.setPlatform({ action: "move", platform: "keyboard" }, []);

			expect(overrides.serialize()).toStrictEqual({
				jump: { gamepad: [Enum.KeyCode.ButtonY], keyboard: [Enum.KeyCode.F] },
				move: { keyboard: [] },
			});
		});

		it("should store a frozen copy of the bindings", () => {
			expect.assertions(3);

			const bindings: Array<BindingLike> = [Enum.KeyCode.F];
			const overrides = createOverrides({ keyboard: bindings });
			bindings.push(Enum.KeyCode.G);
			const bucket = overrides.get({ action: "jump", platform: "keyboard" })!;

			expect(bucket).toStrictEqual([Enum.KeyCode.F]);
			expect(table.isfrozen(bucket)).toBeTrue();
			expect(table.isfrozen(bindings)).toBeFalse();
		});
	});

	describe("deletePlatform", () => {
		it("should remove only the bucket of the platform", () => {
			expect.assertions(2);

			const overrides = createOverrides({
				gamepad: [Enum.KeyCode.ButtonY],
				keyboard: [Enum.KeyCode.F],
			});

			expect(overrides.deletePlatform({ action: "jump", platform: "gamepad" })).toBeTrue();
			expect(overrides.serialize()).toStrictEqual({ jump: { keyboard: [Enum.KeyCode.F] } });
		});

		it("should remove the action with its last bucket", () => {
			expect.assertions(1);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });
			overrides.deletePlatform({ action: "jump", platform: "gamepad" });

			expect(overrides.has("jump")).toBeFalse();
		});

		it("should report that there was no bucket to remove", () => {
			expect.assertions(3);

			const overrides = createOverrides({ gamepad: [Enum.KeyCode.ButtonY] });

			expect(overrides.deletePlatform({ action: "jump", platform: "keyboard" })).toBeFalse();
			expect(overrides.deletePlatform({ action: "move", platform: "gamepad" })).toBeFalse();
			expect(overrides.has("jump")).toBeTrue();
		});
	});

	describe("delete and clear", () => {
		it("should remove one action or all of them", () => {
			expect.assertions(3);

			const overrides = createOverrides({ keyboard: [Enum.KeyCode.F] });
			overrides.set("move", { keyboard: [Enum.KeyCode.G] });
			overrides.delete("jump");

			expect(overrides.has("jump")).toBeFalse();
			expect(overrides.has("move")).toBeTrue();

			overrides.clear();

			expect(overrides.has("move")).toBeFalse();
		});
	});

	describe("serialize", () => {
		it("should return copies that do not change the overrides", () => {
			expect.assertions(2);

			const overrides = createOverrides({ keyboard: [Enum.KeyCode.F] });
			const saved = fromAny<Array<BindingLike>, unknown>(
				overrides.serialize().jump!.keyboard,
			);
			saved.push(Enum.KeyCode.G);

			expect(table.isfrozen(saved)).toBeFalse();
			expect(overrides.get({ action: "jump", platform: "keyboard" })).toStrictEqual([
				Enum.KeyCode.F,
			]);
		});
	});
});
