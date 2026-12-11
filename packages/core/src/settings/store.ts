export interface ColorTier {
  max: number;
  color: string;
}

export interface ColorTiersValue {
  tiers: readonly ColorTier[];
  overflowColor: string;
}

type Value = string | number | boolean | null | ColorTiersValue;
type Values = Record<string, Value>;
type FieldInfo = {
  key: string;
  label?: string;
  labelArgs?: readonly string[];
  description?: string;
  group?: string;
  section?: "common" | "advanced";
};

export type SettingField = FieldInfo &
  (
    | {
        kind: "number";
        defaultValue: number | null;
        min?: number;
        exclusiveMin?: number;
        max?: number;
        integer?: boolean;
        scale?: number;
        allowNullUnlimited?: boolean;
        unit?: string;
        placeholder?: string;
      }
    | {
        kind: "boolean";
        defaultValue: boolean;
        beforeEnable?: () => string | undefined;
      }
    | {
        kind: "text";
        defaultValue: string;
        placeholder?: string;
        parse?: (
          raw: string
        ) => { ok: true; value: string } | { ok: false; error: string };
      }
    | {
        kind: "select";
        defaultValue: string;
        options: readonly { value: string; label: string }[];
      }
    | {
        kind: "color-tiers";
        defaultValue: ColorTiersValue;
        unit?: string;
      }
  );

type FieldValue<Field extends SettingField> = Field extends {
  kind: "number";
  allowNullUnlimited: true;
}
  ? number | null
  : Field extends { kind: "number" }
    ? number
    : Field extends { kind: "boolean" }
      ? boolean
      : Field extends {
            kind: "select";
            options: readonly { value: infer OptionValue extends string }[];
          }
        ? OptionValue
        : Field extends { kind: "color-tiers" }
          ? ColorTiersValue
          : string;

type Settings<Fields extends readonly SettingField[]> = {
  [Field in Fields[number] as Field["key"]]: FieldValue<Field>;
};

export type SettingsChangeSource = "local" | "remote";

export type SettingsListener<Fields extends readonly SettingField[]> = (
  next: Readonly<Settings<Fields>>,
  prev: Readonly<Settings<Fields>>,
  source: SettingsChangeSource
) => void;

type ParsedFieldResult =
  { ok: true; value: Value } | { ok: false; error: string };

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function isColorTiersValue(value: unknown): value is ColorTiersValue {
  return (
    typeof value === "object" &&
    value !== null &&
    "tiers" in value &&
    "overflowColor" in value &&
    Array.isArray((value as ColorTiersValue).tiers) &&
    typeof (value as ColorTiersValue).overflowColor === "string"
  );
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!isColorTiersValue(a) || !isColorTiersValue(b)) return false;
  if (a.overflowColor !== b.overflowColor) return false;
  if (a.tiers.length !== b.tiers.length) return false;
  return a.tiers.every(
    (tier, index) =>
      tier.max === b.tiers[index].max && tier.color === b.tiers[index].color
  );
}

function parseHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

function parseTierMax(
  value: unknown
): { ok: true; value: number } | { ok: false; error: string } {
  let numberValue: number;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return { ok: false, error: "errRequired" };
    numberValue = Number(trimmed);
    if (!Number.isFinite(numberValue)) return { ok: false, error: "errNumber" };
  } else if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, error: "errNumber" };
    numberValue = value;
  } else {
    return { ok: false, error: "errNumber" };
  }
  if (!Number.isInteger(numberValue)) return { ok: false, error: "errInteger" };
  if (numberValue < 0) return { ok: false, error: "errNonNegative" };
  return { ok: true, value: numberValue };
}

function parseColorTiers(value: unknown): ParsedFieldResult {
  if (typeof value !== "object" || value === null) {
    return { ok: false, error: "errRequired" };
  }
  const candidate = value as { tiers?: unknown; overflowColor?: unknown };
  const overflowColor = parseHexColor(candidate.overflowColor);
  if (!overflowColor) return { ok: false, error: "errColor" };
  if (!Array.isArray(candidate.tiers)) {
    return { ok: false, error: "errRequired" };
  }
  const tiers: ColorTier[] = [];
  let prevMax: number | undefined;
  for (const item of candidate.tiers) {
    if (typeof item !== "object" || item === null) {
      return { ok: false, error: "errRequired" };
    }
    const raw = item as { max?: unknown; color?: unknown };
    const color = parseHexColor(raw.color);
    if (!color) return { ok: false, error: "errColor" };
    const parsedMax = parseTierMax(raw.max);
    if (!parsedMax.ok) return parsedMax;
    if (prevMax !== undefined && parsedMax.value <= prevMax) {
      return { ok: false, error: "errThresholdOrder" };
    }
    prevMax = parsedMax.value;
    tiers.push(Object.freeze({ max: parsedMax.value, color }));
  }
  return {
    ok: true,
    value: Object.freeze({ tiers: Object.freeze(tiers), overflowColor }),
  };
}

