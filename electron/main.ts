import { app, BrowserWindow, shell } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']

// 試玩版用自己的存檔資料夾，和開發版同時開著也不會搶同一份存檔
if (import.meta.env.MODE === 'play') app.setPath('userData', path.join(app.getPath('appData'), 'avalanche-express-play'))

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 720,
    minHeight: 480,
    title: '雪崩快遞',
    backgroundColor: '#9cc4ea',
    autoHideMenuBar: true,
  })

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen())
      event.preventDefault()
    }
  })

  // 外面的網頁用平常的瀏覽器打開，不佔用遊戲視窗
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (DEV_SERVER_URL) win.loadURL(DEV_SERVER_URL)
  else win.loadFile(path.join(__dirname, '../dist/index.html'))
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

app.whenReady().then(createWindow)
