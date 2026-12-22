; 剪辑高手9527 安装包的自定义脚本（electron-builder 默认读 build/installer.nsh，不用在 electron-builder.yml 里另配）。
;
; 外部资产（安装目录\resources\外部资产）是用户自己放进去的素材：程序升级、卸载都不能删。
; - electron-builder 默认的卸载是 RMDir /r 整个安装目录；升级时新安装包也是先静默跑一遍「旧版本的卸载程序」再装新文件。
;   这里用 customRemoveFiles 换掉默认那一步：安装目录里除 resources\外部资产 以外的东西照常删掉，外部资产原地不动。
; - 真卸载（不是升级）时，外部资产里要是没放过素材（只剩七个空文件夹），就连空文件夹一起删掉，不留空壳；放了素材就留着。
; - 安装完建好 视频 / 图像 / 音效 / 音乐 / 表情包 / GIF / 动画 七个空文件夹（已有的不动）。安装包里不带外部资产的内容。
; - 老版本的「音频」文件夹改名成「音效」（素材跟着走）；程序启动时也会再查一遍（main/externalAssets.ts）。
;
; 注意：升级时起作用的是「已经装在电脑上的那个旧版本」的卸载程序。从这一版起装的电脑以后升级都会保留外部资产；
; 更早的版本里还没有外部资产这个文件夹，升级上来也没有东西可丢。

!macro customInstall
  ${If} ${FileExists} "$INSTDIR\resources\外部资产\音频\*.*"
  ${AndIfNot} ${FileExists} "$INSTDIR\resources\外部资产\音效\*.*"
    Rename "$INSTDIR\resources\外部资产\音频" "$INSTDIR\resources\外部资产\音效"
  ${EndIf}
  CreateDirectory "$INSTDIR\resources\外部资产\视频"
  CreateDirectory "$INSTDIR\resources\外部资产\图像"
  CreateDirectory "$INSTDIR\resources\外部资产\音效"
  CreateDirectory "$INSTDIR\resources\外部资产\音乐"
  CreateDirectory "$INSTDIR\resources\外部资产\表情包"
  CreateDirectory "$INSTDIR\resources\外部资产\GIF"
  CreateDirectory "$INSTDIR\resources\外部资产\动画"
!macroend

; 删掉 DIR 下除 KEEP / KEEP2（只看第一层的名字，不分大小写）以外的所有文件和文件夹。只留一个时两个参数传同一个名字。
; 边枚举边删的话个别条目可能被跳过，所以扫两遍。
!macro kbRemoveAllExcept DIR KEEP KEEP2
  ${For} $R2 1 2
    FindFirst $R0 $R1 "${DIR}\*.*"
    ${DoWhile} $R1 != ""
      ${If} $R1 != "."
      ${AndIf} $R1 != ".."
      ${AndIf} $R1 != "${KEEP}"
      ${AndIf} $R1 != "${KEEP2}"
        ${If} ${FileExists} "${DIR}\$R1\*.*"
          RMDir /r "${DIR}\$R1"
        ${Else}
          Delete "${DIR}\$R1"
        ${EndIf}
      ${EndIf}
      FindNext $R0 $R1
    ${Loop}
    FindClose $R0
  ${Next}
!macroend

; 导出（安装目录\导出）是导出窗口的默认导出目录，里面是用户导出的成片：和外部资产一样，升级不删；
; 真卸载时空的就删掉，有成片就留着（main/exportDir.ts）。
!macro customRemoveFiles
  ; 先离开安装目录，它才删得掉
  SetOutPath $TEMP
  ${If} ${FileExists} "$INSTDIR\resources\外部资产\*.*"
  ${OrIf} ${FileExists} "$INSTDIR\导出\*.*"
    !insertmacro kbRemoveAllExcept "$INSTDIR" "resources" "导出"
    !insertmacro kbRemoveAllExcept "$INSTDIR\resources" "外部资产" "外部资产"
    ${IfNot} ${isUpdated}
      ; RMDir 不带 /r 只删空文件夹：里面有素材 / 成片的删不掉，正好留着
      RMDir "$INSTDIR\resources\外部资产\视频"
      RMDir "$INSTDIR\resources\外部资产\图像"
      RMDir "$INSTDIR\resources\外部资产\音效"
      RMDir "$INSTDIR\resources\外部资产\音乐"
      RMDir "$INSTDIR\resources\外部资产\表情包"
      RMDir "$INSTDIR\resources\外部资产\GIF"
      RMDir "$INSTDIR\resources\外部资产\动画"
      ; 老版本的文件夹名（没改名成功时还在）
      RMDir "$INSTDIR\resources\外部资产\音频"
      RMDir "$INSTDIR\resources\外部资产"
      RMDir "$INSTDIR\resources"
      RMDir "$INSTDIR\导出"
      RMDir "$INSTDIR"
      ${If} ${FileExists} "$INSTDIR\resources\外部资产\*.*"
        DetailPrint "保留了外部资产文件夹（里面有你放的素材）：$INSTDIR\resources\外部资产"
      ${EndIf}
      ${If} ${FileExists} "$INSTDIR\导出\*.*"
        DetailPrint "保留了导出文件夹（里面有你导出的视频）：$INSTDIR\导出"
      ${EndIf}
    ${EndIf}
  ${Else}
    ; 外部资产、导出两个文件夹都没有：和 electron-builder 默认的一样整个删掉
    RMDir /r $INSTDIR
  ${EndIf}
!macroend
