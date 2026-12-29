import { fromAny } from "@flux/test-utils";
import { render } from "@flux/test-utils/react";
import type { InputHandle, InputPlatform } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import { makeRenderCounter, turnOffDevelopment } from "#test/helpers/probes";
import { createTestFlux } from "#test/helpers/unit/flux";
import { createUseBindings } from "./use-bindings";

_G.__DEV__ = true;

interface PlatformProbeProps {
	readonly platform: InputPlatform;
}

interface HandleProbeProps {
	readonly target: InputHandle;
}

function createBindingsHook() {
	const flux = createTestFlux();
	const useBindings = createUseBindings(flux.useFluxContext);

	return {
		...flux,
		CountProbe: () => {
			return <textlabel Text={`count:${useBindings("jump").size()}`} />;
		},
		PlatformProbe: ({ platform }: PlatformProbeProps) => {
			return <textlabel Text={`${platform}:${useBindings("jump", platform).size()}`} />;
		},
		useBindings,
	};
}

describe("useBindings", () => {
	it("should return bindings for an action", () => {
		expect.assertions(1);

		const { CountProbe, FluxProvider } = createBindingsHook();

		const { queryByText } = render(
			<FluxProvider>
				<CountProbe />
			</FluxProvider>,
		);

		expect(queryByText("count:1")).toBeDefined();
	});

	it("should filter by platform when platform is provided", () => {
		expect.assertions(2);

		const { FluxProvider, PlatformProbe } = createBindingsHook();

		const { queryByText } = render(
			<FluxProvider>
				<PlatformProbe platform="keyboard" />
				<PlatformProbe platform="gamepad" />
			</FluxProvider>,
		);

		expect(queryByText("keyboard:1")).toBeDefined();
		expect(queryByText("gamepad:0")).toBeDefined();
	});

	it("should read the replacement platform before the next flush", () => {
		expect.assertions(2);

		const { FluxProvider, PlatformProbe } = createBindingsHook();

		const { queryByText, rerender } = render(
			<FluxProvider>
				<PlatformProbe platform="keyboard" />
			</FluxProvider>,
		);

		expect(queryByText("keyboard:1")).toBeDefined();

		rerender(
			<FluxProvider>
				<PlatformProbe platform="gamepad" />
			</FluxProvider>,
		);

		expect(queryByText("gamepad:0")).toBeDefined();
	});

	it("should have no bindings while the handle is not registered", () => {
		expect.assertions(3);

		const { core, FluxProvider, handle, updateAndFlush, useBindings } = createBindingsHook();

		function Probe(): React.ReactNode {
			const all = useBindings("jump").size();
			const keyboard = useBindings("jump", "keyboard").size();
			return <textlabel Text={`all:${all}|keyboard:${keyboard}`} />;
		}

		const { queryByText } = render(
			<FluxProvider>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText("all:1|keyboard:1")).toBeDefined();

		core.unregister(handle);
		updateAndFlush();

		expect(queryByText("all:0|keyboard:0")).toBeDefined();

		core.registerAs(handle, { contexts: ["gameplay"], parent: new Instance("Folder") });
		updateAndFlush();

		expect(queryByText("all:1|keyboard:1")).toBeDefined();
	});

	it("should throw in development for a handle that was never registered", () => {
		expect.assertions(1);

		const { CountProbe, FluxProvider } = createBindingsHook();

		expect(() => {
			render(
				<FluxProvider handle={fromAny(999)}>
					<CountProbe />
				</FluxProvider>,
			);
		}).toThrow("handle 999 was never registered");
	});

	it("should have no bindings in production until the first registration", () => {
		expect.assertions(2);

		turnOffDevelopment();
		const { core, CountProbe, FluxProvider, updateAndFlush } = createBindingsHook();
		const late = fromAny<InputHandle, number>(999);

		const { queryByText } = render(
			<FluxProvider handle={late}>
				<CountProbe />
			</FluxProvider>,
		);

		expect(queryByText("count:0")).toBeDefined();

		core.registerAs(late, { contexts: ["gameplay"], parent: new Instance("Folder") });
		updateAndFlush();

		expect(queryByText("count:1")).toBeDefined();
	});

	it("should re-render after rebind and flush", () => {
		expect.assertions(2);

		const { core, CountProbe, FluxProvider, handle, updateAndFlush } = createBindingsHook();

		const { queryByText } = render(
			<FluxProvider>
				<CountProbe />
			</FluxProvider>,
		);

		expect(queryByText("count:1")).toBeDefined();

		core.rebind(handle, {
			action: "jump",
			bindings: [Enum.KeyCode.ButtonA, Enum.KeyCode.Space],
		});
		updateAndFlush();

		expect(queryByText("count:2")).toBeDefined();
	});

	it("should read from an explicit handle argument, with and without a platform", () => {
		expect.assertions(1);

		const { core, FluxProvider, register, useBindings } = createBindingsHook();
		const explicitHandle = register("gameplay");
		core.rebind(explicitHandle, {
			action: "jump",
			bindings: [Enum.KeyCode.ButtonA, Enum.KeyCode.Space, Enum.KeyCode.Return],
		});

		function Probe({ target }: HandleProbeProps): React.ReactNode {
			const all = useBindings(target, { action: "jump" });
			const keyboard = useBindings(target, { action: "jump", platform: "keyboard" });
			return <textlabel Text={`count:${all.size()}|keyboard:${keyboard.size()}`} />;
		}

		const { queryByText } = render(
			<FluxProvider>
				<Probe target={explicitHandle} />
			</FluxProvider>,
		);

		expect(queryByText("count:3|keyboard:2")).toBeDefined();
	});

	it("should throw when a handle comes with no action", () => {
		expect.assertions(1);

		const { FluxProvider, handle, useBindings } = createBindingsHook();

		function Probe(): React.ReactNode {
			useBindings(fromAny<"jump", InputHandle>(handle));
			return undefined;
		}

		expect(() => {
			render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);
		}).toThrow("useBindings requires an action");
	});

	it("should re-render when rebound to same-length but different bindings", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, updateAndFlush, useBindings } = createBindingsHook();

		function Probe(): React.ReactNode {
			return <textlabel Text={`first:${tostring(useBindings("jump")[0])}`} />;
		}

		const { queryByText } = render(
			<FluxProvider>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText(`first:${tostring(Enum.KeyCode.Space)}`)).toBeDefined();

		core.rebind(handle, { action: "jump", bindings: [Enum.KeyCode.Return] });
		updateAndFlush();

		expect(queryByText(`first:${tostring(Enum.KeyCode.Return)}`)).toBeDefined();
	});

	it("should resync when the Provider handle is swapped", () => {
		expect.assertions(2);

		const { core, CountProbe, flush, FluxProvider, register } = createBindingsHook();
		const secondHandle = register("gameplay");
		core.rebind(secondHandle, {
			action: "jump",
			bindings: [Enum.KeyCode.ButtonA, Enum.KeyCode.Space],
		});

		const { queryByText, rerender } = render(
			<FluxProvider>
				<CountProbe />
			</FluxProvider>,
		);

		expect(queryByText("count:1")).toBeDefined();

		rerender(
			<FluxProvider handle={secondHandle}>
				<CountProbe />
			</FluxProvider>,
		);
		flush();

		expect(queryByText("count:2")).toBeDefined();
	});

	it("should read a platform's override bucket rather than re-deriving it", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, PlatformProbe } = createBindingsHook();
		core.rebindForPlatform(handle, {
			action: "jump",
			bindings: [Enum.KeyCode.ButtonY],
			platform: "keyboard",
		});

		const { queryByText } = render(
			<FluxProvider>
				<PlatformProbe platform="keyboard" />
				<PlatformProbe platform="gamepad" />
			</FluxProvider>,
		);

		expect(queryByText("keyboard:1")).toBeDefined();
		expect(queryByText("gamepad:0")).toBeDefined();
	});

	it("should reflect a deliberate per-platform unbind", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, PlatformProbe, updateAndFlush } = createBindingsHook();

		const { queryByText } = render(
			<FluxProvider>
				<PlatformProbe platform="keyboard" />
			</FluxProvider>,
		);

		expect(queryByText("keyboard:1")).toBeDefined();

		core.rebindForPlatform(handle, { action: "jump", bindings: [], platform: "keyboard" });
		updateAndFlush();

		expect(queryByText("keyboard:0")).toBeDefined();
	});

	it("should not re-render when bindings have not changed", () => {
		expect.assertions(2);

		const { core, FluxProvider, handle, updateAndFlush, useBindings } = createBindingsHook();
		core.rebind(handle, {
			action: "jump",
			bindings: [Enum.KeyCode.ButtonA, Enum.KeyCode.Space],
		});
		const counter = makeRenderCounter();

		function Probe(): React.ReactNode {
			counter.tick();
			useBindings("jump");
			return undefined;
		}

		render(
			<FluxProvider>
				<Probe />
			</FluxProvider>,
		);

		expect(counter.get()).toBe(1);

		for (const _ of $range(1, 3)) {
			updateAndFlush();
		}

		expect(counter.get()).toBe(1);
	});
});
