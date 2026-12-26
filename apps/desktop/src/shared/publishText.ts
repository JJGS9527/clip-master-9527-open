/** 只处理面向观众的发布字段。文件选择框要用的封面、成片路径和独立的素材记录不走这里。 */
export const PUBLISH_TEXT_RULE =
  '标题、简介和话题使用纯文字，不附素材来源地址、下载地址、授权网址、网页链接或本机素材路径。' +
  '必要的作者、机构、许可名称和改编说明用纯文字保留。原始出处和链接另存本地素材来源文档。'

const removed = '\uE000'
const web = /(?:https?:\/\/|ftp:\/\/|file:\/\/|www\d*\.|\/\/(?=[a-z\d.-]+\.[a-z])|(?<![a-z\d._-])(?:[a-z\d][a-z\d-]{0,62}\.)+(?:com|org|net|edu|gov|mil|int|cn|io|cc|tv|co|me|us|uk|de|fr|au|ca|ly|be|ai|app|dev|info|xyz|museum|art|media|video|photos|design|site|online|cloud|link|tech)(?![a-z\d_-]))(?:[^\s<>"'，。！？；：、（）【】《》「」“”‘’\[\]()#]|\([^\s()]*\)|#(?!\p{Script=Han}))*/giu
const localPath = /(?:(?<![a-z])[a-z]:[\\/](?![\\/])|\\\\[^\\\s]+\\)[^<>"\r\n，。！？；、（）【】]*?\.(?:mp4|m4v|mov|webm|mkv|avi|gif|jpe?g|png|webp|svg|tiff?|mp3|flac|wav|m4a|aac|ogg|pdf)(?![a-z\d])/gi
const label = /(?:原始?)?(?:素材|封面|贴图|图片|照片|视频|音频|音乐|配乐|音效|参考|下载|授权|许可|协议|版权|网页|资源|资料)?(?:来源|来自|出处|图源|片源|地址|链接|网址|原址|原链接|原文|URL|source|link|via)(?:地址|链接|网址)?/i
const heading = new RegExp('^' + label.source + '[：:]?$', 'i')
const emptyLabel = new RegExp('(?:^|[ \\t，,、·|｜])' + label.source + '[：:]?[ \\t]*' + removed, 'gi')

function cleanLine(line: string): string {
  const marked = line.replace(localPath, removed).replace(web, removed)
  if (!marked.includes(removed)) return line
  return marked
    // 保留带链接的作者、机构和协议名，去掉没有独立意义的「素材来源」等链接文字。
    .replace(/!?\[([^\]\n]*)\]\(\s*<?\uE000>?(?:\s+["'][^"']*["'])?\s*\)/g,
      (_, text: string) => heading.test(text.trim()) ? removed : text)
    .replace(/[<（(【\[]\s*\uE000\s*[>）)】\]]/g, removed)
    .replace(/([（(【])([^（）()【】\n]{0,16}?)\s*\uE000([）)】])/g,
      (all, _open, prefix: string) => heading.test(prefix.trim()) ? removed : all)
    .replace(emptyLabel, ' ')
    .replace(/\uE000\s*[·|｜]\s*/g, ' ')
    .replace(/\uE000/g, ' ')
    .replace(/[（(【\[]\s*[）)】\]]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([，。？！、；：,.!?;])/g, '$1')
    .replace(/^[\s，。、,:：;；|｜·]+|[\s，、,:：;；|｜·]+$/g, '')
    .replace(/^(?:[-*#>]\s*)+$/, '')
    .trim()
}

export function cleanPublishText(text: string): string {
  return text.split(/\r?\n/).map(cleanLine).join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

export function cleanPublishCopy<T extends { title: string; description: string }>(copy: T): T {
  return { ...copy, title: cleanPublishText(copy.title), description: cleanPublishText(copy.description) }
}