function parseField(
  field: SettingField,
  value: unknown,
  isUnlimited?: (raw: string) => boolean
): ParsedFieldResult {
  if (field.kind === "color-tiers") {
    return parseColorTiers(value);
  }
  if (field.kind === "boolean") {
    return typeof value === "boolean"
      ? { ok: true, value }
      : { ok: false, error: "errOption" };
  }
  if (field.kind === "text") {
    if (typeof value !== "string") return { ok: false, error: "errRequired" };
    return field.parse ? field.parse(value) : { ok: true, value };
  }
  if (field.kind === "select") {
    const match = field.options.find((option) => option.value === value);
    return match
      ? { ok: true, value: match.value }
      : { ok: false, error: "errOption" };
  }

  if (value === null) {
    return field.allowNullUnlimited
      ? { ok: true, value: null }
      : { ok: false, error: "errRequired" };
  }

  let numberValue: number;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed || (field.allowNullUnlimited && isUnlimited?.(trimmed))) {
      return field.allowNullUnlimited
        ? { ok: true, value: null }
        : { ok: false, error: "errRequired" };
    }
    const raw = Number(trimmed);
    if (!Number.isFinite(raw)) {
      return { ok: false, error: "errNumber" };
    }
    const scale = field.scale ?? 1;
    numberValue = Number((raw * scale).toPrecision(12));
  } else if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return { ok: false, error: "errNumber" };
    }
    numberValue = value;
  } else {
    return { ok: false, error: "errNumber" };
  }

  if (field.integer && !Number.isInteger(numberValue)) {
    return { ok: false, error: "errInteger" };
  }
  if (field.exclusiveMin !== undefined && numberValue <= field.exclusiveMin) {
    return {
      ok: false,
      error: field.exclusiveMin === 0 ? "errPositive" : "errMin",
    };
  }
  if (field.min !== undefined && numberValue < field.min) {
    return {
      ok: false,
      error: field.min === 0 ? "errNonNegative" : "errMin",
    };
  }
  if (field.max !== undefined && numberValue > field.max) {
    return { ok: false, error: "errMax" };
  }

  return { ok: true, value: numberValue };
}

export function formatSettingInput(
  field: SettingField,
  value: unknown
): boolean | string {
  if (field.kind === "boolean") {
    return Boolean(value);
  }
  if (field.kind === "number") {
    if (value === null) return "";
    if (typeof value === "number") {
      const scale = field.scale ?? 1;
      return String(Number((value / scale).toPrecision(12)));
    }
    return String(value ?? "");
  }
  return String(value ?? "");
}

export function composeSettingsSchema<
  const Fields extends readonly SettingField[],
>(
  fields: Fields,
  crossValidate?: (value: Readonly<Settings<Fields>>) => Record<string, string>,
  isUnlimited?: (raw: string) => boolean
) {
  const entries = fields.map(
    (field) => [field.key, field.defaultValue] as const
  );
  const keys = new Set(entries.map(([key]) => key));
  if (keys.size !== fields.length || keys.has("version")) {
    throw new Error(
      "Settings require unique field keys separate from version metadata."
    );
  }
  const defaults = Object.freeze(Object.fromEntries(entries)) as Readonly<
    Settings<Fields>
  >;

  return {
    fields,
    defaults,
    isUnlimited,
    read(values: Record<string, unknown>) {
      return Object.freeze(
        Object.fromEntries(
          fields.map((field) => {
            const parsedValue = parseField(
              field,
              values[field.key],
              isUnlimited
            );
            return [
              field.key,
              parsedValue.ok ? parsedValue.value : field.defaultValue,
            ];
          })
        )
      ) as Readonly<Settings<Fields>>;
    },
    validate(
      input: Record<string, unknown>,
      previous?: Readonly<Settings<Fields>>
    ) {
      const parsedValues: Values = {};
      let errors: Record<string, string> = {};
      for (const field of fields) {
        const parsedValue = parseField(field, input[field.key], isUnlimited);
        if (!parsedValue.ok) {
          errors[field.key] = parsedValue.error;
          continue;
        }
        if (
          field.kind === "boolean" &&
          field.beforeEnable &&
          parsedValue.value === true &&
          previous?.[field.key as keyof Settings<Fields>] !== true
        ) {
          const guardError = field.beforeEnable();
          if (guardError) {
            errors[field.key] = guardError;
            continue;
          }
        }
        parsedValues[field.key] = parsedValue.value;
      }
      const values = parsedValues as Readonly<Settings<Fields>>;
      if (!Object.keys(errors).length && crossValidate)
        errors = crossValidate(values);
      return Object.keys(errors).length
        ? { ok: false as const, errors }
        : { ok: true as const, values };
    },
  };
}

