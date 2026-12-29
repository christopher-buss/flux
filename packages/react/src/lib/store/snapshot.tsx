import { useMemo, useState } from "@rbxts/react";

interface SnapshotCache<T extends defined> {
	value?: T;
}

export function useCachedSnapshot<T extends defined>(
	read: () => T,
	isEqual: (left: T, right: T) => boolean,
): () => T {
	const [cache] = useState<SnapshotCache<T>>(() => ({}));

	return useMemo(() => {
		return () => {
			const updated = read();
			if (cache.value !== undefined && isEqual(cache.value, updated)) {
				return cache.value;
			}

			cache.value = updated;
			return updated;
		};
	}, [cache, read, isEqual]);
}

export function useVersionedSnapshot<T>(getVersion: () => number, read: () => T): () => T {
	return useMemo(() => {
		let value: T;
		let version: number | undefined;

		return () => {
			const currentVersion = getVersion();
			if (version !== currentVersion) {
				value = read();
				version = currentVersion;
			}

			return value;
		};
	}, [getVersion, read]);
}
