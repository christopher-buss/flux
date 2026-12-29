import { afterThis, awaitDefer } from "@flux/test-utils";
import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { bool, defineActions, defineContexts, FluxCore } from "#src/index";

const actions = defineActions({ jump: bool() });
const contexts = defineContexts({
	gameplay: { bindings: { jump: [Enum.KeyCode.Space] } },
	ui: { bindings: { jump: [Enum.KeyCode.Return] }, priority: 2000 },
});

const TIMEOUT = 6;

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

function createLateChild<Kind extends "Folder" | "InputAction" | "InputContext">(
	kind: Kind,
	name: string,
	parent: Instance,
): CreatableInstances[Kind] {
	const child = createChild(kind, name, parent);
	awaitDefer();
	return child;
}

function createDebugCore() {
	_G.__DEV__ = true;
	afterThis(() => {
		_G.__DEV__ = false;
	});
	const [onTimeout, onReplicationTimeout] = jest.fn<void, [string]>();
	const core = new FluxCore({ actions, contexts, debug: true, onReplicationTimeout });
	return { core, onTimeout, parent: new Instance("Folder") };
}

describe("late instances", () => {
	it("should find an action that arrives after its context", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		const gameplay = createChild(
			"InputContext",
			"gameplay",
			createChild("Folder", "input", parent),
		);
		core.subscribe({ contexts: ["gameplay"], parent });
		createLateChild("InputAction", "jump", gameplay);
		core.update(TIMEOUT);

		expect(onTimeout).never.toHaveBeenCalled();
	});

	it("should find an action that arrives after a late context", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		core.subscribe({ contexts: ["gameplay"], parent });
		const folder = createLateChild("Folder", "input", parent);
		createLateChild("InputAction", "jump", createLateChild("InputContext", "gameplay", folder));
		core.update(TIMEOUT);

		expect(onTimeout).never.toHaveBeenCalled();
	});

	it("should find an action that arrives after an added context", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		const folder = createChild("Folder", "input", parent);
		const ui = createChild("InputContext", "ui", folder);
		const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
		core.addContext(handle, "ui");
		createLateChild("InputAction", "jump", ui);
		core.update(TIMEOUT);

		expect(onTimeout).never.toHaveBeenCalled();
	});

	it("should ignore a late action after a cancel", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		const folder = createChild("Folder", "input", parent);
		const gameplay = createChild("InputContext", "gameplay", folder);
		const [, cancel] = core.subscribe({ contexts: ["gameplay"], parent });
		cancel();
		createLateChild("InputAction", "jump", gameplay);
		core.update(TIMEOUT);

		expect(onTimeout).toHaveBeenCalledOnce();
	});

	it("should put a late action in the place of the one that flux made", () => {
		expect.assertions(3);

		const parent = new Instance("Folder");
		const core = new FluxCore({ actions, contexts });
		const handle = core.register({ contexts: ["gameplay"], parent });
		const ui = createChild("InputContext", "ui", parent.FindFirstChild("input")!);
		core.rebind(handle, { action: "jump", bindings: [Enum.KeyCode.F] });
		core.addContext(handle, "ui");
		awaitDefer();

		expect(ui.GetChildren()).toHaveLength(1);

		const jump = createLateChild("InputAction", "jump", ui);

		expect(ui.GetChildren()).toStrictEqual([jump]);
		expect(jump.FindFirstChildOfClass("InputBinding")!.KeyCode).toBe(Enum.KeyCode.F);
	});

	it("should put a late context in the place of the one that flux made", () => {
		expect.assertions(3);

		const { core, onTimeout, parent } = createDebugCore();
		const folder = createChild("Folder", "input", parent);
		const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
		core.addContext(handle, "ui");
		awaitDefer();

		expect(folder.GetChildren()).toHaveLength(1);

		const ui = createLateChild("InputContext", "ui", folder);
		createLateChild("InputAction", "jump", ui);
		core.update(TIMEOUT);

		expect(folder.GetChildren()).toStrictEqual([ui]);
		expect(onTimeout).never.toHaveBeenCalled();
	});

	it("should keep the context that flux made after a cancel", () => {
		expect.assertions(1);

		const parent = new Instance("Folder");
		const core = new FluxCore({ actions, contexts });
		const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
		const cancel = core.addContext(handle, "ui");
		awaitDefer();
		cancel();
		const folder = parent.FindFirstChild("input")!;
		createLateChild("InputContext", "ui", folder);

		expect(folder.GetChildren()).toHaveLength(2);
	});

	it("should find a late action for an added context after a cancel of the subscription", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		const [handle, cancel] = core.subscribe({ contexts: ["gameplay"], parent });
		core.removeContext(handle, "gameplay");
		const folder = createLateChild("Folder", "input", parent);
		core.addContext(handle, "gameplay");
		const gameplay = createLateChild("InputContext", "gameplay", folder);
		cancel();
		createLateChild("InputAction", "jump", gameplay);
		core.update(TIMEOUT);

		expect(onTimeout).never.toHaveBeenCalled();
	});

	it("should find a late action for a subscription after a cancel of the added context", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		const [handle] = core.subscribe({ contexts: ["gameplay"], parent });
		core.removeContext(handle, "gameplay");
		const folder = createLateChild("Folder", "input", parent);
		const cancel = core.addContext(handle, "gameplay");
		const gameplay = createLateChild("InputContext", "gameplay", folder);
		cancel();
		createLateChild("InputAction", "jump", gameplay);
		core.update(TIMEOUT);

		expect(onTimeout).never.toHaveBeenCalled();
	});

	it("should find a late action for a context that started again after it arrived", () => {
		expect.assertions(1);

		const { core, onTimeout, parent } = createDebugCore();
		const folder = createChild("Folder", "input", parent);
		const gameplay = createChild("InputContext", "gameplay", folder);
		const [handle, cancel] = core.subscribe({ contexts: ["gameplay"], parent });
		core.removeContext(handle, "gameplay");
		core.addContext(handle, "gameplay");
		cancel();
		createLateChild("InputAction", "jump", gameplay);
		core.update(TIMEOUT);

		expect(onTimeout).never.toHaveBeenCalled();
	});
});
