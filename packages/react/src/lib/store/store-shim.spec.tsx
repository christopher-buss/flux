import {
	act,
	render,
	unstable_clearYields,
	unstable_flushNumberOfYields,
	unstable_yieldValue,
	within,
} from "@flux/test-utils/react";
import { describe, expect, it } from "@rbxts/jest-globals";
import React, { useEffect, useLayoutEffect, useState } from "@rbxts/react";

import type { Log, RenderCounter } from "#test/helpers/probes";
import {
	createConcurrentRoot,
	enableDevelopmentMode,
	makeLog,
	makeRenderCounter,
} from "#test/helpers/probes";
import type { ExternalStore } from "#test/helpers/unit/external-store";
import { createExternalStore } from "#test/helpers/unit/external-store";
import { useSyncExternalStoreShim } from "./store-shim";

interface StoreProps {
	readonly store: ExternalStore<string>;
}

interface RenderTickProps {
	readonly counter: RenderCounter;
	readonly store: Pick<ExternalStore<defined>, "getState" | "subscribe">;
}

interface CommitRaceProps {
	readonly useCommitEffect: typeof useEffect;
}

type Label = "A" | "B" | "C";

interface ReaderProps {
	readonly committed: Partial<Record<Label, number>>;
	readonly label: Label;
	readonly store: ExternalStore<number>;
}

interface AppProps {
	readonly log: Log<string>;
	readonly store: ExternalStore<number>;
}

function RenderTick({ counter, store }: RenderTickProps): React.ReactNode {
	counter.tick();
	useSyncExternalStoreShim(store.subscribe, store.getState);
	return undefined;
}

function StoreLabel({ store }: StoreProps): React.ReactNode {
	return <textlabel Text={useSyncExternalStoreShim(store.subscribe, store.getState)} />;
}

function CommitRaceMutator({
	store,
	useCommitEffect,
}: CommitRaceProps & StoreProps): React.ReactNode {
	const value = useSyncExternalStoreShim(store.subscribe, store.getState);
	useCommitEffect(() => {
		if (value === "initial") {
			store.setState("committed");
		}
	}, [store, value]);
	return undefined;
}

function CommitRaceReader({ useCommitEffect }: CommitRaceProps): React.ReactNode {
	const [store] = useState(() => createExternalStore("initial"));
	const value = useSyncExternalStoreShim(store.subscribe, store.getState);
	return (
		<textlabel Text={value}>
			<CommitRaceMutator store={store} useCommitEffect={useCommitEffect} />
		</textlabel>
	);
}

function Reader({ committed, label, store }: ReaderProps): React.ReactNode {
	const value = useSyncExternalStoreShim(store.subscribe, store.getState);
	unstable_yieldValue(`${label}${value}`);

	useLayoutEffect(() => {
		committed[label] = value;
	});

	return <textlabel Text={`${label}${value}`} />;
}

function App({ log, store }: AppProps): React.ReactNode {
	const [committed] = useState<Partial<Record<Label, number>>>(() => ({}));

	useLayoutEffect(() => {
		log.push(`${committed.A}${committed.B}${committed.C}`);
	});

	return (
		<frame>
			<Reader key="a" committed={committed} label="A" store={store} />
			<Reader key="b" committed={committed} label="B" store={store} />
			<Reader key="c" committed={committed} label="C" store={store} />
		</frame>
	);
}

