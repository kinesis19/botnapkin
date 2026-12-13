// TypeScript DOM 타입에 아직 없는 File System Access API (Chrome·Edge)
interface FilePickerType {
  description?: string;
  accept: Record<string, string[]>;
}
interface Window {
  showSaveFilePicker?: (o?: { suggestedName?: string; types?: FilePickerType[] }) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (o?: { types?: FilePickerType[] }) => Promise<FileSystemFileHandle[]>;
  showDirectoryPicker?: (o?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}
interface FileSystemHandle {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
}
