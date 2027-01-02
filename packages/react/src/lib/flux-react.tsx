import type { ActionMap, InputPlatform } from "@rbxts/flux";
import type React from "@rbxts/react";
import { createContext } from "@rbxts/react";

import { createUseFluxContext } from "./flux/context";
import type { FluxProviderProps } from "./flux/provider";
import { createFluxProvider } from "./flux/provider";
import type {
	AnyFluxSource,
	FluxContextValue,
	FluxCoreSource,
	FluxSourceHandle,
} from "./flux/source-types";
import type { FluxUseAction } from "./hooks/use-action";
import { createUseAction } from "./hooks/use-action";
import type { FluxUseBindings } from "./hooks/use-bindings";
import { createUseBindings } from "./hooks/use-bindings";
import type { FluxUseCapture, FluxUseCaptureAction } from "./hooks/use-capture";
import { createUseCapture, createUseCaptureAction } from "./hooks/use-capture";
import type { FluxUseFluxCore } from "./hooks/use-flux-core";
import { createUseFluxCore } from "./hooks/use-flux-core";
import type { FluxUseFluxHandle } from "./hooks/use-flux-handle";
import { createUseFluxHandle } from "./hooks/use-flux-handle";
import type { FluxUseActiveContext, FluxUseInputContext } from "./hooks/use-input-context";
import { createUseActiveContext, createUseInputContext } from "./hooks/use-input-context";
import { useInputPlatform } from "./hooks/use-input-platform";
import { createUpdateSignal } from "./store/update-signal";

/**
 * A provider, hooks and a flush function that know your actions and contexts.
 *
 * The core goes to the provider and not to the constructor, so a module that
 * both the client and other code import can make the hooks. Each member is a
 * function that you can take out of the instance.
 *
 * @template Actions - The action map type.
 * @template Contexts - Union of valid context name literals.
 * @template Source - The source that the provider takes; a `FluxCore` by default.
 *   Give the type of an integration to use its own handle type in the hooks.
 * @example
 * ```tsx
 * export const { flush, FluxProvider, useAction } = new FluxReact<
 * 	typeof actions,
 * 	keyof typeof contexts
 * >();
 *
 * root.render(
 * 	<FluxProvider core={core} handle={handle}>
 * 		<App />
 * 	</FluxProvider>,
 * );
 * ```
 */
export class FluxReact<
	Actions extends ActionMap,
	Contexts extends string = string,
	Source extends AnyFluxSource<Actions, Contexts> = FluxCoreSource<Actions, Contexts>,
> {
	/**
	 * Shows the new action state in the components. Call it after each
	 * `core.update`.
	 */
	public readonly flush: () => void;
	/** Gives a source and a default handle to the hooks below it. */
	public readonly FluxProvider: (
		props: FluxProviderProps<Actions, Contexts, Source>,
	) => React.ReactNode;
	/**
	 * Reads a value from the action state. The component renders again only
	 * when a flush changes the selected value.
	 */
	public readonly useAction: FluxUseAction<Actions, FluxSourceHandle<Source>>;
	/**
	 * Tells whether a context is active. The component renders again only when
	 * a flush changes the answer.
	 */
	public readonly useActiveContext: FluxUseActiveContext<Contexts, FluxSourceHandle<Source>>;
	/**
	 * Reads the bindings of an action, of all platforms or of one. The
	 * component renders again only when a flush changes them.
	 */
	public readonly useBindings: FluxUseBindings<Actions, FluxSourceHandle<Source>>;
	/**
	 * Captures an action while the component is mounted, so that every other
	 * consumer reads it as inert. Returns the token that reads the action.
	 */
	public readonly useCapture: FluxUseCapture<Actions, FluxSourceHandle<Source>>;
	/**
	 * Reads a value from a capture token. The component renders again only when
	 * a flush changes the selected value.
	 */
	public readonly useCaptureAction: FluxUseCaptureAction;
	/**
	 * Returns the source of the nearest provider, for calls such as
	 * `core.addContext(handle, "menu")`.
	 */
	public readonly useFluxCore: FluxUseFluxCore<Actions, Contexts, Source>;
	/** Returns the handle of the nearest provider. */
	public readonly useFluxHandle: FluxUseFluxHandle<FluxSourceHandle<Source>>;
	/**
	 * Reads the config and the active state of a context. The component renders
	 * again only when a flush changes the active state.
	 */
	public readonly useInputContext: FluxUseInputContext<
		Actions,
		Contexts,
		FluxSourceHandle<Source>
	>;
	/**
	 * Reads the platform that the player uses now. The component renders again
	 * when the platform changes, with no flush.
	 */
	public readonly useInputPlatform: () => InputPlatform;

	constructor() {
		type Handle = FluxSourceHandle<Source>;

		const signal = createUpdateSignal();
		const FluxContext = createContext<
			FluxContextValue<Actions, Contexts, Handle, Source> | undefined
		>(undefined);
		FluxContext.displayName = "FluxContext";

		const useFluxContext = createUseFluxContext(FluxContext);
		const useHookContext: () => FluxContextValue<Actions, Contexts, Handle> = useFluxContext;

		this.flush = signal.fire;
		this.FluxProvider = createFluxProvider(FluxContext, signal);
		this.useAction = createUseAction(useHookContext);
		this.useActiveContext = createUseActiveContext(useHookContext);
		this.useBindings = createUseBindings(useHookContext);
		this.useCapture = createUseCapture(useHookContext);
		this.useCaptureAction = createUseCaptureAction(useFluxContext);
		this.useFluxCore = createUseFluxCore(useFluxContext);
		this.useFluxHandle = createUseFluxHandle(useFluxContext);
		this.useInputContext = createUseInputContext(useHookContext);
		this.useInputPlatform = useInputPlatform;
	}
}
