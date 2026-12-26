import { useState } from 'react'
import { findBoard } from '../game/carve'
import type { Engine } from '../game/engine'
import { RESORTS } from '../game/resorts'
import type { SaveData } from '../game/save'
import { About, Credits } from './About'
import { CROWDS, HANDLINGS, SKIES } from './format'
import { portraitOf } from './portraits'
import { Stranded } from './Resorts'
import { Settings } from './Settings'

const named = <T extends string>(list: [T, string][], id: T) => list.find(([x]) => x === id)![1]

/** 首頁：人已經站在雪山上，按一下就從那裡滑下去。 */
export function Home({ engine, save, scenic, stranded }: { engine: Engine; save: SaveData; scenic: boolean; stranded: boolean }) {
  const [settings, setSettings] = useState(false)
  const [about, setAbout] = useState(false)
  const { name, region } = RESORTS.find((r) => r.id === engine.home)!
  const start = scenic ? engine.freeRide!.start : null
  const again = start && Object.keys(save.times).some((key) => key === start.id || key.startsWith(`${start.id}+`))
  const race = save.handling === 'race'
  return (
    <main className="menu home">
      <img className={scenic ? 'cover gone' : 'cover'} src={portraitOf(engine.home)} alt="" decoding="sync" />
      <section className="intro">
        <h1>雪崩快遞</h1>
        <div className="where">
          <h2>{name}<small>日本{region}</small></h2>
          {stranded ? <Stranded /> : save.taught ? (
            <p>
              {start ? `從${start.name}出發` : '正在準備雪山'}
              <small>
                {race ? `競速操控、${findBoard(save.board).name}` : `${named(HANDLINGS, 'easy')}操控`}，{named(SKIES, save.sky)}，{save.crowd === 'empty' ? '清場' : `人潮${named(CROWDS, save.crowd)}`}
              </small>
            </p>
          ) : <p>照真實地形做的滑雪場。第一趟從初級道開始，邊滑邊學，大約一分鐘。</p>}
        </div>
        <div className="start">
          <button className="primary" autoFocus onClick={engine.go}>{again && save.taught ? '接著滑' : '開始滑'}</button>
          {save.taught && <button className="secondary" onClick={engine.openStarts}>換起點</button>}
        </div>
      </section>
      <nav aria-label="其他">
        {save.taught ? (
          <>
            <button onClick={engine.openResorts}>換雪場</button>
            <button onClick={engine.practise}>競速練習</button>
            <button onClick={engine.openRoad}>雪崩山路</button>
            <button onClick={engine.openCloset}>更衣室</button>
          </>
        ) : <button onClick={() => engine.setTaught(true)}>我會玩了，跳過教學</button>}
        <button onClick={() => setSettings(true)}>設定</button>
      </nav>
      <Credits onOpen={() => setAbout(true)} />
      {about && <About onClose={() => setAbout(false)} />}
      {settings && <Settings engine={engine} save={save} onClose={() => setSettings(false)} onTeach={save.taught ? () => { setSettings(false); engine.setTaught(false) } : undefined} />}
    </main>
  )
}
