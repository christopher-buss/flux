import type { InputPlatform } from "@rbxts/flux";
import { getInputPlatform, onInputPlatformChanged } from "@rbxts/flux";

import { useSyncExternalStore } from "../store/use-sync-external-store";

/**
 * Reads the platform that the player uses now. The component renders again when
 * the platform changes.
 *
 * It needs no `FluxProvider`, because the platform belongs to the client and
 * not to a core or a handle.
 *
 * @returns The current input platform.
 * @throws When it runs off the client and no platform override is set.
 * @example
 * ```ts
 * const platform = useInputPlatform();
 * const hint = platform === "gamepad" ? "Press A" : "Press Space";
 * ```
 */
export function useInputPlatform(): InputPlatform {
	return useSyncExternalStore(onInputPlatformChanged, getInputPlatform);
}
