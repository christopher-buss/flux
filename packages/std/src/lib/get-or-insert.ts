/**
 * Reads the value of a key, and stores a value first when the key is absent.
 *
 * @template K - The type of the keys.
 * @template V - The type of the values.
 * @param map - The `Map` or `WeakMap` to read and change.
 * @param key - The key to read.
 * @param value - The value to store when the key is absent.
 * @returns The value that the map holds for the key.
 * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/getOrInsert
 */
export function getOrInsert<K, V extends defined>(map: Map<K, V>, key: K, value: NoInfer<V>): V {
	const present = map.get(key);
	if (present !== undefined) {
		return present;
	}

	map.set(key, value);
	return value;
}

/**
 * Reads the value of a key, and makes and stores a value first when the key is
 * absent.
 *
 * @template K - The type of the keys.
 * @template V - The type of the values.
 * @param map - The `Map` or `WeakMap` to read and change.
 * @param key - The key to read.
 * @param compute - Makes the value from the key. It runs only when the key is
 *   absent.
 * @returns The value that the map holds for the key.
 * @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/getOrInsertComputed
 */
export function getOrInsertComputed<K, V extends defined>(
	map: Map<K, V>,
	key: K,
	compute: (key: K) => NoInfer<V>,
): V {
	const present = map.get(key);
	if (present !== undefined) {
		return present;
	}

	const value = compute(key);
	map.set(key, value);
	return value;
}
