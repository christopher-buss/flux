export interface ExternalStore<T extends defined> {
	readonly getState: () => T;
	readonly getSubscriberCount: () => number;
	readonly setState: (state: T) => void;
	readonly subscribe: (onStoreChange: () => void) => () => void;
}

export function createExternalStore<T extends defined>(initial: T): ExternalStore<T> {
	const listeners = new Set<() => void>();
	let state = initial;
	return {
		getState: () => state,
		getSubscriberCount: () => listeners.size(),
		setState: (updated) => {
			state = updated;
			for (const listener of listeners) {
				listener();
			}
		},
		subscribe: (onStoreChange) => {
			listeners.add(onStoreChange);
			return () => {
				listeners.delete(onStoreChange);
			};
		},
	};
}
