// Probe project-only GSmotion scenes which the static library inventory cannot see.
const {app,BrowserWindow}=require('electron')
const fs=require('node:fs'),path=require('node:path')
const repo=path.resolve(__dirname,'../..'),task=path.join(repo,'../临时文件/GSmotion-清爽入场')
app.setPath('userData',path.join(task,'stage-params-profile'))
app.whenReady().then(async()=>{
  const win=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,sandbox:true}})
  await win.loadFile(path.join(task,'stage-params.html'))
  const rows=await win.webContents.executeJavaScript('window.check()')
  console.log(JSON.stringify(rows))
  fs.writeFileSync(path.join(repo,'../素材/技能完善/GSmotion/真话印社/第2版/验收/空间参数体检.json'),JSON.stringify(rows,null,2))
  app.exit(rows.some(r=>r.dead.length)?1:0)
}).catch(e=>{console.error(e);app.exit(2)})
