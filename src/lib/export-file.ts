import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Writes `content` to a cache file and opens the native share sheet so the
 * user can save or send it - there's no "downloads" folder equivalent to
 * drop a file into directly on iOS/Android. */
export async function saveTextFile(filename: string, content: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  file.write(content);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: 'Jaa tiedosto' });
  }
}
