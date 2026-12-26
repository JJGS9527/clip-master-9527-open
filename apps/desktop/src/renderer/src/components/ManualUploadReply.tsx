import { manualUploadSummary, uploadFields, type ManualUpload } from '../../../shared/manualUpload'

type Props = {
  text: string
  items: ManualUpload[]
  copy: (value: string) => Promise<void>
}

/** 显示与消息正文相同的内容，复制单项时不带字段名、引号或 Markdown。 */
export function ManualUploadReply({ text, items, copy }: Props): React.JSX.Element {
  const summary = manualUploadSummary(text, items)
  return (
    <>
      {summary && <p>{summary}</p>}
      {items.map((item, index) => (
        <section key={item.videoPath} aria-label="手动发布资料" className="manual-upload">
          <header>
            <strong>手动发布资料</strong>
            {items.length > 1 && <small>{index + 1} / {items.length}</small>}
          </header>
          {uploadFields(item).map(({ label, value }) => (
            <div key={label + value} className="manual-upload__field">
              <div>
                <b>{label}</b>
                <button type="button" onClick={() => void copy(value)} aria-label={'复制' + label}>复制</button>
              </div>
              <div className="manual-upload__value">{value}</div>
            </div>
          ))}
          {item.coverNote && <small>{item.coverNote}</small>}
          {item.warning && <small>{item.warning}</small>}
        </section>
      ))}
    </>
  )
}
