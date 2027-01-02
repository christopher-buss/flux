import { FakeSignal, fromAny } from "@flux/test-utils";

export type FakeInstance<Kind extends FakeKind> = CreatableInstances[Kind] & FakeParent;

type FakeKind = "Folder" | "InputAction" | "InputContext";

interface FakeParent {
	readonly addChild: <Child extends Instance>(child: Child) => Child;
}

export function createFakeInstance<Kind extends FakeKind>(
	kind: Kind,
	name: string,
): FakeInstance<Kind> {
	const childAdded = new FakeSignal<(child: Instance) => void>();
	const added = new Array<Instance>();
	const members = {
		ChildAdded: childAdded,
		Destroy() {
			fake.Parent = undefined;
		},
		FindFirstChild(childName: string) {
			return fake.GetChildren().find((child) => child.Name === childName);
		},
		GetChildren() {
			return added.filter((child) => child.Parent === fake);
		},
		Name: name,
	} satisfies Partial<Instance>;

	function addChild<Child extends Instance>(child: Child): Child {
		child.Parent = fake;
		added.push(child);
		childAdded.fire(child);
		return child;
	}

	const fake: FakeInstance<Kind> = fromAny({
		...members,
		addChild,
		ClassName: kind,
		Enabled: true,
	});
	return fake;
}
