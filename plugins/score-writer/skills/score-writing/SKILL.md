---
name: score-writing
description: 写五线谱、改乐谱：作曲出谱、配钢琴伴奏、写和弦名和歌词、移调、改调号拍号，导出 MusicXML 给 MuseScore。用户说「写一首曲子 / 写个谱 / 五线谱 / 乐谱 / 钢琴谱 / 改一下谱 / 导出给 MuseScore」时用。
allowed-tools: command:new-score command:write-measures command:write-chords command:set-lyrics command:set-measures command:edit-measures command:edit-parts command:transpose command:read-score command:set-info command:undo command:scores command:export-musicxml command:notation-help command:open-panel
metadata:
  title: AI 乐谱
  scenarios: 写乐谱 五线谱 作曲 钢琴谱 改谱 和弦 歌词 MusicXML MuseScore
---
# AI 乐谱

用户在「乐谱」窗口里实时看到你写的谱（new-score 会打开它；用户也能从「设置 → 扩展 → AI 乐谱」打开）（改过的小节会闪一下）。写之前先想清楚曲子，再分段写进去。

## 引用
- `notation`：记谱写法全文（音高、时值、和弦、连音、连线、力度、奏法、和弦名、歌词）。第一次写谱前先读。
- `composition`：怎样写得好听（结构、和声、旋律、伴奏、力度）。写原创曲子前先读。

## 新写一首
1. 先在心里定好：曲式和小节数（例如 A 8 + A' 8 + B 8 + A 8）、调、拍号、速度、每个乐句的和弦进行、终止式、高潮在哪。用户没说的按曲子气质定，不要每次都是 C 大调 4/4。
2. `new-score`：曲名、调、拍号、速度、小节数、声部（钢琴自带上下两行谱表）。
3. `write-chords` 写整首的和弦名（给自己和用户看的骨架，也方便导出后在 MuseScore 里改）。
4. `write-measures` 按乐句写：每次一个声部 4–8 小节。先写旋律，再写伴奏 / 低音 / 其他声部。钢琴右手 staff 1、左手 staff 2。
5. 有歌词：`set-lyrics`，中文一字一音。写歌词的旋律时就按字数安排音符（一个字一个音，拖腔用连线或 `_`）。
6. `set-measures` 加段落标记（排练号 A / B、反复、跳房子）、速度变化（rit.）、结尾终止线。
7. `read-score` 核对：每段都写了、检查里没有连线断开 / 歌词溢出这类问题。
8. 用一两句话告诉用户写了什么（结构、调、和声特点），说明可以在乐谱窗口里点「▶ 试听」听个大概、点「导出 MusicXML」用 MuseScore 打开。不要把音符一个个念给用户。

## 修改
- 改之前先 `read-score` 读要改的那几小节（用户可能已经改过）。只重写要改的小节，别整首重来。
- 「这里不好听 / 换个和声 / 旋律再起伏一点」：改那一段的和弦名和对应声部，再说明改了什么。
- 移调用 `transpose`，改调号拍号速度用 `set-measures`，加删挪小节用 `edit-measures`，加乐器用 `edit-parts`。
- 改坏了用 `undo` 撤销。

## 出错时
- `write-measures` 返回「出错的小节」时整批都没写进去：照提示改好（常见是某小节少了或多了半拍），整批重写。
- 提醒里说音超出乐器音域：换八度或改写那几个音。
