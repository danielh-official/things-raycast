import { Action, ActionPanel, Detail, Icon, openExtensionPreferences } from '@raycast/api';

type Props = {
  /** Short name of what needs the DB (shown in the heading). */
  feature: string;
};

/**
 * Shown when a personal command needs the Things SQLite path but
 * Preferences → “Read directly from Things database” is off.
 */
export default function DatabaseRequiredView({ feature }: Props) {
  return (
    <Detail
      markdown={`# Database access required

**${feature}** needs Things’ SQLite data (fields like \`startBucket\` / \`reminderTime\` are not available via AppleScript).

## Enable it

1. Open **extension preferences** (button below)
2. Turn on **Read directly from Things database**
3. Grant Raycast **Full Disk Access** if macOS asks
4. Run this command again

> This uses an unofficial Things format and may break after a Things update.`}
      actions={
        <ActionPanel>
          <Action
            title="Open Extension Preferences"
            icon={Icon.Gear}
            onAction={openExtensionPreferences}
          />
        </ActionPanel>
      }
    />
  );
}
