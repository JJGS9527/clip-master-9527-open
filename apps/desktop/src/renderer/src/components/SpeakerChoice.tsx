import type {StudioResult} from '../../../shared/speakerStudio'
import {modelSize,speakerParams} from '../lib/liveLipDefaults'

export function SpeakerChoice({state,id,labelId,onChange}:{state:StudioResult;id:string;labelId:string;onChange:(id:string)=>void}){
  const model=state.models.find(m=>m.id===id)
  const missing=!!id&&!model
  const params=model?speakerParams(state,id):undefined
  return <>
    <select className="prop-select" data-speaker-select id={labelId} value={id} onChange={e=>onChange(e.target.value)}>
      <option value="">通用口型 · 无需个人模型</option>
      {missing&&<option value={id}>本机缺少此模型 · 请重新选择</option>}
      {state.models.map(m=><option value={m.id} key={m.id}>
        {m.builtin?'内置 · ':''}{m.name}{m.reference?' · 本人参考':m.parts?' · 分区下半脸':m.sequence?' · 连续下半脸':m.hd?' · 高清适配':''}{m.matchesSource?' · 同一原片':''} · {m.id.slice(0,4)}
      </option>)}
    </select>
    <p data-lip-model-summary className={missing||model?.reference&&!params?.useReference?'hint hint--warn':'hint'}>
      {missing?'请选择本机个人模型或改用通用口型。':!model?
        '通用模式跟随声音开合。要还原本人齿列和舌面，请选用本人的模型，或在特效属性中训练。':
        <>{model.builtin&&model.pairedVoice&&<>搭配「音色 → 内置 → {model.pairedVoice}」使用。 </>}{model.bytes?<>{model.builtin?'内置角色':'个人模型'} {modelSize(model.bytes)}{model.bankBytes?'，含参考图 '+modelSize(model.bankBytes):''}。 </>:null}
        {params?.useReference?'可用本人参考图，默认细节强度 85%。':model.reference?'缺少运行权重，当前使用基础口型。':'当前模型没有可用的本人参考库，可用清晰的说话近景重新适配。'}</>}
    </p>
  </>
}
