import type { HandleStatus } from "@rbxts/flux";

export function hasInput<Handle extends number>(
	source: { getHandleStatus(handle: Handle): HandleStatus },
	handle: Handle,
): boolean {
	const status = source.getHandleStatus(handle);
	if (status === "unknown" && _G.__DEV__) {
		error(
			`handle ${handle} was never registered with the core of this FluxProvider. ` +
				"Register it before you render a component that reads it",
		);
	}

	return status === "registered";
}
