type Value = string | number | boolean;
type Values = Record<string, Value>;
type FieldInfo = {
  key: string;
  label?: string;
  group?: string;
  section?: "common" | "advanced";
};

export type SettingField = FieldInfo &
  (
    | {
        kind: "number";
        defaultValue: number;
        min?: number;
        max?: number;
        unit?: string;
      }
    | { kind: "boolean"; defaultValue: boolean }
    | {
        kind: "select";
        defaultValue: string;
        options: readonly { value: string; label: string }[];
      }
  );

type Settings<Fields extends readonly SettingField[]> = {
  [Field in Fields[number] as Field["key"]]: Field extends { kind: "number" }
    ? number
    : Field extends { kind: "boolean" }
      ? boolean
      : string;
};

function parsed(field: SettingField, value: unknown): Value | undefined {
  if (field.kind === "boolean")
    return typeof value === "boolean" ? value : undefined;
  if (field.kind === "select") {
    return field.options.find((option) => option.value === value)?.value;
  }
  const number =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  if (
    typeof number === "number" &&
    Number.isFinite(number) &&
    (field.min === undefined || number >= field.min) &&
    (field.max === undefined || number <= field.max)
  )
    return number;
}

export function composeSettingsSchema<
  const Fields extends readonly SettingField[],
>(
  fields: Fields,
  crossValidate?: (value: Readonly<Settings<Fields>>) => Record<string, string>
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
    read(values: Record<string, unknown>) {
      return Object.freeze(
        Object.fromEntries(
          fields.map((field) => [
            field.key,
            parsed(field, values[field.key]) ?? field.defaultValue,
          ])
        )
      ) as Readonly<Settings<Fields>>;
    },
    validate(input: Record<string, unknown>) {
      const numbersAndChoices: Values = {};
      let errors: Record<string, string> = {};
      for (const field of fields) {
        const value = parsed(field, input[field.key]);
        if (value === undefined) errors[field.key] = "invalid";
        else numbersAndChoices[field.key] = value;
      }
      const values = numbersAndChoices as Readonly<Settings<Fields>>;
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
  const listeners = new Set<() => void>();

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
  function refresh() {
    const next = read();
    if (
      schema.fields.every(({ key }) =>
        Object.is(at(current, key), at(next, key))
      )
    )
      return;
    current = next;
    for (const listener of listeners) listener();
  }

  GM_addValueChangeListener(changed, (_key, _old, _new, remote) => {
    if (remote) refresh();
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
        if (Object.is(parsed(field, value), at(current, key))) {
          edits.delete(key);
        } else {
          edits.set(key, value);
        }
      },
      dirty: (key: string) => edits.has(key),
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
          const result = schema.validate({
            ...read(),
            ...Object.fromEntries(patch),
          });
          if (!result.ok) return result;
          if (patch.size) {
            GM_setValues(
              Object.fromEntries(
                Array.from(patch.keys(), (key) => [
                  prefix + key,
                  at(result.values, key),
                ])
              )
            );
            GM_setValue(changed, crypto.randomUUID());
          }
          for (const [key, value] of patch) {
            if (Object.is(edits.get(key), value)) edits.delete(key);
          }
          refresh();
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
    subscribe(listener: () => void) {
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
