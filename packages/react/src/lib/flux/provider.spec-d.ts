import { expectTypeOf } from "@flux/test-utils/type-testing";
import type {
	ActionConfig,
	ActionState,
	BindingLike,
	ContextInfo,
	FluxCore,
	HandleStatus,
	InputHandle,
	InputPlatform,
} from "@rbxts/flux";
import { describe, it } from "@rbxts/jest-globals";
import type React from "@rbxts/react";

import type { FluxProviderProps } from "./provider";
import type { FluxCoreSource, FluxSource } from "./source-types";

type Actions = Record<"jump", ActionConfig<"Bool">>;
type Core = FluxCore<Actions, "gameplay">;
type Props = FluxProviderProps<Actions, "gameplay">;

describe("FluxProviderProps", () => {
	it("should type core, handle and children", () => {
		expectTypeOf<Props["core"]>().toEqualTypeOf<FluxCoreSource<Actions, "gameplay">>();
		expectTypeOf<Props["handle"]>().toEqualTypeOf<InputHandle>();
		expectTypeOf<Props["children"]>().toEqualTypeOf<React.ReactNode | undefined>();
	});

	it("should require a core and a handle", () => {
		expectTypeOf<{ core: Core; handle: InputHandle }>().toExtend<Props>();
		expectTypeOf<{ handle: InputHandle }>().not.toExtend<Props>();
		expectTypeOf<{ core: Core }>().not.toExtend<Props>();
	});

	it("should take a plain object that is not an instance of the core class", () => {
		type PlainCore = { [Member in keyof Core]: Core[Member] };

		expectTypeOf<PlainCore>().not.toExtend<Core>();
		expectTypeOf<{ core: PlainCore; handle: InputHandle }>().toExtend<Props>();
	});

	it("should take a plain object that has only the methods of a source", () => {
		interface PlainSource {
			getBindings(options: { action: "jump"; handle: number }): ReadonlyArray<BindingLike>;
			getBindingsForPlatform(options: {
				action: "jump";
				handle: number;
				platform: InputPlatform;
			}): ReadonlyArray<BindingLike>;
			getHandleStatus(handle: number): HandleStatus;
			getInertContextInfo(context: "gameplay"): ContextInfo<Actions>;
			getInertState(): ActionState<Actions>;
			getNeutralValue(action: "jump"): boolean;
			getState(handle: number): ActionState<Actions>;
			hasContext(handle: number, context: "gameplay"): boolean;
		}
		type SourceProps = FluxProviderProps<
			Actions,
			"gameplay",
			FluxSource<Actions, "gameplay", number>
		>;

		expectTypeOf<{ core: PlainSource; handle: number }>().toExtend<SourceProps>();
		expectTypeOf<{ core: PlainSource; handle: number }>().not.toExtend<Props>();
	});

	it("should reject wrong handle type", () => {
		expectTypeOf<{ core: Core; handle: number }>().not.toExtend<Props>();
	});
});
