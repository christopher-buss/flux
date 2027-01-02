/// <reference path="./promise.d.ts" />

/** Any value `HttpService.JSONDecode` can return. */
type JSONValue = boolean | JSONArray | JSONObject | number | string | undefined;

/** A decoded JSON object. */
interface JSONObject {
	[key: string]: JSONValue;
}

/** A decoded JSON array. */
type JSONArray = Array<JSONValue>;

/** Adds a typed `JSONDecode` to `HttpService`. */
interface HttpService {
	/**
	 * Decodes a JSON string.
	 *
	 * @param input - JSON text.
	 * @returns The decoded value, typed as `JSONValue` instead of `any`.
	 */
	JSONDecode(this: HttpService, input: string): JSONValue;
}

/** Typed fields of the shared global table. */
interface _G extends Map<defined, unknown> {
	/** Enable dev mode. */
	__DEV__: boolean;
}

/**
 * Creates an empty userdata value.
 *
 * @param addMetatable - When true, the value gets a metatable that
 *   `getmetatable` returns and the caller can fill.
 * @returns The new userdata, which is equal only to itself.
 */
declare function newproxy(addMetatable?: boolean): symbol;

/** Makes sets of capabilities; `@rbxts/types` holds only its type. */
declare const SecurityCapabilities: SecurityCapabilitiesConstructor;

/** Adds the acoustic field to `PhysicalProperties`. */
interface PhysicalProperties {
	/** How much of a sound the material absorbs. */
	readonly AcousticAbsorption: number;
}
