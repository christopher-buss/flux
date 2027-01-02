import { afterThis } from "@flux/test-utils";
import { act } from "@flux/test-utils/react";
import type React from "@rbxts/react";
import { createElement } from "@rbxts/react";
import ReactRoblox from "@rbxts/react-roblox";

import type { TestActionState } from "#test/helpers/input";

export interface Log<T extends defined> {
	readonly entries: () => ReadonlyArray<T>;
	readonly last: () => T | undefined;
	readonly push: (value: T) => void;
}

export interface RenderCounter {
	readonly get: () => number;
	readonly tick: () => void;
}

export interface ConcurrentRoot {
	readonly container: Instance;
	readonly render: (element: React.ReactElement) => void;
}

export interface LabeledProbeProps {
	readonly label: string;
}

type UseJump = (selector: (state: TestActionState) => boolean) => boolean;

export function makeLog<T extends defined>(): Log<T> {
	const entries = new Array<T>();
	return {
		entries: () => entries,
		last: () => entries[entries.size() - 1],
		push: (value) => {
			entries.push(value);
		},
	};
}

export function makeRenderCounter(): RenderCounter {
	let count = 0;
	return {
		get: () => count,
		tick: () => {
			count += 1;
		},
	};
}

export function createConcurrentRoot(): ConcurrentRoot {
	const container = new Instance("Folder");
	const root = ReactRoblox.createRoot(container);

	afterThis(() => {
		act(() => {
			root.unmount();
		});
	});

	return {
		container,
		render: (element) => {
			root.render(element);
		},
	};
}

export function createLabeledJumpProbe(
	useAction: UseJump,
): (props: LabeledProbeProps) => React.ReactNode {
	return ({ label }) => {
		const isJumping = useAction((state) => state.pressed("jump"));
		return createElement("textlabel", { Text: `${label}:${isJumping}` });
	};
}

export function enableDevelopmentMode(): void {
	_G.__DEV__ = true;
	afterThis(() => {
		_G.__DEV__ = false;
	});
}
