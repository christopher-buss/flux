import { objectIs } from "@flux/std/object-is";
import { useDebugValue, useEffect, useLayoutEffect, useReducer, useState } from "@rbxts/react";

import { batchSync } from "./batch-sync";

export type Subscribe = (onStoreChange: () => void) => () => void;

export type StoreHook = <T>(subscribe: Subscribe, getSnapshot: () => T) => T;

interface StoreInstance<T> {
	getSnapshot: () => T;
	value: T;
}

interface StoreRegistration {
	readonly disconnect: () => void;
	readonly handlers: Set<() => void>;
}

const registrations = new Map<Subscribe, StoreRegistration>();

export function useSyncExternalStoreShim<T>(subscribe: Subscribe, getSnapshot: () => T): T {
	// https://github.com/facebook/react/blob/main/packages/use-sync-external-store/src/useSyncExternalStoreShimClient.js
	const value = getSnapshot();
	if (_G.__DEV__) {
		assert(
			objectIs(value, getSnapshot()),
			"the result of getSnapshot must be cached, or the component re-renders forever",
		);
	}

	const [instance] = useState<StoreInstance<T>>(() => ({ getSnapshot, value }));
	const [, forceUpdate] = useReducer(nextTick, 0);

	useLayoutEffect(() => {
		instance.getSnapshot = getSnapshot;
		instance.value = value;

		if (hasSnapshotChanged(instance)) {
			forceUpdate();
		}
	}, [instance, subscribe, getSnapshot, value]);

	useEffect(() => {
		function onStoreChange(): void {
			if (hasSnapshotChanged(instance)) {
				forceUpdate();
			}
		}

		onStoreChange();
		return addStoreHandler(subscribe, onStoreChange);
	}, [instance, subscribe]);

	useDebugValue(value);

	return value;
}

function registerStore(subscribe: Subscribe): StoreRegistration {
	const handlers = new Set<() => void>();

	function notifyAll(): void {
		for (const handler of handlers) {
			handler();
		}
	}

	const registration = {
		disconnect: subscribe(() => {
			batchSync(notifyAll);
		}),
		handlers,
	} satisfies StoreRegistration;

	registrations.set(subscribe, registration);
	return registration;
}

function addStoreHandler(subscribe: Subscribe, handler: () => void): () => void {
	const { disconnect, handlers } = registrations.get(subscribe) ?? registerStore(subscribe);
	handlers.add(handler);

	return () => {
		handlers.delete(handler);
		if (handlers.isEmpty()) {
			disconnect();
			registrations.delete(subscribe);
		}
	};
}

function nextTick(count: number): number {
	return count + 1;
}

function hasSnapshotChanged<T>(instance: StoreInstance<T>): boolean {
	const [didRead, isUnchanged] = pcall(() => objectIs(instance.value, instance.getSnapshot()));
	return !didRead || !isUnchanged;
}
