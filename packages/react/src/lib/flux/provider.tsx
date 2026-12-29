import type { ActionMap } from "@rbxts/flux";
import React, { useMemo } from "@rbxts/react";

import type { UpdateSignal } from "../store/update-signal";
import type {
	AnyFluxSource,
	FluxContextValue,
	FluxCoreSource,
	FluxSourceHandle,
} from "./source-types";

/**
 * Props of the `FluxProvider` component.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 * @template Source - The source that the hooks read; a `FluxCore` by default.
 */
export interface FluxProviderProps<
	Actions extends ActionMap,
	Contexts extends string = string,
	Source extends AnyFluxSource<Actions, Contexts> = FluxCoreSource<Actions, Contexts>,
> {
	/** The source that the hooks read. */
	readonly core: Source;
	/** The handle that a hook uses when its caller gives none. */
	readonly handle: FluxSourceHandle<Source>;
	/** The components that can use the hooks. */
	readonly children?: React.ReactNode;
}

export function createFluxProvider<
	Actions extends ActionMap,
	Contexts extends string,
	Source extends AnyFluxSource<Actions, Contexts>,
>(
	FluxContext: React.Context<
		FluxContextValue<Actions, Contexts, FluxSourceHandle<Source>, Source> | undefined
	>,
	{ getVersion, subscribe }: Pick<UpdateSignal, "getVersion" | "subscribe">,
): (props: FluxProviderProps<Actions, Contexts, Source>) => React.ReactNode {
	return ({ core, handle, children }) => {
		const contextValue = useMemo(() => {
			return { core, getVersion, handle, subscribe };
		}, [core, handle]);

		return <FluxContext.Provider value={contextValue}>{children}</FluxContext.Provider>;
	};
}
