import { describe, expect, it, jest } from "@rbxts/jest-globals";

import { ReplicationWatch } from "./replication-watch";

describe("replication watch", () => {
	it("should report the action once when the wait reaches five seconds", () => {
		expect.assertions(3);

		const [mock, onTimeout] = jest.fn<void, [message: string]>();
		const watch = new ReplicationWatch("jump", onTimeout);
		watch.wait(4);

		expect(mock).never.toHaveBeenCalled();

		watch.wait(1);

		expect(mock).toHaveBeenCalledWith('InputAction "jump" not replicated after 5s');

		watch.wait(5);

		expect(mock).toHaveBeenCalledOnce();
	});

	it("should start the wait again after the action replicates", () => {
		expect.assertions(2);

		const [mock, onTimeout] = jest.fn<void, [message: string]>();
		const watch = new ReplicationWatch("jump", onTimeout);
		watch.wait(4);
		watch.clear();
		watch.wait(4);

		expect(mock).never.toHaveBeenCalled();

		watch.wait(1);

		expect(mock).toHaveBeenCalledOnce();
	});

	it("should not report again after a replication that came too late", () => {
		expect.assertions(1);

		const [mock, onTimeout] = jest.fn<void, [message: string]>();
		const watch = new ReplicationWatch("jump", onTimeout);
		watch.wait(5);
		watch.clear();
		watch.wait(5);

		expect(mock).toHaveBeenCalledOnce();
	});
});
