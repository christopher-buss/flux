import { awaitDefer, fromAny, fromPartial } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import type { ActionMap } from "../../actions/action-types";
import type { ContextConfig } from "../../contexts/define";
import type { ModifierContext } from "../../modifiers/modifier-types";
import type { InputHandle } from "../core-types";
import type { InputInstanceData } from "../instances/input-instances";
import type { ActionValueType } from "../state/value";
import type { HandleSettings } from "./handle-runtime";
import { HandleRuntime } from "./handle-runtime";

const HANDLE = fromAny<InputHandle, number>(7);

const ACTIONS = {
	confirm: { type: "Bool" as const },
	throttle: { type: "Direction1D" as const },
} satisfies ActionMap;

const CONTEXTS = {
	gameplay: {
		bindings: { throttle: [Enum.KeyCode.W] },
		priority: 0,
	},
	menu: {
		bindings: { confirm: [Enum.KeyCode.Return] },
		priority: 10,
		sink: true,
	},
	vehicle: {
		bindings: { throttle: [Enum.KeyCode.R] },
		priority: 5,
	},
} satisfies Record<string, ContextConfig>;

type Name = keyof typeof CONTEXTS;
type Inputs = Partial<Record<Name, Partial<Record<keyof typeof ACTIONS, ActionValueType>>>>;

interface RuntimeOptions {
	readonly contextNames?: ReadonlyArray<Name>;
	readonly inputs?: Inputs;
	readonly isOwned?: boolean;
	readonly settings?: Partial<HandleSettings<typeof ACTIONS>>;
}

interface TestRuntime {
	readonly instances: InputInstanceData;
	readonly runtime: HandleRuntime<typeof ACTIONS, Name>;
}

function createInputAction(value: ActionValueType): InputAction {
	return fromPartial<InputAction>({
		GetState() {
			return value;
		},
		Name: "input",
	});
}

function createInstances(inputs: Inputs, isOwned: boolean): InputInstanceData {
	const actionsByContext = new Map<string, Map<string, InputAction>>();
	const inputContexts = new Map<string, InputContext>();
	for (const [contextName, values] of pairs(inputs)) {
		const inputActions = new Map<string, InputAction>();
		for (const [actionName, value] of pairs(values)) {
			inputActions.set(actionName, createInputAction(value));
		}

		actionsByContext.set(contextName, inputActions);
		inputContexts.set(contextName, new Instance("InputContext"));
	}

	return {
		actionsByContext,
		enabledByContext: new Map<string, boolean>(),
		inputContexts,
		instances: [],
		made: new Set<Instance>(),
		owned: isOwned,
		parent: new Instance("Folder"),
		searches: new Set(),
	};
}

function createRuntime({
	contextNames = ["gameplay"],
	inputs = {},
	isOwned = false,
	settings = {},
}: RuntimeOptions): TestRuntime {
	const instances = createInstances(inputs, isOwned);
	const runtime = new HandleRuntime<typeof ACTIONS, Name>({
		contextNames,
		handle: HANDLE,
		instances,
		settings: {
			actions: ACTIONS,
			contexts: CONTEXTS,
			isDebug: false,
			isNativeReplication: false,
			onReplicationTimeout: () => {},
			...settings,
		},
	});
	return { instances, runtime };
}

function createServerMenu({ parent }: InputInstanceData): InputContext {
	const folder = new Instance("Folder");
	folder.Name = "input";
	folder.Parent = parent;
	const menu = new Instance("InputContext");
	menu.Name = "menu";
	menu.Parent = folder;
	return menu;
}

function addServerAction(inputContext: InputContext): InputAction {
	const confirm = new Instance("InputAction");
	confirm.Name = "confirm";
	confirm.Parent = inputContext;
	awaitDefer();
	return confirm;
}

