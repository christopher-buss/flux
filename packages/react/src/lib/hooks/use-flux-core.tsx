import type { ActionMap } from "@rbxts/flux";

import type { AnyFluxSource, FluxCoreSource } from "../flux/source-types";

/**
 * The type of the `useFluxCore` hook. It returns the source of the nearest
 * `FluxProvider`.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 * @template Source - The source of the provider; a `FluxCore` by default.
 */
export type FluxUseFluxCore<
	Actions extends ActionMap,
	Contexts extends string,
	Source extends AnyFluxSource<Actions, Contexts> = FluxCoreSource<Actions, Contexts>,
> = () => Source;

export function createUseFluxCore<Source>(
	useFluxContext: () => { readonly core: Source },
): () => Source {
	return () => useFluxContext().core;
}
