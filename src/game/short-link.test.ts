import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findShort, isCode, LONGEST, newShort, SHORT_LINK } from './short-link'

describe('短網址', () => {
  const counter = () => { let n = 0; return () => (n = (n + 37) % 256) }

  it('做出來的代號找得回來，貼在訊息裡也可以', () => {
    const id = newShort(counter())
    for (const text of [SHORT_LINK + id, `來比！\nhttps://example.com/snow/ja/${SHORT_LINK}${id}\n快點`, `https://example.com/%23s%3D${id}`, SHORT_LINK + id.toLowerCase()]) expect(findShort(text)).toBe(id)
  })

  it('除不盡的亂數不用，每個字的機會一樣', () => {
    const next = [255, 248, 0, 0, 0, 0, 0, 0, 0, 247]
    expect(newShort(() => next.shift()!)).toBe('2222222Z')
  })

  it('別的連結、少了字或多了字都不算', () => {
    for (const text of ['', '#duel', '#c=K7Q4MX2P', '#s=', '#s=K7Q4MX2', '#s=K7Q4MX2PA', '#s=K7Q4MX20', '#ss=K7Q4MX2P']) expect(findShort(text)).toBeNull()
  })

  it('資料庫給的東西不像挑戰碼就不收', () => {
    expect(isCode('DFMDFm4C_-')).toBe(true)
    for (const bad of [null, 5, {}, '', '<b>', 'a b', 'x'.repeat(LONGEST + 1)]) expect(isCode(bad)).toBe(false)
  })

  it('資料庫的規則和這裡寫的一樣', () => {
    const { $id } = JSON.parse(readFileSync('firebase/database.rules.json', 'utf8')).rules.dares
    const letters = new RegExp($id['.validate'].match(/\$id\.matches\(\/(.+?)\/\)/)[1])
    for (let i = 0, random = counter(); i < 50; i++) expect(newShort(random)).toMatch(letters)
    expect($id['.validate']).toContain(`length <= ${LONGEST}`)
  })
})
