import { ActionPanel, Action, Form, getPreferenceValues, useNavigation } from '@raycast/api';
import { FormValidation, useForm } from '@raycast/utils';

import { handleError, updateProject, updateTodo } from '../api';
import { KV_FORM_DEFAULTS, KvFormFields, resolveKvFormInput, type KvFormValues } from '../kv/KvFormFields';
import { mergeKvIntoNotes, normalizeKvPrefs } from '../kv/model';
import { Todo } from '../types';

type EditTodoProps = {
  todo: Todo;
  refreshTodos: () => Promise<void>;
};

type FormValues = { title: string; notes: string } & KvFormValues;

export default function EditTodo({ todo, refreshTodos }: EditTodoProps) {
  const { pop } = useNavigation();
  const preferences = getPreferenceValues<Preferences>();
  const kvEnabled = Boolean(preferences.enableKv);

  const { handleSubmit, itemProps, values } = useForm<FormValues>({
    async onSubmit(formValues) {
      try {
        let notes = formValues.notes;
        if (kvEnabled) {
          const { field, values: kvValues } = resolveKvFormInput(formValues);
          if (field && kvValues.length) {
            notes = mergeKvIntoNotes(
              notes,
              field,
              kvValues,
              normalizeKvPrefs({
                prefix: preferences.kvFieldPrefix,
                equator: preferences.kvEquator,
              }),
            );
          }
        }
        if (todo.isProject) {
          await updateProject(todo.id, { notes, title: formValues.title });
        } else {
          await updateTodo(todo.id, { notes, title: formValues.title });
        }
        await refreshTodos();
        pop();
      } catch (error) {
        await handleError(error);
      }
    },
    initialValues: { title: todo.name, notes: todo.notes, ...KV_FORM_DEFAULTS },
    validation: { title: FormValidation.Required },
  });

  return (
    <Form
      navigationTitle={`Edit "${todo.name}"`}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Edit To-Do" onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.TextField {...itemProps.title} title="Title" placeholder="New to-do" />

      <Form.TextArea
        {...itemProps.notes}
        title="Notes"
        placeholder="Write some notes (Markdown enabled)"
        enableMarkdown
      />
      {kvEnabled ? <KvFormFields itemProps={itemProps} values={values} /> : null}
    </Form>
  );
}