describe("handle-runtime", () => {
	describe("update", () => {
		it("should read each action from its InputAction", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({ inputs: { gameplay: { throttle: 0.5 } } });
			runtime.update(0.25);

			expect(runtime.state.axis1d("throttle")).toBe(0.5);
		});

		it("should read a shared action from the winning context", () => {
			expect.assertions(2);

			const { runtime } = createRuntime({
				contextNames: ["vehicle", "gameplay"],
				inputs: { gameplay: { throttle: 0.5 }, vehicle: { throttle: 1 } },
			});
			runtime.update(0.25);

			expect(runtime.state.axis1d("throttle")).toBe(1);

			runtime.removeContext("vehicle");
			runtime.update(0.25);

			expect(runtime.state.axis1d("throttle")).toBe(0.5);
		});

		it("should reset an action below a sink", () => {
			expect.assertions(3);

			const { runtime } = createRuntime({
				contextNames: ["gameplay", "menu"],
				inputs: { gameplay: { throttle: 0.5 }, menu: { confirm: true } },
			});
			runtime.simulateAction("throttle", 1);
			runtime.update(0.25);

			expect(runtime.state.axis1d("throttle")).toBe(0);
			expect(runtime.state.triggered("throttle")).toBeFalse();
			expect(runtime.state.pressed("confirm")).toBeTrue();
		});

		it("should pass the frame time and the handle to the modifiers", () => {
			expect.assertions(1);

			const contexts = new Array<ModifierContext>();
			const actions = {
				confirm: { type: "Bool" as const },
				throttle: {
					modifiers: [
						{
							modify(value: ActionValueType, context: ModifierContext) {
								contexts.push(context);
								return fromAny(value);
							},
						},
					],
					type: "Direction1D" as const,
				},
			} satisfies ActionMap;
			const { runtime } = createRuntime({
				inputs: { gameplay: { throttle: 1 } },
				settings: { actions },
			});
			runtime.update(0.25);

			expect(contexts).toStrictEqual([{ deltaTime: 0.25, handle: HANDLE }]);
		});

		it("should count the frame time of each update", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({ inputs: { gameplay: { throttle: 1 } } });
			runtime.update(0.25);
			runtime.update(0.5);

			expect(runtime.state.currentDuration("throttle")).toBe(0.75);
		});

		it("should end the claims of the last frame", () => {
			expect.assertions(2);

			const { runtime } = createRuntime({ inputs: { gameplay: { throttle: 1 } } });
			runtime.update(0.25);
			runtime.state.claim("throttle");

			expect(runtime.state.isClaimed("throttle")).toBeTrue();

			runtime.update(0.25);

			expect(runtime.state.isClaimed("throttle")).toBeFalse();
		});

		it("should reject a value of the wrong type", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({ inputs: { gameplay: { throttle: Vector2.zero } } });

			expect(() => {
				runtime.update(0.25);
			}).toThrow(
				'InputAction "input" returned an unexpected value type: Vector2 (expected Direction1D)',
			);
		});

		it("should reject an owned handle with no InputAction", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({ isOwned: true });

			expect(() => {
				runtime.update(0.25);
			}).toThrow("missing InputAction instance for: throttle");
		});
	});

	describe("simulateAction", () => {
		it("should replace the real input for one frame", () => {
			expect.assertions(2);

			const { runtime } = createRuntime({ inputs: { gameplay: { throttle: 0.5 } } });
			runtime.simulateAction("throttle", 1);
			runtime.update(0.25);

			expect(runtime.state.axis1d("throttle")).toBe(1);

			runtime.update(0.25);

			expect(runtime.state.axis1d("throttle")).toBe(0.5);
		});

		it("should reject a value of the wrong type", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({});
			runtime.simulateAction("throttle", fromAny(true));

			expect(() => {
				runtime.update(0.25);
			}).toThrow(
				'simulated value for "throttle" does not match its action type "Direction1D"',
			);
		});
	});

	describe("replication", () => {
		it("should report an action that does not replicate", () => {
			expect.assertions(2);

			const [mock, onReplicationTimeout] = jest.fn<void, [message: string]>();
			const { runtime } = createRuntime({
				settings: { isDebug: true, onReplicationTimeout },
			});
			runtime.update(5);

			expect(mock).toHaveBeenCalledOnce();
			expect(mock).toHaveBeenCalledWith('InputAction "throttle" not replicated after 5s');
		});

		it("should start the wait again after a simulated or a replicated value", () => {
			expect.assertions(1);

			const [mock, onReplicationTimeout] = jest.fn<void, [message: string]>();
			const { instances, runtime } = createRuntime({
				settings: { isDebug: true, onReplicationTimeout },
			});
			runtime.update(4);
			runtime.simulateAction("throttle", 1);
			runtime.update(0.25);
			runtime.update(4);
			instances.actionsByContext.set(
				"gameplay",
				new Map([["throttle", createInputAction(1)]]),
			);
			runtime.update(0.25);
			instances.actionsByContext.clear();
			runtime.update(4);

			expect(mock).never.toHaveBeenCalled();
		});

		it("should not report without debug", () => {
			expect.assertions(1);

			const [mock, onReplicationTimeout] = jest.fn<void, [message: string]>();
			const { runtime } = createRuntime({ settings: { onReplicationTimeout } });
			runtime.update(5);

			expect(mock).never.toHaveBeenCalled();
		});
	});

	describe("addContext", () => {
		it("should make the instances of a context that is not there yet", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({ isOwned: true });
			runtime.addContext("menu");

			expect(runtime.activeContexts.list()).toStrictEqual(["gameplay", "menu"]);
			expect(instances.actionsByContext.get("menu")!.get("confirm")!.Name).toBe("confirm");
		});

		it("should wait for the actions of a server context on a subscribed handle", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({});
			const menu = createServerMenu(instances);
			runtime.addContext("menu");

			expect(menu.GetChildren()).toBeEmpty();

			const confirm = addServerAction(menu);

			expect(instances.actionsByContext.get("menu")!.get("confirm")).toBe(confirm);
		});

		it("should apply an earlier rebind to an action that arrives later", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({ isOwned: true });
			const menu = createServerMenu(instances);
			runtime.getOwnedBindings().rebind("confirm", [Enum.KeyCode.F]);
			runtime.addContext("menu");
			const confirm = addServerAction(menu);

			expect(confirm.FindFirstChildOfClass("InputBinding")!.KeyCode).toBe(Enum.KeyCode.F);
		});

		it("should stop the search on cancel", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({});
			const menu = createServerMenu(instances);
			const cancel = runtime.addContext("menu");
			cancel();
			addServerAction(menu);

			expect(instances.actionsByContext.get("menu")!.isEmpty()).toBeTrue();
		});

		it("should stop the search when the handle ends", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({});
			const menu = createServerMenu(instances);
			runtime.addContext("menu");
			runtime.destroy();
			addServerAction(menu);

			expect(instances.actionsByContext.get("menu")!.isEmpty()).toBeTrue();
		});

		it("should enable the InputContext again after a removal", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({
				contextNames: ["gameplay", "menu"],
				inputs: { gameplay: {}, menu: {} },
			});
			const menu = instances.inputContexts.get("menu")!;
			runtime.removeContext("menu");
			runtime.addContext("menu");

			expect(instances.inputContexts.get("menu")).toBe(menu);
			expect(menu.Enabled).toBeTrue();
		});

		it("should search one time for a context that starts again", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({});
			const menu = createServerMenu(instances);
			const cancelFirst = runtime.addContext("menu");
			runtime.removeContext("menu");
			const cancelSecond = runtime.addContext("menu");
			cancelFirst();
			const confirm = addServerAction(menu);

			expect(instances.actionsByContext.get("menu")!.get("confirm")).toBe(confirm);

			cancelSecond();

			expect(instances.searches).toBeEmpty();
		});

		it("should stop the search when the handle cancels its latest start", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({});
			const menu = createServerMenu(instances);
			runtime.addContext("menu");
			runtime.removeContext("menu");
			const cancel = runtime.addContext("menu");
			cancel();
			addServerAction(menu);

			expect(instances.actionsByContext.get("menu")!.isEmpty()).toBeTrue();
		});

		it("should find the actions that arrived while no search ran", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({ isOwned: true });
			const menu = createServerMenu(instances);
			const cancel = runtime.addContext("menu");
			cancel();
			const confirm = addServerAction(menu);
			runtime.removeContext("menu");
			runtime.getOwnedBindings().rebind("confirm", [Enum.KeyCode.F]);
			runtime.addContext("menu");

			expect(menu.GetChildren()).toStrictEqual([confirm]);
			expect(confirm.FindFirstChildOfClass("InputBinding")!.KeyCode).toBe(Enum.KeyCode.F);
		});

		it("should replace the context that it made when it starts again", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({});
			const cancel = runtime.addContext("menu");
			cancel();
			runtime.removeContext("menu");
			const folder = instances.parent.FindFirstChild("input")!;
			const menu = new Instance("InputContext");
			menu.Name = "menu";
			menu.Parent = folder;
			runtime.addContext("menu");

			expect(instances.inputContexts.get("menu")).toBe(menu);
			expect(folder.GetChildren()).toStrictEqual([menu]);
		});

		it("should keep the context that an owned handle made when it starts again", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({ isOwned: true });
			runtime.addContext("menu")();
			const menu = instances.inputContexts.get("menu")!;
			runtime.removeContext("menu");
			runtime.addContext("menu");

			expect(instances.inputContexts.get("menu")).toBe(menu);
			expect(menu.Parent!.GetChildren()).toStrictEqual([menu]);
		});

		it("should reject a context that is already active", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({});

			expect(() => {
				runtime.addContext("gameplay");
			}).toThrow("context already active: gameplay");
		});

		it("should reject an unknown context", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({});

			expect(() => {
				runtime.addContext(fromAny("typo"));
			}).toThrow("unknown context: typo");
		});

		it("should reject only a subscribed handle with native replication", () => {
			expect.assertions(2);

			const settings = { isNativeReplication: true };
			const { runtime: subscribed } = createRuntime({ settings });
			const { runtime: owned } = createRuntime({ isOwned: true, settings });
			owned.addContext("menu");

			expect(() => {
				subscribed.addContext("menu");
			}).toThrow("cannot call addContext on a subscribed handle with native replication");
			expect(owned.activeContexts.has("menu")).toBeTrue();
		});
	});

	describe("getOwnedBindings", () => {
		it("should apply an earlier rebind to a context that starts later", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({ isOwned: true });
			runtime.getOwnedBindings().rebind("confirm", [Enum.KeyCode.F]);
			runtime.addContext("menu");
			const confirm = instances.actionsByContext.get("menu")!.get("confirm")!;

			expect(confirm.FindFirstChildOfClass("InputBinding")!.KeyCode).toBe(Enum.KeyCode.F);
		});

		it("should reject a subscribed handle", () => {
			expect.assertions(1);

			const { runtime } = createRuntime({ isOwned: false });

			expect(() => runtime.getOwnedBindings()).toThrow("cannot rebind a subscribed handle");
		});
	});

	describe("isSubscribedTo", () => {
		it("should be true only for the parent of a subscribed handle", () => {
			expect.assertions(2);

			const { instances, runtime } = createRuntime({ isOwned: false });

			expect(runtime.isSubscribedTo(instances.parent)).toBeTrue();
			expect(runtime.isSubscribedTo(new Instance("Folder"))).toBeFalse();
		});

		it("should be false for a handle that owns its instances", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({ isOwned: true });

			expect(runtime.isSubscribedTo(instances.parent)).toBeFalse();
		});
	});

	describe("removeContext", () => {
		it("should disable the InputContext of the context only", () => {
			expect.assertions(3);

			const { instances, runtime } = createRuntime({
				contextNames: ["gameplay", "menu"],
				inputs: { gameplay: {}, menu: {} },
			});
			runtime.removeContext("menu");

			expect(runtime.activeContexts.list()).toStrictEqual(["gameplay"]);
			expect(instances.inputContexts.get("menu")!.Enabled).toBeFalse();
			expect(instances.inputContexts.get("gameplay")!.Enabled).toBeTrue();
		});
	});

	describe("destroy", () => {
		it("should destroy the instances of the handle", () => {
			expect.assertions(1);

			const { instances, runtime } = createRuntime({});
			const folder = new Instance("Folder");
			const inputContext = new Instance("InputContext");
			inputContext.Parent = folder;
			instances.instances.push(inputContext);
			runtime.destroy();

			expect(folder.GetChildren()).toBeEmpty();
		});
	});
});
