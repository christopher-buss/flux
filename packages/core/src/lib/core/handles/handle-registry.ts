import type { ActionMap } from "../../actions/action-types";
import { getContextConfig } from "../../contexts/context-config";
import type { HandleStatus, InputHandle } from "../core-types";
import { searchInputContexts } from "../instances/find-instances";
import {
	createInputInstances,
	createInstanceData,
	openSearch,
	stopSearch,
} from "../instances/input-instances";
import { createHandleFactory } from "./handle-factory";
import type { HandleRuntimeOptions, HandleSettings } from "./handle-runtime";
import { HandleRuntime } from "./handle-runtime";

interface HandleScope<Name extends string> {
	readonly contextNames: ReadonlyArray<Name>;
	readonly parent: Instance;
}

export class HandleRegistry<T extends ActionMap, Name extends string> {
	private readonly factory = createHandleFactory();
	private readonly made = new Set<Instance>();
	private readonly runtimes = new Map<InputHandle, HandleRuntime<T, Name>>();

	private hasCallerHandles?: true;

	constructor(private readonly settings: HandleSettings<T>) {}

	public allocate(): InputHandle {
		let handle = this.factory.allocate();
		while (this.runtimes.has(handle)) {
			handle = this.factory.allocate();
		}

		return handle;
	}

	public clear(): void {
		for (const [, runtime] of this.runtimes) {
			runtime.destroy();
		}

		this.runtimes.clear();
	}

	public get(handle: InputHandle): HandleRuntime<T, Name> {
		const runtime = this.runtimes.get(handle);
		if (runtime === undefined) {
			error(`handle not registered: ${handle}`);
		}

		return runtime;
	}

	public getStatus(handle: InputHandle): HandleStatus {
		if (this.runtimes.has(handle)) {
			return "registered";
		}

		return this.hasCallerHandles === true || this.factory.hasIssued(handle)
			? "ended"
			: "unknown";
	}

	public register(handle: InputHandle, scope: HandleScope<Name>): void {
		this.assertCanAdd(handle, scope);
		const { actions, contexts } = this.settings;
		this.add(handle, {
			contextNames: scope.contextNames,
			instances: createInputInstances({ actions, contexts, made: this.made, ...scope }),
		});
	}

	public remove(handle: InputHandle): void {
		this.get(handle).destroy();
		this.runtimes.delete(handle);
	}

	public subscribe(handle: InputHandle, scope: HandleScope<Name>): () => void {
		this.assertCanAdd(handle, scope);
		const { contextNames, parent } = scope;
		this.assertCanSubscribe(parent);
		const instances = createInstanceData({ made: this.made, owned: false, parent });
		const search = openSearch(instances);
		searchInputContexts(instances, { actions: this.settings.actions, contextNames, search });
		this.add(handle, { contextNames, instances });
		return () => {
			stopSearch(instances, search);
		};
	}

	public update(deltaTime: number): void {
		for (const [, runtime] of this.runtimes) {
			runtime.update(deltaTime);
		}
	}

	private add(
		handle: InputHandle,
		options: Pick<HandleRuntimeOptions<T, Name>, "contextNames" | "instances">,
	): void {
		if (!this.factory.hasIssued(handle)) {
			this.hasCallerHandles = true;
		}

		this.runtimes.set(
			handle,
			new HandleRuntime({ ...options, handle, settings: this.settings }),
		);
	}

	private assertCanAdd(handle: InputHandle, { contextNames }: HandleScope<Name>): void {
		for (const name of contextNames) {
			getContextConfig(this.settings.contexts, name);
		}

		if (this.runtimes.has(handle)) {
			error(`handle already registered: ${handle}`);
		}
	}

	private assertCanSubscribe(parent: Instance): void {
		for (const [handle, runtime] of this.runtimes) {
			if (runtime.isSubscribedTo(parent)) {
				error(
					`handle ${handle} already subscribes to ${parent.GetFullName()}. ` +
						"Share that handle, or give each handle its own Folder",
				);
			}
		}
	}
}
