// Whiteboard-Motor: Excalidraw (MIT) mit React. Eigenes Bündel (dist/board/engine.js), das nur die Art
// „Whiteboard“ nachlädt, damit Texte, Tabellen usw. kein React mitladen. Yjs bleibt draußen:
// die Bindung an das gemeinsame Dokument steckt in web/kinds/board.js (gleiche Yjs-Instanz wie core.js).
import React from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import '@excalidraw/excalidraw/index.css'
import './board-farben.js'
import { Excalidraw, MainMenu, CaptureUpdateAction, reconcileElements, restoreElements, exportToSvg, exportToBlob, getSceneVersion } from '@excalidraw/excalidraw'

export { CaptureUpdateAction, reconcileElements, restoreElements, exportToSvg, exportToBlob, getSceneVersion, flushSync }

// props: { initialElements, files, theme, viewMode, onChange, onPointerUpdate, onReady, name }
export function mount (el, props) {
  const root = createRoot(el)
  const Board = () => React.createElement(Excalidraw, {
    excalidrawAPI: api => props.onReady?.(api),
    initialData: { elements: props.initialElements || [], files: props.files || {}, appState: { viewBackgroundColor: 'transparent', currentItemFontFamily: 5 }, scrollToContent: true },
    onChange: (elements, appState, files) => props.onChange?.(elements, appState, files),
    onPointerUpdate: p => props.onPointerUpdate?.(p),
    langCode: 'de-DE',
    theme: props.theme || 'light',
    name: props.name || 'Whiteboard',
    viewModeEnabled: !!props.viewMode,
    isCollaborating: true,
    detectScroll: true,
    handleKeyboardGlobally: false,
    autoFocus: false,
    UIOptions: { canvasActions: { loadScene: false, saveToActiveFile: false, toggleTheme: null, export: { saveFileToDisk: true }, saveAsImage: true }, tools: { image: true } }
  }, React.createElement(MainMenu, null,
    React.createElement(MainMenu.DefaultItems.Export, null),
    React.createElement(MainMenu.DefaultItems.SaveAsImage, null),
    React.createElement(MainMenu.DefaultItems.SearchMenu, null),
    React.createElement(MainMenu.DefaultItems.Help, null),
    React.createElement(MainMenu.DefaultItems.ClearCanvas, null),
    React.createElement(MainMenu.Separator, null),
    React.createElement(MainMenu.DefaultItems.ChangeCanvasBackground, null)))
  let theme = props.theme
  let viewMode = props.viewMode
  const render = () => root.render(React.createElement(Board))
  render()
  return {
    setTheme: t => { if (t !== theme) { theme = t; props.theme = t; render() } },
    setViewMode: v => { if (v !== viewMode) { viewMode = v; props.viewMode = v; render() } },
    unmount: () => root.unmount()
  }
}
