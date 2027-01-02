import { awaitDefer } from "@flux/test-utils";
import { describe, expect, it } from "@rbxts/jest-globals";

import type { RebindOptions } from "#src/index";
import { bool, defineActions, defineContexts, FluxCore } from "#src/index";

const actions = defineActions({ jump: bool() });
const contexts = defineContexts({
	gameplay: { bindings: { jump: [Enum.KeyCode.Space] } },
	ui: { bindings: { jump: [Enum.KeyCode.Return] } },
});

const JUMP_ON_F = { action: "jump", bindings: [Enum.KeyCode.F] } satisfies Omit<
	RebindOptions<typeof actions, "jump">,
	"handle"
>;

function createWorld() {
	const parent = new Instance("Folder");
	return { core: new FluxCore({ actions, contexts }), parent };
}

function createServerContext(parent: Instance): InputContext {
	const folder = parent.FindFirstChild("input") ?? new Instance("Folder");
	folder.Name = "input";
	const serverContext = new Instance("InputContext");
	serverContext.Name = "gameplay";
	serverContext.Parent = folder;
	folder.Parent = parent;
	return serverContext;
}

function listContexts(parent: Instance): ReadonlyArray<InputContext> {
	return parent
		.FindFirstChild("input")!
		.GetChildren()
		.filter((child) => classIs(child, "InputContext"));
}

function listKeys(inputContexts: ReadonlyArray<InputContext>): ReadonlyArray<Enum.KeyCode> {
	const keys = new Array<Enum.KeyCode>();
	for (const inputContext of inputContexts) {
		for (const child of inputContext.GetDescendants()) {
			if (classIs(child, "InputBinding")) {
				keys.push(child.KeyCode);
			}
		}
	}

	return keys;
}

function listLiveKeys(parent: Instance): ReadonlyArray<Enum.KeyCode> {
	return listKeys(
		listContexts(parent).filter(({ Enabled, Name }) => Enabled && Name === "gameplay"),
	);
}

