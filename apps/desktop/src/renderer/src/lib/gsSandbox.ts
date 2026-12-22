import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import {newQuickJSWASMModuleFromVariant} from 'quickjs-emscripten-core'

/** The guest is a standalone WASM JS machine. No host object, module loader or callbacks.
 * Only JSON crosses in either direction. Each planning pass gets a fresh heap. */
export async function openGsProgram(source:string,config:unknown){
  const engine=await newQuickJSWASMModuleFromVariant(variant)
  const vm=engine.newContext()
  let until=0,spent=0
  vm.runtime.setMemoryLimit(48*1024*1024)
  vm.runtime.setMaxStackSize(512*1024)
  vm.runtime.setInterruptHandler(()=>performance.now()>until)
  const dispose=()=>vm.dispose()
  function run(expression:string,limit:number):unknown{
    const start=performance.now()
    if(spent>8000)throw Error('风格程序超出计算预算')
    until=start+650
    const result=vm.evalCode(expression,'style.js',{type:'global'})
    try{
      if(result.error){
        let why='计算超时或资源不足'
        try{why=vm.getString(result.error).slice(0,360)}catch{}
        throw Error('风格程序执行失败 '+why)
      }
      if(vm.typeof(result.value)!=='string')throw Error('风格程序须返回 JSON 数据')
      const text=vm.getString(result.value)
      if(text.length>limit)throw Error('风格程序输出过大')
      return JSON.parse(text)
    }finally{(result.error??result.value).dispose();spent+=performance.now()-start}
  }
  const literal=(value:unknown)=>'JSON.parse('+JSON.stringify(JSON.stringify(value))+')'
  try{
    run('"use strict"; const pack='+literal(config)+';\n'+source+
      '\n;if(typeof divide!=="function"||typeof prepare!=="function"||typeof compose!=="function")throw Error("需要 divide、prepare 和 compose");\n"true"',8)
  }catch(e){dispose();throw e}
  return {
    dispose,
    call(name:'divide'|'prepare'|'compose',args:unknown){
      const value=run('JSON.stringify('+name+'('+literal(args)+'))',name==='compose'?98000:1024*1024)
      return value
    },
    feed(name:'cuts'|'decisions'|'art',value:unknown){
      run('const '+name+'='+literal(value)+';\n"true"',8)
    }
  }
}