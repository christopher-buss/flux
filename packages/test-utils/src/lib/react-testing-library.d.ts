import type React from "@rbxts/react";
import type ReactRoblox from "@rbxts/react-roblox";

/** The text to find, or a function that accepts it. */
export type Matcher =
	| ((content: string, element: Instance | undefined) => boolean)
	| number
	| string;

/** How a query compares text with its {@link Matcher}. */
export interface MatcherOptions {
	/** Makes one space of each group of spaces. The default is `true`. */
	readonly collapseWhitespace?: boolean;
	/** `false` finds a part of the text in any case. The default is `true`. */
	readonly exact?: boolean;
	/** Changes the text before the query compares it. */
	readonly normalizer?: (text: string) => string;
	/** Removes the spaces at both ends. The default is `true`. */
	readonly trim?: boolean;
}

/**
 * Queries that search one Instance and its descendants.
 *
 * `get*` throws when it finds nothing. `getBy*` and `queryBy*` throw when they
 * find more than one.
 */
export type BoundQueries = Readonly<
	Record<`getAllBy${QueryTarget}` | `queryAllBy${QueryTarget}`, Query<Array<Instance>>> &
		Record<`getBy${QueryTarget}`, Query<Instance>> &
		Record<`queryBy${QueryTarget}`, Query<Instance | undefined>>
>;

/** Where and how {@link render} mounts the element. */
export interface RenderOptions {
	/**
	 * The Instance that the queries search. The default is the container, or
	 * the document when there is no container.
	 */
	readonly baseElement?: Instance;
	/** The Instance to mount in. The default is a new folder. */
	readonly container?: Instance;
	/** A component to put around the element. */
	readonly wrapper?: React.JSXElementConstructor<React.PropsWithChildren>;
}

/** The mounted element, with queries that search the base element. */
export type RenderResult = BoundQueries & {
	/** The Instance that the queries search. */
	readonly baseElement: Instance;
	/** The Instance that holds the rendered Instances. */
	readonly container: Instance;
	/**
	 * Replaces the element in the same container.
	 *
	 * @param ui - The new element.
	 */
	readonly rerender: (ui: React.ReactElement) => void;
	/** Unmounts the element. */
	readonly unmount: () => void;
};

/** What a query compares with its {@link Matcher}. */
type QueryTarget = "DisplayValue" | "PlaceholderText" | "TestId" | "Text";

/**
 * A query that is bound to an Instance.
 *
 * @template Result - What the query returns.
 */
type Query<Result> = (matcher: Matcher, options?: MatcherOptions) => Result;

/**
 * Runs a callback, then does all the work that it gave to React.
 */
export const act: typeof ReactRoblox.act;

/**
 * Unmounts each element that {@link render} mounted. It runs after each test.
 */
export function cleanup(): void;

/**
 * Mounts a React element on a concurrent root and does all its work, effects
 * included.
 *
 * @example
 *
 * ```tsx
 * const { getByText } = render(<textlabel Text="Ready" />);
 *
 * expect(getByText("Ready").IsA("TextLabel")).toBe(true);
 * ```
 *
 * @param ui - The element to mount.
 * @param options - Where and how to mount it.
 * @returns The mounted element and its queries.
 */
export function render(ui: React.ReactElement, options?: RenderOptions): RenderResult;

/**
 * Binds the queries to an Instance.
 *
 * @param element - The Instance to search.
 * @returns The queries.
 */
export function within(element: Instance): BoundQueries;
