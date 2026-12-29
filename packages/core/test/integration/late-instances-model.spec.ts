import { afterThis, awaitDefer } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { InputHandle } from "#src/index";
import { bool, defineActions, defineContexts, FluxCore } from "#src/index";

type ActionName = "accept" | "back" | "crouch" | "jump";
type ContextName = "gameplay" | "ui";

interface Step {
	readonly name: string;
	readonly run: () => void;
}

interface Outcome {
	readonly name: ContextName;
	readonly created: number;
	readonly isServerEnabled: boolean | undefined;
	readonly missing: ReadonlyArray<ActionName>;
}

const SEED = 2141;
const STEPS = 16;
const TIMEOUT = 6;
const WORLDS = 300;

const actions = defineActions({ accept: bool(), back: bool(), crouch: bool(), jump: bool() });
const contexts = defineContexts({
	gameplay: { bindings: { crouch: [Enum.KeyCode.C], jump: [Enum.KeyCode.Space] } },
	ui: { bindings: { accept: [Enum.KeyCode.Return], back: [Enum.KeyCode.B] } },
});

class ContextModel {
	private readonly arrived = new Set<ActionName>();
	private readonly found = new Set<ActionName>();

	private holder: "flux" | "none" | "server" = "none";
	private isAddSearching = false;
	private isSubscribeSearching = false;
	private latestAdd = 0;

	public isActive = false;
	public serverContext: InputContext | undefined;

	constructor(
		public readonly name: ContextName,
		public readonly actionNames: ReadonlyArray<ActionName>,
	) {}

	public add(): number {
		this.latestAdd += 1;
		this.isActive = true;
		this.isAddSearching = true;
		if (this.holder === "none" && this.serverContext === undefined) {
			this.holder = "flux";
		}

		this.search();
		return this.latestAdd;
	}

	public arriveAction(name: ActionName): void {
		this.arrived.add(name);
		this.search();
	}

	public arriveContext(serverContext: InputContext): void {
		this.serverContext = serverContext;
		this.search();
	}

	public cancelAdd(add: number): void {
		if (add === this.latestAdd) {
			this.isAddSearching = false;
		}
	}

	public cancelSubscribe(): void {
		this.isSubscribeSearching = false;
	}

	public getOutcome(): Outcome {
		return {
			name: this.name,
			created: this.holder === "flux" ? 1 : 0,
			isServerEnabled:
				this.serverContext === undefined
					? undefined
					: this.holder !== "server" || this.isActive,
			missing: this.actionNames.filter((name) => {
				return this.isActive && this.holder !== "flux" && !this.found.has(name);
			}),
		};
	}

	public hasArrived(name: ActionName): boolean {
		return this.arrived.has(name);
	}

	public subscribe(): void {
		this.isActive = true;
		this.isSubscribeSearching = true;
		this.search();
	}

	private search(): void {
		const isSearching = this.isAddSearching || this.isSubscribeSearching;
		if (!isSearching || this.serverContext === undefined) {
			return;
		}

		this.holder = "server";
		for (const name of this.arrived) {
			this.found.add(name);
		}
	}
}

class World {
	private readonly cancels = new Array<Step>();
	private readonly core = new FluxCore({
		actions,
		contexts,
		debug: true,
		onReplicationTimeout: (message) => {
			this.timeouts.push(message);
		},
	});
	private readonly lastCancels = new Map<ContextName, Step>();
	private readonly models: ReadonlyArray<ContextModel> = [
		new ContextModel("gameplay", ["crouch", "jump"]),
		new ContextModel("ui", ["accept", "back"]),
	];
	private readonly order = new Array<string>();
	private readonly parent = new Instance("Folder");
	private readonly timeouts = new Array<string>();

	private folder: Folder | undefined;
	private handle: InputHandle | undefined;

	public findMismatch(): string | undefined {
		const actual = describeOutcomes(this.readOutcomes());
		const expected = describeOutcomes(this.models.map((model) => model.getOutcome()));
		return actual === expected
			? undefined
			: `${this.order.join(", ")} | expected ${expected} | actual ${actual}`;
	}

	public runRandomStep(random: Random): void {
		const steps = this.listSteps();
		const step = steps[random.NextInteger(0, steps.size() - 1)]!;
		this.order.push(step.name);
		step.run();
	}

	private createAddition(handle: InputHandle, model: ContextModel): Step {
		return {
			name: `add ${model.name}`,
			run: () => {
				const cancel = this.core.addContext(handle, model.name);
				const index = model.add();
				const step = this.pushCancel(`cancel add ${index} of ${model.name}`, () => {
					cancel();
					model.cancelAdd(index);
				});
				this.lastCancels.set(model.name, step);
			},
		};
	}

