import { fromAny } from "@flux/test-utils";
import { render } from "@flux/test-utils/react";
import type { InputHandle } from "@rbxts/flux";
import { describe, expect, it } from "@rbxts/jest-globals";
import React from "@rbxts/react";

import type { TestContexts } from "#test/helpers/input";
import { enableDevelopmentMode, makeLog, makeRenderCounter } from "#test/helpers/probes";
import { createTestFlux } from "#test/helpers/unit/flux";
import type { FluxInputContextInfo } from "./use-input-context";
import { createUseActiveContext, createUseInputContext } from "./use-input-context";

function createContextHooks() {
	const flux = createTestFlux();
	const useActiveContext = createUseActiveContext(flux.useFluxContext);
	const useInputContext = createUseInputContext(flux.useFluxContext);

	function GameplayProbe(): React.ReactNode {
		const isGameplay = useActiveContext("gameplay");
		const { isActive } = useInputContext("gameplay");
		return <textlabel Text={`gameplay:${isGameplay}|info:${isActive}`} />;
	}

	return { ...flux, GameplayProbe, useActiveContext, useInputContext };
}

describe("use-input-context", () => {
	describe("useActiveContext and useInputContext", () => {
		it("should flip when addContext and removeContext are flushed", () => {
			expect.assertions(3);

			const {
				core,
				FluxProvider,
				handle,
				updateAndFlush,
				useActiveContext,
				useInputContext,
			} = createContextHooks();

			function Probe(): React.ReactNode {
				const isMenu = useActiveContext("menu");
				const { isActive } = useInputContext("menu");
				return <textlabel Text={`menu:${isMenu}|info:${isActive}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(queryByText("menu:false|info:false")).toBeDefined();

			core.addContext(handle, "menu");
			updateAndFlush();

			expect(queryByText("menu:true|info:true")).toBeDefined();

			core.removeContext(handle, "menu");
			updateAndFlush();

			expect(queryByText("menu:false|info:false")).toBeDefined();
		});
	});

	describe("a handle that is not registered", () => {
		it("should have no active context until it is registered again", () => {
			expect.assertions(3);

			const { core, FluxProvider, GameplayProbe, handle, updateAndFlush } =
				createContextHooks();

			const { queryByText } = render(
				<FluxProvider>
					<GameplayProbe />
				</FluxProvider>,
			);

			expect(queryByText("gameplay:true|info:true")).toBeDefined();

			core.unregister(handle);
			updateAndFlush();

			expect(queryByText("gameplay:false|info:false")).toBeDefined();

			core.registerAs({ contexts: ["gameplay"], handle, parent: new Instance("Folder") });
			updateAndFlush();

			expect(queryByText("gameplay:true|info:true")).toBeDefined();
		});

		it("should still give the config of a context", () => {
			expect.assertions(1);

			const { endHandle, FluxProvider, useInputContext } = createContextHooks();
			const infos = makeLog<FluxInputContextInfo<never>>();

			function Probe(): React.ReactNode {
				infos.push(fromAny(useInputContext("ui")));
				return undefined;
			}

			render(
				<FluxProvider handle={endHandle()}>
					<Probe />
				</FluxProvider>,
			);

			expect(infos.entries()).toStrictEqual([
				{ actions: ["confirm"], isActive: false, priority: 10, sink: true },
			]);
		});

		it("should throw on an unknown context name", () => {
			expect.assertions(1);

			const { endHandle, FluxProvider, useInputContext } = createContextHooks();
			const ended = endHandle();

			function Probe(): React.ReactNode {
				useInputContext(fromAny("missing"));
				return undefined;
			}

			expect(() => {
				render(
					<FluxProvider handle={ended}>
						<Probe />
					</FluxProvider>,
				);
			}).toThrow("unknown context: missing");
		});
	});

	describe("a handle that nobody registered", () => {
		it.each(["useActiveContext", "useInputContext"] as const)(
			"should make %s throw in development",
			(name) => {
				expect.assertions(1);

				enableDevelopmentMode();
				const { [name]: useContextHook, FluxProvider } = createContextHooks();

				function Probe(): React.ReactNode {
					useContextHook("gameplay");
					return undefined;
				}

				expect(() => {
					render(
						<FluxProvider handle={fromAny(999)}>
							<Probe />
						</FluxProvider>,
					);
				}).toThrow("handle 999 was never registered");
			},
		);

		it("should have no active context in production until it is registered", () => {
			expect.assertions(2);

			const { core, FluxProvider, GameplayProbe, updateAndFlush } = createContextHooks();
			const late = fromAny<InputHandle, number>(999);

			const { queryByText } = render(
				<FluxProvider handle={late}>
					<GameplayProbe />
				</FluxProvider>,
			);

			expect(queryByText("gameplay:false|info:false")).toBeDefined();

			core.registerAs({
				contexts: ["gameplay"],
				handle: late,
				parent: new Instance("Folder"),
			});
			updateAndFlush();

			expect(queryByText("gameplay:true|info:true")).toBeDefined();
		});
	});

	describe("useInputContext", () => {
		it("should expose static fields from the context config", () => {
			expect.assertions(1);

			const { FluxProvider, useInputContext } = createContextHooks();
			const infos = makeLog<FluxInputContextInfo<never>>();

			function Probe(): React.ReactNode {
				infos.push(fromAny(useInputContext("ui")));
				return undefined;
			}

			render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(infos.entries()).toStrictEqual([
				{ actions: ["confirm"], isActive: false, priority: 10, sink: true },
			]);
		});

		it("should keep the same object across flushes that do not flip isActive", () => {
			expect.assertions(2);

			const { FluxProvider, updateAndFlush, useInputContext } = createContextHooks();
			const counter = makeRenderCounter();

			function Probe(): React.ReactNode {
				counter.tick();
				useInputContext("gameplay");
				return undefined;
			}

			render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(counter.get()).toBe(1);

			updateAndFlush();
			updateAndFlush();
			updateAndFlush();

			expect(counter.get()).toBe(1);
		});

		it("should respect an explicit handle override", () => {
			expect.assertions(1);

			const { FluxProvider, register, useInputContext } = createContextHooks();
			const explicitHandle = register("menu");

			function Probe(): React.ReactNode {
				const isDefaultActive = useInputContext("menu").isActive;
				const isExplicitActive = useInputContext(explicitHandle, "menu").isActive;
				return (
					<textlabel Text={`default:${isDefaultActive}|explicit:${isExplicitActive}`} />
				);
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(queryByText("default:false|explicit:true")).toBeDefined();
		});

		it("should read the replacement Provider handle and context before the next flush", () => {
			expect.assertions(3);

			const { FluxProvider, register, useInputContext } = createContextHooks();
			const menuHandle = register("menu");

			function Probe({ context }: { readonly context: TestContexts }): React.ReactNode {
				const { isActive, priority } = useInputContext(context);
				return <textlabel Text={`${priority}:${isActive}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Probe context="menu" />
				</FluxProvider>,
			);

			expect(queryByText("1:false")).toBeDefined();

			rerender(
				<FluxProvider handle={menuHandle}>
					<Probe context="menu" />
				</FluxProvider>,
			);

			expect(queryByText("1:true")).toBeDefined();

			rerender(
				<FluxProvider handle={menuHandle}>
					<Probe context="gameplay" />
				</FluxProvider>,
			);

			expect(queryByText("0:false")).toBeDefined();
		});
	});

	describe("useActiveContext", () => {
		it("should report the initial active context", () => {
			expect.assertions(1);

			const { FluxProvider, useActiveContext } = createContextHooks();

			function Probe(): React.ReactNode {
				const isGameplay = useActiveContext("gameplay");
				const isMenu = useActiveContext("menu");
				return <textlabel Text={`gameplay:${isGameplay}|menu:${isMenu}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(queryByText("gameplay:true|menu:false")).toBeDefined();
		});

		it("should respect an explicit handle override", () => {
			expect.assertions(1);

			const { FluxProvider, register, useActiveContext } = createContextHooks();
			const explicitHandle = register("menu");

			function Probe(): React.ReactNode {
				const isDefaultMenu = useActiveContext("menu");
				const isExplicitMenu = useActiveContext(explicitHandle, "menu");
				return <textlabel Text={`default:${isDefaultMenu}|explicit:${isExplicitMenu}`} />;
			}

			const { queryByText } = render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(queryByText("default:false|explicit:true")).toBeDefined();
		});

		it("should not rerender when the active boolean is stable across flushes", () => {
			expect.assertions(2);

			const { FluxProvider, updateAndFlush, useActiveContext } = createContextHooks();
			const counter = makeRenderCounter();

			function Probe(): React.ReactNode {
				counter.tick();
				useActiveContext("gameplay");
				return undefined;
			}

			render(
				<FluxProvider>
					<Probe />
				</FluxProvider>,
			);

			expect(counter.get()).toBe(1);

			updateAndFlush();
			updateAndFlush();
			updateAndFlush();

			expect(counter.get()).toBe(1);
		});

		it("should read the replacement Provider handle and context before the next flush", () => {
			expect.assertions(3);

			const { FluxProvider, register, useActiveContext } = createContextHooks();
			const menuHandle = register("menu");

			function Probe({ context }: { readonly context: TestContexts }): React.ReactNode {
				return <textlabel Text={`${context}:${useActiveContext(context)}`} />;
			}

			const { queryByText, rerender } = render(
				<FluxProvider>
					<Probe context="menu" />
				</FluxProvider>,
			);

			expect(queryByText("menu:false")).toBeDefined();

			rerender(
				<FluxProvider handle={menuHandle}>
					<Probe context="menu" />
				</FluxProvider>,
			);

			expect(queryByText("menu:true")).toBeDefined();

			rerender(
				<FluxProvider handle={menuHandle}>
					<Probe context="gameplay" />
				</FluxProvider>,
			);

			expect(queryByText("gameplay:false")).toBeDefined();
		});

		it("should throw when a handle comes with no context", () => {
			expect.assertions(1);

			const { FluxProvider, handle, useActiveContext } = createContextHooks();

			function Probe(): React.ReactNode {
				useActiveContext(fromAny(handle));
				return undefined;
			}

			expect(() => {
				render(
					<FluxProvider>
						<Probe />
					</FluxProvider>,
				);
			}).toThrow("a context is required when a handle is provided");
		});
	});
});
