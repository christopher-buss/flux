import type { useState } from "@rbxts/react";
import React from "@rbxts/react";

import type { StoreHook } from "./store-shim";
import { useSyncExternalStoreShim } from "./store-shim";

interface MaybeStoreReact {
	readonly useState: typeof useState;
	readonly useSyncExternalStore?: StoreHook;
}

export function selectStoreHook(react: MaybeStoreReact): StoreHook {
	return react.useSyncExternalStore ?? useSyncExternalStoreShim;
}

export const useSyncExternalStore: StoreHook = selectStoreHook(React);
