import { Action, ActionPanel, Detail, Icon, openExtensionPreferences } from '@raycast/api';

type Props = {
  /** Short name of what needs K/V enabled (shown in the heading). */
  feature: string;
};

/**
 * Shown when a personal command needs K/V note markers but
 * Preferences → “Enable K/V markers in notes” is off.
 */
export default function KvRequiredView({ feature }: Props) {
  return (
    <Detail
      markdown={`# K/V markers required

**Before you can use ${feature}**, you must enable it in the extension preferences.

## Enable it

1. Open **extension preferences** (button below)
2. Turn on **Enable K/V markers in notes**
3. Optionally set the field prefix and equator
4. Run this command again`}
      actions={
        <ActionPanel>
          <Action title="Open Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
        </ActionPanel>
      }
    />
  );
}
