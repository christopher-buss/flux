import { fromAny } from "@flux/test-utils";
import { expectTypeOf } from "@flux/test-utils/type-testing";
import { describe, it } from "@rbxts/jest-globals";

import type { InputHandle } from "../core-types";
import type { HandleFactory } from "./handle-factory";
import { createHandleFactory } from "./handle-factory";

describe("handle-factory", () => {
	describe("createHandleFactory", () => {
		it("should return a HandleFactory", () => {
			expectTypeOf(createHandleFactory()).toEqualTypeOf<HandleFactory>();
		});

		it("should take no arguments", () => {
			expectTypeOf(createHandleFactory).toBeCallableWith();
		});
	});

	describe("HandleFactory", () => {
		it("should have allocate method returning InputHandle", () => {
			expectTypeOf<HandleFactory["allocate"]>().returns.toEqualTypeOf<InputHandle>();
		});

		it("should have allocate accepting no arguments", () => {
			expectTypeOf<HandleFactory["allocate"]>().toBeCallableWith();
		});

		it("should check a handle", () => {
			expectTypeOf<HandleFactory["hasIssued"]>().toBeCallableWith(
				fromAny<InputHandle, number>(0),
			);
			expectTypeOf<HandleFactory["hasIssued"]>().returns.toEqualTypeOf<boolean>();
		});
	});
});
