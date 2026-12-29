import { act } from "@flux/test-utils/react";
import { FluxCore } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { useLayoutEffect, useState } from "@rbxts/react";

import { FluxReact } from "#src/index";
import type { TestActions, TestContexts } from "#test/helpers/input";
import { FRAME_TIME, TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";
import { createConcurrentRoot, makeLog } from "#test/helpers/probes";

_G.__DEV__ = true;

interface Committed {
	jumping?: boolean;
}

interface ReaderProps {
	readonly committed: Committed;
}

type FluxApp = ReturnType<typeof createFluxApp>;

function createFluxApp() {
	const core = new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS });
	const handle = core.register({ contexts: ["gameplay"], parent: new Instance("Folder") });
	const { flush, FluxProvider, useAction, useActiveContext, useCaptureAction } = new FluxReact<
		TestActions,
		TestContexts
	>();
	return { core, flush, FluxProvider, handle, useAction, useActiveContext, useCaptureAction };
}

function pressBothActions(
	{ core, flush, FluxProvider, handle }: FluxApp,
	useReads: () => string,
): ReadonlyArray<string> {
	const commits = makeLog<string>();

	function Probe(): React.ReactNode {
		const reads = useReads();
		useLayoutEffect(() => {
			commits.push(reads);
		});
		return undefined;
	}

	const root = createConcurrentRoot();
	act(() => {
		root.render(
			<FluxProvider core={core} handle={handle}>
				<Probe />
			</FluxProvider>,
		);
	});
	core.simulateAction(handle, { action: "interact", state: true });
	core.simulateAction(handle, { action: "jump", state: true });
	core.update(FRAME_TIME);
	flush();
	act(() => {});

	return commits.entries();
}

describe("flush batching", () => {
	it("should commit two action readers once for one flush", () => {
		expect.assertions(1);

		const app = createFluxApp();
		const commits = pressBothActions(app, () => {
			const isInteracting = app.useAction((state) => state.pressed("interact"));
			const isJumping = app.useAction((state) => state.pressed("jump"));
			return `${isInteracting}|${isJumping}`;
		});

		expect(commits).toStrictEqual(["false|false", "true|true"]);
	});

	it("should commit action and capture readers once for one flush", () => {
		expect.assertions(1);

		const app = createFluxApp();
		const capture = app.core.getState(app.handle).capture("jump");
		const commits = pressBothActions(app, () => {
			const isInteracting = app.useAction((state) => state.pressed("interact"));
			const isJumping = app.useCaptureAction(capture, (token) => token.pressed());
			return `${isInteracting}|${isJumping}`;
		});

		expect(commits).toStrictEqual(["false|false", "true|true"]);
	});

	it("should commit an action reader and a store reader together", () => {
		expect.assertions(1);

		const { core, flush, FluxProvider, handle, useAction, useActiveContext } = createFluxApp();
		const log = makeLog<string>();

		function ActionReader({ committed }: ReaderProps): React.ReactNode {
			const isJumping = useAction((state) => state.pressed("jump"));
			useLayoutEffect(() => {
				committed.jumping = isJumping;
			});
			return undefined;
		}

		function StoreReader({ committed }: ReaderProps): React.ReactNode {
			useActiveContext("menu");
			useLayoutEffect(() => {
				log.push(tostring(committed.jumping));
			});
			return undefined;
		}

		function App(): React.ReactNode {
			const [committed] = useState<Committed>(() => ({}));
			return (
				<FluxProvider core={core} handle={handle}>
					<ActionReader committed={committed} />
					<StoreReader committed={committed} />
				</FluxProvider>
			);
		}

		const root = createConcurrentRoot();
		act(() => {
			root.render(<App />);
		});
		core.simulateAction(handle, { action: "jump", state: true });
		core.addContext(handle, "menu");
		core.update(FRAME_TIME);
		flush();
		act(() => {});

		expect(log.entries()).toStrictEqual(["false", "true"]);
	});
});
