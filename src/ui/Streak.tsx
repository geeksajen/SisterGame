import { useEffect, useRef } from 'react'
import type { Engine } from '../game/engine'
import { tier } from '../game/flow'
import { badge, chunk, rim } from './streak-art'
import { say } from '../text'

/** 升級時大圖案留多久（秒），之後縮小到旁邊 */
const GRAND = 1.1
const lines = [rim(false), rim(true)]

/** 重新播一次動畫 */
function replay(el: HTMLElement, name: string) {
  el.classList.remove(name)
  void el.offsetWidth
  el.classList.add(name)
}

/** 連續次數：每成功一次彈一下，升級時大圖案出現一下子，斷掉就碎成雪。每一幀直接改。兩人比賽時 player 是第幾位。 */
export function Streak({ engine, player = 0 }: { engine: Engine; player?: number }) {
  const place = useRef<HTMLDivElement>(null), edge = useRef<HTMLDivElement>(null), broken = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let id = 0, last = 0, sim = engine.skaterOf(player), grand = 0, before = performance.now()
    const box = place.current!, rims = edge.current!, bits = broken.current!
    const shatter = () => {
      // 數字裂成三塊，和雪一起掉下去
      const number = box.innerHTML, cuts = ['0 0, 46% 0, 38% 100%, 0 100%', '46% 0, 58% 0, 64% 100%, 38% 100%', '58% 0, 100% 0, 100% 100%, 64% 100%']
      bits.className = box.className.replace('pop', '').replace('grand', '')
      bits.innerHTML = cuts.map((c, i) => `<div class="shard" style="clip-path:polygon(${c});--x:${(i - 1) * 34}px;--turn:${(i - 1) * 28 + 8}deg">${number}</div>`).join('') +
        `<svg viewBox="-190 -125 380 230" width="380" height="230">${Array.from({ length: 14 }, (_, i) => `<g class="flake" style="--x:${(i - 6.5) * 13}px;--y:${70 + ((i * 37) % 60)}px;animation-delay:${(i % 4) * 0.03}s">${chunk((i - 6.5) * 9, ((i * 23) % 40) - 20, 4 + (i % 3) * 2, i % 3 ? '#fff' : '#cfe3ff')}</g>`).join('')}</svg>`
      replay(bits, 'fall')
    }
    const show = () => {
      id = requestAnimationFrame(show)
      const now = performance.now(), playing = engine.getState().screen === 'playing'
      if (playing) grand -= Math.min(0.1, (now - before) / 1000)
      before = now
      const skater = engine.skaterOf(player)
      if (skater !== sim) {
        sim = skater
        last = 0
      }
      const { streak } = sim.flow
      if (streak !== last) {
        const level = tier(streak)
        if (level && streak > last) {
          const up = level > tier(last)
          if (up && level > 1) grand = GRAND
          // 漂亮落地也算一次，沒有升級時寫「漂亮！」
          box.innerHTML = badge(streak, level, sim.flow.landed && !(up && level > 1) ? say.instruments.sweet : undefined)
          box.className = `streak-mark t${level}`
          replay(box, 'pop')
          if (level > 3) rims.innerHTML = lines[level - 4]
          rims.className = `streak-edge t${level}`
        } else if (tier(last) && sim.speed > 1 && !sim.arrived && playing) shatter()
        last = streak
      }
      const on = playing && tier(streak) > 0
      box.classList.toggle('grand', grand > 0)
      rims.classList.toggle('grand', grand > 0)
      box.classList.toggle('on', on && !(sim.airborne && Math.abs(sim.spin) > 0.17))
      rims.classList.toggle('on', on && tier(streak) > 3)
      bits.hidden = !playing
    }
    show()
    return () => cancelAnimationFrame(id)
  }, [engine, player])
  return <div className="streaks" aria-hidden="true"><div className="streak-edge" ref={edge} /><div className="streak-mark" ref={place} /><div className="streak-mark" ref={broken} /></div>
}
