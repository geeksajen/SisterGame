import { Fragment, type ReactNode } from 'react'

const PIECES = /\[([^\]]+)\]|\*([^*]+)\*|\{(\w+)\}/g

/** 排好 say 裡的一句話：[Esc] 是按鍵，*粗體*，{名字} 換成 with 給的東西。粗體裡可以再放 {名字}；放進來的東西原樣顯示，不會再解讀。 */
export function Rich({ text, with: given = {} }: { text: string; with?: Record<string, ReactNode> }) {
  const parts: ReactNode[] = []
  let from = 0
  for (const { 0: whole, 1: key, 2: bold, 3: name, index } of text.matchAll(PIECES)) {
    parts.push(text.slice(from, index), key ? <kbd>{key}</kbd> : bold ? <b><Rich text={bold} with={given} /></b> : given[name])
    from = index + whole.length
  }
  parts.push(text.slice(from))
  return <>{parts.map((part, i) => <Fragment key={i}>{part}</Fragment>)}</>
}
