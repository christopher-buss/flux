import { act } from "@flux/test-utils/react";
import type { InputHandle } from "@rbxts/flux";
import { FluxCore } from "@rbxts/flux";
import React, { createContext, createElement, useContext, useMemo } from "@rbxts/react";

import type { FluxContextValue } from "#src/lib/flux/source-types";
import type { TestActions, TestContexts } from "#test/helpers/input";
import { FRAME_TIME, TEST_ACTIONS, TEST_CONTEXTS } from "#test/helpers/input";
import { createExternalStore } from "#test/helpers/unit/external-store";

export interface TestFlux {
	readonly core: TestCore;
	readonly endHandle: () => InputHandle;
	readonly flush: () => void;
	readonly FluxProvider: (props: TestProviderProps) => React.ReactNode;
	readonly handle: InputHandle;
	readonly register: (context: TestContexts) => InputHandle;
	readonly updateAndFlush: (deltaTime?: number) => void;
	readonly useFluxContext: () => TestContextValue;
}

type TestCore = FluxCore<TestActions, TestContexts>;

type TestContextValue = FluxContextValue<TestActions, TestContexts, InputHandle, TestCore>;

interface TestProviderProps {
	readonly children?: React.ReactNode;
	readonly handle?: InputHandle;
}

export function createTestFlux(firstContext: TestContexts = "gameplay"): TestFlux {
	const core = new FluxCore({ actions: TEST_ACTIONS, contexts: TEST_CONTEXTS, debug: true });
	const handles = createHandles(core);
	const defaultHandle = handles.register(firstContext);
	const { getState, setState, subscribe } = createExternalStore(0);
	const signal = { getVersion: getState, subscribe };
	const TestContext = createContext<TestContextValue>({ ...signal, core, handle: defaultHandle });

	function flush(): void {
		act(() => {
			setState(getState() + 1);
		});
	}

	return {
		...handles,
		core,
		flush,
		FluxProvider: ({ children, handle = defaultHandle }) => {
			const value = useMemo(() => {
				return { ...signal, core, handle };
			}, [handle]);
			return createElement(TestContext.Provider, { value }, children);
		},
		handle: defaultHandle,
		updateAndFlush: (deltaTime = FRAME_TIME) => {
			core.update(deltaTime);
			flush();
		},
		useFluxContext: () => useContext(TestContext),
	};
}

function createHandles(core: TestCore): Pick<TestFlux, "endHandle" | "register"> {
	function register(context: TestContexts): InputHandle {
		return core.register({ contexts: [context], parent: new Instance("Folder") });
	}

	return {
		endHandle: () => {
			const handle = register("gameplay");
			core.unregister(handle);
			return handle;
		},
		register,
	};
}
