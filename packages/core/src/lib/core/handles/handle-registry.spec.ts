import { fromAny } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { createFakeInstance } from "#test/helpers/unit/fake-instance";
import type { ActionMap } from "../../actions/action-types";
import type { ContextConfig } from "../../contexts/define";
import type { ModifierContext } from "../../modifiers/modifier-types";
import type { InputHandle } from "../core-types";
import type { ActionValueType } from "../state/value";
import { HandleRegistry } from "./handle-registry";

const TEST_ACTIONS = {
	jump: { type: "Bool" as const },
	move: { type: "Direction2D" as const },
} satisfies ActionMap;

const TEST_CONTEXTS = {
	gameplay: {
		bindings: {
			jump: [Enum.KeyCode.Space],
			move: [Enum.KeyCode.W],
		},
		priority: 0,
	},
} satisfies Record<string, ContextConfig>;

const HANDLE = fromAny<InputHandle, number>(42);

type TestRegistry = HandleRegistry<typeof TEST_ACTIONS, "gameplay">;

interface TestScope {
	readonly contextNames: ReadonlyArray<"gameplay">;
	readonly parent: Instance;
}

function createRegistry(): TestRegistry {
	return new HandleRegistry({
		actions: TEST_ACTIONS,
		contexts: TEST_CONTEXTS,
		isDebug: false,
		isNativeReplication: false,
		onReplicationTimeout: () => {},
	});
}

function createScope(): TestScope {
	return { contextNames: ["gameplay"], parent: new Instance("Folder") };
}

function listInputContexts({ parent }: TestScope): ReadonlyArray<Instance> {
	return parent.FindFirstChild("input")?.GetChildren() ?? [];
}

