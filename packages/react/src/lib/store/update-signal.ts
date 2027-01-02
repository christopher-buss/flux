import { batchSync } from "./batch-sync";
import type { Subscribe } from "./store-shim";

export interface UpdateSignal {
	readonly fire: () => void;
	readonly getVersion: () => number;
	readonly subscribe: Subscribe;
}

export function createUpdateSignal(): UpdateSignal {
	const listeners = new Set<() => void>();
	let version = 0;

	function notifyAll(): void {
		for (const listener of listeners) {
			listener();
		}
	}

	return {
		fire: () => {
			version += 1;

			if (!listeners.isEmpty()) {
				batchSync(notifyAll);
			}
		},
		getVersion: () => version,
		subscribe: (listener) => {
			listeners.add(listener);

			return () => {
				listeners.delete(listener);
			};
		},
	};
}
