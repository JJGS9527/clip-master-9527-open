/** 钢琴卷帘：导入 .mid（主进程弹框、读文件） */
export type MidiOpenResult = { ok: true; name: string; path: string; bytes: Uint8Array } | { ok: false; message: string }

/** 钢琴卷帘：导出 .mid（主进程弹保存框，只写到用户选的位置） */
export type MidiSaveRequest = { name: string; bytes: Uint8Array }

export type MidiSaveResult = { ok: boolean; path?: string; message: string }

/** .mid 的大小上限：正常的曲子几十 KB，超过这个的不是 MIDI */
export const MIDI_MAX_BYTES = 16 * 1024 * 1024
