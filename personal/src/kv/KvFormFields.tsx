import { Form, getPreferenceValues } from '@raycast/api';
import { useCachedPromise } from '@raycast/utils';
import { useMemo } from 'react';

import { loadKvData } from './load';
import { kvRefsFromTodos, listFields, listValuesForField, normalizeKvPrefs } from './model';

export type KvFormValues = {
  kvCustomField: boolean;
  kvField: string;
  kvFieldCustom: string;
  kvCustomValues: boolean;
  kvValues: string[];
  kvValuesCustom: string;
};

export const KV_FORM_DEFAULTS: KvFormValues = {
  kvCustomField: false,
  kvField: '',
  kvFieldCustom: '',
  kvCustomValues: false,
  kvValues: [],
  kvValuesCustom: '',
};

type Props = {
  /** useForm itemProps from the parent Add/Edit form. */
  itemProps: Record<string, object>;
  values: KvFormValues;
  /** Overrides the default “leave blank to skip” blurb. */
  description?: string;
};

/** Resolve field + values from form state (empty if nothing chosen). */
export function resolveKvFormInput(values: KvFormValues): { field: string; values: string[] } {
  const field = (values.kvCustomField ? values.kvFieldCustom : values.kvField).trim();
  const selected = values.kvCustomValues
    ? values.kvValuesCustom
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean)
    : values.kvValues;
  return { field, values: selected };
}

/**
 * K/V form section: field select/input + value multiselect/input.
 * Only render when `enableKv` is on.
 */
export function KvFormFields({ itemProps, values, description }: Props) {
  const preferences = getPreferenceValues<Preferences>();
  const prefs = normalizeKvPrefs({
    prefix: preferences.kvFieldPrefix,
    equator: preferences.kvEquator,
  });

  const { data, isLoading } = useCachedPromise(loadKvData);
  const refs = useMemo(() => kvRefsFromTodos(data?.todos ?? []), [data]);

  const fields = useMemo(() => listFields(refs, prefs), [refs, prefs]);
  const selectedField = values.kvCustomField ? values.kvFieldCustom.trim() : values.kvField;
  const valueOptions = useMemo(
    () => (selectedField ? listValuesForField(refs, selectedField, prefs) : []),
    [refs, selectedField, prefs],
  );

  return (
    <>
      <Form.Separator />
      <Form.Description
        text={
          description ??
          `K/V marker (${prefs.prefix}field${prefs.equator}value). Leave blank to skip.`
        }
      />
      <Form.Checkbox {...itemProps.kvCustomField} label="New field (free text)" title="K/V Field" />
      {values.kvCustomField ? (
        <Form.TextField
          {...itemProps.kvFieldCustom}
          title="Field Name"
          placeholder="field"
          info="Letters, numbers, _ and -"
        />
      ) : (
        <Form.Dropdown {...itemProps.kvField} title="Field" isLoading={isLoading}>
          <Form.Dropdown.Item value="" title="None" />
          {fields.map((field) => (
            <Form.Dropdown.Item key={field} value={field} title={field} />
          ))}
        </Form.Dropdown>
      )}
      <Form.Checkbox {...itemProps.kvCustomValues} label="Custom values (comma-separated)" title="K/V Values" />
      {values.kvCustomValues ? (
        <Form.TextField
          {...itemProps.kvValuesCustom}
          title="Values"
          placeholder="one, two, three"
          info="Separate multiple values with commas"
        />
      ) : (
        <Form.TagPicker {...itemProps.kvValues} title="Values">
          {valueOptions.map((value) => (
            <Form.TagPicker.Item key={value} value={value} title={value} />
          ))}
        </Form.TagPicker>
      )}
    </>
  );
}
