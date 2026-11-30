// Web: trigger a normal browser download instead of expo-file-system/
// expo-sharing, neither of which has anything to save into or share with
// here - a plain Blob + temporary <a download> link is the standard way to
// hand the browser a generated file.
export async function saveTextFile(filename: string, content: string, mimeType: string): Promise<void> {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}