export function createSettingsStore<Fields extends readonly SettingField[]>(
  namespace: string,
  schema: ReturnType<typeof composeSettingsSchema<Fields>>
) {
  const prefix = namespace + ".setting.";
  const changed = namespace + ".settings.changed";
  const paths = schema.fields.map(({ key }) => prefix + key);
  const listeners = new Set<SettingsListener<Fields>>();

  function read() {
    const stored = GM_getValues<Record<string, unknown>>(paths);
    return schema.read(
      Object.fromEntries(
        schema.fields.map(({ key }) => [key, stored[prefix + key]])
      )
    );
  }

  const fieldsByKey = new Map(schema.fields.map((field) => [field.key, field]));
  const at = (values: Readonly<Settings<Fields>>, key: string) =>
    values[key as keyof Settings<Fields>] as Value;
  let current = read();
  let lastChangeId: string | undefined;
  function refresh(source: SettingsChangeSource) {
    const next = read();
    if (
      schema.fields.every(({ key }) =>
        valuesEqual(at(current, key), at(next, key))
      )
    )
      return;
    const prev = current;
    current = next;
    for (const listener of listeners) listener(next, prev, source);
  }

  GM_addValueChangeListener(changed, (_key, _old, newValue, remote) => {
    if (remote && newValue !== lastChangeId) refresh("remote");
  });

  function draft() {
    const edits = new Map<string, unknown>();
    return {
      get(key: string) {
        return edits.has(key) ? edits.get(key) : at(current, key);
      },
      set(key: string, value: unknown) {
        const field = fieldsByKey.get(key);
        if (!field) return;
        const parsedValue = parseField(field, value, schema.isUnlimited);
        if (
          parsedValue.ok &&
          valuesEqual(parsedValue.value, at(current, key))
        ) {
          edits.delete(key);
        } else {
          edits.set(key, value);
        }
      },
      dirty(key: string) {
        if (!edits.has(key)) return false;
        const field = fieldsByKey.get(key);
        if (!field) return false;
        const parsedValue = parseField(
          field,
          edits.get(key),
          schema.isUnlimited
        );
        return (
          !parsedValue.ok || !valuesEqual(parsedValue.value, at(current, key))
        );
      },
      isDefault(key: string) {
        const field = fieldsByKey.get(key);
        if (!field) return false;
        const currentDraft = edits.has(key) ? edits.get(key) : at(current, key);
        const parsedValue = parseField(field, currentDraft, schema.isUnlimited);
        return (
          parsedValue.ok &&
          valuesEqual(parsedValue.value, at(schema.defaults, key))
        );
      },
      restore(key: string) {
        if (Object.hasOwn(schema.defaults, key))
          edits.set(key, at(schema.defaults, key));
      },
      undo: (key: string) => edits.delete(key),
      restoreAll() {
        for (const { key } of schema.fields)
          edits.set(key, at(schema.defaults, key));
      },
      save() {
        const patch = new Map(edits);
        return navigator.locks.request(changed, () => {
          const storedSnapshot = read();
          const result = schema.validate(
            {
              ...storedSnapshot,
              ...Object.fromEntries(patch),
            },
            storedSnapshot
          );
          if (!result.ok) return result;
          if (patch.size) {
            const stored = Object.fromEntries(
              Array.from(patch.keys(), (key) => [
                prefix + key,
                at(result.values, key),
              ])
            );
            lastChangeId = crypto.randomUUID();
            GM_setValues({ ...stored, [changed]: lastChangeId });
          }
          for (const [key, value] of patch) {
            if (valuesEqual(edits.get(key), value)) edits.delete(key);
          }
          refresh("local");
          return { ok: true as const };
        });
      },
    };
  }

  return {
    get value() {
      return current;
    },
    fields: schema.fields,
    draft,
    subscribe(listener: SettingsListener<Fields>) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export type SettingsStore<Fields extends readonly SettingField[]> = ReturnType<
  typeof createSettingsStore<Fields>
>;
