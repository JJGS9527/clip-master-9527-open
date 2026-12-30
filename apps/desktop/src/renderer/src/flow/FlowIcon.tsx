import type { ReactElement } from 'react'
import icon_input from '@tabler/icons/outline/video.svg?url'
import icon_import from '@tabler/icons/outline/timeline.svg?url'
import icon_transcribe from '@tabler/icons/outline/wave-sine.svg?url'
import icon_terms from '@tabler/icons/outline/text-spellcheck.svg?url'
import icon_cleanup from '@tabler/icons/outline/scissors.svg?url'
import icon_restructure from '@tabler/icons/outline/arrows-shuffle.svg?url'
import icon_source from '@tabler/icons/outline/file-text.svg?url'
import icon_article from '@tabler/icons/outline/article.svg?url'
import icon_script from '@tabler/icons/outline/writing.svg?url'
import icon_voice from '@tabler/icons/outline/microphone.svg?url'
import icon_presenterFit from '@tabler/icons/outline/aspect-ratio.svg?url'
import icon_lipsync from '@tabler/icons/outline/mood-smile.svg?url'
import icon_character from '@tabler/icons/outline/user-circle.svg?url'
import icon_subtitles from '@tabler/icons/outline/subtitles.svg?url'
import icon_broll from '@tabler/icons/outline/photo-plus.svg?url'
import icon_style from '@tabler/icons/outline/sparkles.svg?url'
import icon_grade from '@tabler/icons/outline/adjustments-horizontal.svg?url'
import icon_music from '@tabler/icons/outline/music.svg?url'
import icon_cover from '@tabler/icons/outline/photo.svg?url'
import icon_review from '@tabler/icons/outline/list-check.svg?url'
import icon_export from '@tabler/icons/outline/file-export.svg?url'
import icon_preview from '@tabler/icons/outline/player-play.svg?url'
import icon_open from '@tabler/icons/outline/folder-open.svg?url'
import icon_add from '@tabler/icons/outline/plus.svg?url'
import icon_copy from '@tabler/icons/outline/copy.svg?url'
import icon_delete from '@tabler/icons/outline/trash.svg?url'
import icon_next from '@tabler/icons/outline/chevron-right.svg?url'
import icon_prev from '@tabler/icons/outline/chevron-left.svg?url'
import icon_settings from '@tabler/icons/outline/adjustments.svg?url'
import icon_board from '@tabler/icons/outline/route-square.svg?url'
import icon_expand from '@tabler/icons/outline/maximize.svg?url'
import icon_cancel from '@tabler/icons/outline/x.svg?url'
import icon_check from '@tabler/icons/outline/check.svg?url'
import icon_reload from '@tabler/icons/outline/refresh.svg?url'
import icon_search from '@tabler/icons/outline/search.svg?url'
import icon_undo from '@tabler/icons/outline/arrow-back-up.svg?url'
import icon_drag from '@tabler/icons/outline/grip-vertical.svg?url'
import icon_up from '@tabler/icons/outline/chevron-up.svg?url'
import icon_down from '@tabler/icons/outline/chevron-down.svg?url'
import icon_save from '@tabler/icons/outline/device-floppy.svg?url'
import icon_layers from '@tabler/icons/outline/stack-2.svg?url'
import icon_warn from '@tabler/icons/outline/alert-circle.svg?url'
import icon_flow from '@tabler/icons/outline/git-merge.svg?url'
import icon_folder from '@tabler/icons/outline/folder-plus.svg?url'
import icon_film from '@tabler/icons/outline/movie.svg?url'
import icon_stop from '@tabler/icons/outline/player-stop.svg?url'

const glyph = {
  input: icon_input,
  import: icon_import,
  transcribe: icon_transcribe,
  terms: icon_terms,
  cleanup: icon_cleanup,
  restructure: icon_restructure,
  source: icon_source,
  article: icon_article,
  script: icon_script,
  voice: icon_voice,
  presenterFit: icon_presenterFit,
  lipsync: icon_lipsync,
  character: icon_character,
  subtitles: icon_subtitles,
  broll: icon_broll,
  style: icon_style,
  grade: icon_grade,
  music: icon_music,
  cover: icon_cover,
  review: icon_review,
  export: icon_export,
  preview: icon_preview,
  open: icon_open,
  add: icon_add,
  copy: icon_copy,
  delete: icon_delete,
  next: icon_next,
  prev: icon_prev,
  settings: icon_settings,
  board: icon_board,
  expand: icon_expand,
  cancel: icon_cancel,
  check: icon_check,
  reload: icon_reload,
  search: icon_search,
  undo: icon_undo,
  drag: icon_drag,
  up: icon_up,
  down: icon_down,
  save: icon_save,
  layers: icon_layers,
  warn: icon_warn,
  flow: icon_flow,
  folder: icon_folder,
  film: icon_film,
  stop: icon_stop
}
export function Icon({ name, size = 16 }: { name: keyof typeof glyph; size?: number }): ReactElement {
  return <span className="wf-icon" aria-hidden="true" style={{width:size, height:size, maskImage:'url("' + glyph[name] + '")'}} />
}
