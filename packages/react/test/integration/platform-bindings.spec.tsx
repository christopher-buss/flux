import { afterThis } from "@flux/test-utils";
import { act, cleanup, render } from "@flux/test-utils/react";
import { FluxCore, setInputPlatformOverride } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import { FluxReact } from "#src/index";
import type { TestActions, TestContexts } from "#test/helpers/input";
import { TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";

_G.__DEV__ = true;

describe("bindings of the current platform", () => {
	it("should re-read bindings for the new platform", () => {
		expect.assertions(2);

		setInputPlatformOverride("keyboard");
		afterThis(() => {
			cleanup();
			setInputPlatformOverride(undefined);
		});
		const core = new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
		const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
		core.rebindForPlatform(handle, {
			action: "jump",
			bindings: [Enum.KeyCode.ButtonA],
			platform: "gamepad",
		});
		const { FluxProvider, useBindings, useInputPlatform } = new FluxReact<
			TestActions,
			TestContexts
		>();

		function Probe(): React.ReactNode {
			const [binding] = useBindings("jump", useInputPlatform());
			return <textlabel Text={`binding:${tostring(binding)}`} />;
		}

		const { queryByText } = render(
			<FluxProvider core={core} handle={handle}>
				<Probe />
			</FluxProvider>,
		);

		expect(queryByText(`binding:${tostring(Enum.KeyCode.Space)}`)).toBeDefined();

		act(() => {
			setInputPlatformOverride("gamepad");
		});

		expect(queryByText(`binding:${tostring(Enum.KeyCode.ButtonA)}`)).toBeDefined();
	});
});