describe("handle-registry", () => {
	describe("allocate", () => {
		it("should give each consumer a handle of its own", () => {
			expect.assertions(2);

			const registry = createRegistry();

			expect(registry.allocate()).toBe(0);
			expect(registry.allocate()).toBe(1);
		});

		it("should skip a handle that the caller registered", () => {
			expect.assertions(1);

			const registry = createRegistry();
			registry.register(fromAny(0), createScope());
			registry.register(fromAny(1), createScope());

			expect(registry.allocate()).toBe(2);
		});
	});

	describe("register", () => {
		it("should create instances and a state for each action", () => {
			expect.assertions(4);

			const registry = createRegistry();
			const scope = createScope();
			registry.register(HANDLE, scope);
			const { activeContexts, state } = registry.get(HANDLE);

			expect(listInputContexts(scope)).toHaveLength(1);
			expect(state.pressed("jump")).toBeFalse();
			expect(state.direction2d("move")).toBe(Vector2.zero);
			expect(activeContexts.list()).toStrictEqual(["gameplay"]);
		});

		it("should throw on duplicate handle and make no instances for it", () => {
			expect.assertions(2);

			const registry = createRegistry();
			registry.register(HANDLE, createScope());
			const scope = createScope();

			expect(() => {
				registry.register(HANDLE, scope);
			}).toThrow("handle already registered: 42");
			expect(listInputContexts(scope)).toBeEmpty();
		});

		it("should make no instances for an unknown context", () => {
			expect.assertions(2);

			const registry = createRegistry();
			const parent = new Instance("Folder");

			expect(() => {
				registry.register(HANDLE, { contextNames: ["gameplay", fromAny("typo")], parent });
			}).toThrow("unknown context: typo");
			expect(parent.GetChildren()).toBeEmpty();
		});
	});

	describe("subscribe", () => {
		it("should not listen for the instances of an unknown context", () => {
			expect.assertions(2);

			const [connect, connectFunc] = jest.fn<RBXScriptConnection, [() => void]>();
			const parent = fromAny<Instance, object>({
				ChildAdded: {
					Connect(callback: () => void): RBXScriptConnection {
						return connectFunc(callback);
					},
				},
				GetChildren(): ReadonlyArray<Instance> {
					return [];
				},
			});

			expect(() => {
				createRegistry().subscribe(HANDLE, { contextNames: [fromAny("typo")], parent });
			}).toThrow("unknown context: typo");
			expect(connect).never.toHaveBeenCalled();
		});

		it("should read the instances of another registry without its own", () => {
			expect.assertions(3);

			const scope = createScope();
			createRegistry().register(HANDLE, scope);
			const registry = createRegistry();
			registry.subscribe(HANDLE, scope);

			expect(listInputContexts(scope)).toHaveLength(1);
			expect(registry.get(HANDLE).state.pressed("jump")).toBeFalse();

			registry.remove(HANDLE);

			expect(listInputContexts(scope)).toHaveLength(1);
		});

		it("should throw on duplicate handle", () => {
			expect.assertions(1);

			const registry = createRegistry();
			registry.subscribe(HANDLE, createScope());

			expect(() => {
				registry.subscribe(HANDLE, createScope());
			}).toThrow("handle already registered");
		});

		it("should reject a second handle for the same instances", () => {
			expect.assertions(2);

			const scope = createScope();
			const registry = createRegistry();
			registry.subscribe(HANDLE, scope);
			const second = fromAny<InputHandle, number>(43);

			expect(() => {
				registry.subscribe(second, scope);
			}).toThrow("handle 42 already subscribes to Folder");
			expect(() => registry.get(second)).toThrow("handle not registered: 43");
		});

		it("should throw for an unknown context", () => {
			expect.assertions(1);

			const registry = createRegistry();

			expect(() => {
				registry.subscribe(HANDLE, {
					contextNames: [fromAny("typo")],
					parent: new Instance("Folder"),
				});
			}).toThrow("unknown context: typo");
		});

		it("should stop the search for instances on remove", () => {
			expect.assertions(2);

			const [disconnect, disconnectFunc] = jest.fn<void, []>();
			const parent = fromAny<Instance, object>({
				ChildAdded: {
					Connect(): RBXScriptConnection {
						return fromAny({
							Disconnect(): void {
								disconnectFunc();
							},
						});
					},
				},
				GetChildren(): ReadonlyArray<Instance> {
					return [];
				},
			});
			const registry = createRegistry();
			registry.subscribe(HANDLE, { contextNames: ["gameplay"], parent });

			expect(disconnect).never.toHaveBeenCalled();

			registry.remove(HANDLE);

			expect(disconnect).toHaveBeenCalledOnce();
		});

		it("should stop the search for instances on cancel", () => {
			expect.assertions(2);

			const registry = createRegistry();
			const parent = createFakeInstance("Folder", "parent");
			const cancel = registry.subscribe(HANDLE, { contextNames: ["gameplay"], parent });
			cancel();

			const folder = parent.addChild(createFakeInstance("Folder", "input"));
			const gameplay = folder.addChild(createFakeInstance("InputContext", "gameplay"));
			registry.get(HANDLE).removeContext("gameplay");

			expect(gameplay.Enabled).toBeTrue();
			expect(registry.get(HANDLE).state.pressed("jump")).toBeFalse();
		});
	});

	describe("get", () => {
		it("should throw for unregistered handle", () => {
			expect.assertions(1);

			expect(() => createRegistry().get(HANDLE)).toThrow("handle not registered: 42");
		});
	});

	describe("getStatus", () => {
		it("should follow a handle of its own from the start to the end", () => {
			expect.assertions(4);

			const registry = createRegistry();

			expect(registry.getStatus(fromAny(0))).toBe("unknown");

			const handle = registry.allocate();
			registry.register(handle, createScope());

			expect(registry.getStatus(handle)).toBe("registered");

			registry.remove(handle);

			expect(registry.getStatus(handle)).toBe("ended");
			expect(registry.getStatus(HANDLE)).toBe("unknown");
		});

		it("should not call a handle unknown after the caller gave one of its own", () => {
			expect.assertions(4);

			const registry = createRegistry();

			expect(registry.getStatus(HANDLE)).toBe("unknown");

			registry.register(HANDLE, createScope());

			expect(registry.getStatus(HANDLE)).toBe("registered");

			registry.remove(HANDLE);
			registry.register(registry.allocate(), createScope());

			expect(registry.getStatus(HANDLE)).toBe("ended");
			expect(registry.getStatus(fromAny(43))).toBe("ended");
		});

		it("should end every handle when it is cleared", () => {
			expect.assertions(1);

			const registry = createRegistry();
			const handle = registry.allocate();
			registry.register(handle, createScope());
			registry.clear();

			expect(registry.getStatus(handle)).toBe("ended");
		});
	});

	describe("remove", () => {
		it("should destroy the instances of one handle", () => {
			expect.assertions(3);

			const registry = createRegistry();
			const kept = createScope();
			const removed = createScope();
			registry.register(registry.allocate(), kept);
			registry.register(HANDLE, removed);
			registry.remove(HANDLE);

			expect(() => registry.get(HANDLE)).toThrow("handle not registered");
			expect(listInputContexts(removed)).toBeEmpty();
			expect(listInputContexts(kept)).toHaveLength(1);
		});
	});

	describe("clear", () => {
		it("should destroy the instances of every handle", () => {
			expect.assertions(3);

			const registry = createRegistry();
			const first = createScope();
			const second = createScope();
			registry.register(registry.allocate(), first);
			registry.register(HANDLE, second);
			registry.clear();

			expect(() => registry.get(HANDLE)).toThrow("handle not registered");
			expect(listInputContexts(first)).toBeEmpty();
			expect(listInputContexts(second)).toBeEmpty();
		});
	});

	describe("update", () => {
		it("should update every handle", () => {
			expect.assertions(2);

			const registry = createRegistry();
			const first = registry.allocate();
			registry.register(first, createScope());
			registry.register(HANDLE, createScope());
			for (const handle of [first, HANDLE]) {
				registry.get(handle).simulateAction("jump", true);
			}

			registry.update(0.25);

			expect(registry.get(first).state.pressed("jump")).toBeTrue();
			expect(registry.get(HANDLE).state.pressed("jump")).toBeTrue();
		});

		it("should give each modifier the handle that it runs for", () => {
			expect.assertions(1);

			const handles = new Array<InputHandle>();
			const actions = {
				move: {
					modifiers: [
						{
							modify(value: ActionValueType, { handle }: ModifierContext) {
								handles.push(handle);
								return fromAny(value);
							},
						},
					],
					type: "Direction2D" as const,
				},
			} satisfies ActionMap;
			const registry = new HandleRegistry({
				actions,
				contexts: TEST_CONTEXTS,
				isDebug: false,
				isNativeReplication: false,
				onReplicationTimeout: () => {},
			});
			registry.register(HANDLE, createScope());
			registry.get(HANDLE).simulateAction("move", Vector2.one);
			registry.update(0.25);

			expect(handles).toStrictEqual([HANDLE]);
		});
	});
});
