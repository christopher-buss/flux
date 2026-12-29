import type { InputHandle } from "../core-types";

export interface HandleFactory {
	allocate(): InputHandle;
	hasIssued(handle: InputHandle): boolean;
}

export function createHandleFactory(): HandleFactory {
	let nextIdentifier = 0;

	return {
		allocate(): InputHandle {
			// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- InputHandle is an opaque brand over number; minting one from the counter is what this factory encapsulates
			const handle = nextIdentifier as unknown as InputHandle;
			nextIdentifier++;
			return handle;
		},
		hasIssued(handle): boolean {
			return handle < nextIdentifier;
		},
	};
}
