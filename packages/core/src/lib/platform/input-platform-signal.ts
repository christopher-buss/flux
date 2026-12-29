import type { InputPlatform } from "../bindings/classify";

/** Notified when the current input platform changes. */
export type InputPlatformListener = (platform: InputPlatform) => void;

export interface InputPlatformSource {
	readonly find: () => InputPlatform | undefined;
	readonly watch: (onChanged: () => void) => (() => void) | undefined;
}

interface InputPlatformSignal {
	readonly getInputPlatform: () => InputPlatform;
	readonly onInputPlatformChanged: (listener: InputPlatformListener) => () => void;
	readonly setInputPlatformOverride: (platform: InputPlatform | undefined) => void;
}

// eslint-disable-next-line flawless/max-lines-per-function -- one closure per exported verb
export function createInputPlatformSignal(source: InputPlatformSource): InputPlatformSignal {
	const listeners = new Set<InputPlatformListener>();
	let override: InputPlatform | undefined;
	let unwatch: (() => void) | undefined;
	let published: InputPlatform | undefined;

	function findInputPlatform(): InputPlatform | undefined {
		return override ?? source.find();
	}

	function publish(): void {
		const current = findInputPlatform();
		if (current === undefined || current === published) {
			return;
		}

		published = current;
		for (const listener of listeners) {
			listener(current);
		}
	}

	function getInputPlatform(): InputPlatform {
		const platform = findInputPlatform();
		assert(
			platform !== undefined,
			"getInputPlatform is client-only; call setInputPlatformOverride to read one elsewhere",
		);

		return platform;
	}

	function onInputPlatformChanged(listener: InputPlatformListener): () => void {
		if (listeners.isEmpty()) {
			published = findInputPlatform();
			unwatch = source.watch(publish);
		}

		listeners.add(listener);

		return () => {
			listeners.delete(listener);
			if (listeners.isEmpty()) {
				unwatch?.();
				unwatch = undefined;
			}
		};
	}

	function setInputPlatformOverride(platform: InputPlatform | undefined): void {
		override = platform;
		publish();
	}

	return { getInputPlatform, onInputPlatformChanged, setInputPlatformOverride };
}
