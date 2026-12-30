import { describe, expect, it } from "@rbxts/jest-globals";

import { bool, defineActions, defineContexts, FluxCore, hold, implicit, tap } from "#src/index";

const actions = defineActions({
	charge: bool({ triggers: [implicit(hold({ attempting: 0.1, threshold: 0.5 }))] }),
	dash: bool({ triggers: [implicit(tap({ threshold: 0.2 }))] }),
	strike: bool({
		triggers: [implicit(hold({ attempting: 0, oneShot: true, threshold: 0.5 }))],
	}),
});

const contexts = defineContexts({
	primary: {
		bindings: {
			charge: [Enum.KeyCode.E],
			dash: [Enum.KeyCode.Q],
			strike: [Enum.KeyCode.F],
		},
		priority: 10,
	},
	secondary: {
		bindings: { charge: [Enum.KeyCode.R] },
		priority: 0,
	},
});

describe("core triggers", () => {
	it("should fire tap on release when held for less than threshold", () => {
		expect.assertions(2);

		const core = new FluxCore({ actions, contexts });
		const handle = core.register({ contexts: ["primary"], parent: new Instance("Folder") });

		core.simulateAction({ action: "dash", handle, value: true });
		core.update(0.1);

		expect(core.getState(handle).pressed("dash")).toBeFalse();

		core.simulateAction({ action: "dash", handle, value: false });
		core.update(0.016);

		expect(core.getState(handle).pressed("dash")).toBeTrue();
	});

	it("should cancel hold when released after attempting but before threshold", () => {
		expect.assertions(2);

		const core = new FluxCore({ actions, contexts });
		const handle = core.register({ contexts: ["primary"], parent: new Instance("Folder") });

		core.simulateAction({ action: "charge", handle, value: true });
		core.update(0.3);

		expect(core.getState(handle).ongoing("charge")).toBeTrue();

		core.simulateAction({ action: "charge", handle, value: false });
		core.update(0.016);

		expect(core.getState(handle).canceled("charge")).toBeTrue();
	});

	it("should carry hold duration across a change of winning context", () => {
		expect.assertions(1);

		const core = new FluxCore({ actions, contexts });
		const handle = core.register({
			contexts: ["primary", "secondary"],
			parent: new Instance("Folder"),
		});

		core.simulateAction({ action: "charge", handle, value: true });
		core.update(0.3);
		core.removeContext(handle, "primary");
		core.simulateAction({ action: "charge", handle, value: true });
		core.update(0.3);

		expect(core.getState(handle).pressed("charge")).toBeTrue();
	});

	it("should keep trigger state independent per handle", () => {
		expect.assertions(2);

		const parent = new Instance("Folder");
		const core = new FluxCore({ actions, contexts });
		const first = core.register({ contexts: ["primary"], parent });
		const second = core.register({ contexts: ["primary"], parent });

		core.simulateAction({ action: "strike", handle: first, value: true });
		core.simulateAction({ action: "strike", handle: second, value: true });
		core.update(0.6);

		expect(core.getState(first).pressed("strike")).toBeTrue();
		expect(core.getState(second).pressed("strike")).toBeTrue();
	});
});
