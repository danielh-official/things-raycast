import {
  Action,
  ActionPanel,
  Form,
  getPreferenceValues,
  Icon,
  showToast,
  Toast,
} from '@raycast/api';
import { useCachedPromise, useForm } from '@raycast/utils';
import { useMemo } from 'react';

import { handleError, updateTodo } from './api';
import ErrorView from './components/ErrorView';
import KvRequiredView from './components/KvRequiredView';
import { KV_FORM_DEFAULTS, KvFormFields, resolveKvFormInput, type KvFormValues } from './kv/KvFormFields';
import { loadOpenTodosForKvApply } from './kv/load';
import { mergeKvIntoNotes, normalizeKvPrefs, plural } from './kv/model';

type FormValues = {
  todoIds: string[];
} & KvFormValues;

export default function Command() {
  const preferences = getPreferenceValues<Preferences>();
  if (!preferences.enableKv) {
    return <KvRequiredView feature="Bulk Apply K/V Pair" />;
  }

  return <BulkApplyKvForm />;
}

function BulkApplyKvForm() {
  const preferences = getPreferenceValues<Preferences>();
  const prefs = normalizeKvPrefs({
    prefix: preferences.kvFieldPrefix,
    equator: preferences.kvEquator,
  });

  const { data: todos, isLoading, error, revalidate } = useCachedPromise(loadOpenTodosForKvApply);
  const byId = useMemo(() => new Map((todos ?? []).map((t) => [t.id, t])), [todos]);

  const { handleSubmit, itemProps, values, reset } = useForm<FormValues>({
    async onSubmit(formValues) {
      const { field, values: kvValues } = resolveKvFormInput(formValues);
      if (!field || !kvValues.length) {
        await showToast({ style: Toast.Style.Failure, title: 'Choose a field and at least one value' });
        return;
      }

      const selected = formValues.todoIds
        .map((id) => byId.get(id))
        .filter((todo): todo is NonNullable<typeof todo> => Boolean(todo));
      if (!selected.length) {
        await showToast({ style: Toast.Style.Failure, title: 'Select at least one to-do' });
        return;
      }

      const toast = await showToast({
        style: Toast.Style.Animated,
        title: `Applying to ${plural(selected.length, 'to-do')}`,
      });

      let updated = 0;
      try {
        for (const todo of selected) {
          const notes = mergeKvIntoNotes(todo.notes, field, kvValues, prefs);
          if (notes === todo.notes) continue;
          await updateTodo(todo.id, { notes });
          updated += 1;
          toast.message = `${updated} of ${selected.length}`;
        }
        toast.style = Toast.Style.Success;
        toast.title =
          updated === 0 ? 'Already up to date' : `Updated ${plural(updated, 'to-do')}`;
        toast.message = `${prefs.prefix}${field}${prefs.equator}${kvValues.join(',')}`;
        reset({ todoIds: [], ...KV_FORM_DEFAULTS });
        await revalidate();
      } catch (err) {
        toast.hide();
        await handleError(err);
      }
    },
    initialValues: { todoIds: [], ...KV_FORM_DEFAULTS },
    validation: {
      todoIds: (value) => (!value?.length ? 'Select at least one to-do' : undefined),
      kvField: (value) => {
        if (values.kvCustomField) return undefined;
        if (!value?.trim() && !values.kvFieldCustom?.trim()) return 'Choose a field';
      },
      kvFieldCustom: (value) => {
        if (!values.kvCustomField) return undefined;
        if (!value?.trim()) return 'Enter a field name';
      },
      kvValues: (value) => {
        if (values.kvCustomValues) return undefined;
        if (!value?.length && !values.kvValuesCustom?.trim()) return 'Choose at least one value';
      },
      kvValuesCustom: (value) => {
        if (!values.kvCustomValues) return undefined;
        if (!value?.trim()) return 'Enter at least one value';
      },
    },
  });

  if (error) {
    return <ErrorView error={error} onRetry={() => revalidate()} />;
  }

  return (
    <Form
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Apply K/V Pair" icon={Icon.Pencil} onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.Description text="Merge one field and its values into the notes of each selected to-do. Other note text is kept." />
      <Form.TagPicker {...itemProps.todoIds} title="To-Dos" placeholder="Select to-dos">
        {(todos ?? []).map((todo) => (
          <Form.TagPicker.Item key={todo.id} value={todo.id} title={todo.name} />
        ))}
      </Form.TagPicker>
      <KvFormFields
        itemProps={itemProps}
        values={values}
        description={`K/V marker (${prefs.prefix}field${prefs.equator}value) to merge into each selected to-do.`}
      />
    </Form>
  );
}
