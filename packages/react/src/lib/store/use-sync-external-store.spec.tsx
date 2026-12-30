import { act, render } from "@flux/test-utils/react";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { useState } from "@rbxts/react";

import { createExternalStore } from "#test/helpers/unit/external-store";
import type { StoreHook } from "./store-shim";
import { selectStoreHook, useSyncExternalStore } from "./use-sync-external-store";

describe("use-sync-external-store", () => {
	describe("selectStoreHook", () => {
		it("should use the built-in store hook when React has one", () => {
			expect.assertions(1);

			const useBuiltIn: StoreHook = (_subscribe, getSnapshot) => getSnapshot();

			expect(selectStoreHook({ useState, useSyncExternalStore: useBuiltIn })).toBe(
				useBuiltIn,
			);
		});

		it("should use the shim when React has no store hook", () => {
			expect.assertions(2);

			const useShim = selectStoreHook({ useState });
			const store = createExternalStore("initial");

			function Probe(): React.ReactNode {
				return <textlabel Text={useShim(store.subscribe, store.getState)} />;
			}

			const { queryByText } = render(<Probe />);

			expect(queryByText("initial")).toBeDefined();

			act(() => {
				store.setState("updated");
			});

			expect(queryByText("updated")).toBeDefined();
		});
	});

	describe("useSyncExternalStore", () => {
		it("should be the choice for the installed React", () => {
			expect.assertions(1);

			expect(useSyncExternalStore).toBe(selectStoreHook(React));
		});

		it("should render and update a store", () => {
			expect.assertions(2);

			const store = createExternalStore("initial");

			function Probe(): React.ReactNode {
				return <textlabel Text={useSyncExternalStore(store.subscribe, store.getState)} />;
			}

			const { queryByText } = render(<Probe />);

			expect(queryByText("initial")).toBeDefined();

			act(() => {
				store.setState("updated");
			});

			expect(queryByText("updated")).toBeDefined();
		});
	});
});