describe("shared-parent", () => {
	describe("a context that one handle registers and another handle adds", () => {
		type Name = "adder" | "owner";

		function createPair() {
			const { core, parent } = createWorld();
			const owner = core.register({ contexts: ["gameplay"], parent });
			const adder = core.register({ contexts: ["ui"], parent });
			core.addContext(adder, "gameplay");
			return { adder, core, owner, parent };
		}

		it.each<[Name, Name]>([
			["owner", "adder"],
			["adder", "owner"],
		])("should keep the input of the %s after the %s removes the context", (kept, removed) => {
			expect.assertions(2);

			const pair = createPair();
			pair.core.removeContext(pair[removed], "gameplay");

			expect(pair.core.hasContext(pair[kept], "gameplay")).toBeTrue();
			expect(listLiveKeys(pair.parent)).toStrictEqual([Enum.KeyCode.Space]);
		});

		it.each<[Name, Name]>([
			["owner", "adder"],
			["adder", "owner"],
		])("should keep the input of the %s after the %s unregisters", (kept, removed) => {
			expect.assertions(2);

			const pair = createPair();
			pair.core.unregister(pair[removed]);

			expect(pair.core.hasContext(pair[kept], "gameplay")).toBeTrue();
			expect(listLiveKeys(pair.parent)).toStrictEqual([Enum.KeyCode.Space]);
		});

		it.each<[Name, Name]>([
			["owner", "adder"],
			["adder", "owner"],
		])("should keep the bindings of the %s after a rebind of the %s", (kept, rebound) => {
			expect.assertions(2);

			const pair = createPair();
			pair.core.rebind({ ...JUMP_ON_F, handle: pair[rebound] });

			expect(pair.core.getBindings({ action: "jump", handle: pair[kept] })).toContain(
				Enum.KeyCode.Space,
			);
			expect(listLiveKeys(pair.parent)).toIncludeSameMembers([
				Enum.KeyCode.F,
				Enum.KeyCode.Space,
			]);
		});

		it("should keep a rebind of one handle after a reset of the other one", () => {
			expect.assertions(1);

			const { adder, core, owner, parent } = createPair();
			core.rebind({ ...JUMP_ON_F, handle: owner });
			core.resetAllBindings(adder);

			expect(listLiveKeys(parent)).toIncludeSameMembers([Enum.KeyCode.F, Enum.KeyCode.Space]);
		});

		it("should not apply an earlier rebind to the context of the other handle", () => {
			expect.assertions(1);

			const { core, parent } = createWorld();
			core.register({ contexts: ["gameplay"], parent });
			const adder = core.register({ contexts: ["ui"], parent });
			core.rebind({ ...JUMP_ON_F, handle: adder });
			core.addContext(adder, "gameplay");

			expect(listLiveKeys(parent)).toIncludeSameMembers([Enum.KeyCode.F, Enum.KeyCode.Space]);
		});
	});

	describe("a context of the game that two registered handles add", () => {
		function createPair() {
			const { core, parent } = createWorld();
			const gameContext = createServerContext(parent);
			const first = core.register({ contexts: ["ui"], parent });
			const second = core.register({ contexts: ["ui"], parent });
			return { core, first, gameContext, parent, second };
		}

		it("should give each handle its own action when the context has none", () => {
			expect.assertions(4);

			const { core, first, gameContext, second } = createPair();
			core.addContext(first, "gameplay");
			core.addContext(second, "gameplay");
			awaitDefer();

			expect(listKeys([gameContext])).toStrictEqual([Enum.KeyCode.Space, Enum.KeyCode.Space]);

			core.rebind({ ...JUMP_ON_F, handle: first });

			expect(listKeys([gameContext])).toIncludeSameMembers([
				Enum.KeyCode.F,
				Enum.KeyCode.Space,
			]);

			core.unregister(first);

			expect(listKeys([gameContext])).toStrictEqual([Enum.KeyCode.Space]);

			core.unregister(second);

			expect(gameContext.GetChildren()).toBeEmpty();
		});

		it("should ignore an action of a handle that unregisters at once", () => {
			expect.assertions(1);

			const { core, first, gameContext, second } = createPair();
			core.addContext(first, "gameplay");
			awaitDefer();
			core.addContext(second, "gameplay");
			core.unregister(second);
			awaitDefer();

			expect(listKeys([gameContext])).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should leave the context of the game after both handles unregister", () => {
			expect.assertions(1);

			const { core, first, gameContext, parent, second } = createPair();
			core.addContext(first, "gameplay");
			core.addContext(second, "gameplay");
			core.unregister(first);
			core.unregister(second);

			expect(listContexts(parent)).toStrictEqual([gameContext]);
		});
	});

	describe("two registered handles on one parent", () => {
		function createPair() {
			const { core, parent } = createWorld();
			const first = core.register({ contexts: ["gameplay"], parent });
			const second = core.register({ contexts: ["gameplay"], parent });
			return { core, first, parent, second };
		}

		it.each<["first" | "second"]>([["first"], ["second"]])(
			"should keep the context of the other handle when the %s one removes it",
			(name) => {
				expect.assertions(1);

				const pair = createPair();
				pair.core.removeContext(pair[name], "gameplay");

				expect(listContexts(pair.parent).filter(({ Enabled }) => Enabled)).toHaveLength(1);
			},
		);

		it.each<["first" | "second"]>([["first"], ["second"]])(
			"should keep the instances of the other handle when the %s one unregisters",
			(name) => {
				expect.assertions(2);

				const pair = createPair();
				pair.core.unregister(pair[name]);

				expect(listContexts(pair.parent)).toHaveLength(1);
				expect(listContexts(pair.parent)[0]!.FindFirstChild("jump")).toBeDefined();
			},
		);
	});

	describe("a registered and a subscribed handle on one parent", () => {
		it("should not read the instances of the registered handle", () => {
			expect.assertions(1);

			const { core, parent } = createWorld();
			core.register({ contexts: ["gameplay"], parent });
			const [reader] = core.subscribe({ contexts: ["gameplay"], parent });
			core.removeContext(reader, "gameplay");

			expect(listContexts(parent)[0]!.Enabled).toBeTrue();
		});

		it("should keep an added context apart from the one of the registered handle", () => {
			expect.assertions(2);

			const { core, parent } = createWorld();
			const owner = core.register({ contexts: ["ui"], parent });
			const [reader] = core.subscribe({ contexts: ["ui"], parent });
			core.addContext(reader, "gameplay");
			core.addContext(owner, "gameplay");
			core.unregister(reader);

			expect(core.hasContext(owner, "gameplay")).toBeTrue();
			expect(listLiveKeys(parent)).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should keep an added context when another handle registers and ends at once", () => {
			expect.assertions(1);

			const { core, parent } = createWorld();
			const [reader] = core.subscribe({ contexts: ["ui"], parent });
			core.addContext(reader, "gameplay");
			awaitDefer();
			core.unregister(core.register({ contexts: ["gameplay"], parent }));
			awaitDefer();

			expect(listLiveKeys(parent)).toStrictEqual([Enum.KeyCode.Space]);
		});

		it("should replace only its own context when the one of the server arrives", () => {
			expect.assertions(2);

			const { core, parent } = createWorld();
			const owner = core.register({ contexts: ["gameplay"], parent });
			const own = listContexts(parent)[0];
			const [reader] = core.subscribe({ contexts: ["ui"], parent });
			core.addContext(reader, "gameplay");
			awaitDefer();
			const serverContext = createServerContext(parent);
			awaitDefer();

			expect(listContexts(parent)).toStrictEqual([own, serverContext]);

			core.removeContext(owner, "gameplay");

			expect(serverContext.Enabled).toBeTrue();
		});

		it("should ignore a handle that registers while the search waits", () => {
			expect.assertions(1);

			const { core, parent } = createWorld();
			const [reader] = core.subscribe({ contexts: ["gameplay"], parent });
			core.register({ contexts: ["gameplay"], parent });
			awaitDefer();
			core.removeContext(reader, "gameplay");

			expect(listContexts(parent)[0]!.Enabled).toBeTrue();
		});

		it("should read a server folder that arrives after the registered handle", () => {
			expect.assertions(1);

			const { core, parent } = createWorld();
			core.register({ contexts: ["ui"], parent });
			const [reader] = core.subscribe({ contexts: ["gameplay"], parent });
			const serverContext = createServerContext(parent);
			awaitDefer();
			core.removeContext(reader, "gameplay");

			expect(serverContext.Enabled).toBeFalse();
		});
	});

	describe("two subscribed handles on one parent", () => {
		it("should refuse the second handle and leave the first one unchanged", () => {
			expect.assertions(4);

			const { core, parent } = createWorld();
			parent.Name = "Player1";
			const serverContext = createServerContext(parent);
			const [first] = core.subscribe({ contexts: ["gameplay"], parent });

			expect(() => {
				core.subscribe({ contexts: ["gameplay"], parent });
			}).toThrow(
				`handle ${first} already subscribes to Player1. Share that handle, or give each handle its own Folder`,
			);

			expect(core.hasContext(first, "gameplay")).toBeTrue();
			expect(serverContext.Enabled).toBeTrue();

			core.removeContext(first, "gameplay");

			expect(serverContext.Enabled).toBeFalse();
		});

		it("should permit a new handle after the first one unregisters", () => {
			expect.assertions(1);

			const { core, parent } = createWorld();
			const serverContext = createServerContext(parent);
			const [first] = core.subscribe({ contexts: ["gameplay"], parent });
			core.unregister(first);
			const [second] = core.subscribe({ contexts: ["gameplay"], parent });
			core.removeContext(second, "gameplay");

			expect(serverContext.Enabled).toBeFalse();
		});

		it("should permit one handle for each folder of a parent", () => {
			expect.assertions(2);

			const { core, parent } = createWorld();
			const first = new Instance("Folder", parent);
			const second = new Instance("Folder", parent);
			const firstContext = createServerContext(first);
			const secondContext = createServerContext(second);
			core.subscribe({ contexts: ["gameplay"], parent: first });
			const [secondHandle] = core.subscribe({ contexts: ["gameplay"], parent: second });
			core.removeContext(secondHandle, "gameplay");

			expect(firstContext.Enabled).toBeTrue();
			expect(secondContext.Enabled).toBeFalse();
		});
	});
});
