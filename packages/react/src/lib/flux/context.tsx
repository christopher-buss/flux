import type React from "@rbxts/react";
import { useContext } from "@rbxts/react";

export function createUseFluxContext<Value extends object>(
	FluxContext: React.Context<undefined | Value>,
): () => Value {
	return () => {
		const value = useContext(FluxContext);
		assert(value !== undefined, "Flux hooks must be used within a FluxProvider");

		return value;
	};
}