	private createArrivals(folder: Folder, model: ContextModel): ReadonlyArray<Step> {
		const { name: contextName, actionNames, serverContext } = model;
		if (serverContext === undefined) {
			return [
				{
					name: `${contextName} arrives`,
					run: () => {
						model.arriveContext(createChild("InputContext", contextName, folder));
					},
				},
			];
		}

		return actionNames
			.filter((name) => !model.hasArrived(name))
			.map((name) => {
				return {
					name: `${name} arrives`,
					run: () => {
						createChild("InputAction", name, serverContext);
						model.arriveAction(name);
					},
				};
			});
	}

	private createFolderArrival(): Step {
		return {
			name: "folder arrives",
			run: () => {
				this.folder = createChild("Folder", "input", this.parent);
			},
		};
	}

	private createRemoval(handle: InputHandle, model: ContextModel): Step {
		return {
			name: `remove ${model.name}`,
			run: () => {
				this.core.removeContext(handle, model.name);
				model.isActive = false;
			},
		};
	}

	private createSubscribe(first: ContextName, ...others: ReadonlyArray<ContextName>): Step {
		return {
			name: `subscribe ${[first, ...others].join(" ")}`,
			run: () => {
				const [handle, cancel] = this.core.subscribe({
					contexts: [first, ...others],
					parent: this.parent,
				});
				this.handle = handle;
				const models = this.models.filter(({ name }) => {
					return name === first || others.includes(name);
				});
				for (const model of models) {
					model.subscribe();
				}

				this.pushCancel("cancel subscribe", () => {
					cancel();
					for (const model of models) {
						model.cancelSubscribe();
					}
				});
			},
		};
	}

	private createSwitches(handle: InputHandle, model: ContextModel): ReadonlyArray<Step> {
		if (model.isActive) {
			return [this.createRemoval(handle, model)];
		}

		const addition = this.createAddition(handle, model);
		const cancel = this.lastCancels.get(model.name);
		if (cancel === undefined || !this.cancels.includes(cancel)) {
			return [addition];
		}

		return [
			addition,
			{
				name: `${addition.name} and ${cancel.name}`,
				run: () => {
					addition.run();
					cancel.run();
				},
			},
		];
	}

	private listSteps(): ReadonlyArray<Step> {
		const { folder, handle } = this;
		const steps = [...this.cancels];
		if (handle === undefined) {
			steps.push(this.createSubscribe("gameplay"), this.createSubscribe("gameplay", "ui"));
		}

		if (folder === undefined) {
			steps.push(this.createFolderArrival());
			return steps;
		}

		for (const model of this.models) {
			for (const arrival of this.createArrivals(folder, model)) {
				steps.push(arrival);
			}

			if (handle !== undefined) {
				for (const change of this.createSwitches(handle, model)) {
					steps.push(change);
				}
			}
		}

		return steps;
	}

	private pushCancel(name: string, cancel: () => void): Step {
		const step: Step = {
			name,
			run: () => {
				this.cancels.remove(this.cancels.indexOf(step));
				cancel();
			},
		};
		this.cancels.push(step);
		return step;
	}

	private readOutcomes(): ReadonlyArray<Outcome> {
		this.core.update(TIMEOUT);
		const instances = this.folder?.GetChildren() ?? [];
		return this.models.map(({ name, actionNames, serverContext }) => {
			return {
				name,
				created: instances
					.filter((child) => child.Name === name && child !== serverContext)
					.size(),
				isServerEnabled: serverContext?.Enabled,
				missing: actionNames.filter((action) => {
					return this.timeouts.some((message) => message.find(action)[0] !== undefined);
				}),
			};
		});
	}
}

function createChild<Kind extends "Folder" | "InputAction" | "InputContext">(
	kind: Kind,
	name: string,
	parent: Instance,
): CreatableInstances[Kind] {
	const child = new Instance(kind);
	child.Name = name;
	child.Parent = parent;
	return child;
}

function describeOutcomes(outcomes: ReadonlyArray<Outcome>): string {
	return outcomes
		.map(({ name, created, isServerEnabled, missing }) => {
			return `${name}: created ${created}, enabled ${isServerEnabled}, missing [${missing.join(" ")}]`;
		})
		.join("; ");
}

function createWorlds(): ReadonlyArray<World> {
	const worlds = new Array<World>();
	for (const _ of $range(1, WORLDS)) {
		worlds.push(new World());
	}

	return worlds;
}

describe("late instances in random orders", () => {
	it("should find each action that a search waits for", () => {
		expect.assertions(1);

		_G.__DEV__ = true;
		afterThis(() => {
			_G.__DEV__ = false;
		});
		const random = new Random(SEED);
		const worlds = createWorlds();
		for (const _ of $range(1, STEPS)) {
			for (const world of worlds) {
				world.runRandomStep(random);
			}

			awaitDefer();
		}

		const mismatches = worlds.mapFiltered((world) => world.findMismatch());

		expect(mismatches.join("\n")).toBe("");
	});
});
