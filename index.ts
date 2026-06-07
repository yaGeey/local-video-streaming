import express from 'express'
import fs from 'fs'
import path from 'path'
import { pipeline } from 'stream' 
import { promisify } from 'util'
const pipe = promisify(pipeline)

const app = express()
const PORT = 8000
const __dirname = path.resolve()

app.use(express.static(path.join(__dirname, 'public')))
const files = fs.readdirSync(__dirname)

app.get('/', (req, res) => {
   res.sendFile(path.join(__dirname, 'list.html'))
})

app.get('/files', (req, res) => {
   res.json(files)
})

app.get('/player', (req, res) => {
   res.sendFile(path.join(__dirname, 'player.html'))
})

app.get('/video', async (req, res) => {
   try {
      const fileName = (req.query.file || 'МБ_1.mp4') as string
      const videoPath = path.join(__dirname, fileName)

      // Перевіряємо чи існує файл
      if (!fs.existsSync(videoPath)) {
         return res.status(404).send('Файл не знайдено')
      }

      const stat = fs.statSync(videoPath)
      const fileSize = stat.size
      const range = req.headers.range

      // catche headers
      res.setHeader('Accept-Ranges', 'bytes')
      res.setHeader('Last-Modified', stat.mtime.toUTCString())
      res.setHeader('ETag', `${stat.ino}-${stat.size}-${Date.parse(stat.mtime.toISOString())}`)

      // Визначаємо MIME тип на основі розширення
      const ext = path.extname(fileName).toLowerCase()
      const mimeTypes: Record<string, string> = {
         '.mp4': 'video/mp4',
         '.avi': 'video/x-msvideo',
         '.mkv': 'video/x-matroska',
         '.mov': 'video/quicktime',
         '.wmv': 'video/x-ms-wmv',
         '.flv': 'video/x-flv',
         '.webm': 'video/webm',
         '.m4v': 'video/mp4',
      }
      const contentType = mimeTypes[ext] || 'video/mp4'
      res.setHeader('Content-Type', contentType)

      if (!range) {
         res.writeHead(200, { 'Content-Length': fileSize })
         return await pipe(fs.createReadStream(videoPath), res)
      }

      const parts = range.replace(/bytes=/, '').split('-')
      const start = parseInt(parts[0], 10)
      let end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1
      if (isNaN(end) || end >= fileSize) end = fileSize - 1
      if (start > end) {
         res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` })
         return res.end()
      }
      const chunkSize = end - start + 1

      res.writeHead(206, {
         'Content-Range': `bytes ${start}-${end}/${fileSize}`,
         'Content-Length': chunkSize,
      })

      await pipe(fs.createReadStream(videoPath, { start, end, highWaterMark: 32 * 1024 }), res)
   } catch (err) {
      console.error(err)
      // we can't change res from 206 to 500 if headers were already sent, so close the connection
      if (!res.headersSent) res.status(500).send('Внутрішня помилка сервера')
      else res.end()
   }
})

app.listen(PORT, () => {
   console.log(`🚀 Server running at http://192.168.0.10:${PORT}`)
})
