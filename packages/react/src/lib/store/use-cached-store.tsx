import { useCachedSnapshot } from "./snapshot";
import type { StoreHook } from "./store-shim";
import { useSyncExternalStore } from "./use-sync-external-store";

export function useCachedStore<T extends defined>(
	subscribe: Parameters<StoreHook>[0],
	read: () => T,
	isEqual: (left: T, right: T) => boolean,
): T {
	return useSyncExternalStore(subscribe, useCachedSnapshot(read, isEqual));
}