describe("useSyncExternalStoreShim", () => {
	it("should return the current snapshot", () => {
		expect.assertions(1);

		const { queryByText } = render(<StoreLabel store={createExternalStore("initial")} />);

		expect(queryByText("initial")).toBeDefined();
	});

	it("should commit a store change before the store call returns", () => {
		expect.assertions(1);

		const store = createExternalStore("initial");
		const { queryByText } = render(<StoreLabel store={store} />);
		store.setState("updated");

		expect(queryByText("updated")).toBeDefined();
	});

	it("should skip re-rendering when the snapshot is unchanged", () => {
		expect.assertions(1);

		const store = createExternalStore("initial");
		const counter = makeRenderCounter();

		render(<RenderTick counter={counter} store={store} />);
		const before = counter.get();
		store.setState("initial");

		expect(counter.get()).toBe(before);
	});

	it("should resubscribe when the store changes identity", () => {
		expect.assertions(4);

		const storeA = createExternalStore("a");
		const storeB = createExternalStore("b");
		const { queryByText, rerender } = render(<StoreLabel store={storeA} />);

		expect(storeA.getSubscriberCount()).toBe(1);

		rerender(<StoreLabel store={storeB} />);

		expect(storeA.getSubscriberCount()).toBe(0);
		expect(storeB.getSubscriberCount()).toBe(1);

		storeB.setState("updated");

		expect(queryByText("updated")).toBeDefined();
	});

	it("should share one subscription until the last reader unmounts", () => {
		expect.assertions(4);

		const store = createExternalStore("initial");
		const { queryAllByText, rerender, unmount } = render(
			<>
				<StoreLabel key="first" store={store} />
				<StoreLabel key="second" store={store} />
			</>,
		);

		expect(store.getSubscriberCount()).toBe(1);

		rerender(
			<>
				<StoreLabel key="second" store={store} />
			</>,
		);
		store.setState("updated");

		expect(store.getSubscriberCount()).toBe(1);
		expect(queryAllByText("updated")).toHaveLength(1);

		unmount();

		expect(store.getSubscriberCount()).toBe(0);
	});

	it("should subscribe again after all readers unmounted", () => {
		expect.assertions(2);

		const store = createExternalStore("initial");
		render(<StoreLabel store={store} />).unmount();
		const { queryByText } = render(<StoreLabel store={store} />);

		expect(store.getSubscriberCount()).toBe(1);

		store.setState("updated");

		expect(queryByText("updated")).toBeDefined();
	});

	it("should catch a change committed in a descendant's layout effect", () => {
		expect.assertions(1);

		const { queryByText } = render(<CommitRaceReader useCommitEffect={useLayoutEffect} />);

		expect(queryByText("committed")).toBeDefined();
	});

	it("should correct a change from a layout effect before the passive effects run", () => {
		expect.assertions(1);

		const { container, render: renderRoot } = createConcurrentRoot();

		function CommitMarker(): React.ReactNode {
			useLayoutEffect(() => {
				unstable_yieldValue("layout");
			}, []);
			return undefined;
		}

		unstable_clearYields();
		renderRoot(
			<>
				<CommitRaceReader useCommitEffect={useLayoutEffect} />
				<CommitMarker />
			</>,
		);
		unstable_flushNumberOfYields(1);
		unstable_clearYields();

		expect(within(container).queryByText("committed")).toBeDefined();
	});

	it("should catch a change committed in a descendant's passive effect", () => {
		expect.assertions(1);

		const { queryByText } = render(<CommitRaceReader useCommitEffect={useEffect} />);

		expect(queryByText("committed")).toBeDefined();
	});

	it("should treat a throwing getSnapshot as a change", () => {
		expect.assertions(1);

		const store = createExternalStore({ throwOnRead: false, value: "ready" });

		function getSnapshot() {
			const current = store.getState();
			assert(!current.throwOnRead, "boom in getSnapshot");
			return current;
		}

		function Probe(): React.ReactNode {
			return (
				<textlabel Text={useSyncExternalStoreShim(store.subscribe, getSnapshot).value} />
			);
		}

		render(<Probe />);

		expect(() => {
			store.setState({ throwOnRead: true, value: "broken" });
		}).toThrow("boom in getSnapshot");
	});

	it("should throw in dev when getSnapshot is not reference-cached", () => {
		expect.assertions(1);

		enableDevelopmentMode();
		const store = createExternalStore("initial");

		function Probe(): React.ReactNode {
			const { label } = useSyncExternalStoreShim(store.subscribe, () => ({ label: "fresh" }));
			return <textlabel Text={label} />;
		}

		expect(() => render(<Probe />)).toThrow(
			"the result of getSnapshot must be cached, or the component re-renders forever",
		);
	});

	it("should treat a vector with NaN as unchanged until another vector replaces it", () => {
		expect.assertions(3);

		enableDevelopmentMode();
		const store = createExternalStore(Vector2.zero.Unit);
		const counter = makeRenderCounter();

		render(<RenderTick counter={counter} store={store} />);
		const before = counter.get();
		store.setState(Vector2.zero.Unit);

		expect(counter.get()).toBe(before);

		store.setState(Vector2.one);

		expect(counter.get()).toBe(before + 1);

		store.setState(Vector2.zero.Unit);

		expect(counter.get()).toBe(before + 2);
	});

	it("should render again when the snapshot changes from 0 to -0", () => {
		expect.assertions(1);

		const store = createExternalStore(0);
		const counter = makeRenderCounter();

		render(<RenderTick counter={counter} store={store} />);
		const before = counter.get();
		store.setState(-0);

		expect(counter.get()).toBe(before + 1);
	});

	it("should read the snapshot once per render outside dev", () => {
		expect.assertions(1);

		const store = createExternalStore("initial");
		const reads = makeRenderCounter();
		const readsPerRender = makeLog<number>();

		function getSnapshot(): string {
			reads.tick();
			return store.getState();
		}

		function Probe(): React.ReactNode {
			const before = reads.get();
			const value = useSyncExternalStoreShim(store.subscribe, getSnapshot);
			readsPerRender.push(reads.get() - before);
			return <textlabel Text={value} />;
		}

		render(<Probe />);

		expect(readsPerRender.entries()).toStrictEqual([1]);
	});

	it("should never commit a snapshot one reader disagrees with", () => {
		expect.assertions(3);

		// https://github.com/facebook/react/blob/main/packages/react-reconciler/src/__tests__/useSyncExternalStore-test.js
		const store = createExternalStore(0);
		const log = makeLog<string>();
		const root = createConcurrentRoot();
		act(() => {
			root.render(<App log={log} store={store} />);
		});
		unstable_clearYields();

		root.render(<App log={log} store={store} />);
		unstable_flushNumberOfYields(2);

		expect(unstable_clearYields()).toStrictEqual(["A0", "B0"]);

		store.setState(1);
		act(() => {});

		expect(log.last()).toBe("111");
		expect(["000", "111"]).toIncludeAllMembers([...log.entries()]);
	});

	it("should correct a first mount after a store change that no listener received", () => {
		expect.assertions(3);

		const store = createExternalStore("initial");
		const commits = makeLog<string>();
		const { container, render: renderRoot } = createConcurrentRoot();

		function Probe(): React.ReactNode {
			const value = useSyncExternalStoreShim(store.subscribe, store.getState);
			unstable_yieldValue(value);
			useLayoutEffect(() => {
				commits.push(value);
			}, [value]);
			return <textlabel Text={value} />;
		}

		function Tail(): React.ReactNode {
			unstable_yieldValue("tail");
			return undefined;
		}

		unstable_clearYields();
		renderRoot(
			<>
				<Probe />
				<Tail />
			</>,
		);
		unstable_flushNumberOfYields(1);

		expect(unstable_clearYields()).toStrictEqual(["initial"]);

		store.setState("updated");
		act(() => {});

		expect(within(container).queryByText("updated")).toBeDefined();
		expect(commits.entries()).toStrictEqual(["initial", "updated"]);
	});
});
