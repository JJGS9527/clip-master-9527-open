// Vite 的 ?raw 导入：把文件内容当字符串打进主进程（插件沙箱运行时用，见 main/pluginHost.ts）
declare module '*?raw' {
  const content: string
  export default content
}
