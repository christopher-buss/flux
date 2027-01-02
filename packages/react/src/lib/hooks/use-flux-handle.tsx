import type { InputHandle } from "@rbxts/flux";

/**
 * The type of the `useFluxHandle` hook. It returns the handle of the nearest
 * `FluxProvider`.
 *
 * @template Handle - The handle type; `InputHandle` for `FluxCore`.
 */
export type FluxUseFluxHandle<Handle extends number = InputHandle> = () => Handle;

export function createUseFluxHandle<Handle extends number>(
	useFluxContext: () => { readonly handle: Handle },
): FluxUseFluxHandle<Handle> {
	return () => useFluxContext().handle;
}
